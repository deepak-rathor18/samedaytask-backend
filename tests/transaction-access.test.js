const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Transaction = require("../models/transaction.model");
const {
  listTransactions,
  getTransaction,
} = require("../controllers/transaction.controller");

function createResponse() {
  return {
    statusCode: 200,
    body: null,
    status(statusCode) {
      this.statusCode = statusCode;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test("authenticated transaction history is not scoped to the anonymous session", async () => {
  const originalFind = Transaction.find;
  const originalCountDocuments = Transaction.countDocuments;
  let listFilter;
  let countFilter;
  const cursor = {
    sort() {
      return this;
    },
    skip() {
      return this;
    },
    limit() {
      return Promise.resolve([]);
    },
  };

  Transaction.find = (filter) => {
    listFilter = filter;
    return cursor;
  };
  Transaction.countDocuments = async (filter) => {
    countFilter = filter;
    return 0;
  };

  try {
    const response = createResponse();
    await listTransactions(
      { query: {}, sessionId: "another-session" },
      response,
      (error) => {
        throw error;
      },
    );

    assert.deepEqual(listFilter, {});
    assert.deepEqual(countFilter, {});
    assert.deepEqual(response.body.data.items, []);
  } finally {
    Transaction.find = originalFind;
    Transaction.countDocuments = originalCountDocuments;
  }
});

test("authenticated transaction details can be read from another session", async () => {
  const originalFindOne = Transaction.findOne;
  const id = new mongoose.Types.ObjectId();
  const transaction = {
    _id: id,
    transactionReference: "SDTEST123",
    status: "SUCCESS",
  };
  let filter;

  Transaction.findOne = async (query) => {
    filter = query;
    return transaction;
  };

  try {
    const response = createResponse();
    await getTransaction(
      { params: { id: String(id) }, sessionId: "another-session" },
      response,
      (error) => {
        throw error;
      },
    );

    assert.deepEqual(filter, { _id: id.toString() });
    assert.equal(response.body.data.transactionReference, "SDTEST123");
  } finally {
    Transaction.findOne = originalFindOne;
  }
});
