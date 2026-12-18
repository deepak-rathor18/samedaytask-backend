const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const BillQuote = require("../models/billQuote.model");
const Transaction = require("../models/transaction.model");
const AuditLog = require("../models/auditLog.model");
const { validateEnv } = require("../config/env");
const {
  checkCharges,
  payBill,
  checkStatus,
  BbpsError,
} = require("./bbpsService");
const { generateTransactionReference } = require("../utils/generateReference");
const { maskCard, maskMobile, parseMoney } = require("../utils/mask");
const logger = require("../utils/logger");

const FINAL_STATUSES = new Set(["SUCCESS", "FAILED", "REFUNDED"]);

function logStatusCheckFailure(transaction, error) {
  logger.warn(
    {
      transactionReference: transaction.transactionReference,
      errorCode:
        typeof error?.code === "string" ? error.code : "STATUS_CHECK_FAILED",
    },
    "BBPS status verification failed; transaction remains queued for reconciliation",
  );
}

function transitionAllowed(from) {
  return !FINAL_STATUSES.has(from);
}

async function persistStatus(transaction, toStatus, updates, audit) {
  if (!transitionAllowed(transaction.status)) return transaction;
  const updated = await Transaction.findOneAndUpdate(
    { _id: transaction._id, status: { $nin: Array.from(FINAL_STATUSES) } },
    { $set: { ...updates, status: toStatus, updatedAt: new Date() } },
    { new: true },
  );
  if (!updated) return Transaction.findById(transaction._id);

  await AuditLog.create({
    transactionId: updated._id,
    event: audit.event,
    fromStatus: transaction.status,
    toStatus,
    actor: audit.actor || "SYSTEM",
    maskedPayload: audit.maskedPayload || {},
    bbpsErrorCode: audit.bbpsErrorCode,
    sessionId: updated.sessionId,
    ipAddress: audit.ipAddress,
  });
  return updated;
}

async function statusFromBbps(transaction, bbpsResponse, audit) {
  if (!bbpsResponse || bbpsResponse.success !== true) return transaction;
  const providerStatus = String(bbpsResponse.status || "").toUpperCase();
  const mapped = {
    SUCCESS: "SUCCESS",
    FAILED: "FAILED",
    REFUNDED: "REFUNDED",
    PENDING: "PENDING",
  }[providerStatus];
  if (!mapped) return transaction;
  return persistStatus(
    transaction,
    mapped,
    {
      bbpsPaymentOrderId:
        bbpsResponse.order_id || transaction.bbpsPaymentOrderId,
      bbpsRequestId: bbpsResponse.request_id || transaction.bbpsRequestId,
      operatorReference:
        bbpsResponse.operator_reference || transaction.operatorReference,
      actualCharge: parseMoney(bbpsResponse.charge) ?? transaction.actualCharge,
      statusVerifiedAt: new Date(),
      lastCheckedAt: new Date(),
    },
    audit,
  );
}

