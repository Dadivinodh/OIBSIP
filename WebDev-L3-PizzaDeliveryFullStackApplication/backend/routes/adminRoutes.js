
const express = require("express");
const mongoose = require("mongoose");

const router = express.Router();

const { protect, adminOnly } = require("../middleware/auth");
const Inventory = require("../models/Inventory");
const Order = require("../models/Order");
const Pizza = require("../models/Pizza");
const User = require("../models/User");
const Coupon = require("../models/Coupon");
const WebsiteSettings = require("../models/WebsiteSettings");
const sendLowStockAlerts = require("../utils/lowStockAlerts");
const Razorpay = require("razorpay");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const uploadDir = path.join(__dirname, "..", "uploads");
fs.mkdirSync(uploadDir, { recursive: true });
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = file.mimetype.startsWith("image/") || file.mimetype.startsWith("audio/");
    cb(ok ? null : new Error("Only image and audio files are allowed."), ok);
  }
});

// All routes below require admin authorization
router.use(protect, adminOnly);

// Admin uploads image/audio files directly from the device.
router.post("/upload", (req, res, next) => {
  upload.single("file")(req, res, (err) => {
    if (err) return res.status(400).json({ message: err.message || "Upload failed." });
    next();
  });
}, async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: "Choose a file to upload." });
    const ext = path.extname(req.file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, "") || (req.file.mimetype.startsWith("image/") ? ".jpg" : ".mp3");
    const filename = `${Date.now()}-${require("crypto").randomBytes(8).toString("hex")}${ext}`;
    const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/$/, "");
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const bucket = process.env.SUPABASE_BUCKET || "pizzahub-media";
    if (supabaseUrl && supabaseKey) {
      const objectPath = `pizzahub/${filename}`;
      const response = await fetch(`${supabaseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${objectPath}`, {
        method: "POST",
        headers: { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}`, "Content-Type": req.file.mimetype, "x-upsert": "true" },
        body: req.file.buffer
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || result.error || "Supabase upload failed. Check bucket permissions and allowed MIME types.");
      const url = `${supabaseUrl}/storage/v1/object/public/${encodeURIComponent(bucket)}/${objectPath}`;
      return res.status(201).json({ message: "Upload successful", url, filename });
    }
    const localPath = path.join(uploadDir, filename);
    await fs.promises.writeFile(localPath, req.file.buffer);
    const url = `${req.protocol}://${req.get("host")}/uploads/${filename}`;
    return res.status(201).json({ message: "Upload successful (local storage fallback)", url, filename, storage: "local" });
  } catch (error) {
    console.error("Admin upload failed:", error.message);
    return res.status(500).json({ message: error.message || "Upload failed." });
  }
});

// ===============================
// PIZZA MENU MANAGEMENT
// ===============================

// View all pizzas
router.get("/pizzas", async (req, res) => {
  try {
    const pizzas = await Pizza.find().sort({ createdAt: -1 });
    res.json(pizzas);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch pizzas" });
  }
});

