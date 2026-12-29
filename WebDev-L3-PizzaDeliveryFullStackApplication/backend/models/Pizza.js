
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
    stockQuantity: { type: Number, default: 100, min: 0 },
    lowStockThreshold: { type: Number, default: 5, min: 0 },
    lowStockAlertSent: { type: Boolean, default: false }
  },
  { timestamps: true }
);

module.exports = mongoose.model("Pizza", pizzaSchema);