async function initiatePayment({
  sessionId,
  idempotencyKey,
  panNumber,
  confirmationToken,
  ipAddress,
}) {
  const existing = await Transaction.findOne({ sessionId, idempotencyKey });
  if (existing) return existing;

  const env = validateEnv();
  let payload;
  try {
    payload = jwt.verify(confirmationToken, env.JWT_SECRET);
  } catch {
    const error = new Error("This confirmation has expired or is invalid.");
    error.statusCode = 400;
    error.code = "INVALID_CONFIRMATION";
    error.customerMessage = error.message;
    throw error;
  }

  if (
    payload.sessionId !== sessionId ||
    !payload.quoteId ||
    payload.amount == null ||
    payload.totalCharge == null
  ) {
    const error = new Error("This confirmation is not valid for this session.");
    error.statusCode = 400;
    error.code = "INVALID_CONFIRMATION";
    error.customerMessage = error.message;
    throw error;
  }

  const quote = await BillQuote.findOne({
    quoteId: payload.quoteId,
    sessionId,
    expiresAt: { $gt: new Date() },
  });
  if (!quote) {
    const error = new Error(
      "This bill quote has expired. Fetch the bill again.",
    );
    error.statusCode = 404;
    error.code = "QUOTE_EXPIRED";
    error.customerMessage = error.message;
    throw error;
  }

  const tokenHash = crypto
    .createHash("sha256")
    .update(confirmationToken)
    .digest("hex");
  if (
    quote.confirmationUsedAt ||
    quote.confirmationTokenHash !== tokenHash ||
    quote.confirmationExpiresAt <= new Date() ||
    quote.confirmationAmount !== payload.amount ||
    quote.confirmationTotalCharge !== payload.totalCharge
  ) {
    const error = new Error(
      "This confirmation has expired or was already used.",
    );
    error.statusCode = 400;
    error.code = "INVALID_CONFIRMATION";
    error.customerMessage = error.message;
    throw error;
  }

  const amount = payload.amount;
  const limitsMax = Math.min(quote.maxPermissible, 200000);
  if (!Number.isInteger(amount) || amount < 1 || amount > limitsMax) {
    const error = new Error("This amount is outside the permitted range.");
    error.statusCode = 400;
    error.code = "AMOUNT_LIMIT_EXCEEDED";
    error.customerMessage = error.message;
    throw error;
  }

  const chargeResponse = await checkCharges(amount);
  // const chargeResponse = {
  //   success: true,
  //   amount: 15234,
  //   scheme_name: "Default BBPS Scheme",
  //   charges: {
  //     base_charge: 10,
  //     gst_percent: 18,
  //     gst_amount: 18,
  //     total_charge: 18,
  //   },
  // };
  const totalCharge = parseMoney(
    chargeResponse.charges && chargeResponse.charges.total_charge,
  );
  if (totalCharge === null || totalCharge !== payload.totalCharge) {
    const error = new Error("Charges changed, please review again.");
    error.statusCode = 409;
    error.code = "CHARGES_CHANGED";
    error.customerMessage = error.message;
    throw error;
  }

  const blocked = await Transaction.findOne({
    sessionId,
    productCode: quote.productCode,
    maskedCardNumber: maskCard(quote.lastFour),
    status: { $nin: Array.from(FINAL_STATUSES) },
  });
  if (blocked) return blocked;
  const usedReference = await Transaction.findOne({
    billFetchReference: quote.billFetchRef,
  });
  if (usedReference) {
    const error = new Error(
      "This bill has already been submitted for payment.",
    );
    error.statusCode = 409;
    error.code = "BILL_FETCH_REF_USED";
    error.customerMessage = error.message;
    throw error;
  }

  if (amount > 49999) {
    if (!panNumber || !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(panNumber)) {
      const error = new Error(
        "PAN information is required for this payment amount.",
      );
      error.statusCode = 400;
      error.code = "PAN_REQUIRED";
      error.customerMessage = error.message;
      throw error;
    }
  } else if (panNumber) {
    const error = new Error("Please remove PAN for this payment amount.");
    error.statusCode = 400;
    error.code = "PAN_NOT_REQUIRED";
    error.customerMessage = error.message;
    throw error;
  }

  const consumed = await BillQuote.findOneAndUpdate(
    { _id: quote._id, confirmationUsedAt: null },
    { $set: { confirmationUsedAt: new Date() } },
    { new: true },
  );
  if (!consumed) {
    const error = new Error("This confirmation has already been used.");
    error.statusCode = 400;
    error.code = "CONFIRMATION_USED";
    error.customerMessage = error.message;
    throw error;
  }

  const chargeData = chargeResponse.charges;
  let transaction = await Transaction.create({
    transactionReference: generateTransactionReference(),
    sessionId,
    idempotencyKey,
    billFetchReference: quote.billFetchRef,
    billFetchOrderId: quote.billFetchRef,
    billFetchRequestId: quote.billFetchRequestId,
    productCode: quote.productCode,
    productName: quote.productName,
    customerName: quote.customerName,
    maskedMobile: maskMobile(quote.mobile),
    maskedCardNumber: maskCard(quote.lastFour),
    billSnapshot: {
      billNumber: quote.billNumber,
      billDate: quote.billDate,
      billDueDate: quote.billDueDate,
      outstanding: quote.outstanding,
      minimumDue: quote.minimumDue,
      maxPermissible: quote.maxPermissible,
    },
    amount,
    quotedCharge: payload.totalCharge,
    baseCharge: parseMoney(chargeData.base_charge),
    gstPercent: parseMoney(chargeData.gst_percent),
    gstAmount: parseMoney(chargeData.gst_amount),
    totalCharge,
    actualCharge: totalCharge,
    schemeName: chargeResponse.scheme_name,
    panProvided: Boolean(panNumber),
    status: "INITIATED",
  });

  await AuditLog.create({
    transactionId: transaction._id,
    event: "CHARGES_CHECKED",
    toStatus: "INITIATED",
    actor: "USER",
    maskedPayload: { amount, productCode: quote.productCode },
    sessionId,
    ipAddress,
  });

  transaction = await Transaction.findOneAndUpdate(
    { _id: transaction._id, status: "INITIATED" },
    {
      $set: {
        status: "PROCESSING",
        nextCheckAt: new Date(Date.now() + 60000),
        updatedAt: new Date(),
      },
    },
    { new: true },
  );
  if (!transaction) return Transaction.findById(transaction._id);

  await AuditLog.create({
    transactionId: transaction._id,
    event: "PAY_REQUESTED",
    fromStatus: "INITIATED",
    toStatus: "PROCESSING",
    actor: "USER",
    maskedPayload: { amount, maskedCardNumber: transaction.maskedCardNumber },
    sessionId,
    ipAddress,
  });

  const payBody = {
    number: quote.lastFour,
    amount,
    product_code: quote.productCode,
    product_name: quote.productName,
    bill_fetch_ref: quote.billFetchRef,
    customer_number: quote.mobile,
    customer_name: quote.customerName,
    optional1: quote.mobile,
    optional2: "",
    optional3: "",
    optional4: "",
  };
  if (quote.pincode) payBody.pincode = quote.pincode;
  if (panNumber) payBody.pan_number = panNumber;

  let payResponse;
  try {
    payResponse = await payBill(payBody);
    // payResponse = {
    //   success: true,
    //   order_id: "P2N_PAY_9876543210",
    //   operator_reference: "ICICI_REF_20260630_001",
    //   amount: 75000,
    //   charge: 590,
    //   request_id: "SDS1719720000002",
    // };
  } catch (error) {
    if (error instanceof BbpsError) {
      const definitive = new Set([
        "PAN_REQUIRED",
        "AMOUNT_LIMIT_EXCEEDED",
        "INSUFFICIENT_BALANCE",
        "WALLET_FROZEN",
        "NO_SCHEME_SLAB",
        "CC1_PLUS_REQUIRED",
        "SCHEME_NOT_ASSIGNED",
        "SCHEME_NO_VALID_SLAB",
        "INVALID_API_KEY",
        "INVALID_SIGNATURE",
        "TIMESTAMP_EXPIRED",
        "IP_NOT_WHITELISTED",
        "SERVICE_NOT_ENABLED",
      ]);
      if (definitive.has(error.code)) {
        transaction = await persistStatus(
          transaction,
          "FAILED",
          {
            errorCode: error.code,
            errorMessage: error.customerMessage,
            needsReview: false,
          },
          {
            event: "PAY_RESPONSE",
            actor: "USER",
            bbpsErrorCode: error.code,
            maskedPayload: {},
            ipAddress,
          },
        );
      } else if (
        error.code === "PAYMENT_FAILED" ||
        error.code === "PROVIDER_ERROR"
      ) {
        const requestId =
          error.details?.request_id || transaction.bbpsRequestId;
        const orderId =
          error.details?.order_id || transaction.bbpsPaymentOrderId;
        transaction = await persistStatus(
          transaction,
          "PENDING",
          {
            bbpsRequestId: requestId,
            bbpsPaymentOrderId: orderId,
            nextCheckAt: new Date(Date.now() + 60000),
          },
          { event: "PAY_RESPONSE", actor: "USER", ipAddress },
        );

        const statusBody = orderId
          ? { order_id: orderId }
          : requestId
            ? { request_id: requestId }
            : null;
        if (statusBody) {
          try {
            const statusResponse = await checkStatus(statusBody);
            transaction = await statusFromBbps(transaction, statusResponse, {
              event: "STATUS_CHECKED",
              actor: "SYSTEM",
              ipAddress,
            });
          } catch (statusError) {
            logStatusCheckFailure(transaction, statusError);
          }
        }
      } else {
        transaction = await persistStatus(
          transaction,
          "UNKNOWN",
          {
            needsReview: true,
            nextCheckAt: new Date(Date.now() + 60000),
            errorCode: error.code,
          },
          { event: "PAY_TIMEOUT", actor: "SYSTEM", ipAddress },
        );
      }
    }
    return transaction;
  }

  transaction = await persistStatus(
    transaction,
    "PENDING",
    {
      bbpsPaymentOrderId: payResponse.order_id || null,
      bbpsRequestId: payResponse.request_id || null,
      billFetchOrderId: quote.billFetchRef,
      operatorReference: payResponse.operator_reference || null,
      actualCharge: parseMoney(payResponse.charge) ?? transaction.actualCharge,
      nextCheckAt: new Date(Date.now() + 60000),
    },
    {
      event: "PAY_RESPONSE",
      actor: "USER",
      maskedPayload: {
        orderIdStored: Boolean(payResponse.order_id),
        requestIdStored: Boolean(payResponse.request_id),
      },
      ipAddress,
    },
  );

  const actualCharge = parseMoney(payResponse.charge);
  if (actualCharge !== null && actualCharge !== transaction.quotedCharge) {
    await AuditLog.create({
      transactionId: transaction._id,
      event: "CHARGE_MISMATCH",
      actor: "SYSTEM",
      maskedPayload: { quotedCharge: transaction.quotedCharge, actualCharge },
      sessionId: transaction.sessionId,
      ipAddress,
    });
  }

  try {
    const statusResponse = await checkStatus({
      ...(payResponse.request_id ? { request_id: payResponse.request_id } : {}),
      ...(payResponse.order_id ? { order_id: payResponse.order_id } : {}),
    });
    transaction = await statusFromBbps(transaction, statusResponse, {
      event: "STATUS_CHECKED",
      actor: "SYSTEM",
      ipAddress,
    });
  } catch (statusError) {
    logStatusCheckFailure(transaction, statusError);
  }

  return transaction;
}

module.exports = {
  initiatePayment,
  persistStatus,
  statusFromBbps,
  transitionAllowed,
  FINAL_STATUSES,
};
