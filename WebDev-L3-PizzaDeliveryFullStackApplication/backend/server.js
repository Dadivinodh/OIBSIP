
require("dotenv").config();

const express = require("express");
const path = require("path");
const cors = require("cors");
const helmet = require("helmet");
const http = require("http");
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const User = require("./models/User");
const Order = require("./models/Order");

const connectDB = require("./config/db");
const cron = require("node-cron");
const Inventory = require("./models/Inventory");
const sendEmail = require("./utils/sendEmail");

const app = express();
const server = http.createServer(app);
app.set("trust proxy", 1);

const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
  .split(",");

app.use(helmet());

app.use(cors({
  origin: allowedOrigins,
  credentials: true
}));

app.use(express.json());
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    credentials: true
  }
});

app.set("io", io);

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error("Authentication required"));
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id);
    if (!user || user.role !== "user" || user.isBlocked) {
      return next(new Error("Customer access denied"));
    }
    socket.userId = String(user._id);
    next();
  } catch {
    next(new Error("Invalid or expired session"));
  }
});

io.on("connection", (socket) => {
  socket.on("join-order", async (orderId) => {
    try {
      if (!/^[a-f\d]{24}$/i.test(String(orderId))) return;
      const ownsOrder = await Order.exists({ _id: orderId, user: socket.userId });
      if (ownsOrder) socket.join(`order-${orderId}`);
    } catch (error) {
      console.error("Order room join failed:", error.message);
    }
  });
});

app.get("/", (req, res) => {
  res.json({
    message: "Pizza Delivery API is running!",
    status: "success"
  });
});

app.get("/api/health", (req, res) => {
  res.json({ status: "OK" });
});

app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/pizzas", require("./routes/pizzaRoutes"));
app.use("/api/orders", require("./routes/orderRoutes"));
app.use("/api/admin", require("./routes/adminRoutes"));
app.use("/api/payments", require("./routes/paymentRoutes"));
app.use("/api/settings", require("./routes/settingsRoutes"));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({
    message: err.message || "Internal server error"
  });
});

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    await connectDB();

    // Daily low-stock summary. Configure ADMIN_ALERT_EMAIL in Render.
    cron.schedule("0 9 * * *", async () => {
      try {
        if (!process.env.ADMIN_ALERT_EMAIL) return;
        const lowItems = await Inventory.find({
          $expr: { $lte: ["$quantity", "$lowStockThreshold"] }
        });
        if (!lowItems.length) return;
        const lines = lowItems.map(item =>
          `${item.name} (${item.category}): ${item.quantity} ${item.unit}; threshold ${item.lowStockThreshold}`
        ).join("\\n");
        await sendEmail({
          email: process.env.ADMIN_ALERT_EMAIL,
          subject: "PizzaHub low-stock alert",
          message: `The following ingredients are low in stock:\\n${lines}`
        });
        console.log("Low-stock email sent.");
      } catch (error) {
        console.error("Low-stock alert failed:", error.message);
      }
    }, { timezone: "Asia/Kolkata" });

    server.listen(PORT, "0.0.0.0", () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
}

startServer();