// Add a new pizza
router.post("/pizzas", async (req, res) => {
  try {
    const { name, description, image, price, category, available, stockQuantity, lowStockThreshold } = req.body;

    if (!name || !description || !category || price === undefined) {
      return res.status(400).json({
        message: "Name, description, category and price are required"
      });
    }

    const numericPrice = Number(price);
    const numericStock = stockQuantity === undefined ? 100 : Number(stockQuantity);
    const numericThreshold = lowStockThreshold === undefined ? 5 : Number(lowStockThreshold);

    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      return res.status(400).json({ message: "Invalid pizza price" });
    }
    if (!Number.isInteger(numericStock) || numericStock < 0 || !Number.isInteger(numericThreshold) || numericThreshold < 0) {
      return res.status(400).json({ message: "Stock and low-stock threshold must be whole numbers of zero or more." });
    }

    const pizza = await Pizza.create({
      name: name.trim(),
      description: description.trim(),
      image: image || "",
      price: numericPrice,
      category: category.trim(),
      available: available !== false,
      stockQuantity: numericStock,
      lowStockThreshold: numericThreshold
    });

    await sendLowStockAlerts();
    res.status(201).json({
      message: "Pizza added successfully",
      pizza
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to add pizza" });
  }
});

// Edit an existing pizza
router.put("/pizzas/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid pizza ID" });
    }

    const { name, description, image, price, category, available, stockQuantity, lowStockThreshold } = req.body;
    const updates = {};

    if (name !== undefined) {
      if (typeof name !== "string" || !name.trim()) {
        return res.status(400).json({ message: "Invalid pizza name" });
      }
      updates.name = name.trim();
    }

    if (description !== undefined) {
      if (typeof description !== "string") {
        return res.status(400).json({ message: "Invalid description" });
      }
      updates.description = description.trim();
    }

    if (image !== undefined) updates.image = image;

    if (category !== undefined) {
      if (typeof category !== "string" || !category.trim()) {
        return res.status(400).json({ message: "Invalid category" });
      }
      updates.category = category.trim();
    }

    if (price !== undefined) {
      const numericPrice = Number(price);

      if (!Number.isFinite(numericPrice) || numericPrice < 0) {
        return res.status(400).json({ message: "Invalid pizza price" });
      }

      updates.price = numericPrice;
    }

    if (stockQuantity !== undefined) {
      if (!Number.isInteger(Number(stockQuantity)) || Number(stockQuantity) < 0) return res.status(400).json({ message: "Invalid stock quantity" });
      updates.stockQuantity = Number(stockQuantity);
      updates.lowStockAlertSent = false;
    }
    if (lowStockThreshold !== undefined) {
      if (!Number.isInteger(Number(lowStockThreshold)) || Number(lowStockThreshold) < 0) return res.status(400).json({ message: "Invalid low-stock threshold" });
      updates.lowStockThreshold = Number(lowStockThreshold);
      updates.lowStockAlertSent = false;
    }

    if (available !== undefined) {
      if (typeof available !== "boolean") {
        return res.status(400).json({ message: "Invalid availability value" });
      }
      updates.available = available;
    }

    const pizza = await Pizza.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!pizza) {
      return res.status(404).json({ message: "Pizza not found" });
    }

    await sendLowStockAlerts();
    res.json({
      message: "Pizza updated successfully",
      pizza
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to update pizza" });
  }
});

// Remove pizza from customer menu (preserve old orders)
router.delete("/pizzas/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid pizza ID" });
    }

    const pizza = await Pizza.findByIdAndUpdate(
      req.params.id,
      { available: false },
      { new: true }
    );

    if (!pizza) {
      return res.status(404).json({ message: "Pizza not found" });
    }

    res.json({
      message: "Pizza removed from customer menu",
      pizza
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to remove pizza" });
  }
});

// ===============================
// ORDER MANAGEMENT
// ===============================

router.get("/orders", async (req, res) => {
  try {
    const orders = await Order.find()
      .populate("user", "name email")
      .sort({ createdAt: -1 });

    res.json(orders);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch orders" });
  }
});

// Update order delivery status
router.patch("/orders/:id/status", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid order ID" });
    }

    const allowedStatuses = [
      "Order Received",
      "In Kitchen",
      "Sent to Delivery",
      "Delivered",
      "Cancelled"
    ];

    const { orderStatus } = req.body;

    if (!allowedStatuses.includes(orderStatus)) {
      return res.status(400).json({ message: "Invalid order status" });
    }

    const order = await Order.findByIdAndUpdate(
      req.params.id,
      { orderStatus },
      { new: true, runValidators: true }
    );

    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    const io = req.app.get("io");
    if (io) {
      io.to(`order-${order._id}`).emit("order-updated", order);
    }

    res.json({
      message: "Order status updated",
      order
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to update order status" });
  }
});

// ===============================
// INVENTORY MANAGEMENT
// ===============================

router.get("/inventory", async (req, res) => {
  try {
    const inventory = await Inventory.find().sort({ category: 1, name: 1 });
    res.json(inventory);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch inventory" });
  }
});

// Add or update ingredient stock
router.post("/inventory", async (req, res) => {
  try {
    const { name, category, quantity, unit, lowStockThreshold, image } = req.body;

    if (!name || !category || quantity === undefined) {
      return res.status(400).json({
        message: "Name, category and quantity are required"
      });
    }

    const item = await Inventory.findOneAndUpdate(
      { name, category },
      {
        $set: {
          quantity,
          unit,
          lowStockThreshold,
          ...(image !== undefined ? { image } : {}),
          lowStockAlertSent: false
        }
      },
      { new: true, upsert: true, runValidators: true }
    );

    await sendLowStockAlerts();
    res.json({
      message: "Inventory updated successfully",
      item
    });
  } catch (error) {
    res.status(500).json({ message: "Inventory update failed" });
  }
});


