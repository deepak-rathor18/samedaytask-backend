const path = require("path");
const dotenv = require("dotenv");
const { z } = require("zod");

dotenv.config({ path: path.resolve(__dirname, "..", ".env") });

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z.string().min(1),
  BBPS_BASE_URL: z.string().url(),
  BBPS_API_KEY: z.string().min(1).optional(),
  BBPS_API_SECRET: z.string().min(1).optional(),
  DEMO_AUTH_ENABLED: z.preprocess((value) => {
    if (value === undefined || value === "") return false;
    if (value === "true") return true;
    if (value === "false") return false;
    return value;
  }, z.boolean()),
  DEMO_LOGIN_EMAIL: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z
      .string()
      .trim()
      .email()
      .max(254)
      .transform((value) => value.toLowerCase())
      .optional(),
  ),
  DEMO_LOGIN_PASSWORD_HASH: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z
      .string()
      .regex(/^\$2[aby]\$(1[0-4])\$[./A-Za-z0-9]{53}$/)
      .optional(),
  ),
  CLIENT_URL: z.string().url().default("http://localhost:5173"),
  JWT_SECRET: z.string().min(32),
  BILL_QUOTE_TTL_MIN: z.coerce.number().int().positive().default(15),
  BBPS_READ_TIMEOUT_MS: z.coerce.number().int().positive().default(15000),
  BBPS_PAY_TIMEOUT_MS: z.coerce.number().int().positive().default(60000),
  RECONCILE_CRON: z.string().default("*/1 * * * *"),
  RECONCILE_MAX_CHECKS: z.coerce.number().int().positive().default(10),
});

function validateEnv(overrides) {
  const result = envSchema.safeParse(overrides || process.env);
  if (!result.success) {
    const details = result.error.errors
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  if (
    result.data.DEMO_AUTH_ENABLED &&
    (!result.data.DEMO_LOGIN_EMAIL || !result.data.DEMO_LOGIN_PASSWORD_HASH)
  ) {
    throw new Error(
      "Invalid environment configuration: demo auth requires DEMO_LOGIN_EMAIL and a bcrypt DEMO_LOGIN_PASSWORD_HASH",
    );
  }
  // if (
  //   result.data.NODE_ENV === "production" &&
  //   result.data.DEMO_AUTH_ENABLED
  // ) {
  //   throw new Error(
  //     "Invalid environment configuration: demo authentication is only allowed in development",
  //   );
  // }
  if (
    result.data.NODE_ENV === "production" &&
    result.data.BBPS_BASE_URL !== "https://api.samedaysolution.in"
  ) {
    throw new Error(
      "Invalid environment configuration: production requires the production BBPS base URL",
    );
  }
  if (
    result.data.NODE_ENV !== "production" &&
    result.data.BBPS_BASE_URL !== "https://sandbox.samedaysolution.in"
  ) {
    throw new Error(
      "Invalid environment configuration: non-production environments must use the sandbox BBPS base URL",
    );
  }

  return Object.freeze(result.data);
}

module.exports = { envSchema, validateEnv };
