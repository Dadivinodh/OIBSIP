
const express = require("express");
const router = express.Router();

const { protect, adminOnly } = require("../middleware/auth");
const Inventory = require("../models/Inventory");
const Order = require("../models/Order");

// Admin dashboard: view all orders
router.get("/orders", protect, adminOnly, async (req, res) => {
  try {
    const orders = await Order.find()
      .populate("user", "name email")
      .sort({ createdAt: -1 });

    res.json(orders);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch orders" });
  }
});

// View all inventory
router.get("/inventory", protect, adminOnly, async (req, res) => {
  try {
    const inventory = await Inventory.find().sort({ category: 1, name: 1 });
    res.json(inventory);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch inventory" });
  }
});

// Add or update ingredient stock
router.post("/inventory", protect, adminOnly, async (req, res) => {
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

// Update order delivery status
router.patch("/orders/:id/status", protect, adminOnly, async (req, res) => {
  try {
    const { orderStatus } = req.body;

    const allowedStatuses = [
      "Order Received",
      "In Kitchen",
      "Sent to Delivery"
    ];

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

module.exports = router;
