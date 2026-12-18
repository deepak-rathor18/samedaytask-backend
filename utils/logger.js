const pino = require("pino");

const logger = pino({
  level: process.env.LOG_LEVEL || "info",
  redact: {
    paths: [
      "req.headers.cookie",
      "req.headers.authorization",
      "pan",
      "panNumber",
      "mobile",
      "customerNumber",
      "x-api-key",
      "x-signature",
      "apiKey",
      "apiSecret",
      "wallet_balance",
      "required_amount",
    ],
    remove: true,
  },
});

module.exports = logger;

