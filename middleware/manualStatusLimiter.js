const recentChecks = new Map();

function manualStatusLimiter(req, res, next) {
  const key = `${req.sessionId}:${req.params.id}`;
  const now = Date.now();
  const previous = recentChecks.get(key) || 0;
  if (now - previous < 15000) {
    return res.status(429).json({
      success: false,
      error: {
        code: "RATE_LIMITED",
        message: "Please wait before checking this transaction status again.",
      },
    });
  }
  recentChecks.set(key, now);
  return next();
}

module.exports = { manualStatusLimiter };
