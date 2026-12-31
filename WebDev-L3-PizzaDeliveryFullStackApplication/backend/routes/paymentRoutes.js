
const express = require("express");
const router = express.Router();
const Razorpay = require("razorpay");
const crypto = require("crypto");

const { optionalAuth } = require("../middleware/auth");
const Order = require("../models/Order");
const Inventory = require("../models/Inventory");
const Pizza = require("../models/Pizza");
const Coupon = require("../models/Coupon");
const sendLowStockAlerts = require("../utils/lowStockAlerts");

const razorpay =
  process.env.RAZORPAY_KEY_ID &&
  process.env.RAZORPAY_KEY_SECRET
    ? new Razorpay({
        key_id: process.env.RAZORPAY_KEY_ID,
        key_secret: process.env.RAZORPAY_KEY_SECRET
      })
    : null;

// CREATE RAZORPAY PAYMENT ORDER
router.post("/create-order", optionalAuth, async (req, res) => {
  try {
    if (!razorpay) {
      return res.status(503).json({
        message: "Payment service is not configured yet."
      });
    }

    const { orderId } = req.body;

    if (!orderId || !/^[0-9a-fA-F]{24}$/.test(orderId)) {
      return res.status(400).json({
        message: "Invalid order ID."
      });
    }

    const order = await Order.findOne({
      _id: orderId,
      user: req.user?._id || null
    });

    if (!order) {
      return res.status(404).json({
        message: "Order not found."
      });
    }

    if (order.paymentStatus !== "pending") {
      return res.status(400).json({
        message: "This order cannot be paid."
      });
    }

    // Check regular menu-pizza stock before opening checkout.
    const regularNeeds = new Map();
    for (const item of order.items) {
      if (item.customization && item.customization.base) continue;
      if (!item.pizza) continue;
      regularNeeds.set(String(item.pizza), (regularNeeds.get(String(item.pizza)) || 0) + item.quantity);
    }
    for (const [pizzaId, needed] of regularNeeds) {
      const menuPizza = await Pizza.findById(pizzaId);
      if (!menuPizza || menuPizza.available === false || (menuPizza.stockQuantity ?? 100) < needed) {
        return res.status(409).json({ message: `Insufficient configured stock for ${menuPizza?.name || "this pizza"}. Please contact the store.` });
      }
    }

    // Check configured custom-pizza stock before opening checkout.
    const requiredStock = new Map();
    for (const item of order.items) {
      if (!item.customization || !item.customization.base) continue;
      const selected = [
        { name: item.customization.base, category: "base" },
        { name: item.customization.sauce, category: "sauce" },
        { name: item.customization.cheese, category: "cheese" },
        ...(item.customization.vegetables || []).map(name => ({ name, category: "vegetable" }))
      ];
      for (const ingredient of selected) {
        const key = `${ingredient.category}:${ingredient.name}`;
        requiredStock.set(key, (requiredStock.get(key) || 0) + item.quantity);
      }
    }
    for (const [key, needed] of requiredStock) {
      const [category, ...nameParts] = key.split(":");
      const name = nameParts.join(":");
      const stock = await Inventory.findOne({ name, category });
      if (stock && stock.quantity < needed) {
        return res.status(409).json({
          message: `Insufficient stock for ${name}. Please contact the store or adjust your custom pizza.`
        });
      }
    }

    // Reuse an existing Razorpay order if available.
    if (order.razorpayOrderId) {
      const existing = await razorpay.orders.fetch(
        order.razorpayOrderId
      );

      if (existing.status === "created" ||
          existing.status === "attempted") {
        return res.json({
          id: existing.id,
          amount: existing.amount,
          currency: existing.currency,
          key: process.env.RAZORPAY_KEY_ID
        });
      }
    }

    const razorpayOrder = await razorpay.orders.create({
      amount: Math.round(order.totalAmount * 100),
      currency: "INR",
      receipt: order._id.toString()
    });

    order.razorpayOrderId = razorpayOrder.id;
    await order.save();

    res.json({
      id: razorpayOrder.id,
      amount: razorpayOrder.amount,
      currency: razorpayOrder.currency,
      key: process.env.RAZORPAY_KEY_ID
    });

  } catch (error) {
    console.error("Create payment error:", error);

    res.status(500).json({
      message: "Payment order creation failed."
    });
  }
});

