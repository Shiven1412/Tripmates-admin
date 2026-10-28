# TripMates Production Audit

## Scope and evidence

This audit covers the `User` React/Vite application and the separate `admin`
React/Vite application in this workspace. It is based on their checked-in source,
package manifests, Supabase schema and migrations, hosting configuration, and
local build results. No Supabase project, production credentials, deployment
account, or staging database was available. No secrets or `.env` files were
read.

## Status after the audit implementation pass

- The standalone app now has Supabase password sign-in/session restoration,
  remote user validation, database-backed `profiles.role` authorization,
  explicit denial/error screens, sign-out, and routes for supported modules.
- The runtime no longer imports the fabricated dashboard, support, finance,
  fraud, analytics, AI, trust, and placeholder pages/data. It exposes real
  profile/trip lists, review queues, counts, and protected audit logs only.
- Main-app migration `20261029_admin_and_creator_entitlements.sql` adds
  least-privilege admin reads, audited trip archival, self-review guard
  triggers, subscription plan/entitlement records, and transaction-serialized
  publication ledger enforcement. `20261030_operational_workflows.sql` adds
  support, abuse, disputes, finance/refunds, and advisory risk records.
  `20261031_customer_finance_actions.sql` adds customer refund-request and
  creator-payment dispute entry points.
- Razorpay Edge Functions implement one-time creator order creation,
  provider-signature and amount verification, webhook reconciliation, and
  reason-required refund processing. Paid checkout is gated by an inactive
  INR 0 plan; refund processing has an explicit policy feature flag.
- `User/supabase/tests/admin_workflows.test.sql` and
  `operational_workflows.test.sql` provide staging pgTAP coverage. Neither
  has been run because Supabase CLI/PostgreSQL credentials were unavailable.
- A Vercel SPA configuration, setup/deployment/security/release docs, and
  GitHub Actions checks were added. Hosting, DNS, Auth allowlists, rate limits,
  backups, CI execution, and production behavior remain unverified.
- The main app's embedded admin route is intentionally retained until
  equivalent standalone access and database behavior pass staging.
- Local tests, type checks, builds, and dependency audits pass in both apps.
  The main app's dependency audit is clear after upgrading Zod to `^4.6.7`;
  see the release checklists for command results and build warnings.

## System of record

- `User` is the canonical traveler application. Its browser uses Supabase Auth
  and the Supabase anon key; `User/supabase/schema.sql` defines the current
  Postgres tables, views, RLS policies, storage policies, triggers, and RPCs.
- `User/server` and its Prisma model are documented in `User/ARCHITECTURE.md`
  as a prototype, not the canonical production API.
- The standalone `admin` app authenticates independently against the same
  Supabase project and uses only the public anon key. It does not have a
  privileged server key or shared cross-origin session.
- Four ordered main-app migrations cover privilege hardening,
  organizer/identity review, admin/creator entitlements, and operational
  workflows. They have not been applied to or tested against a database.

## Implemented capabilities and limitations

| Area | Verified implementation | Limitation |
|---|---|---|
| Authentication | Both apps use Supabase Auth; the admin app independently verifies the current user's role from `profiles`. | Live Auth configuration and session behavior remain unverified. |
| Admin authorization | `public.is_platform_admin()` protects review/moderation RPCs; the new migration adds admin-only profile/trip reads. | Database policies and functions have not been tested against Supabase/Postgres. |
| Users/profiles | The admin app provides paginated, read-only profiles. | No safe status/suspension workflow or role management is implemented. |
| Trips | The admin app provides paginated trip reads; the new migration adds reason-required archival and audit. | Database behavior remains unverified against Postgres. |
| Identity review | `identity_verifications`, private `identity-verification` storage policies, review RPC, and review audit exist in the current schema/workflow changes. | Migration/storage policy behavior is unverified against Postgres; signed-image access must remain restricted to authorized reviewers. |
| Organizer review | `organizer_applications`, submit/review RPCs, review audit, and standalone admin review UI are implemented. | Migrations are unapplied; workflow behavior remains unverified against Postgres. |
| Trip expenses | `trip_expenses` and `trip_expense_shares` support group expense splitting and payment reporting. | They are not verified payment-provider transactions, wallet balances, refunds, payouts, or booking records. |
| Subscriptions/billing | Plans, subscriptions, provider payment orders, signed payment verification, and entitlement creation exist in code. | Monthly plan is inactive at INR 0; purchase is one-time for a fixed term, not auto-renewing. |
| Support/reports/disputes | User-submitted support and abuse RPCs, admin case workflows, dispute intake, and audit records exist. | Migrations/RLS and operational SLAs/evidence processes remain unverified. |
| Audit | Review-decision and protected trip-moderation audit workflows are implemented. | Database permissions and audit behavior remain unverified against Postgres. |
| Analytics/fraud | Reports and disputes generate advisory signals; admins can record/review signals and see recent signal counts. | No predictive scoring or automated restriction; risk quality and event coverage are not validated. |

