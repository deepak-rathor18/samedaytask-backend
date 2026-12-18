const { after, before, test } = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");

const demoPassword = "interview-demo-password";
process.env.NODE_ENV = "development";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/sameday_test";
process.env.BBPS_BASE_URL = "https://sandbox.samedaysolution.in";
process.env.JWT_SECRET = "local-auth-tests-use-a-secret-that-is-at-least-32-chars";
process.env.CLIENT_URL = "http://localhost:5173";
process.env.DEMO_AUTH_ENABLED = "true";
process.env.DEMO_LOGIN_EMAIL = "demo@example.com";
process.env.DEMO_LOGIN_PASSWORD_HASH = bcrypt.hashSync(demoPassword, 10);

const { app } = require("../app");
const { validateEnv } = require("../config/env");
const { loginSchema } = require("../controllers/auth.controller");

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
});

test("demo sign-in gates API routes with a Bearer JWT", async () => {
  const protectedUrl = `${baseUrl}/api/transactions/not-an-id`;
  const blocked = await fetch(protectedUrl);
  assert.equal(blocked.status, 401);
  assert.equal((await blocked.json()).error.code, "DEMO_AUTH_REQUIRED");

  const unauthenticatedStatus = await fetch(`${baseUrl}/api/auth/status`);
  assert.equal((await unauthenticatedStatus.json()).data.authenticated, false);

  const invalidLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "wrong@example.com", password: demoPassword }),
  });
  assert.equal(invalidLogin.status, 401);
  assert.equal((await invalidLogin.json()).error.code, "INVALID_CREDENTIALS");

  const login = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "DEMO@example.com", password: demoPassword }),
  });
  assert.equal(login.status, 200);
  assert.equal(login.headers.get("set-cookie"), null);
  const token = (await login.json()).data.token;
  assert.equal(typeof token, "string");

  const status = await fetch(`${baseUrl}/api/auth/status`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal((await status.json()).data.authenticated, true);

  const allowed = await fetch(protectedUrl, { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(allowed.status, 404);
  assert.equal((await allowed.json()).error.code, "TRANSACTION_NOT_FOUND");

  const invalidToken = await fetch(protectedUrl, {
    headers: { Authorization: "Bearer not-a-valid-token" },
  });
  assert.equal(invalidToken.status, 401);
  assert.equal((await invalidToken.json()).error.code, "DEMO_AUTH_REQUIRED");
});

test("demo auth requires credentials and is rejected in production", () => {
  const development = {
    NODE_ENV: "development",
    PORT: 5000,
    MONGODB_URI: "mongodb://127.0.0.1:27017/sameday",
    BBPS_BASE_URL: "https://sandbox.samedaysolution.in",
    JWT_SECRET: "local-auth-tests-use-a-secret-that-is-at-least-32-chars",
  };
  assert.throws(() => validateEnv({
    ...development,
    DEMO_AUTH_ENABLED: true,
  }), /demo auth requires DEMO_LOGIN_EMAIL/);

  assert.throws(() => validateEnv({
    ...development,
    NODE_ENV: "production",
    BBPS_BASE_URL: "https://api.samedaysolution.in",
    DEMO_AUTH_ENABLED: true,
    DEMO_LOGIN_EMAIL: "demo@example.com",
    DEMO_LOGIN_PASSWORD_HASH: process.env.DEMO_LOGIN_PASSWORD_HASH,
  }), /demo authentication is only allowed in development/);

  assert.throws(() => validateEnv({
    ...development,
    BBPS_BASE_URL: "https://api.samedaysolution.in",
  }), /non-production environments must use the sandbox BBPS base URL/);

  assert.throws(() => validateEnv({
    ...development,
    NODE_ENV: "production",
    BBPS_BASE_URL: "https://sandbox.samedaysolution.in",
  }), /production requires the production BBPS base URL/);
});

test("demo password validation accepts an 11-character password", () => {
  assert.equal(loginSchema.safeParse({
    email: "demo@example.com",
    password: "12345678901",
  }).success, true);
  assert.equal(loginSchema.safeParse({
    email: "demo@example.com",
    password: "1234567",
  }).success, false);
});
