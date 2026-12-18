const express = require("express");
const { sessionMiddleware } = require("../middleware/session");
const { strictSchema } = require("../middleware/validateRequest");
const { idempotencyKey } = require("../middleware/idempotency");
const { paymentLimiter } = require("../middleware/paymentsRateLimiter");
const { paymentSchema, createPayment } = require("../controllers/payment.controller");

const router = express.Router();

router.post(
  "/",
  sessionMiddleware,
  idempotencyKey,
  paymentLimiter,
  strictSchema(paymentSchema),
  createPayment
);

module.exports = router;