// ===============================
// WEBSITE SETTINGS
// ===============================
router.get("/settings", async (req, res) => {
  try {
    let settings = await WebsiteSettings.findOne({ key: "main" });
    if (!settings) settings = await WebsiteSettings.create({ key: "main" });
    res.json(settings);
  } catch (error) {
    res.status(500).json({ message: "Unable to load website settings" });
  }
});

router.put("/settings", async (req, res) => {
  try {
    const allowed = [
      "siteName", "tagline", "logoUrl", "faviconUrl", "primaryColor",
      "secondaryColor", "heroTitle", "heroSubtitle", "heroImage",
      "menuTitle", "menuSubtitle", "customTitle", "customSubtitle",
      "loginTitle", "loginSubtitle", "registerTitle", "registerSubtitle",
      "contactEmail", "contactPhone", "address", "aboutText",
      "socialLinks", "audioSounds", "audioVolume", "maintenanceMode"
    ];
    const updates = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }
    let settings = await WebsiteSettings.findOneAndUpdate(
      { key: "main" }, { $set: updates },
      { new: true, upsert: true, runValidators: true }
    );
    res.json({ message: "Website settings saved", settings });
  } catch (error) {
    res.status(400).json({ message: error.message || "Unable to save settings" });
  }
});

// ===============================
// CUSTOMER MANAGEMENT
// ===============================
router.get("/customers", async (req, res) => {
  try {
    const customers = await User.find({ role: "user" })
      .select("name email isVerified isBlocked createdAt")
      .sort({ createdAt: -1 });
    res.json(customers);
  } catch (error) {
    res.status(500).json({ message: "Unable to load customers" });
  }
});

router.patch("/customers/:id/status", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid customer ID" });
    }
    const { isBlocked } = req.body;
    if (typeof isBlocked !== "boolean") {
      return res.status(400).json({ message: "isBlocked must be true or false" });
    }
    const customer = await User.findOneAndUpdate(
      { _id: req.params.id, role: "user" },
      { isBlocked }, { new: true }
    ).select("name email isVerified isBlocked");
    if (!customer) return res.status(404).json({ message: "Customer not found" });
    res.json({ message: isBlocked ? "Customer blocked" : "Customer unblocked", customer });
  } catch (error) {
    res.status(500).json({ message: "Unable to update customer" });
  }
});

router.get("/customers/:id/orders", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid customer ID" });
    }
    const orders = await Order.find({ user: req.params.id }).sort({ createdAt: -1 });
    res.json(orders);
  } catch (error) {
    res.status(500).json({ message: "Unable to load customer orders" });
  }
});

// ===============================
// COUPON MANAGEMENT
// ===============================
router.get("/coupons", async (req, res) => {
  try {
    res.json(await Coupon.find().sort({ createdAt: -1 }));
  } catch (error) {
    res.status(500).json({ message: "Unable to load coupons" });
  }
});

router.post("/coupons", async (req, res) => {
  try {
    const { code, description, discountType, discountValue, minimumOrder, maxDiscount, usageLimit, expiresAt, active } = req.body;
    const normalized = String(code || "").trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,24}$/.test(normalized)) {
      return res.status(400).json({ message: "Coupon code must be 3-24 letters, numbers, _ or -" });
    }
    const value = Number(discountValue);
    if (!Number.isFinite(value) || value <= 0 || (discountType === "percentage" && value > 100)) {
      return res.status(400).json({ message: "Enter a valid discount value" });
    }
    const coupon = await Coupon.create({
      code: normalized, description: description || "", discountType: discountType || "percentage",
      discountValue: value, minimumOrder: Number(minimumOrder || 0),
      maxDiscount: Number(maxDiscount || 0), usageLimit: Number(usageLimit || 0),
      expiresAt: expiresAt || null, active: active !== false
    });
    res.status(201).json({ message: "Coupon created", coupon });
  } catch (error) {
    res.status(400).json({ message: error.code === 11000 ? "Coupon code already exists" : (error.message || "Unable to create coupon") });
  }
});

