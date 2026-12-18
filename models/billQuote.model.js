const mongoose = require("mongoose");
const { Schema } = mongoose;

const billQuoteSchema = new Schema({
  quoteId: { type: String, required: true, unique: true, index: true },
  sessionId: { type: String, required: true, index: true },
  productCode: { type: String, required: true },
  productName: { type: String, required: true },
  lastFour: { type: String, required: true },
  mobile: { type: String, required: true },
  pincode: { type: String },
  customerName: { type: String, required: true },
  billFetchRef: { type: String, required: true },
  billFetchRequestId: { type: String },
  billNumber: { type: String },
  billDate: { type: String },
  billDueDate: { type: String },
  outstanding: { type: Number, required: true },
  minimumDue: { type: Number, required: true },
  maxPermissible: { type: Number, required: true },
  expiresAt: { type: Date, required: true },
  confirmationTokenHash: { type: String },
  confirmationAmount: { type: Number },
  confirmationTotalCharge: { type: Number },
  confirmationExpiresAt: { type: Date },
  confirmationUsedAt: { type: Date },
  createdAt: { type: Date, default: Date.now },
}, {
  versionKey: false,
});

billQuoteSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.models.BillQuote || mongoose.model("BillQuote", billQuoteSchema);
