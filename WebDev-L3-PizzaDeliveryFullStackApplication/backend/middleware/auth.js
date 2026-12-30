
const jwt = require("jsonwebtoken");
const User = require("../models/User");

// Verify user authentication
const protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        message: "Authentication required"
      });
    }

    const token = authHeader.split(" ")[1];

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.id);

    if (!user) {
      return res.status(401).json({
        message: "User not found"
      });
    }

    if (user.role === "user" && user.isBlocked) {
      return res.status(403).json({
        message: "Your account has been blocked. Please contact support."
      });
    }

    req.user = user;
    next();
  } catch (error) {
    return res.status(401).json({
      message: "Invalid or expired token"
    });
  }
};

// Allow admin users only
const adminOnly = (req, res, next) => {
  if (req.user && req.user.role === "admin") {
    return next();
  }

  return res.status(403).json({
    message: "Admin access required"
  });
};

// Guests pass through; a real token is still fully checked.
const optionalAuth = (req, res, next) => {
  const header = req.headers.authorization;
  if (!header || header === "Bearer null") return next();
  return protect(req, res, next);
};

module.exports = { protect, adminOnly, optionalAuth };
