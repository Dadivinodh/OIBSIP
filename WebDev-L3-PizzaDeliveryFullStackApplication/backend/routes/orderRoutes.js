
const express = require("express");
const mongoose = require("mongoose");

const Order = require("../models/Order");
const Pizza = require("../models/Pizza");
const Inventory = require("../models/Inventory");
const Coupon = require("../models/Coupon");
const { protect, optionalAuth } = require("../middleware/auth");

const router = express.Router();

// CUSTOM PIZZA PRICE LIST
const BASE_PRICES = {
  "Classic Hand Tossed": 100,
  "Thin Crust": 120,
  "Cheese Burst": 150,
  "Whole Wheat": 130,
  "Pan Pizza": 140
};

const SAUCE_PRICES = {
  "Classic Tomato": 20,
  "Spicy Red": 25,
  "BBQ Sauce": 30,
  "Pesto Sauce": 40,
  "Creamy Garlic": 35
};

const CHEESE_PRICES = {
  "Mozzarella": 40,
  "Cheddar": 50,
  "Parmesan": 60,
  "Vegan Cheese": 65
};

const VEGETABLE_PRICES = {
  "Onion": 15,
  "Tomato": 15,
  "Capsicum": 20,
  "Mushroom": 25,
  "Olives": 25,
  "Sweet Corn": 20,
  "Jalapeno": 20,
  "Pineapple": 25
};

