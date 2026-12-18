const mongoose = require("mongoose");
const { Schema } = mongoose;

const auditLogSchema = new Schema({
  transactionId: { type: Schema.Types.ObjectId, required: true, index: true },
  event: {
    type: String,
    required: true,
    enum: ["BILL_FETCHED", "CHARGES_CHECKED", "PAY_REQUESTED", "PAY_RESPONSE", "PAY_TIMEOUT", "STATUS_CHECKED", "STATUS_CHANGED", "RECONCILED", "CHARGE_MISMATCH"],
  },
  fromStatus: String,
  toStatus: String,
  actor: { type: String, enum: ["USER", "SYSTEM", "RECONCILER"], required: true },
  maskedPayload: { type: Object, default: {} },
  bbpsErrorCode: String,
  sessionId: { type: String, required: true, index: true },
  ipAddress: String,
  createdAt: { type: Date, default: Date.now, immutable: true },
}, { timestamps: false, versionKey: false });

module.exports = mongoose.models.AuditLog || mongoose.model("AuditLog", auditLogSchema);
