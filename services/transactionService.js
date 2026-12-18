const { z } = require("zod");

function nextCheckInSeconds(transaction, now = new Date()) {
  if (!["PENDING", "UNKNOWN", "PROCESSING", "INITIATED"].includes(transaction.status)) return 0;
  if (!transaction.nextCheckAt) return 60;
  return Math.max(0, Math.ceil((new Date(transaction.nextCheckAt).getTime() - now.getTime()) / 1000));
}

function publicTransaction(transaction) {
  const source = transaction.toObject ? transaction.toObject() : transaction;
  return {
    id: String(source._id),
    transactionReference: source.transactionReference,
    status: source.status,
    needsReview: Boolean(source.needsReview),
    productCode: source.productCode,
    productName: source.productName,
    customerName: source.customerName,
    maskedCardNumber: source.maskedCardNumber,
    maskedMobile: source.maskedMobile,
    amount: source.amount,
    baseCharge: source.baseCharge,
    gstPercent: source.gstPercent,
    gstAmount: source.gstAmount,
    totalCharge: source.totalCharge,
    bbpsOrderId: source.bbpsPaymentOrderId,
    operatorReference: source.operatorReference,
    errorCode: source.errorCode,
    errorMessage: source.errorMessage,
    nextCheckInSeconds: nextCheckInSeconds(source),
    createdAt: source.createdAt,
    updatedAt: source.updatedAt,
  };
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const listQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(["INITIATED", "PROCESSING", "PENDING", "UNKNOWN", "SUCCESS", "FAILED", "REFUNDED"]).optional(),
  productCode: z.string().trim().max(100).optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  page: z.coerce.number().int().positive().max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
}).strict();

module.exports = { publicTransaction, nextCheckInSeconds, escapeRegex, listQuerySchema };
