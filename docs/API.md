# API

All endpoints use the standard envelope:

- Success: `{ "success": true, "data": ... }`
- Error: `{ "success": false, "error": { "code": "STRING", "message": "customer-safe text" } }`

## Endpoints

- `GET /api/auth/status`
- `POST /api/auth/login` (development demo only; body `{ "email": "demo@example.com", "password": "..." }`)
- `GET /api/health`
- `GET /api/billers`
- `POST /api/bills/fetch`
- `POST /api/bills/charges`
- `POST /api/payments`
- `GET /api/transactions`
- `GET /api/transactions/:id`
- `POST /api/transactions/:id/status`
- `GET /api/transactions/:id/receipt`

No endpoint returns full cards, PAN, wallet balances, or partner internals.
Transaction listing accepts pages 1–1000 and limits 1–50.

The single demo account is enabled only in development with `DEMO_AUTH_ENABLED=true`.
Set its email and bcrypt password hash only in the backend `.env`. Login
returns a 12-hour JWT in `data.token`; send it on protected requests using
`Authorization: Bearer <token>`. The frontend stores this demo token in
localStorage; client logout removes it, but the server cannot revoke it before
expiry. The separate anonymous session cookie remains for bill quote ownership
and rate limiting; it is not user authentication. Do not use this demo login
for production customers.

Authenticated transaction history, detail, status-check, and receipt endpoints
are shared across sessions so the demo account can see its transactions from
different browsers and devices. Access still requires the protected API
authentication. Bill quotes and payment confirmation remain bound to their
originating anonymous session. Before supporting multiple real customer
accounts, scope transactions to an authenticated user instead of sharing this
history.

