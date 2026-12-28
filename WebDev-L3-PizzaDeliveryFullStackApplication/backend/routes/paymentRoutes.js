
const express = require("express");
const router = express.Router();
const Razorpay = require("razorpay");
const crypto = require("crypto");

const { protect } = require("../middleware/auth");
const Order = require("../models/Order");

// Razorpay is optional until credentials are configured.
const razorpay =
  process.env.RAZORPAY_KEY_ID &&
  process.env.RAZORPAY_KEY_SECRET
    ? new Razorpay({
        key_id: process.env.RAZORPAY_KEY_ID,
        key_secret: process.env.RAZORPAY_KEY_SECRET
      })
    : null;

// Create Razorpay checkout order
router.post("/create-order", protect, async (req, res) => {
  try {
    if (!razorpay) {
      return res.status(503).json({
        message: "Payment service is not configured yet"
      });
    }

    const { orderId } = req.body;

    const order = await Order.findOne({
      _id: orderId,
      user: req.user._id
    });

    if (!order) {
      return res.status(404).json({
        message: "Order not found"
      });
    }

    if (order.paymentStatus === "paid") {
      return res.status(400).json({
        message: "Order is already paid"
      });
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
    console.error("Create payment error:", error.message);
    res.status(500).json({
      message: "Payment order creation failed"
    });
  }
});

// Verify Razorpay payment signature
router.post("/verify", protect, async (req, res) => {
  try {
    if (!process.env.RAZORPAY_KEY_SECRET) {
      return res.status(503).json({
        message: "Payment service is not configured yet"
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

    if (!order || order.razorpayOrderId !== razorpay_order_id) {
      return res.status(400).json({
        message: "Invalid order"
      });
    }

    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    const signaturesMatch =
      typeof razorpay_signature === "string" &&
      crypto.timingSafeEqual(
        Buffer.from(expectedSignature),
        Buffer.from(razorpay_signature)
      );

    if (!signaturesMatch) {
      return res.status(400).json({
        message: "Payment verification failed"
      });
    }

    order.paymentStatus = "paid";
    order.paymentId = razorpay_payment_id;
    order.orderStatus = "Order Received";

    await order.save();

    const io = req.app.get("io");

    if (io) {
      io.emit("order-updated", order);
    }

    res.json({
      message: "Payment successful",
      order
    });
  } catch (error) {
    console.error("Payment verification error:", error.message);
    res.status(500).json({
      message: "Payment verification failed"
    });
  }
});

module.exports = router;
