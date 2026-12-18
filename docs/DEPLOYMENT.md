# Deployment

## Requirements

- Node.js 20.19 or newer.
- Provision MongoDB Atlas and restrict network access.
- Use a static outbound IP for SameDay sandbox/production whitelisting.
- Synchronize server time with NTP; signatures use millisecond timestamps.
- Run behind nginx with HTTPS and HSTS.
- Use PM2 or equivalent for process supervision.
- Set secrets through environment variables, never source control.

## nginx

Proxy `/api` to the Node process. Preserve the original IP for rate limiting and CORS. Set at least 10 KB request limits to match Express.

## Production

Use `NODE_ENV=production`, the production BBPS base URL, and a production MongoDB URI. Do not run Pay Bill against production from development environments.

The single email/password demo account is development-only and is rejected in
production. It may be used for a sandbox interview demo, with credentials set
only in the backend `.env`. Before customer launch, integrate real user
authentication, verify customer identity, and scope transactions to the
authenticated user. Do not treat CORS or the anonymous session cookie as user
authentication.

