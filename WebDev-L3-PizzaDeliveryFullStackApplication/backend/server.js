
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const http = require("http");
const { Server } = require("socket.io");

const connectDB = require("./config/db");
const cron = require("node-cron");
const Inventory = require("./models/Inventory");
const sendEmail = require("./utils/sendEmail");

const app = express();
const server = http.createServer(app);

const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
  .split(",");

app.use(helmet());

app.use(cors({
  origin: allowedOrigins,
  credentials: true
}));

app.use(express.json());

const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    credentials: true
  }
});

app.set("io", io);

io.on("connection", (socket) => {
  console.log("Client connected:", socket.id);

  socket.on("join-order", (orderId) => {
    socket.join(`order-${orderId}`);
  });

  socket.on("disconnect", () => {
    console.log("Client disconnected:", socket.id);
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
