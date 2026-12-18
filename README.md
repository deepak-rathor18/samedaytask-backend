# SameDay BBPS Backend

CommonJS Node.js/Express backend for the SameDay BBPS credit-card bill payment portal.

## Requirements

- Node.js 18+
- MongoDB
- Sandbox BBPS credentials

## Setup

1. Copy `.env.example` to `.env`.
2. Set `MONGODB_URI`, `JWT_SECRET`, `BBPS_API_KEY`, and `BBPS_API_SECRET`.
3. For an interview demo, set `DEMO_AUTH_ENABLED=true` and `DEMO_LOGIN_EMAIL` in `.env`. Run `node scripts/hashDemoPassword.js` in an interactive terminal, then copy its hash output into `DEMO_LOGIN_PASSWORD_HASH`. The password itself is never written to `.env`.
4. Keep `BBPS_BASE_URL` on the sandbox URL during development.
5. Run `npm install`.
6. Run `npm run dev`.

Never commit `.env`, demo credentials, or real BBPS credentials. Demo authentication is development-only and is rejected in production. It is a single shared demo account, not customer identity verification; production customer authentication and per-customer data ownership are not yet integrated.

## Commands

- `npm run dev` - development server
- `npm start` - production server
- `npm test` - run automated backend tests using Node's built-in test runner
- `npm run lint` - check server entry-point syntax

