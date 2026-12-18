const express = require("express");
const { manualStatusLimiter } = require("../middleware/manualStatusLimiter");
const {
  listTransactions,
  getTransaction,
  manualStatus,
  getReceipt,
} = require("../controllers/transaction.controller");

const router = express.Router();

router.get("/", listTransactions);
router.get("/:id", getTransaction);
router.post("/:id/status", manualStatusLimiter, manualStatus);
router.get("/:id/receipt", getReceipt);

module.exports = router;
