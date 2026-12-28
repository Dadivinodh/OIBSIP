
const express = require("express");
const mongoose = require("mongoose");

const router = express.Router();

const { protect, adminOnly } = require("../middleware/auth");
const Inventory = require("../models/Inventory");
const Order = require("../models/Order");
const Pizza = require("../models/Pizza");

// All routes below require admin authorization
router.use(protect, adminOnly);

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
    const { name, description, image, price, category, available } = req.body;

    if (!name || !description || !category || price === undefined) {
      return res.status(400).json({
        message: "Name, description, category and price are required"
      });
    }

    const numericPrice = Number(price);

    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      return res.status(400).json({ message: "Invalid pizza price" });
    }

    const pizza = await Pizza.create({
      name: name.trim(),
      description: description.trim(),
      image: image || "",
      price: numericPrice,
      category: category.trim(),
      available: available !== false
    });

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

    const { name, description, image, price, category, available } = req.body;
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
      io.emit("order-updated", order);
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
    const { name, category, quantity, unit, lowStockThreshold } = req.body;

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
          lowStockThreshold
        }
      },
      { new: true, upsert: true, runValidators: true }
    );

    res.json({
      message: "Inventory updated successfully",
      item
    });
  } catch (error) {
    res.status(500).json({ message: "Inventory update failed" });
  }
});

module.exports = router;
