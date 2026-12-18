# Testing Results

Run the automated backend checks with `npm test`. They use Node's built-in test
runner and do not call the BBPS service or require a MongoDB instance.

The automated checks cover:

- Development demo sign-in, Bearer-token route gating, and production rejection of demo authentication.
- BBPS request signature construction.
- Identifier masking and money parsing.
- Public transaction response field filtering.
- Transaction list query validation, pagination bounds, and literal search handling.
- Reconciliation backoff intervals.

These are local automated checks, not BBPS sandbox/UAT evidence. The following
assignment scenarios still need to be exercised against the approved sandbox
with valid credentials and IP whitelisting:

1. Successful bill fetch, invalid details, and bill not found.
2. Successful, failed, and pending payment outcomes.
3. Duplicate payment prevention.
4. Provider timeout and network failure behavior.
5. Transaction status verification.
6. End-to-end mobile, tablet, and desktop behavior with the deployed backend.

Record the date, environment, scenario, and sanitized outcome here after running
the sandbox checks. Never include API credentials, signatures, PAN, full card
numbers, or wallet balances in test evidence.
