const jwt = require("jsonwebtoken");
const { validateEnv } = require("../config/env");

let env;

function getEnv() {
  if (!env) env = validateEnv();
  return env;
}

function hasDemoAuth(req) {
  const config = getEnv();
  if (!config.DEMO_AUTH_ENABLED) return false;

  const authorization = req.get("authorization");
  const match =
    typeof authorization === "string"
      ? authorization.match(/^Bearer\s+(\S+)$/i)
      : null;
  if (!match) return false;

  try {
    const payload = jwt.verify(match[1], config.JWT_SECRET, {
      issuer: "sameday-bbps",
      audience: "sameday-demo-api",
    });
    return payload.demoAuth === true;
  } catch {
    return false;
  }
}

function requireDemoAuth(req, res, next) {
  if (hasDemoAuth(req)) return next();

  return res.status(401).json({
    success: false,
    error: {
      code: "AUTH_REQUIRED",
      message: "Unauthorized.",
    },
  });
}

module.exports = { hasDemoAuth, requireDemoAuth };