router.put("/coupons/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid coupon ID" });
    const updates = { ...req.body };
    delete updates.usedCount;
    if (updates.code) updates.code = String(updates.code).trim().toUpperCase();
    const coupon = await Coupon.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true, runValidators: true });
    if (!coupon) return res.status(404).json({ message: "Coupon not found" });
    res.json({ message: "Coupon updated", coupon });
  } catch (error) {
    res.status(400).json({ message: error.code === 11000 ? "Coupon code already exists" : (error.message || "Unable to update coupon") });
  }
});

router.delete("/coupons/:id", async (req, res) => {
  try {
    const coupon = await Coupon.findByIdAndDelete(req.params.id);
    if (!coupon) return res.status(404).json({ message: "Coupon not found" });
    res.json({ message: "Coupon deleted" });
  } catch (error) {
    res.status(500).json({ message: "Unable to delete coupon" });
  }
});

// ===============================
// ANALYTICS
// ===============================
router.get("/analytics", async (req, res) => {
  try {
    const paid = await Order.find({ paymentStatus: "paid" }).select("totalAmount createdAt items");
    const allOrders = await Order.countDocuments();
    const customers = await User.countDocuments({ role: "user" });
    const pendingOrders = await Order.countDocuments({ paymentStatus: "paid", orderStatus: { $nin: ["Delivered", "Cancelled"] } });
    const totalRevenue = paid.reduce((sum, order) => sum + order.totalAmount, 0);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const todayRevenue = paid.filter(o => new Date(o.createdAt) >= today).reduce((sum, o) => sum + o.totalAmount, 0);
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const monthRevenue = paid.filter(o => new Date(o.createdAt) >= monthStart).reduce((sum, o) => sum + o.totalAmount, 0);
    const popular = {};
    for (const order of paid) for (const item of order.items) popular[item.name] = (popular[item.name] || 0) + item.quantity;
    const topItems = Object.entries(popular).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, quantity]) => ({ name, quantity }));
    res.json({ allOrders, paidOrders: paid.length, customers, pendingOrders, totalRevenue, todayRevenue, monthRevenue, topItems });
  } catch (error) {
    res.status(500).json({ message: "Unable to load analytics" });
  }
});

// ===============================
// PAYMENT REFUNDS (RAZORPAY)
// ===============================
router.post("/payments/:orderId/refund", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.orderId)) return res.status(400).json({ message: "Invalid order ID" });
    if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
      return res.status(503).json({ message: "Razorpay is not configured" });
    }
    const order = await Order.findById(req.params.orderId);
    if (!order) return res.status(404).json({ message: "Order not found" });
    if (order.paymentStatus !== "paid" || !order.paymentId) {
      return res.status(400).json({ message: "Only paid orders can be refunded" });
    }
    const razorpay = new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET });
    const refund = await razorpay.payments.refund(order.paymentId, {
      amount: Math.round(order.totalAmount * 100),
      notes: { orderId: order._id.toString(), reason: String(req.body.reason || "Admin requested refund").slice(0, 200) }
    });
    order.paymentStatus = "refunded";
    order.orderStatus = "Cancelled";
    await order.save();
    res.json({ message: "Refund request submitted to Razorpay", refund, order });
  } catch (error) {
    console.error("Refund error:", error);
    res.status(500).json({ message: error.error?.description || error.message || "Refund failed" });
  }
});

// ===============================
// ADMIN ACCOUNT MANAGEMENT
// ===============================
router.get("/admins", async (req, res) => {
  try {
    const admins = await User.find({ role: "admin" }).select("name email isVerified createdAt");
    res.json(admins);
  } catch (error) {
    res.status(500).json({ message: "Unable to load administrators" });
  }
});

router.patch("/admins/:id/role", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid user ID" });
    if (String(req.user._id) === req.params.id) return res.status(400).json({ message: "You cannot change your own administrator role" });
    const { role } = req.body;
    if (!["admin", "user"].includes(role)) return res.status(400).json({ message: "Invalid role" });
    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ message: "Account not found" });
    target.role = role;
    await target.save();
    res.json({ message: "Account role updated" });
  } catch (error) {
    res.status(500).json({ message: "Unable to update account role" });
  }
});

router.delete("/inventory/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid inventory ID" });
    const item = await Inventory.findByIdAndDelete(req.params.id);
    if (!item) return res.status(404).json({ message: "Inventory item not found" });
    res.json({ message: "Inventory item deleted" });
  } catch (error) {
    res.status(500).json({ message: "Unable to delete inventory item" });
  }
});

module.exports = router;
