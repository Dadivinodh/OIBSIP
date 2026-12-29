
const express = require("express");
const Pizza = require("../models/Pizza");
const { protect, adminOnly } = require("../middleware/auth");

const router = express.Router();

// GET ALL AVAILABLE PIZZAS
router.get("/", async (req, res) => {
  try {
    const pizzas = await Pizza.find({ available: true, $or: [{ stockQuantity: { $gt: 0 } }, { stockQuantity: { $exists: false } }] })
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      count: pizzas.length,
      pizzas
    });
  } catch (error) {
    res.status(500).json({
      message: "Unable to fetch pizzas."
    });
  }
});

// GET A SINGLE PIZZA
router.get("/:id", async (req, res) => {
  try {
    const pizza = await Pizza.findOne({
      _id: req.params.id,
      available: true
    });

    if (!pizza) {
      return res.status(404).json({
        message: "Pizza not found."
      });
    }

    res.json({ success: true, pizza });
  } catch (error) {
    res.status(400).json({
      message: "Invalid pizza ID."
    });
  }
});

// ADD A PIZZA - ADMIN ONLY
router.post("/", protect, adminOnly, async (req, res) => {
  try {
    const { name, description, image, price, category, ingredients } =
      req.body;

    if (!name || price === undefined || Number(price) < 0) {
      return res.status(400).json({
        message: "Valid pizza name and price are required."
      });
    }

    const pizza = await Pizza.create({
      name,
      description,
      image,
      price,
      category,
      ingredients
    });

    res.status(201).json({
      message: "Pizza added successfully.",
      pizza
    });
  } catch (error) {
    res.status(400).json({
      message: "Unable to add pizza."
    });
  }
});

// UPDATE A PIZZA - ADMIN ONLY
router.put("/:id", protect, adminOnly, async (req, res) => {
  try {
    const pizza = await Pizza.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );

    if (!pizza) {
      return res.status(404).json({
        message: "Pizza not found."
      });
    }

    res.json({
      message: "Pizza updated successfully.",
      pizza
    });
  } catch (error) {
    res.status(400).json({
      message: "Unable to update pizza."
    });
  }
});

// DELETE A PIZZA - ADMIN ONLY
router.delete("/:id", protect, adminOnly, async (req, res) => {
  try {
    const pizza = await Pizza.findByIdAndDelete(req.params.id);

    if (!pizza) {
      return res.status(404).json({
        message: "Pizza not found."
      });
    }

    res.json({
      message: "Pizza deleted successfully."
    });
  } catch (error) {
    res.status(400).json({
      message: "Unable to delete pizza."
    });
  }
});

module.exports = router;
