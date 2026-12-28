
const express = require("express");
const mongoose = require("mongoose");

const Order = require("../models/Order");
const Pizza = require("../models/Pizza");
const { protect } = require("../middleware/auth");

const router = express.Router();

// PLACE A NEW ORDER
router.post("/", protect, async (req, res) => {
  try {
    const { items, deliveryAddress } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        message: "Please select at least one pizza."
      });
    }

    if (!deliveryAddress || !deliveryAddress.trim()) {
      return res.status(400).json({
        message: "Delivery address is required."
      });
    }

    if (items.length > 20) {
      return res.status(400).json({
        message: "Too many different items in one order."
      });
    }

    let totalAmount = 0;
    const orderItems = [];

    for (const item of items) {
      if (!mongoose.isValidObjectId(item.pizzaId)) {
        return res.status(400).json({
          message: "Invalid pizza selection."
        });
      }

      const quantity = Number(item.quantity);

      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
        return res.status(400).json({
          message: "Each pizza quantity must be between 1 and 20."
        });
      }

      const pizza = await Pizza.findOne({
        _id: item.pizzaId,
        available: true
      });

      if (!pizza) {
        return res.status(404).json({
          message: "One of the selected pizzas is unavailable."
        });
      }

      const itemTotal = pizza.price * quantity;
      totalAmount += itemTotal;

      orderItems.push({
        pizza: pizza._id,
        name: pizza.name,
        quantity,
        price: pizza.price,
        customization: {
          base: item.customization?.base || "",
          sauce: item.customization?.sauce || "",
          cheese: item.customization?.cheese || "",
          vegetables: Array.isArray(item.customization?.vegetables)
            ? item.customization.vegetables
            : []
        }
      });
    }

    const order = await Order.create({
      user: req.user._id,
      items: orderItems,
      totalAmount,
      deliveryAddress: deliveryAddress.trim(),
      paymentStatus: "pending",
      orderStatus: "Order Received"
    });

    const io = req.app.get("io");

    if (io) {
      io.emit("new-order", {
        orderId: order._id,
        status: order.orderStatus
      });
    }

    res.status(201).json({
      success: true,
      message: "Order created. Complete payment to confirm it.",
      order
    });
  } catch (error) {
    console.error("Order creation error:", error);

    res.status(500).json({
      message: "Unable to create your order."
    });
  }
});

// GET ALL ORDERS BELONGING TO THE LOGGED-IN CUSTOMER
router.get("/my-orders", protect, async (req, res) => {
  try {
    const orders = await Order.find({
      user: req.user._id
    })
      .populate("items.pizza", "name image price")
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      count: orders.length,
      orders
    });
  } catch (error) {
    res.status(500).json({
      message: "Unable to fetch your orders."
    });
  }
});

// GET ONE CUSTOMER ORDER
router.get("/:id", protect, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid order ID."
      });
    }

    const order = await Order.findOne({
      _id: req.params.id,
      user: req.user._id
    }).populate("items.pizza", "name image price");

    if (!order) {
      return res.status(404).json({
        message: "Order not found."
      });
    }

    res.json({
      success: true,
      order
    });
  } catch (error) {
    res.status(500).json({
      message: "Unable to fetch this order."
    });
  }
});

module.exports = router;
