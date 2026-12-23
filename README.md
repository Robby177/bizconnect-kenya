# BizConnect Kenya

A multi-business marketplace with three separate experiences:

- **Customer storefront:** `/shop` — sign in is required before viewing products.
- **Business owner portal:** `/owner` — owners apply for approval, then add and manage their own products.
- **Super admin portal:** `/admin` — private owner approvals and platform oversight.

## Stack
Next.js App Router, Neon Managed Auth (Better Auth), Neon Postgres.

## Setup
1. Create a Neon AWS project (Managed Auth is supported on AWS) and deploy `neon.ts` with `neon deploy`.
2. Add the branch's `NEON_AUTH_BASE_URL`, pooled `DATABASE_URL`, and a random `NEON_AUTH_COOKIE_SECRET` to the hosting environment.
3. Set `SUPER_ADMIN_EMAIL` to your own email address and `NEXT_PUBLIC_APP_URL` to the public app origin.
4. Apply `db/schema.sql` to Neon using its direct (non-pooled) connection string.
5. Run `npm install`, `npm run dev`, then test signup, sign-in, owner application, admin approval and product creation.

Generate the cookie secret with `openssl rand -base64 32`. Never commit real secrets or a real `.env` file.

## Access control
- Customer catalogue API requires an authenticated session.
- Owner applications stay pending until the super admin approves them.
- Owner product creation checks the signed-in user's approved owner record on the server.
- Product listing shows available products from approved businesses.
- The super admin identity is bootstrapped only when the signed-in email matches `SUPER_ADMIN_EMAIL`.

## Status
Initial application scaffold and portal/API code are committed. Live login, database setup, deployment and end-to-end tests are not yet verified; they require a Neon project configuration and hosting environment variables.
