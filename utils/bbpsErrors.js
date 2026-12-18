const BBPS_ERROR_MAP = Object.freeze({
  INVALID_API_KEY: { customerMessage: "Service is temporarily unavailable.", clientHttpStatus: 503, retryable: false, outcome: "UNKNOWN" },
  INVALID_SIGNATURE: { customerMessage: "Service is temporarily unavailable.", clientHttpStatus: 503, retryable: false, outcome: "UNKNOWN" },
  TIMESTAMP_EXPIRED: { customerMessage: "Service is temporarily unavailable.", clientHttpStatus: 503, retryable: false, outcome: "UNKNOWN" },
  IP_NOT_WHITELISTED: { customerMessage: "Service is temporarily unavailable.", clientHttpStatus: 503, retryable: false, outcome: "UNKNOWN" },
  SERVICE_NOT_ENABLED: { customerMessage: "Service is temporarily unavailable.", clientHttpStatus: 503, retryable: false, outcome: "UNKNOWN" },
  FETCH_BILL_ERROR: { customerMessage: "We couldn't find a bill for this card. Check the details and try again.", clientHttpStatus: 400, retryable: false, outcome: "FAILED" },
  PAN_REQUIRED: { customerMessage: "PAN information is required for this payment amount.", clientHttpStatus: 400, retryable: false, outcome: "FAILED" },
  AMOUNT_LIMIT_EXCEEDED: { customerMessage: "This amount is outside the permitted range.", clientHttpStatus: 400, retryable: false, outcome: "FAILED" },
  NO_SCHEME_SLAB: { customerMessage: "We can't process this payment right now.", clientHttpStatus: 400, retryable: false, outcome: "FAILED" },
  CC1_PLUS_REQUIRED: { customerMessage: "We can't process this payment right now.", clientHttpStatus: 403, retryable: false, outcome: "FAILED" },
  SCHEME_NOT_ASSIGNED: { customerMessage: "We can't process this payment right now.", clientHttpStatus: 403, retryable: false, outcome: "FAILED" },
  SCHEME_NO_VALID_SLAB: { customerMessage: "We can't process this payment right now.", clientHttpStatus: 403, retryable: false, outcome: "FAILED" },
  INSUFFICIENT_BALANCE: { customerMessage: "We can't process this payment right now.", clientHttpStatus: 400, retryable: false, outcome: "FAILED" },
  WALLET_FROZEN: { customerMessage: "We can't process this payment right now.", clientHttpStatus: 400, retryable: false, outcome: "FAILED" },
  PAYMENT_FAILED: { customerMessage: "This payment could not be completed. Please check the transaction status.", clientHttpStatus: 200, retryable: false, outcome: "FAILED" },
  PROVIDER_ERROR: { customerMessage: "The provider could not confirm this payment. We will check the status.", clientHttpStatus: 200, retryable: false, outcome: "UNKNOWN" },
  ORDER_NOT_FOUND: { customerMessage: "We couldn't find this transaction yet.", clientHttpStatus: 404, retryable: false, outcome: "UNKNOWN" },
});

const DEFAULT_ERROR = {
  customerMessage: "The payment service is temporarily unavailable.",
  clientHttpStatus: 503,
  retryable: true,
  outcome: "UNKNOWN",
};

function getBbpsError(code) {
  return BBPS_ERROR_MAP[code] || DEFAULT_ERROR;
}

module.exports = { BBPS_ERROR_MAP, DEFAULT_ERROR, getBbpsError };

