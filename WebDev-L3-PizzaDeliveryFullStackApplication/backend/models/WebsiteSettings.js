const mongoose = require("mongoose");

const websiteSettingsSchema = new mongoose.Schema({
  key: { type: String, default: "main", unique: true },
  siteName: { type: String, default: "PizzaHub" },
  tagline: { type: String, default: "Fresh pizza, delivered with love." },
  logoUrl: { type: String, default: "" },
  faviconUrl: { type: String, default: "" },
  primaryColor: { type: String, default: "#e85d04" },
  secondaryColor: { type: String, default: "#242424" },
  heroTitle: { type: String, default: "Hot, fresh pizza delivered to your door." },
  heroSubtitle: { type: String, default: "Build your perfect pizza today." },
  menuTitle: { type: String, default: "Our Delicious Menu" },
  menuSubtitle: { type: String, default: "Fresh flavours, delivered to your door." },
  customTitle: { type: String, default: "Create Your Own Pizza" },
  customSubtitle: { type: String, default: "Choose your base, sauce, cheese and vegetables." },
  loginTitle: { type: String, default: "" },
  loginSubtitle: { type: String, default: "" },
  registerTitle: { type: String, default: "" },
  registerSubtitle: { type: String, default: "" },
  heroImage: { type: String, default: "" },
  contactEmail: { type: String, default: "" },
  contactPhone: { type: String, default: "" },
  address: { type: String, default: "" },
  aboutText: { type: String, default: "" },
  socialLinks: {
    instagram: { type: String, default: "" },
    facebook: { type: String, default: "" },
    youtube: { type: String, default: "" }
  },
  audioSounds: { type: mongoose.Schema.Types.Mixed, default: {} },
  layout: { type: mongoose.Schema.Types.Mixed, default: {} },
  texts: { type: mongoose.Schema.Types.Mixed, default: {} },
  audioVolume: { type: Number, default: 0.65, min: 0, max: 1 },
  maintenanceMode: { type: Boolean, default: false }
}, { timestamps: true });

module.exports = mongoose.model("WebsiteSettings", websiteSettingsSchema);
