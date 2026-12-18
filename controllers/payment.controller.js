const { z } = require("zod");
const { initiatePayment } = require("../services/paymentService");
const { success } = require("../utils/apiResponse");

const paymentSchema = z.object({
  confirmationToken: z.string().trim().min(1).max(500),
  panNumber: z.string().trim().regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/).optional(),
});

async function createPayment(req, res, next) {
  try {
    const transaction = await initiatePayment({
      sessionId: req.sessionId,
      idempotencyKey: req.idempotencyKey,
      panNumber: req.validatedBody.panNumber,
      confirmationToken: req.validatedBody.confirmationToken,
      ipAddress: req.ip,
    });

    return success(res, {
      transactionId: String(transaction._id),
      status: transaction.status,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = { paymentSchema, createPayment };
