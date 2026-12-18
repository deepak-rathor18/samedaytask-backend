const rateLimit = require("express-rate-limit");

function limiterMessage(req, res) {
  return res.status(429).json({
    success: false,
    error: {
      code: "RATE_LIMITED",
      message: "Too many bill requests. Please wait before trying again.",
    },
  });
}

const fetchSessionLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => req.sessionId || req.ip,
  handler: limiterMessage,
});

const fetchIpLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => req.ip,
  handler: limiterMessage,
});

const mobileAttempts = new Map();

function fetchMobileLimiter(req, res, next) {
  const mobile = req.validatedBody && req.validatedBody.customerNumber;
  if (!mobile) return next();

  const now = Date.now();
  const cutoff = now - 10 * 60 * 1000;
  const attempts = (mobileAttempts.get(mobile) || []).filter((time) => time > cutoff);
  if (attempts.length >= 5) return limiterMessage(req, res);

  attempts.push(now);
  mobileAttempts.set(mobile, attempts);
  return next();
}

const chargesLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => req.sessionId || req.ip,
  handler: limiterMessage,
});

module.exports = {
  fetchSessionLimiter,
  fetchIpLimiter,
  fetchMobileLimiter,
  chargesLimiter,
};

