const crypto = require("crypto");

function generateTransactionReference() {
  const random = crypto.randomBytes(5).toString("hex").toUpperCase();
  return `SDB${random}`;
}

module.exports = { generateTransactionReference };