## Standalone admin application findings at audit start

- `admin/src/data/mockData.ts` contains example users, providers, trips,
  bookings, payments, support tickets, verification items, fraud alerts,
  activity, chart series, and navigation badges.
- `Dashboard`, `Users`, `Payments`, `Analytics`, `AICenter`, `Fraud`,
  `Support`, `TrustSafety`, and `Verification` import mock data. Verification
  controls are not connected to the database.
- `App.tsx` changes local component state rather than using routes. Numerous
  sidebar entries render `Placeholder.tsx`.
- `Sidebar.tsx` displays a hard-coded Super Admin identity and fabricated
  badge counts; `Header.tsx` displays fabricated notifications/system status.
- `package.json` has no Supabase dependency, test script, lint script, or CI
  workflow. Both npm and pnpm lockfiles are present, so dependency updates
  must keep the selected lockfile(s) consistent.
- There is no admin hosting configuration or `.env.example`. The Vite build
  succeeds, but emits the existing Vite config-loader warning and a 707 KB
  minified JavaScript chunk warning.

## Main application and deployment findings at audit start

- Main app has protected routes and a client-side administrator role check.
  Sensitive database reads/writes still require correct RLS/RPC authorization.
- The main app has a Vercel rewrite and CSP in `User/vercel.json`; no deployment
  project/domain ownership or production configuration was verified.
- `User/.env.example` contains placeholder variables only. The browser Supabase
  URL and anon key are public configuration; `GEMINI_API_KEY` and
  `DATABASE_URL` are documented as server-only. No admin deployment URL is
  configured.
- The canonical app has test, TypeScript, build, and format scripts. The
  current release checklist correctly says the product is not ready and that
  database policies/migrations need staging verification.
- No GitHub Actions workflow was present in either repository at audit time.

## Local validation after implementation

- `admin`: `npm run test` (1 test), `npm run typecheck`, `npm run build`, and
  `npm audit --audit-level=low` passed; no vulnerabilities were reported.
- `User`: `npm test` (7 tests), `npx tsc --noEmit`, `npm run build`, and
  `npm audit --audit-level=low` passed; no vulnerabilities were reported.
  The build reports a `__dirname` config-loader warning, a large-chunk
  warning, and an ineffective dynamic-import warning.
- `git diff --check` passed in both repositories. `User/pnpm-lock.yaml` was
  synchronized after dependency updates.
- No database migration, RLS, Storage, Edge Function, Razorpay, browser-auth,
  staging, or production-deployment check was possible.

## Open release blockers

- Apply and test the ordered migrations in isolated staging. Run the pgTAP
  suite, inspect additive policies/Storage access, and verify concurrent
  publication behavior before production approval.
- Configure and verify the actual staging/production Supabase projects,
  domains, Auth redirects, hosting, backups/restore, monitoring, rate limits,
  and deployment approvals.
- Define identity-document retention/deletion, reviewer access, appeals, and
  incident response before accepting real documents.
- Keep checkout disabled until monthly price/publication terms are approved,
  plan is activated, Edge Function secrets are configured, and Razorpay test
  payment/webhook replay tests pass. Keep refund processing disabled until the
  refund policy is approved and `CREATOR_REFUNDS_ENABLED=true` is explicitly
  set.
- Define support SLAs, abuse-report appeals/retention, dispute evidence
  handling, and risk-signal review policy before production use.

## Not verified / approval required

- No migrations were applied and no production services were contacted.
- No service-role key, payment secret, webhook secret, domain ownership, or
  staging environment was provided.
- `tripmates.xyz` and `admin.tripmates.xyz` are treated as proposed hostnames,
  not confirmed deployments.
- Production migrations, provider setup, real identity review, domain/DNS
  changes, and deployment require owner approval and staging verification.
