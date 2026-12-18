const rateLimit = require("express-rate-limit");

const paymentLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 3,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => req.sessionId || req.ip,
  handler: (req, res) => res.status(429).json({
    success: false,
    error: { code: "RATE_LIMITED", message: "Too many payment attempts. Please wait before trying again." },
  }),
});

module.exports = { paymentLimiter };
