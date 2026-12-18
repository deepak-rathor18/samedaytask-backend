const crypto = require("crypto");
const { z } = require("zod");
const jwt = require("jsonwebtoken");
const { validateEnv } = require("../config/env");
const BillQuote = require("../models/billQuote.model");
const { fetchBill, checkCharges } = require("../services/bbpsService");
const {
  ensureCachedBillers,
  getCachedBillerByProductCode,
} = require("./biller.controller");
const { success } = require("../utils/apiResponse");
const { maskCard, parseMoney } = require("../utils/mask");

const fetchBillSchema = z.object({
  productCode: z.string().trim().min(1).max(100),
  number: z
    .string()
    .trim()
    .regex(/^\d{4}$/),
  customerNumber: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/),
  pincode: z
    .string()
    .trim()
    .regex(/^\d{6}$/)
    .optional(),
});

const chargesSchema = z.object({
  quoteId: z.string().trim().uuid(),
  amount: z.number().int().min(1).max(200000),
});

async function checkChargesQuote(req, res, next) {
  try {
    const quote = await BillQuote.findOne({
      quoteId: req.validatedBody.quoteId,
      sessionId: req.sessionId,
      expiresAt: { $gt: new Date() },
    });
    if (!quote) {
      return res.status(404).json({
        success: false,
        error: {
          code: "QUOTE_EXPIRED",
          message: "This bill quote has expired. Fetch the bill again.",
        },
      });
    }

    const amount = req.validatedBody.amount;
    const limitsMax = Math.min(quote.maxPermissible, 200000);
    if (amount < 1 || amount > limitsMax) {
      return res.status(400).json({
        success: false,
        error: {
          code: "AMOUNT_LIMIT_EXCEEDED",
          message: "This amount is outside the permitted range.",
        },
      });
    }

    const bbpsResponse = await checkCharges(amount);
    // const bbpsResponse = {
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
    const chargeData = bbpsResponse.charges;
    if (!chargeData || typeof chargeData !== "object") {
      const error = new Error("Invalid charges response");
      error.statusCode = 502;
      error.code = "BBPS_ERROR";
      error.customerMessage = "The payment service is temporarily unavailable.";
      throw error;
    }

    const baseCharge = parseMoney(chargeData.base_charge);
    const gstPercent = parseMoney(chargeData.gst_percent);
    const gstAmount = parseMoney(chargeData.gst_amount);
    const totalCharge = parseMoney(chargeData.total_charge);
    if (
      [baseCharge, gstPercent, gstAmount, totalCharge].some(
        (value) => value === null,
      )
    ) {
      const error = new Error("Invalid charge fields");
      error.statusCode = 502;
      error.code = "BBPS_ERROR";
      error.customerMessage = "The payment service is temporarily unavailable.";
      throw error;
    }

    const config = validateEnv();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
    const payload = {
      sessionId: req.sessionId,
      quoteId: quote.quoteId,
      amount,
      totalCharge,
      productCode: quote.productCode,
    };
    const confirmationToken = jwt.sign(payload, config.JWT_SECRET, {
      expiresIn: "5m",
    });
    const tokenHash = crypto
      .createHash("sha256")
      .update(confirmationToken)
      .digest("hex");

    await BillQuote.updateOne(
      { _id: quote._id },
      {
        $set: {
          confirmationTokenHash: tokenHash,
          confirmationAmount: amount,
          confirmationTotalCharge: totalCharge,
          confirmationExpiresAt: expiresAt,
          confirmationUsedAt: null,
        },
      },
    );

    success(res, {
      amount,
      schemeName: bbpsResponse.scheme_name || null,
      charges: {
        baseCharge,
        gstPercent,
        gstAmount,
        totalCharge,
      },
      totalDebit: amount + totalCharge,
      panRequired: amount > 49999,
      confirmationToken,
      expiresAt: expiresAt.toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

async function fetchBillQuote(req, res, next) {
  try {
    await ensureCachedBillers();
    const biller = getCachedBillerByProductCode(req.validatedBody.productCode);
    if (!biller) {
      return res.status(400).json({
        success: false,
        error: {
          code: "INVALID_PRODUCT_CODE",
          message: "Please select a valid card biller.",
        },
      });
    }

    const outbound = {
      number: req.validatedBody.number,
      product_code: req.validatedBody.productCode,
      customer_number: req.validatedBody.customerNumber,
      optional1: req.validatedBody.customerNumber,
      optional2: "",
      optional3: "",
      optional4: "",
    };
    if (req.validatedBody.pincode) outbound.pincode = req.validatedBody.pincode;

    const bbpsResponse = await fetchBill(outbound);
    const data = bbpsResponse.data;
    if (!data || typeof data !== "object") {
      const error = new Error("Invalid bill response");
      error.statusCode = 502;
      error.code = "BBPS_ERROR";
      error.customerMessage = "The payment service is temporarily unavailable.";
      throw error;
    }
    if (!bbpsResponse.order_id || typeof bbpsResponse.order_id !== "string") {
      const error = new Error("Missing bill fetch reference");
      error.statusCode = 502;
      error.code = "BBPS_ERROR";
      error.customerMessage = "The payment service is temporarily unavailable.";
      throw error;
    }

    const outstanding = parseMoney(data.amount);
    const minimumDue = parseMoney(data["Minimum Amount Due"]);
    const maxPermissible = parseMoney(data["Maximum Permissible Amount"]);
    if (
      [outstanding, minimumDue, maxPermissible].some((value) => value === null)
    ) {
      const error = new Error("Invalid numeric bill fields");
      error.statusCode = 502;
      error.code = "BBPS_ERROR";
      error.customerMessage = "The payment service is temporarily unavailable.";
      throw error;
    }

    const config = validateEnv();
    const quoteId = crypto.randomUUID();
    const expiresAt = new Date(
      Date.now() + config.BILL_QUOTE_TTL_MIN * 60 * 1000,
    );
    const customerName =
      typeof data.customer_name === "string" ? data.customer_name.trim() : "";
    if (!customerName) {
      const error = new Error("Missing customer name");
      error.statusCode = 502;
      error.code = "BBPS_ERROR";
      error.customerMessage = "The payment service is temporarily unavailable.";
      throw error;
    }

    await BillQuote.create({
      quoteId,
      sessionId: req.sessionId,
      productCode: req.validatedBody.productCode,
      productName: biller.productName,
      lastFour: req.validatedBody.number,
      mobile: req.validatedBody.customerNumber,
      pincode: req.validatedBody.pincode,
      customerName,
      billFetchRef: bbpsResponse.order_id,
      billFetchRequestId: bbpsResponse.request_id,
      billNumber: data.bill_number,
      billDate: data.bill_date,
      billDueDate: data.bill_due_date,
      outstanding,
      minimumDue,
      maxPermissible,
      expiresAt,
      createdAt: new Date(),
    });

    const limitsMax = Math.min(maxPermissible, 200000);
    // ASSUMPTION: verify in sandbox
    const presetOutstanding = Number.isInteger(outstanding)
      ? outstanding
      : Math.ceil(outstanding) <= limitsMax
        ? Math.ceil(outstanding)
        : Math.floor(outstanding);
    const effectiveOutstanding = presetOutstanding;

    success(
      res,
      {
        quoteId,
        expiresAt: expiresAt.toISOString(),
        bill: {
          customerName,
          productName: biller.productName,
          maskedCard: maskCard(req.validatedBody.number),
          billNumber: data.bill_number || null,
          billDate: data.bill_date || null,
          billDueDate: data.bill_due_date || null,
          outstanding: effectiveOutstanding,
          minimumDue,
          maxPermissible,
        },
        limits: { min: 1, max: limitsMax },
        panRequiredAbove: 49999,
      },
      200,
    );
  } catch (error) {
    next(error);
  }
}

module.exports = {
  fetchBillSchema,
  chargesSchema,
  fetchBillQuote,
  checkChargesQuote,
};