// PLACE A NEW ORDER
router.post("/", optionalAuth, async (req, res) => {
  try {
    const { items, deliveryAddress } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        message: "Please select at least one pizza."
      });
    }

    const safeDeliveryAddress = typeof deliveryAddress === "string"
      ? deliveryAddress.trim()
      : "";

    if (safeDeliveryAddress.length > 500) {
      return res.status(400).json({
        message: "Delivery address is too long."
      });
    }

    if (items.length > 20) {
      return res.status(400).json({
        message: "Too many different items in one order."
      });
    }

    let totalAmount = 0;
    const orderItems = [];
    const regularRequirements = new Map();
    const ingredientRequirements = new Map();

    for (const item of items) {
      const quantity = Number(item.quantity);

      if (!Number.isInteger(quantity) ||
          quantity < 1 ||
          quantity > 20) {
        return res.status(400).json({
          message: "Each pizza quantity must be between 1 and 20."
        });
      }

      let price = 0;
      let pizzaId = null;
      let name = "";
      let customization = {
        base: "",
        sauce: "",
        cheese: "",
        vegetables: []
      };

      // CUSTOM PIZZA
      if (item.isCustom === true) {
        const selected = item.customization || {};

        if (!Object.prototype.hasOwnProperty.call(
          BASE_PRICES, selected.base
        )) {
          return res.status(400).json({
            message: "Invalid pizza base."
          });
        }

        if (!Object.prototype.hasOwnProperty.call(
          SAUCE_PRICES, selected.sauce
        )) {
          return res.status(400).json({
            message: "Invalid pizza sauce."
          });
        }

        if (!Object.prototype.hasOwnProperty.call(
          CHEESE_PRICES, selected.cheese
        )) {
          return res.status(400).json({
            message: "Invalid cheese selection."
          });
        }

        if (!Array.isArray(selected.vegetables) ||
            selected.vegetables.length > 8) {
          return res.status(400).json({
            message: "Invalid vegetable selection."
          });
        }

        const uniqueVegetables = [...new Set(selected.vegetables)];

        for (const vegetable of uniqueVegetables) {
          if (!Object.prototype.hasOwnProperty.call(
            VEGETABLE_PRICES, vegetable
          )) {
            return res.status(400).json({
              message: "Invalid vegetable selection."
            });
          }
        }

        price =
          BASE_PRICES[selected.base] +
          SAUCE_PRICES[selected.sauce] +
          CHEESE_PRICES[selected.cheese] +
          uniqueVegetables.reduce(
            (sum, vegetable) => sum + VEGETABLE_PRICES[vegetable],
            0
          );

        const selectedIngredients = [
          { name: selected.base, category: "base" },
          { name: selected.sauce, category: "sauce" },
          { name: selected.cheese, category: "cheese" },
          ...uniqueVegetables.map(name => ({ name, category: "vegetable" }))
        ];
        for (const ingredient of selectedIngredients) {
          const key = `${ingredient.category}:${ingredient.name}`;
          ingredientRequirements.set(key, (ingredientRequirements.get(key) || 0) + quantity);
        }

        name = "Custom Pizza";

        customization = {
          base: selected.base,
          sauce: selected.sauce,
          cheese: selected.cheese,
          vegetables: uniqueVegetables
        };
      } else {
        // NORMAL MENU PIZZA
        if (!mongoose.isValidObjectId(item.pizzaId)) {
          return res.status(400).json({
            message: "Invalid pizza selection."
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

        const alreadyRequested = regularRequirements.get(String(pizza._id)) || 0;
        if (pizza.stockQuantity < alreadyRequested + quantity) {
          return res.status(409).json({ message: `Only ${pizza.stockQuantity} ${pizza.name} pizza(s) are currently available.` });
        }
        regularRequirements.set(String(pizza._id), alreadyRequested + quantity);
        pizzaId = pizza._id;
        name = pizza.name;
        price = pizza.price;
      }

      totalAmount += price * quantity;

      orderItems.push({
        pizza: pizzaId,
        name,
        quantity,
        price,
        customization
      });
    }

    for (const [key, needed] of ingredientRequirements) {
      const [category, ...parts] = key.split(":");
      const name = parts.join(":");
      const stock = await Inventory.findOne({ name, category });
      if (!stock || stock.quantity < needed) {
        return res.status(409).json({ message: `Insufficient configured stock for ${name}. Please contact the store.` });
      }
    }

    // Coupon is checked and priced here; client amounts are never used.
    const couponCode = String(req.body.couponCode || "").trim().toUpperCase();
    const subtotal = totalAmount;
    let discount = 0;
    let coupon = null;

    if (couponCode) {
      coupon = await Coupon.findOne({ code: couponCode });
      let problem = "";
      if (!coupon || !coupon.active) problem = "Invalid coupon code.";
      // Expiry is a date, valid through the end of that day (UTC).
      else if (coupon.expiresAt && coupon.expiresAt.getTime() + 86400000 <= Date.now()) problem = "This coupon has expired.";
      else if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) problem = "This coupon has reached its usage limit.";
      else if (subtotal < coupon.minimumOrder) problem = `Add ₹${coupon.minimumOrder - subtotal} more to use this coupon.`;
      if (problem) return res.status(400).json({ message: problem });

      discount = coupon.discountType === "percentage"
        ? Math.round(subtotal * coupon.discountValue) / 100
        : coupon.discountValue;
      if (coupon.maxDiscount) discount = Math.min(discount, coupon.maxDiscount);
      totalAmount = Math.round((subtotal - discount) * 100) / 100;
      if (totalAmount < 1) return res.status(400).json({ message: "This coupon cannot reduce the order below ₹1." });
    }

    if (req.body.quoteOnly === true) {
      if (!coupon) return res.status(400).json({ message: "Enter a coupon code." });
      const surprise = coupon.discountType === "percentage" && coupon.discountValue === 25 &&
        discount === Math.round(subtotal * 25) / 100;
      return res.json({ code: couponCode, subtotal, discount, totalAmount, surprise });
    }

    if (!req.user && !safeDeliveryAddress) {
      return res.status(400).json({ message: "Please add a delivery address." });
    }

    const order = await Order.create({
      subtotal,
      discount,
      couponCode,
      user: req.user?._id || null,
      items: orderItems,
      totalAmount,
      deliveryAddress: safeDeliveryAddress,
      paymentStatus: "pending",
      orderStatus: "Order Received"
    });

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

// GET CUSTOMER ORDERS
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
    console.error("Fetch orders error:", error);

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
    console.error("Fetch order error:", error);

    res.status(500).json({
      message: "Unable to fetch this order."
    });
  }
});

module.exports = router;
