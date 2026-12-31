const Inventory = require("../models/Inventory");
const Pizza = require("../models/Pizza");
const sendEmail = require("./sendEmail");

async function sendLowStockAlerts() {
  try {
  const recipient = process.env.ADMIN_ALERT_EMAIL;
  if (!recipient) {
    console.warn("Low-stock email skipped: ADMIN_ALERT_EMAIL is not set.");
    return;
  }
  // Restocked items can alert again the next time they run low.
  await Inventory.updateMany({ lowStockAlertSent: true, $expr: { $gt: ["$quantity", "$lowStockThreshold"] } }, { $set: { lowStockAlertSent: false } });
  await Pizza.updateMany({ lowStockAlertSent: true, $expr: { $gt: ["$stockQuantity", "$lowStockThreshold"] } }, { $set: { lowStockAlertSent: false } });
  const alerts = [];

  const ingredients = await Inventory.find({
    lowStockAlertSent: { $ne: true },
    $expr: { $lte: ["$quantity", "$lowStockThreshold"] }
  });
  for (const item of ingredients) {
    const claimed = await Inventory.findOneAndUpdate(
      { _id: item._id, lowStockAlertSent: { $ne: true }, $expr: { $lte: ["$quantity", "$lowStockThreshold"] } },
      { $set: { lowStockAlertSent: true } }, { new: true }
    );
    if (claimed) alerts.push(`Ingredient: ${claimed.name} (${claimed.category}) — ${claimed.quantity} ${claimed.unit}; threshold ${claimed.lowStockThreshold}`);
  }

  const pizzas = await Pizza.find({
    lowStockAlertSent: { $ne: true },
    $expr: { $lte: ["$stockQuantity", "$lowStockThreshold"] }
  });
  for (const item of pizzas) {
    const claimed = await Pizza.findOneAndUpdate(
      { _id: item._id, lowStockAlertSent: { $ne: true }, $expr: { $lte: ["$stockQuantity", "$lowStockThreshold"] } },
      { $set: { lowStockAlertSent: true } }, { new: true }
    );
    if (claimed) alerts.push(`Menu pizza: ${claimed.name} — ${claimed.stockQuantity} remaining; threshold ${claimed.lowStockThreshold}`);
  }

  if (!alerts.length) return;
  try {
    await sendEmail({
      email: recipient,
      subject: "PizzaHub low-stock alert",
      message: `The following items have reached their low-stock threshold:\n\n${alerts.join("\n")}`,
      html: `<h2>PizzaHub low-stock alert</h2><ul>${alerts.map(line => `<li>${line.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</li>`).join("")}</ul>`
    });
  } catch (error) {
    console.error("Immediate low-stock email failed:", error.message);
    // Permit a later retry if the email provider is temporarily unavailable.
    await Inventory.updateMany({ _id: { $in: ingredients.map(x => x._id) } }, { $set: { lowStockAlertSent: false } });
    await Pizza.updateMany({ _id: { $in: pizzas.map(x => x._id) } }, { $set: { lowStockAlertSent: false } });
  }
  } catch (error) {
    console.error("Low-stock alert check failed:", error.message);
  }
}

module.exports = sendLowStockAlerts;
