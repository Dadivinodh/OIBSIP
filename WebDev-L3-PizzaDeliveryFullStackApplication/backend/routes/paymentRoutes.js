
const express = require("express");
const router = express.Router();
const Razorpay = require("razorpay");
const crypto = require("crypto");

const { protect } = require("../middleware/auth");
const Order = require("../models/Order");
const Inventory = require("../models/Inventory");
const Pizza = require("../models/Pizza");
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
router.post("/create-order", protect, async (req, res) => {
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
      user: req.user._id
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

    // Check regular pizza stock before opening checkout.
    const requiredPizzas = new Map();
    for (const item of order.items) {
      if (!item.pizza) continue;
      requiredPizzas.set(String(item.pizza), (requiredPizzas.get(String(item.pizza)) || 0) + item.quantity);
    }
    for (const [pizzaId, needed] of requiredPizzas) {
      const menuPizza = await Pizza.findById(pizzaId);
      if (!menuPizza || !menuPizza.available || menuPizza.stockQuantity < needed) {
        return res.status(409).json({ message: `Insufficient stock for ${menuPizza?.name || "a selected pizza"}. Please update your cart.` });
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
      if (!stock || stock.quantity < needed) {
        return res.status(409).json({
          message: `Insufficient or unconfigured stock for ${name}. Please contact the store or adjust your custom pizza.`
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
router.post("/verify", protect, async (req, res) => {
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
      user: req.user._id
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

        const regularTotals = new Map();
        for (const item of freshOrder.items) {
          if (item.pizza) regularTotals.set(String(item.pizza), (regularTotals.get(String(item.pizza)) || 0) + item.quantity);
        }
        for (const [pizzaId, quantity] of regularTotals) {
          const result = await Pizza.updateOne(
            { _id: pizzaId, available: true, stockQuantity: { $gte: quantity } },
            { $inc: { stockQuantity: -quantity } },
            { session }
          );
          if (result.modifiedCount !== 1) throw new Error("Insufficient stock for a regular menu pizza");
        }

        for (const item of freshOrder.items) {
          if (!item.customization || !item.customization.base) continue;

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

            if (!configured) throw new Error(`Stock is not configured for ${ingredient.name}`);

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

        freshOrder.paymentStatus = "paid";
        freshOrder.paymentId = razorpay_payment_id;
        freshOrder.orderStatus = "Order Received";
        await freshOrder.save({ session });
      });
    } catch (stockError) {
      const stockProblem = /Insufficient stock|Stock is not configured/i.test(stockError.message || "");
      if (stockProblem) {
        try {
          await razorpay.payments.refund(razorpay_payment_id);
          await Order.findByIdAndUpdate(order._id, { paymentStatus: "refunded", orderStatus: "Cancelled" });
          return res.status(409).json({ message: "Stock changed during checkout. Your payment has been sent for refund; please place a new order." });
        } catch (refundError) {
          console.error("Automatic refund failed:", refundError.message);
          return res.status(502).json({ message: "Stock was unavailable after payment capture. Please contact the store with your payment ID for a refund." });
        }
      }
      throw stockError;
    } finally {
      await session.endSession();
    }

    const updatedOrder = await Order.findById(order._id);
    await sendLowStockAlerts();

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
