const mongoose = require("mongoose");
const Transaction = require("../models/transaction.model");
const AuditLog = require("../models/auditLog.model");
const { checkStatus } = require("../services/bbpsService");
const { persistStatus, statusFromBbps } = require("../services/paymentService");
const {
  publicTransaction,
  escapeRegex,
  listQuerySchema,
} = require("../services/transactionService");
const { createReceiptStream } = require("../services/receiptService");
const { success } = require("../utils/apiResponse");

async function listTransactions(req, res, next) {
  try {
    const parsed = listQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Please check the transaction filters.",
        },
      });
    }

    const { q, status, productCode, from, to, page, limit } = parsed.data;
    const filter = { sessionId: req.sessionId };
    if (q) {
      const literalQuery = escapeRegex(q);
      filter.$or = [
        { transactionReference: { $regex: literalQuery, $options: "i" } },
        { operatorReference: { $regex: literalQuery, $options: "i" } },
      ];
    }
    if (status) filter.status = status;
    if (productCode) filter.productCode = productCode;
    if (from || to) {
      filter.createdAt = {};
      if (from) filter.createdAt.$gte = new Date(from);
      if (to) filter.createdAt.$lte = new Date(to);
    }

    const [items, total] = await Promise.all([
      Transaction.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Transaction.countDocuments(filter),
    ]);
    return success(res, {
      items: items.map(publicTransaction),
      page,
      limit,
      total,
    });
  } catch (error) {
    next(error);
  }
}

async function getTransaction(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({
        success: false,
        error: {
          code: "TRANSACTION_NOT_FOUND",
          message: "Transaction not found.",
        },
      });
    }
    const transaction = await Transaction.findOne({
      _id: req.params.id,
      sessionId: req.sessionId,
    });
    if (!transaction) {
      return res.status(404).json({
        success: false,
        error: {
          code: "TRANSACTION_NOT_FOUND",
          message: "Transaction not found.",
        },
      });
    }
    return success(res, publicTransaction(transaction));
  } catch (error) {
    next(error);
  }
}

async function manualStatus(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({
        success: false,
        error: {
          code: "TRANSACTION_NOT_FOUND",
          message: "Transaction not found.",
        },
      });
    }
    let transaction = await Transaction.findOne({
      _id: req.params.id,
      sessionId: req.sessionId,
    });
    if (!transaction) {
      return res.status(404).json({
        success: false,
        error: {
          code: "TRANSACTION_NOT_FOUND",
          message: "Transaction not found.",
        },
      });
    }

    if (
      !["PENDING", "UNKNOWN", "PROCESSING", "INITIATED"].includes(
        transaction.status,
      )
    ) {
      return success(res, publicTransaction(transaction));
    }
    const statusBody = transaction.bbpsPaymentOrderId
      ? { order_id: transaction.bbpsPaymentOrderId }
      : transaction.bbpsRequestId
        ? { request_id: transaction.bbpsRequestId }
        : null;
    if (!statusBody) {
      await AuditLog.create({
        transactionId: transaction._id,
        event: "STATUS_CHECKED",
        fromStatus: transaction.status,
        toStatus: "UNKNOWN",
        actor: "USER",
        maskedPayload: {},
        sessionId: transaction.sessionId,
        ipAddress: req.ip,
      });
      transaction = await persistStatus(
        transaction,
        "UNKNOWN",
        {
          needsReview: true,
          nextCheckAt: null,
        },
        { event: "STATUS_CHECKED", actor: "USER", ipAddress: req.ip },
      );
      return success(res, publicTransaction(transaction));
    }

    try {
      const response = await checkStatus(statusBody);
      transaction = await statusFromBbps(transaction, response, {
        event: "STATUS_CHECKED",
        actor: "USER",
        ipAddress: req.ip,
      });
      if (["PENDING", "PROCESSING", "UNKNOWN"].includes(transaction.status)) {
        transaction = await persistStatus(
          transaction,
          "PENDING",
          {
            lastCheckedAt: new Date(),
            nextCheckAt: new Date(Date.now() + 60000),
          },
          { event: "STATUS_CHECKED", actor: "USER", ipAddress: req.ip },
        );
      }
    } catch (error) {
      transaction = await persistStatus(
        transaction,
        "UNKNOWN",
        {
          lastCheckedAt: new Date(),
          nextCheckAt: new Date(Date.now() + 60000),
        },
        {
          event: "STATUS_CHECKED",
          actor: "USER",
          bbpsErrorCode: error.code,
          ipAddress: req.ip,
        },
      );
    }

    return success(res, publicTransaction(transaction));
  } catch (error) {
    next(error);
  }
}

async function getReceipt(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({
        success: false,
        error: {
          code: "RECEIPT_NOT_AVAILABLE",
          message: "Receipt is available only for successful transactions.",
        },
      });
    }
    const transaction = await Transaction.findOne({
      _id: req.params.id,
      sessionId: req.sessionId,
      status: "SUCCESS",
    });
    if (!transaction) {
      return res.status(404).json({
        success: false,
        error: {
          code: "RECEIPT_NOT_AVAILABLE",
          message: "Receipt is available only for successful transactions.",
        },
      });
    }
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `inline; filename="${transaction.transactionReference}.pdf"`,
    );
    createReceiptStream(transaction).pipe(res);
  } catch (error) {
    next(error);
  }
}

module.exports = { listTransactions, getTransaction, manualStatus, getReceipt };
