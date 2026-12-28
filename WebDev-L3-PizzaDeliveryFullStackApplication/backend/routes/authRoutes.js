
const express = require("express");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const User = require("../models/User");
const sendEmail = require("../utils/sendEmail");

const router = express.Router();

// Generate JWT token
const createToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: "7d"
  });
};

// =====================================
// CUSTOMER REGISTRATION
// =====================================

router.post("/register", async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (
      !name ||
      !email ||
      !password ||
      typeof password !== "string" ||
      password.length < 8
    ) {
      return res.status(400).json({
        message: "Enter your name, valid email and password (minimum 8 characters)"
      });
    }

    const normalizedEmail = email.toLowerCase().trim();

    const existingUser = await User.findOne({
      email: normalizedEmail
    });

    if (existingUser) {
      return res.status(409).json({
        message: "Email already registered"
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const verificationToken = crypto.randomBytes(32).toString("hex");

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: "user",
      isVerified: false,
      verificationToken
    });

    const verificationLink =
      `${process.env.CLIENT_URL}/verify-email?token=${verificationToken}`;

    try {
      await sendEmail({
        email: user.email,
        subject: "Verify your Pizza Delivery account",
        message: `Verify your account: ${verificationLink}`,
        html: `<p>Welcome ${user.name}!</p>
               <p><a href="${verificationLink}">Verify your email</a></p>`
      });

      console.log(
        "Verification email sent successfully to:",
        user.email
      );

    } catch (emailError) {
      console.error("EMAIL SENDING ERROR:", emailError);

      await User.findByIdAndDelete(user._id);

      return res.status(500).json({
        message: "Verification email could not be sent. Please try again."
      });
    }

    res.status(201).json({
      message: "Registration successful. Check your email to verify your account."
    });

  } catch (error) {
    console.error("REGISTRATION ERROR:", error);

    res.status(500).json({
      message: "Registration failed"
    });
  }
});

// =====================================
// VERIFY CUSTOMER EMAIL
// =====================================

router.get("/verify-email", async (req, res) => {
  try {
    const { token } = req.query;

    if (!token) {
      return res.status(400).json({
        message: "Verification token missing"
      });
    }

    const user = await User.findOne({
      verificationToken: token
    }).select("+verificationToken");

    if (!user) {
      return res.status(400).json({
        message: "Invalid or expired verification link"
      });
    }

    user.isVerified = true;
    user.verificationToken = undefined;

    await user.save();

    res.json({
      message: "Email verified successfully. You can now log in."
    });

  } catch (error) {
    console.error("EMAIL VERIFICATION ERROR:", error);

    res.status(500).json({
      message: "Email verification failed"
    });
  }
});

// =====================================
// CUSTOMER LOGIN
// =====================================

router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        message: "Please enter email and password"
      });
    }

    const user = await User.findOne({
      email: email.toLowerCase().trim()
    }).select("+password");

    if (!user || user.role !== "user") {
      return res.status(401).json({
        message: "Invalid email or password"
      });
    }

    const passwordMatch = await bcrypt.compare(
      password,
      user.password
    );

    if (!passwordMatch) {
      return res.status(401).json({
        message: "Invalid email or password"
      });
    }

    if (user.isBlocked) {
      return res.status(403).json({
        message: "Your account has been blocked. Please contact support."
      });
    }

    if (!user.isVerified) {
      return res.status(403).json({
        message: "Please verify your email first"
      });
    }

    res.json({
      message: "Login successful",
      token: createToken(user._id),
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });

  } catch (error) {
    console.error("LOGIN ERROR:", error);

    res.status(500).json({
      message: "Login failed"
    });
  }
});

// =====================================
// ADMIN LOGIN
// =====================================

router.post("/admin-login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        message: "Please enter email and password"
      });
    }

    const admin = await User.findOne({
      email: email.toLowerCase().trim(),
      role: "admin"
    }).select("+password");

    if (!admin) {
      return res.status(401).json({
        message: "Invalid admin email or password"
      });
    }

    const passwordMatch = await bcrypt.compare(
      password,
      admin.password
    );

    if (!passwordMatch) {
      return res.status(401).json({
        message: "Invalid admin email or password"
      });
    }

    if (!admin.isVerified) {
      return res.status(403).json({
        message: "Admin account is not verified"
      });
    }

    res.json({
      message: "Admin login successful",
      token: createToken(admin._id),
      user: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role
      }
    });

  } catch (error) {
    console.error("ADMIN LOGIN ERROR:", error);

    res.status(500).json({
      message: "Admin login failed"
    });
  }
});

// =====================================
// CUSTOMER FORGOT PASSWORD
// =====================================

router.post("/forgot-password", async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        message: "Please enter your email"
      });
    }

    const user = await User.findOne({
      email: email.toLowerCase().trim(),
      role: "user"
    });

    if (!user) {
      return res.json({
        message: "If the account exists, a reset link will be sent."
      });
    }

    const resetToken = crypto.randomBytes(32).toString("hex");

    user.resetPasswordToken = crypto
      .createHash("sha256")
      .update(resetToken)
      .digest("hex");

    user.resetPasswordExpires = Date.now() + 15 * 60 * 1000;

    await user.save();

    const resetLink =
      `${process.env.CLIENT_URL}/reset-password?token=${resetToken}`;

    await sendEmail({
      email: user.email,
      subject: "Reset your password",
      message: `Reset your password: ${resetLink}`,
      html: `<p><a href="${resetLink}">Reset password</a></p>
             <p>This link expires in 15 minutes.</p>`
    });

    console.log(
      "Password reset email sent successfully to:",
      user.email
    );

    res.json({
      message: "If the account exists, a reset link will be sent."
    });

  } catch (error) {
    console.error("FORGOT PASSWORD ERROR:", error);

    res.status(500).json({
      message: "Password reset request failed"
    });
  }
});

// =====================================
// CUSTOMER RESET PASSWORD
// =====================================

router.post("/reset-password/:token", async (req, res) => {
  try {
    const hashedToken = crypto
      .createHash("sha256")
      .update(req.params.token)
      .digest("hex");

    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpires: { $gt: Date.now() },
      role: "user"
    }).select(
      "+resetPasswordToken +resetPasswordExpires +password"
    );

    if (!user) {
      return res.status(400).json({
        message: "Invalid or expired reset link"
      });
    }

    if (
      !req.body.password ||
      typeof req.body.password !== "string" ||
      req.body.password.length < 8
    ) {
      return res.status(400).json({
        message: "Password must be at least 8 characters"
      });
    }

    user.password = await bcrypt.hash(req.body.password, 12);
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;

    await user.save();

    res.json({
      message: "Password reset successful. Please log in."
    });

  } catch (error) {
    console.error("RESET PASSWORD ERROR:", error);

    res.status(500).json({
      message: "Password reset failed"
    });
  }
});

module.exports = router;
