const express = require("express");
const rateLimit = require("express-rate-limit");
const { strictSchema } = require("../middleware/validateRequest");
const {
  loginSchema,
  getAuthStatus,
  login,
} = require("../controllers/auth.controller");

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({
    success: false,
    error: { code: "RATE_LIMITED", message: "Too many sign-in attempts. Please wait and try again." },
  }),
});

router.get("/status", getAuthStatus);
router.post("/login", loginLimiter, strictSchema(loginSchema), login);

module.exports = router;
