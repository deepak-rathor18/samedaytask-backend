const mongoose = require("mongoose");
const { Schema } = mongoose;

const billSnapshotSchema = new Schema({
  billNumber: String,
  billDate: String,
  billDueDate: String,
  outstanding: Number,
  minimumDue: Number,
  maxPermissible: Number,
}, { _id: false });

const transactionSchema = new Schema({
  transactionReference: { type: String, required: true, unique: true, index: true },
  sessionId: { type: String, required: true, index: true },
  idempotencyKey: { type: String, sparse: true },
  billFetchReference: { type: String },
  bbpsPaymentOrderId: { type: String },
  bbpsRequestId: { type: String },
  billFetchOrderId: { type: String },
  billFetchRequestId: { type: String },
  operatorReference: { type: String },
  productCode: { type: String, required: true, index: true },
  productName: { type: String, required: true },
  customerName: { type: String, required: true },
  maskedMobile: { type: String, required: true },
  maskedCardNumber: { type: String, required: true },
  billSnapshot: billSnapshotSchema,
  amount: { type: Number, required: true },
  quotedCharge: { type: Number, required: true },
  actualCharge: { type: Number },
  baseCharge: { type: Number },
  gstPercent: { type: Number },
  gstAmount: { type: Number },
  totalCharge: { type: Number },
  schemeName: { type: String },
  panProvided: { type: Boolean, default: false },
  status: {
    type: String,
    enum: ["INITIATED", "PROCESSING", "PENDING", "UNKNOWN", "SUCCESS", "FAILED", "REFUNDED"],
    default: "INITIATED",
    index: true,
  },
  needsReview: { type: Boolean, default: false },
  statusVerifiedAt: { type: Date },
  lastCheckedAt: { type: Date },
  checkCount: { type: Number, default: 0 },
  nextCheckAt: { type: Date },
  lockedUntil: { type: Date },
  errorCode: { type: String },
  errorMessage: { type: String },
}, { timestamps: true, versionKey: false });

transactionSchema.index({ sessionId: 1, createdAt: -1 });
transactionSchema.index({ createdAt: -1 });
transactionSchema.index({ status: 1, nextCheckAt: 1 });
transactionSchema.index({ sessionId: 1, idempotencyKey: 1 }, { unique: true, sparse: true });
transactionSchema.index({ billFetchReference: 1 }, { unique: true, partialFilterExpression: { billFetchReference: { $type: "string" } } });

module.exports = mongoose.models.Transaction || mongoose.model("Transaction", transactionSchema);
