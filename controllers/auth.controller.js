const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { z } = require("zod");
const { validateEnv } = require("../config/env");
const { hasDemoAuth } = require("../middleware/authMiddleware");
const { success, failure } = require("../utils/apiResponse");

const loginSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string()
    .min(8)
    .max(72)
    .refine((value) => Buffer.byteLength(value, "utf8") <= 72),
});

function getAuthStatus(req, res) {
  const env = validateEnv();
  const enabled = env.DEMO_AUTH_ENABLED;
  return success(res, {
    enabled,
    authenticated: hasDemoAuth(req),
  });
}

async function login(req, res) {
  const env = validateEnv();
  if (!env.DEMO_AUTH_ENABLED) {
    return failure(res, "AUTH_NOT_CONFIGURED", "Demo sign-in is not enabled.", 503);
  }

  const { email, password } = req.validatedBody;
  const passwordMatches = await bcrypt.compare(password, env.DEMO_LOGIN_PASSWORD_HASH);
  if (email !== env.DEMO_LOGIN_EMAIL || !passwordMatches) {
    return failure(res, "INVALID_CREDENTIALS", "Email or password is incorrect.", 401);
  }

  const token = jwt.sign(
    { demoAuth: true },
    env.JWT_SECRET,
    {
      expiresIn: "12h",
      issuer: "sameday-bbps",
      audience: "sameday-demo-api",
    },
  );
  return success(res, { authenticated: true, token });
}

module.exports = { loginSchema, getAuthStatus, login };
