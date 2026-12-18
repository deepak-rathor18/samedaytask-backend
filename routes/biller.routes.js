const express = require("express");
const { sessionMiddleware } = require("../middleware/session");
const { listBillers } = require("../controllers/biller.controller");

const router = express.Router();

router.get("/", sessionMiddleware, listBillers);

module.exports = router;
