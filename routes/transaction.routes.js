const express = require("express");
const { sessionMiddleware } = require("../middleware/session");
const { manualStatusLimiter } = require("../middleware/manualStatusLimiter");
const {
  listTransactions,
  getTransaction,
  manualStatus,
  getReceipt,
} = require("../controllers/transaction.controller");

const router = express.Router();

router.get("/", sessionMiddleware, listTransactions);
router.get("/:id", sessionMiddleware, getTransaction);
router.post("/:id/status", sessionMiddleware, manualStatusLimiter, manualStatus);
router.get("/:id/receipt", sessionMiddleware, getReceipt);

module.exports = router;
