const { test } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");

const { buildSignedRequest } = require("../utils/signature");
const { getSafeErrorDetails } = require("../services/bbpsService");
const { maskCard, maskMobile, parseMoney } = require("../utils/mask");
const { publicTransaction, escapeRegex, listQuerySchema } = require("../services/transactionService");
const { nextBackoffSeconds } = require("../services/reconciliationService");

test("signed request uses the serialized body and timestamp", () => {
  const body = { amount: 125, product_code: "BILLER" };
  const timestamp = "1700000000000";
  const request = buildSignedRequest(body, "public-key", "private-secret", timestamp);
  const expected = crypto
    .createHmac("sha256", "private-secret")
    .update(JSON.stringify(body) + timestamp)
    .digest("hex");

  assert.equal(request.bodyString, JSON.stringify(body));
  assert.equal(request.headers["x-signature"], expected);
  assert.equal(request.headers["x-api-key"], "public-key");
  assert.equal(request.headers["x-timestamp"], timestamp);
});

test("BBPS error details retain status references but exclude unrelated provider data", () => {
  assert.deepEqual(getSafeErrorDetails({
    request_id: "SDS123",
    order_id: "P2N456",
    wallet_balance: 100000,
    pan_number: "ABCDE1234F",
  }), {
    request_id: "SDS123",
    order_id: "P2N456",
  });
});

test("money helpers handle valid values and mask identifiers", () => {
  assert.equal(maskCard("7947"), "•••• 7947");
  assert.equal(maskMobile("9876543210"), "98••••3210");
  assert.equal(parseMoney("125.50"), 125.5);
  assert.equal(parseMoney("not-money"), null);
});

test("public transaction omits internal and sensitive fields", () => {
  const transaction = publicTransaction({
    _id: "transaction-id",
    transactionReference: "SD123",
    status: "PENDING",
    nextCheckAt: new Date(Date.now() + 30000),
    sessionId: "private-session",
    panNumber: "ABCDE1234F",
    walletBalance: 100000,
  });

  assert.equal(transaction.id, "transaction-id");
  assert.equal(transaction.status, "PENDING");
  assert.equal("sessionId" in transaction, false);
  assert.equal("panNumber" in transaction, false);
  assert.equal("walletBalance" in transaction, false);
});

test("transaction filters validate status, dates and pagination", () => {
  assert.equal(listQuerySchema.safeParse({ status: "SUCCESS", page: "2" }).success, true);
  assert.equal(listQuerySchema.safeParse({ status: "NOT_A_STATUS" }).success, false);
  assert.equal(listQuerySchema.safeParse({ limit: "1000" }).success, false);
  assert.equal(listQuerySchema.safeParse({ page: "1001" }).success, false);
  assert.equal(escapeRegex("SD.*123"), "SD\\.\\*123");
});

test("reconciliation backoff grows in bounded steps", () => {
  assert.equal(nextBackoffSeconds(1), 60);
  assert.equal(nextBackoffSeconds(3), 120);
  assert.equal(nextBackoffSeconds(5), 300);
  assert.equal(nextBackoffSeconds(10), 600);
});
