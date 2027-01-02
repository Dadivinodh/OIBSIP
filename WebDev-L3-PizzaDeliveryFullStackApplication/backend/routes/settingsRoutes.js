const express = require("express");
const WebsiteSettings = require("../models/WebsiteSettings");
const router = express.Router();

router.get("/", async (req, res) => {
  try {
    let settings = await WebsiteSettings.findOne({ key: "main" }).lean();
    if (!settings) settings = { siteName: "PizzaHub", tagline: "Fresh pizza, delivered with love.", primaryColor: "#e85d04", maintenanceMode: false };
    // Never expose internal database metadata.
    res.json({
      siteName: settings.siteName,
      tagline: settings.tagline,
      logoUrl: settings.logoUrl,
      faviconUrl: settings.faviconUrl,
      primaryColor: settings.primaryColor,
      secondaryColor: settings.secondaryColor,
      heroTitle: settings.heroTitle,
      heroSubtitle: settings.heroSubtitle,
      menuTitle: settings.menuTitle,
      menuSubtitle: settings.menuSubtitle,
      customTitle: settings.customTitle,
      customSubtitle: settings.customSubtitle,
      loginTitle: settings.loginTitle,
      loginSubtitle: settings.loginSubtitle,
      registerTitle: settings.registerTitle,
      registerSubtitle: settings.registerSubtitle,
      heroImage: settings.heroImage,
      contactEmail: settings.contactEmail,
      contactPhone: settings.contactPhone,
      address: settings.address,
      aboutText: settings.aboutText,
      socialLinks: settings.socialLinks,
      texts: settings.texts || {},
      layout: settings.layout || {},
      audioSounds: settings.audioSounds || {},
      audioVolume: settings.audioVolume ?? 0.65,
      maintenanceMode: settings.maintenanceMode
    });
  } catch (error) {
    res.status(500).json({ message: "Unable to load website settings" });
  }
});

module.exports = router;
