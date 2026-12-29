
const mongoose = require("mongoose");

const pizzaSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },
    description: {
      type: String,
      default: ""
    },
    image: {
      type: String,
      default: ""
    },
    price: {
      type: Number,
      required: true,
      min: 0
    },
    category: {
      type: String,
      enum: ["Vegetarian", "Non-Vegetarian"],
      default: "Vegetarian"
    },
    available: {
      type: Boolean,
      default: true
    },
    // Separate finished-pizza stock, independent from custom ingredients.
    stockQuantity: { type: Number, min: 0, default: 100 },
    lowStockThreshold: { type: Number, min: 0, default: 10 }
  },
  { timestamps: true }
);

module.exports = mongoose.model("Pizza", pizzaSchema);
