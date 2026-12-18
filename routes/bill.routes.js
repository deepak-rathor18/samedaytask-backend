const express = require("express");
const { z } = require("zod");
const { sessionMiddleware } = require("../middleware/session");
const { strictSchema } = require("../middleware/validateRequest");
const { fetchSessionLimiter, fetchIpLimiter, fetchMobileLimiter, chargesLimiter } = require("../middleware/rateLimiter");
const { fetchBillSchema, fetchBillQuote, chargesSchema, checkChargesQuote } = require("../controllers/bill.controller");

const router = express.Router();

router.post(
  "/fetch",
  sessionMiddleware,
  fetchSessionLimiter,
  fetchIpLimiter,
  strictSchema(fetchBillSchema),
  fetchMobileLimiter,
  fetchBillQuote
);

router.post(
  "/charges",
  sessionMiddleware,
  chargesLimiter,
  strictSchema(chargesSchema),
  checkChargesQuote
);

module.exports = router;
