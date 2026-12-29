const mongoose = require("mongoose");

const inventorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },
    category: {
      type: String,
      required: true,
      enum: ["base", "sauce", "cheese", "vegetable"]
    },
    quantity: {
      type: Number,
      required: true,
      min: 0,
      default: 0
    },
    unit: {
      type: String,
      default: "pieces",
      trim: true
    },
    lowStockThreshold: {
      type: Number,
      default: 10,
      min: 0
    },
    // Used by lowStockAlerts.js to avoid repeatedly emailing for the same low-stock event.
    lowStockAlertSent: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true
  }
);

inventorySchema.index(
  { name: 1, category: 1 },
  { unique: true }
);

const Inventory = mongoose.models.Inventory || mongoose.model("Inventory", inventorySchema);

// Initial starter stock. Existing records are never overwritten.
// Quantities are starter values; update them in Admin to match your real stock.
const DEFAULT_INVENTORY = [
  { name: "Classic Hand Tossed", category: "base" },
  { name: "Thin Crust", category: "base" },
  { name: "Cheese Burst", category: "base" },
  { name: "Whole Wheat", category: "base" },
  { name: "Pan Pizza", category: "base" },

  { name: "Classic Tomato", category: "sauce" },
  { name: "Spicy Red", category: "sauce" },
  { name: "BBQ Sauce", category: "sauce" },
  { name: "Pesto Sauce", category: "sauce" },
  { name: "Creamy Garlic", category: "sauce" },

  { name: "Mozzarella", category: "cheese" },
  { name: "Cheddar", category: "cheese" },
  { name: "Parmesan", category: "cheese" },
  { name: "Vegan Cheese", category: "cheese" },

  { name: "Onion", category: "vegetable" },
  { name: "Tomato", category: "vegetable" },
  { name: "Capsicum", category: "vegetable" },
  { name: "Mushroom", category: "vegetable" },
  { name: "Olives", category: "vegetable" },
  { name: "Sweet Corn", category: "vegetable" },
  { name: "Jalapeno", category: "vegetable" },
  { name: "Pineapple", category: "vegetable" }
];

async function seedDefaultInventory() {
  try {
    for (const item of DEFAULT_INVENTORY) {
      await Inventory.updateOne(
        { name: item.name, category: item.category },
        {
          $setOnInsert: {
            quantity: 100,
            unit: "servings",
            lowStockThreshold: 10,
            lowStockAlertSent: false
          }
        },
        { upsert: true }
      );
    }
    console.log("Default custom-pizza inventory checked/initialized.");
  } catch (error) {
    console.error("Default inventory initialization failed:", error.message);
  }
}

// Inventory.js is loaded before connectDB() in server.js, so seed when MongoDB opens.
if (mongoose.connection.readyState === 1) {
  seedDefaultInventory();
} else {
  mongoose.connection.once("open", seedDefaultInventory);
}

module.exports = Inventory;
