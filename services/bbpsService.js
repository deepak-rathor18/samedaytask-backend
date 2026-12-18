const axios = require("axios");
const { validateEnv } = require("../config/env");
const { buildSignedRequest } = require("../utils/signature");
const { getBbpsError } = require("../utils/bbpsErrors");
const logger = require("../utils/logger");

let env;

function getEnv() {
  if (!env) env = validateEnv();
  return env;
}

class BbpsError extends Error {
  constructor(code, details) {
    const mapped = getBbpsError(code);
    super(mapped.customerMessage);
    this.name = "BbpsError";
    this.code = code || "BBPS_ERROR";
    this.statusCode = mapped.clientHttpStatus;
    this.customerMessage = mapped.customerMessage;
    this.retryable = mapped.retryable;
    this.outcome = mapped.outcome;
    this.details = details;
  }
}

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function getSafeErrorDetails(responseBody) {
  const details = {};
  for (const field of ["request_id", "order_id"]) {
    if (typeof responseBody?.[field] === "string") {
      details[field] = responseBody[field];
    }
  }
  return details;
}

async function requestBbps(method, endpoint, body, options = {}) {
  const config = getEnv();
  if (!config.BBPS_API_KEY || !config.BBPS_API_SECRET) {
    throw new BbpsError("INVALID_API_KEY");
  }

  const signed = buildSignedRequest(
    method === "GET" ? null : body,
    config.BBPS_API_KEY,
    config.BBPS_API_SECRET,
  );
  const timeout = options.timeout || config.BBPS_READ_TIMEOUT_MS;
  const maxRetries = options.maxRetries || 0;

  let attempt = 0;
  while (true) {
    try {
      const response = await axios({
        method,
        url: `${config.BBPS_BASE_URL}${endpoint}`,
        timeout,
        headers: signed.headers,
        data: method === "GET" ? undefined : signed.bodyString,
        transformRequest: [(data) => data],
        validateStatus: () => true,
      });

      const responseBody = response.data;
      if (
        responseBody &&
        typeof responseBody === "object" &&
        responseBody.success === false
      ) {
        const code =
          responseBody.error && responseBody.error.code
            ? responseBody.error.code
            : "BBPS_ERROR";
        throw new BbpsError(code, getSafeErrorDetails(responseBody));
      }
      if (
        response.status >= 200 &&
        response.status < 300 &&
        responseBody &&
        typeof responseBody === "object" &&
        responseBody.success === true
      ) {
        return responseBody;
      }
      if (response.status === 401 || response.status === 403) {
        throw new BbpsError(
          responseBody && responseBody.error && responseBody.error.code
            ? responseBody.error.code
            : "INVALID_API_KEY",
        );
      }
      throw new BbpsError("BBPS_ERROR");
    } catch (error) {
      const retryable = error.isAxiosError || error.retryable;
      if (attempt < maxRetries && retryable) {
        await sleep(250 * 2 ** attempt);
        attempt += 1;
        continue;
      }
      if (error instanceof BbpsError) throw error;

      const timeoutError = error.code === "ECONNABORTED";
      throw new BbpsError(timeoutError ? "BBPS_TIMEOUT" : "BBPS_ERROR");
    }
  }
}

async function getBillers() {
  const response = await requestBbps(
    "GET",
    "/api/partner/pay2new/billers",
    null,
    { maxRetries: 2 },
  );

  const billers = Array.isArray(response.billers) ? response.billers : [];

  logger.info({ count: billers.length }, "BBPS billers fetched");
  return billers;
}

async function fetchBill(body) {
  return requestBbps("POST", "/api/partner/pay2new/bill/fetch", body, {
    timeout: getEnv().BBPS_READ_TIMEOUT_MS,
    maxRetries: 0,
  });
}

async function checkCharges(amount) {
  return requestBbps(
    "POST",
    "/api/partner/pay2new/charges",
    { amount },
    {
      timeout: getEnv().BBPS_READ_TIMEOUT_MS,
      maxRetries: 2,
    },
  );
}

async function payBill(body) {
  return requestBbps("POST", "/api/partner/pay2new/bill/pay", body, {
    timeout: getEnv().BBPS_PAY_TIMEOUT_MS,
    maxRetries: 0,
  });
}

async function checkStatus(body) {
  return requestBbps("POST", "/api/partner/pay2new/bill/status", body, {
    timeout: getEnv().BBPS_READ_TIMEOUT_MS,
    maxRetries: 2,
  });
}

module.exports = {
  BbpsError,
  requestBbps,
  getBillers,
  fetchBill,
  checkCharges,
  payBill,
  checkStatus,
  getSafeErrorDetails,
};
