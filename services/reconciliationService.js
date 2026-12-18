const Transaction = require("../models/transaction.model");
const AuditLog = require("../models/auditLog.model");
const { checkStatus } = require("./bbpsService");
const { validateEnv } = require("../config/env");
const { FINAL_STATUSES, persistStatus } = require("./paymentService");

function nextBackoffSeconds(checkCount) {
  if (checkCount <= 1) return 60;
  if (checkCount <= 3) return 120;
  if (checkCount <= 6) return 300;
  return 600;
}

function saveUnknownStatus(transaction, maxChecks, error) {
  const needsReview = transaction.checkCount >= maxChecks;
  const nextCheckAt = needsReview
    ? null
    : new Date(Date.now() + nextBackoffSeconds(transaction.checkCount) * 1000);
  const audit = {
    event: "STATUS_CHECKED",
    actor: "RECONCILER",
    maskedPayload: {},
  };
  if (error) audit.bbpsErrorCode = error.code;

  return persistStatus(
    transaction,
    "UNKNOWN",
    {
      needsReview,
      lockedUntil: null,
      nextCheckAt,
    },
    audit,
  );
}

async function reconcileOne(transaction) {
  const now = new Date();
  const lockedUntil = new Date(now.getTime() + 2 * 60 * 1000);
  const claimed = await Transaction.findOneAndUpdate(
    {
      _id: transaction._id,
      status: { $in: ["PENDING", "UNKNOWN", "PROCESSING"] },
      $or: [
        { lockedUntil: { $exists: false } },
        { lockedUntil: null },
        { lockedUntil: { $lte: now } },
      ],
    },
    {
      $set: {
        lockedUntil,
        lastCheckedAt: now,
        updatedAt: now,
      },
      $inc: { checkCount: 1 },
    },
    { new: true },
  );
  if (!claimed) return null;

  await AuditLog.create({
    transactionId: claimed._id,
    event: "RECONCILED",
    fromStatus: claimed.status,
    toStatus: claimed.status,
    actor: "RECONCILER",
    maskedPayload: {},
    sessionId: claimed.sessionId,
  });

  const env = validateEnv();

  try {
    if (claimed.checkCount > env.RECONCILE_MAX_CHECKS) {
      return persistStatus(
        claimed,
        claimed.status,
        {
          needsReview: true,
          lockedUntil: null,
          nextCheckAt: null,
        },
        {
          event: "RECONCILED",
          actor: "RECONCILER",
        },
      );
    }

    let statusBody = null;
    if (claimed.bbpsPaymentOrderId) {
      statusBody = { order_id: claimed.bbpsPaymentOrderId };
    } else if (claimed.bbpsRequestId) {
      statusBody = { request_id: claimed.bbpsRequestId };
    }

    if (!statusBody) {
      return persistStatus(
        claimed,
        "UNKNOWN",
        {
          needsReview: true,
          lockedUntil: null,
          nextCheckAt: new Date(Date.now() + 60000),
        },
        {
          event: "RECONCILED",
          actor: "RECONCILER",
        },
      );
    }

    const response = await checkStatus(statusBody);
    if (!response || response.success !== true) {
      throw new Error("Status response was not successful");
    }

    const providerStatus = String(response.status || "").toUpperCase();
    const mappedStatus = {
      SUCCESS: "SUCCESS",
      FAILED: "FAILED",
      REFUNDED: "REFUNDED",
      PENDING: "PENDING",
    }[providerStatus];

    if (mappedStatus && FINAL_STATUSES.has(mappedStatus)) {
      return persistStatus(
        claimed,
        mappedStatus,
        {
          bbpsPaymentOrderId: response.order_id || claimed.bbpsPaymentOrderId,
          bbpsRequestId: response.request_id || claimed.bbpsRequestId,
          operatorReference:
            response.operator_reference || claimed.operatorReference,
          statusVerifiedAt: new Date(),
          lockedUntil: null,
          nextCheckAt: null,
        },
        {
          event: "STATUS_CHECKED",
          actor: "RECONCILER",
          maskedPayload: {},
        },
      );
    }

    if (mappedStatus === "PENDING") {
      const seconds = nextBackoffSeconds(claimed.checkCount);
      return persistStatus(
        claimed,
        "PENDING",
        {
          lastCheckedAt: new Date(),
          lockedUntil: null,
          nextCheckAt: new Date(Date.now() + seconds * 1000),
        },
        {
          event: "STATUS_CHECKED",
          actor: "RECONCILER",
          maskedPayload: { providerStatus: "PENDING" },
        },
      );
    }

    return saveUnknownStatus(claimed, env.RECONCILE_MAX_CHECKS);
  } catch (error) {
    return saveUnknownStatus(claimed, env.RECONCILE_MAX_CHECKS, error);
  }
}

async function reconcileDueTransactions() {
  const now = new Date();
  const cutoff = new Date(now.getTime() - 60 * 1000);
  const due = await Transaction.find({
    status: { $in: ["PENDING", "UNKNOWN", "PROCESSING"] },
    nextCheckAt: { $lte: now },
    createdAt: { $lte: cutoff },
    $or: [
      { lockedUntil: { $exists: false } },
      { lockedUntil: null },
      { lockedUntil: { $lte: now } },
    ],
  })
    .sort({ nextCheckAt: 1 })
    .limit(25);

  for (const transaction of due) {
    await reconcileOne(transaction);
  }
  return due.length;
}

async function reconcileOnceAtStartup() {
  const now = new Date();
  const crashed = await Transaction.find({
    status: "PROCESSING",
    $or: [
      { lockedUntil: { $exists: false } },
      { lockedUntil: null },
      { lockedUntil: { $lte: now } },
    ],
  }).limit(25);

  for (const transaction of crashed) {
    await reconcileOne({
      ...transaction.toObject(),
      nextCheckAt: now,
      createdAt: transaction.createdAt || new Date(0),
    });
  }
  return crashed.length;
}

module.exports = {
  nextBackoffSeconds,
  reconcileOne,
  reconcileDueTransactions,
  reconcileOnceAtStartup,
};
