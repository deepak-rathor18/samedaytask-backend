# Architecture

## State machine

`INITIATED -> PROCESSING -> PENDING -> SUCCESS | FAILED | REFUNDED`

`UNKNOWN` is a non-final state used when provider confirmation is unavailable. Timeout, network, 5xx, or malformed Pay Bill responses never become `FAILED` automatically.

## Audit

Status changes are paired with append-only `AuditLog` records. When MongoDB does not provide a replica set transaction, ordered update/write operations are used.

## Reconciliation

The reconciler atomically claims PENDING, UNKNOWN, or PROCESSING transactions, checks status, and applies bounded backoff. It never calls Pay Bill. `MAX_CHECKS` promotes unresolved transactions to manual review instead of failure.

## Assumptions

- Amounts are whole rupees.
- Bill fetch references expire after the configurable quote TTL.
- A fetch reference is single-use.
- A minimum due is advisory; maximum permissible is authoritative.
- `PAN` is component state only and is never persisted.

## Open risks

- A Pay Bill timeout with no order/request ID remains UNKNOWN and requires review.
- BBPS quote lifetime is provider-dependent and not inferred beyond local TTL.

