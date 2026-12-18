const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const rateLimit = require("express-rate-limit");
const { validateEnv } = require("./config/env");
const authRoutes = require("./routes/auth.routes");
const healthRoutes = require("./routes/health.routes");
const billerRoutes = require("./routes/biller.routes");
const billRoutes = require("./routes/bill.routes");
const paymentRoutes = require("./routes/payment.routes");
const transactionRoutes = require("./routes/transaction.routes");
const { notFound, errorHandler } = require("./middleware/errorMiddleware");
const { requireDemoAuth } = require("./middleware/authMiddleware");

const env = validateEnv();
const app = express();

app.set("trust proxy", 1);
app.use(
  helmet({
    hsts: env.NODE_ENV === "production",
    crossOriginResourcePolicy: { policy: "cross-origin" },
  }),
);
app.use(
  cors({
    origin: env.CLIENT_URL,
    credentials: true,
  }),
);
app.use(express.json({ limit: "10kb" }));
app.use(cookieParser());

app.use(
  "/api",
  rateLimit({
    windowMs: 60 * 1000,
    limit: 120,
    standardHeaders: "draft-7",
    legacyHeaders: false,
  }),
);

app.use("/api/auth", authRoutes);
app.use("/api/health", healthRoutes);
app.use("/api", requireDemoAuth);
app.use("/api/billers", billerRoutes);
app.use("/api/bills", billRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/transactions", transactionRoutes);
app.use(notFound);
app.use(errorHandler);

module.exports = { app, env };
