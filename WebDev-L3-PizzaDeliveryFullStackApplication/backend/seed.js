require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("./config/db");
const Pizza = require("./models/Pizza");

const pizzas = [
  {
    name: "Margherita",
    description: "Classic cheese pizza with fresh tomato sauce.",
    price: 199,
    category: "Vegetarian",
    image: ""
  },
  {
    name: "Farmhouse",
    description: "Loaded with onion, capsicum and fresh vegetables.",
    price: 299,
    category: "Vegetarian",
    image: ""
  },
  {
    name: "Paneer Delight",
    description: "Delicious paneer with special spices.",
    price: 329,
    category: "Vegetarian",
    image: ""
  },
  {
    name: "Veggie Supreme",
    description: "A delicious mix of fresh vegetables and cheese.",
    price: 349,
    category: "Vegetarian",
    image: ""
  },
  {
    name: "Cheese Burst",
    description: "Extra cheese in every bite.",
    price: 279,
    category: "Vegetarian",
    image: ""
  }
];

async function seed() {
  try {
    await connectDB();

    for (const pizza of pizzas) {
      await Pizza.updateOne(
        { name: pizza.name },
        { $set: pizza },
        { upsert: true }
      );
    }

    console.log("Pizza menu added successfully!");
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seed();