// VERIFY PAYMENT
router.post("/verify", optionalAuth, async (req, res) => {
  try {
    if (!razorpay) {
      return res.status(503).json({
        message: "Payment service is not configured yet."
      });
    }

    const {
      orderId,
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature
    } = req.body;

    const order = await Order.findOne({
      _id: orderId,
      user: req.user?._id || null
    });

    if (!order ||
        order.razorpayOrderId !== razorpay_order_id) {
      return res.status(400).json({
        message: "Invalid order."
      });
    }

    if (order.paymentStatus === "paid") {
      return res.json({
        success: true,
        message: "Payment was already verified.",
        order
      });
    }

    if (!razorpay_payment_id ||
        !razorpay_signature ||
        typeof razorpay_signature !== "string") {
      return res.status(400).json({
        message: "Payment details are incomplete."
      });
    }

    const expectedSignature = crypto
      .createHmac(
        "sha256",
        process.env.RAZORPAY_KEY_SECRET
      )
      .update(
        `${razorpay_order_id}|${razorpay_payment_id}`
      )
      .digest("hex");

    const expectedBuffer = Buffer.from(
      expectedSignature,
      "hex"
    );

    const receivedBuffer = Buffer.from(
      razorpay_signature,
      "hex"
    );

    const signaturesMatch =
      /^[a-f0-9]{64}$/i.test(razorpay_signature) &&
      expectedBuffer.length === receivedBuffer.length &&
      crypto.timingSafeEqual(
        expectedBuffer,
        receivedBuffer
      );

    if (!signaturesMatch) {
      return res.status(400).json({
        message: "Payment verification failed."
      });
    }

    // Confirm the payment with Razorpay itself.
    const payment = await razorpay.payments.fetch(
      razorpay_payment_id
    );

    if (
      payment.order_id !== razorpay_order_id ||
      payment.status !== "captured" ||
      payment.amount !== Math.round(order.totalAmount * 100) ||
      payment.currency !== "INR"
    ) {
      return res.status(400).json({
        message: "Payment is not successfully captured."
      });
    }

    // Deduct configured custom-pizza ingredients in a MongoDB transaction.
    // Items not yet configured in Inventory are left untouched.
    const session = await Order.startSession();
    try {
      await session.withTransaction(async () => {
        const freshOrder = await Order.findById(order._id).session(session);
        if (!freshOrder) throw new Error("Order no longer exists");
        if (freshOrder.paymentStatus === "paid") return;

        for (const item of freshOrder.items) {
          // Deduct regular menu-pizza stock atomically after verified payment.
          if (!item.customization || !item.customization.base) {
            if (item.pizza) {
              const result = await Pizza.updateOne(
                { _id: item.pizza, available: true, stockQuantity: { $gte: item.quantity } },
                { $inc: { stockQuantity: -item.quantity } },
                { session }
              );
              // Legacy records receive the schema default (100) when loaded;
              // update a missing field explicitly on the first successful sale.
              if (result.modifiedCount !== 1) {
                const legacy = await Pizza.findOne({ _id: item.pizza, available: true, stockQuantity: { $exists: false } }).session(session);
                if (!legacy || 100 < item.quantity) throw new Error(`Insufficient stock for ${item.name}`);
                await Pizza.updateOne({ _id: item.pizza, stockQuantity: { $exists: false } }, { $set: { stockQuantity: 100 - item.quantity } }, { session });
              }
            }
            continue;
          }

          const ingredients = [
            { name: item.customization.base, category: "base" },
            { name: item.customization.sauce, category: "sauce" },
            { name: item.customization.cheese, category: "cheese" },
            ...(item.customization.vegetables || []).map(name => ({ name, category: "vegetable" }))
          ];

          for (const ingredient of ingredients) {
            const configured = await Inventory.findOne({
              name: ingredient.name,
              category: ingredient.category
            }).session(session);

            if (!configured) continue;

            const result = await Inventory.updateOne(
              {
                _id: configured._id,
                quantity: { $gte: item.quantity }
              },
              { $inc: { quantity: -item.quantity } },
              { session }
            );

            if (result.modifiedCount !== 1) {
              throw new Error(`Insufficient stock for ${ingredient.name}`);
            }
          }
        }

        // Count coupon use only once, when the payment succeeds.
        if (freshOrder.couponCode) {
          await Coupon.updateOne({ code: freshOrder.couponCode }, { $inc: { usedCount: 1 } }, { session });
        }

        if (!freshOrder.user) {
          freshOrder.guestContact = [payment.contact, payment.email].filter(Boolean).join(" · ");
        }
        freshOrder.paymentStatus = "paid";
        freshOrder.paymentId = razorpay_payment_id;
        freshOrder.orderStatus = "Order Received";
        await freshOrder.save({ session });
      });
    } finally {
      await session.endSession();
    }

    // Email the admin right away; not awaited, so the customer never waits.
    sendLowStockAlerts();

    const updatedOrder = await Order.findById(order._id);

    const io = req.app.get("io");

    if (io) {
      io.to(`order-${updatedOrder._id}`).emit("order-updated", updatedOrder);
    }

    res.json({
      success: true,
      message: "Payment successful!",
      order: updatedOrder
    });

  } catch (error) {
    console.error("Payment verification error:", error);

    res.status(500).json({
      message: "Payment verification failed."
    });
  }
});

module.exports = router;
