function idempotencyKey(req, res, next) {
  const value = req.get("Idempotency-Key");
  if (!value) {
    return res.status(400).json({
      success: false,
      error: { code: "IDEMPOTENCY_KEY_REQUIRED", message: "A valid Idempotency-Key header is required." },
    });
  }
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidPattern.test(value)) {
    return res.status(400).json({
      success: false,
      error: { code: "INVALID_IDEMPOTENCY_KEY", message: "Idempotency-Key must be a valid UUID." },
    });
  }
  req.idempotencyKey = value;
  return next();
}

module.exports = { idempotencyKey };

