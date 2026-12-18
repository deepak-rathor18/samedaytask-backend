const crypto = require("crypto");

function createBbpsSignature(bodyObject, apiSecret, timestamp) {
  const bodyString =
    bodyObject === null || bodyObject === undefined
      ? ""
      : JSON.stringify(bodyObject);
  const resolvedTimestamp = timestamp || Date.now().toString();
  const signature = crypto
    .createHmac("sha256", apiSecret)
    .update(bodyString + resolvedTimestamp)
    .digest("hex");

  return {
    headers: {
      "x-api-key": null,
      "x-signature": signature,
      "x-timestamp": resolvedTimestamp,
    },
    bodyString,
  };
}

function buildSignedRequest(bodyObject, apiKey, apiSecret, timestamp) {
  const signed = createBbpsSignature(bodyObject, apiSecret, timestamp);
  return {
    headers: {
      "x-api-key": apiKey,
      "x-signature": signed.headers["x-signature"],
      "x-timestamp": signed.headers["x-timestamp"],
      "content-type": "application/json",
    },
    bodyString: signed.bodyString,
  };
}

module.exports = { createBbpsSignature, buildSignedRequest };
