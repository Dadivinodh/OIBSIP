
const express = require("express");
const router = express.Router();
const Razorpay = require("razorpay");
const crypto = require("crypto");

const { protect } = require("../middleware/auth");
const Order = require("../models/Order");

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

    order.paymentStatus = "paid";
    order.paymentId = razorpay_payment_id;
    order.orderStatus = "Order Received";

    await order.save();

    const io = req.app.get("io");

    if (io) {
      io.emit("order-updated", order);
    }

    res.json({
      success: true,
      message: "Payment successful!",
      order
    });

  } catch (error) {
    console.error("Payment verification error:", error);

    res.status(500).json({
      message: "Payment verification failed."
    });
  }
});

module.exports = router;
