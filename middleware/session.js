const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const { validateEnv } = require("../config/env");

const COOKIE_NAME = "sameday_session";
let env;

function getEnv() {
  if (!env) env = validateEnv();
  return env;
}

function sessionMiddleware(req, res, next) {
  const config = getEnv();
  let sessionId;

  if (req.cookies[COOKIE_NAME]) {
    try {
      const payload = jwt.verify(req.cookies[COOKIE_NAME], config.JWT_SECRET);
      if (
        typeof payload.sessionId === "string" &&
        payload.sessionId.length > 0
      ) {
        sessionId = payload.sessionId;
      }
    } catch {
      sessionId = null;
    }
  }

  if (!sessionId) {
    sessionId = crypto.randomUUID();
    const token = jwt.sign({ sessionId }, config.JWT_SECRET, {
      expiresIn: "30d",
    });
    res.cookie(COOKIE_NAME, token, {
      httpOnly: true,
      secure: config.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 30 * 24 * 60 * 60 * 1000,
      path: "/",
    });
  }

  req.sessionId = sessionId;
  next();
}

module.exports = { sessionMiddleware, COOKIE_NAME };
