# KaKap: current architecture and production notes

This document describes the Supabase-backed code in the current workspace. Older audit and presentation files may describe the former MongoDB design; those are historical records, not deployment instructions.

## Product

KaKap is a web cashier for small shops. Staff can draft sales from speech or text, review and confirm them, manage products and stock, record customer credit, inspect reports, and publish a storefront that links to WhatsApp. It does not process payments.

## Runtime stack

| Component | Responsibility |
|---|---|
| Next.js App Router / React / TypeScript | UI and server route handlers |
| Supabase Auth | User sessions and token verification |
| Supabase Postgres | Shops, profiles, products, customers, transactions, ledger, reports, and rate limits |
| Supabase Storage | Shop assets |
| `@supabase/ssr` | Cookie-aware browser/server Auth clients |
| Supabase secret key | Server-only database and Auth administration |
| Zod | Request validation |
| bcryptjs + HMAC | Owner PIN hashing and short-lived owner-mode cookie |
| Gemini (optional) | Server-side language parsing; not the source of prices or stock |
| Playwright | Browser and end-to-end testing |

MongoDB/Mongoose files remain only as development/test legacy code. They are not used by current application routes, and Mongoose is a development dependency.

## Request and tenant flow

1. The browser uses the Supabase publishable key and cookie-backed Auth client. A publishable key is not a secret.
2. `proxy.ts` refreshes Auth cookies. Server routes verify claims with Supabase Auth.
3. `lib/auth.ts` loads the profile and shop through the server-only admin client. It rejects a regular user unless `profiles.role = owner` and `shops.owner_id` matches the authenticated user. Demo sessions require a demo profile and an isolated demo claim.
4. A route checks its required owner mode, validates input, and scopes database queries to the verified `shopId`.
5. The service-role client bypasses RLS. Therefore, server-side session and tenant checks are mandatory; the secret key must never be exposed to a browser bundle or `NEXT_PUBLIC_*` variable.

The owner-mode cookie is `HttpOnly`, `Secure` in production, `SameSite=Strict`, scoped to `/`, bound to the authenticated user and shop, HMAC-signed with `SUPABASE_SECRET_KEY`, and expires after 20 minutes. The demo shop PIN is `1234` and is for isolated demo data only.

## Database and API

The project uses versioned SQL migrations in `supabase/migrations`. Core tables include:

- `shops`, `profiles`
- `products`, `customers`
- `transactions`, `transaction_items`
- `ledger_entries`, `day_closes`
- `rate_limit_buckets`

Server routes cover Auth, demo provisioning/reset, products, customers, transactions, debt payments, voids, daily reports, close-day, health, and public storefront reads. Public storefront output intentionally selects only shop contact/display fields and public product fields.

`supabase/migrations/20261218141500_harden_public_data_access.sql` is a local, unapplied hardening migration. It removes direct Data API access to sensitive tables, limits the public shop query to its ID, restricts persistent rate-limit access, and adds foreign-key indexes. It must not be treated as active in the hosted project until migration history is reconciled, a dry run is reviewed, and the user approves the hosted change.

The hosted project was found to have schema objects not fully represented in its migration history. Do not run `supabase db pull --remote`, `supabase db push`, or another hosted migration/deploy until the exact effects are explained and approved. No hosted database changes are part of this source-only work.

## Production environment

Set these in the hosting provider (Vercel), not in committed files:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SECRET_KEY` (server only)
- `NEXT_PUBLIC_APP_URL` (deployed app origin)
- `GEMINI_API_KEY` only when enabling Gemini parsing

`npm run build` and `npm start` run `scripts/check-production-env.ts`. The checker validates required Supabase variables, hosted HTTPS, and obvious publishable/secret key mix-ups without printing their values. `.env.local` is ignored by Git; do not paste secret keys into chat.

Health at `/api/health` proves only that the Data API can answer a minimal query. It does not prove Auth configuration, SMTP/redirect settings, database mutation paths, backups, or every feature.

## Important release limitations

- Several financial workflows still use multiple separate PostgREST operations. A process/network failure can leave stock, transaction, ledger, and balance changes partially applied. Transaction creation, void, debt payment, and close-day need atomic database RPCs and concurrency/idempotency tests before handling real financial records.
- Idempotency replay for a sale currently returns the existing transaction without comparing a complete request fingerprint.
- The hosted hardening migration is not applied. The current source code assumes its intended privileges and must be deployed together with the reviewed migration.
- Existing account records must be checked for matching `profiles.shop_id`, `profiles.role`, and `shops.owner_id`. The new server guard intentionally denies inconsistent ownership mappings; legacy accounts with missing/mismatched `owner_id` need verified recovery before deployment.
- Production Auth settings (email verification, SMTP, redirect allowlist, CAPTCHA, leaked-password protection), backups/restore, and the exact Vercel production URL still need owner confirmation and verification.
- The previous hosted-target E2E run had failures. It must be rerun against an explicitly approved QA deployment after the current code and database schema are synchronized.

## Verification commands

Source checks do not modify Supabase:

```powershell
npx tsc --noEmit
npm run lint
npm test
npm run build
```

Production E2E tests write data. Use a disposable/QA deployment only, after approval:

```powershell
$env:PLAYWRIGHT_BASE_URL = "https://your-approved-qa-deployment.example"
$env:E2E_ALLOW_MUTATIONS = "true"
npm run e2e:production
```

The runner refuses to start without an HTTPS target and the explicit mutation acknowledgement. Never point it at a shop containing real data.
