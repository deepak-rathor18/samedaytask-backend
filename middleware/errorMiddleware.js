const logger = require("../utils/logger");

function notFound(req, res) {
  res.status(404).json({
    success: false,
    error: { code: "NOT_FOUND", message: "The requested resource was not found." },
  });
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  logger.error({ err: error, method: req.method, url: req.originalUrl }, "Request failed");
  const status = error.statusCode || 500;
  res.status(status).json({
    success: false,
    error: {
      code: error.code || "INTERNAL_ERROR",
      message: error.customerMessage || "Something went wrong. Please try again.",
    },
  });
}

module.exports = { notFound, errorHandler };

