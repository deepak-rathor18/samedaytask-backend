# Database

## Transaction

Stores transaction status and masked data only. It includes bill snapshots, charge values, provider references, reconciliation fields, and session ownership.

Indexes cover session history, status/reconciliation, product code, creation time, idempotency, and bill fetch references.

## BillQuote

Stores server-side quote data with a TTL by `expiresAt`. Confirmation fields bind a token to session, quote, amount, charge, and product code.

## AuditLog

Append-only records key business events. Audit records contain masked payloads and provider error codes only.

