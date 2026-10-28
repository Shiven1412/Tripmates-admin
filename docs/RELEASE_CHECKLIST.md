# Admin Release Checklist

## Release decision

**NOT READY for production.** The SPA and policy/migration code have not been
tested against a staging Supabase project. Checkout/refunds remain gated on
owner-approved commercial terms, refund policy, secrets, and provider tests.

## Before staging acceptance

- [ ] Confirm the shared Supabase project and authorized administrator
  provisioning process.
- [ ] Take and verify a restorable backup of the staging database.
- [ ] Review and apply all five ordered migrations from `User/supabase/migrations`.
- [ ] Run `supabase test db` against the isolated staging project, including
  `admin_workflows.test.sql` and `operational_workflows.test.sql`; confirm RLS
  denial, self-approval denial, moderation/case audit, reports, refunds,
  drafts, repeated publishing, and rolling-window entitlement cases.
- [ ] Review all policies on profiles, trips, verification/application/audit
  tables, and Storage; RLS policies are additive.
- [ ] Use synthetic identity documents to verify the private bucket and
  short-lived signed previews; test expiry and unauthorized access.
- [ ] Test admin sign-in, sign-out, restoration, expiry, ordinary-user denial,
  database errors, and each RPC from an authenticated browser.
- [ ] Verify free publication allowance under concurrent requests, published
  edits, draft save/edit, archive/republication, and 12-month rollover.
- [ ] Keep `CREATOR_MONTHLY` inactive until price and publication entitlement
  are owner-approved. Confirm subscriptions are 30-day one-time purchases with
  manual renewal; auto-renew is not implemented.
- [ ] Approve a refund policy before setting `CREATOR_REFUNDS_ENABLED=true`.
  Test idempotent refund requests, amount caps, provider timeouts, webhook
  verification, and manual reconciliation in Razorpay test mode.
- [ ] Deploy Edge Functions with secrets and exact `ALLOWED_ORIGINS`. Never
  place service-role or Razorpay secrets in browser variables.
- [ ] Verify user support/report submission, customer-only case visibility,
  admin audit events, dispute intake, and advisory-only risk review.
- [ ] Define retention, deletion, appeals, reviewer access, and incident
  procedures for identity documents.
- [ ] Verify browser and server logs never include credentials, tokens, signed
  URLs, identity document contents, or unnecessary personal data.

## Before production approval

- [ ] Confirm ownership and DNS for `tripmates.xyz` and
  `admin.tripmates.xyz`; they are proposed, not verified here.
- [ ] Configure HTTPS, Vercel project environment variables, exact Supabase
  Auth site/redirect URLs, and provider OAuth callbacks.
- [ ] Configure Supabase API protections/rate limits, monitoring, backups/PITR,
  and a tested recovery process.
- [ ] Run both repositories' CI checks and review security/dependency alerts.
- [ ] Complete the deployment runbook and have an owner approve production
  migration and deployment windows.
- [ ] Keep the main-app embedded admin route until equivalent standalone
  workflows pass staging end-to-end; then remove it in a separately reviewed
  change.
- [ ] Confirm the admin app is the only production destination linked for
  admins and does not rely on cross-subdomain session sharing.

## Not included in the release

- Automatic recurring billing, trip expense payment processing, wallet,
  payouts, AI operations, automated fraud decisions, or mutable role management.
- Production migrations, deployment, and live payment testing.

## Local validation

- Admin: `npm run test` (1 test), `npm run typecheck`, `npm run build`, and
  `npm audit --audit-level=low` passed; the audit reported zero vulnerabilities.
- Main app: `npm test` (7 tests), `npx tsc --noEmit`, `npm run build`, and
  `npm audit --audit-level=low` passed; the audit reported zero
  vulnerabilities. The main Vite build still reports a `__dirname`
  config-loader warning, a large-chunk warning, and an ineffective
  dynamic-import warning.
- `git diff --check` passed in both repositories.
- These local checks do not verify SQL execution, RLS/Storage behavior,
  concurrent publishing, Supabase Auth configuration, staging, or production.
