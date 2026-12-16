# Admin Release Checklist

## Release decision

**NOT READY for production.** The SPA and policy/migration code have not been
tested against a staging Supabase project. Billing, checkout, and refund
execution are disabled throughout the beta.

## Before staging acceptance

- [ ] Confirm the shared Supabase project and authorized administrator
  provisioning process.
- [ ] Take and verify a restorable backup of the staging database.
- [ ] Review and apply all six ordered migrations from `User/supabase/migrations`.
- [ ] Run `supabase test db` against the isolated staging project, including
  `admin_workflows.test.sql`, `operational_workflows.test.sql`, and
  `beta_entitlements.test.sql`; confirm RLS denial, self-approval denial,
  moderation/case audit, reports, drafts, annual organizer and configurable
  agency allowances, deletion retention, suspension, and blocking.
- [ ] Review all policies on profiles, trips, verification/application/audit
  tables, and Storage; RLS policies are additive.
- [ ] Use synthetic identity documents to verify the private bucket and
  short-lived signed previews; test expiry and unauthorized access.
- [ ] Submit a synthetic agency application and business-registration
  document; test manual approval/rejection/resubmission and confirm the
  agency-verification bucket and signed previews remain private.
- [ ] Test admin sign-in, sign-out, restoration, expiry, ordinary-user denial,
  database errors, and each RPC from an authenticated browser.
- [ ] Verify three organizer publications per calendar year and the configured
  agency beta allowance under concurrent requests, published edits, draft
  save/edit, deletion, and calendar-year boundary cases.
- [ ] Keep billing, checkout, renewals, payment collection, and refund
  execution disabled for beta. Leave `CREATOR_BILLING_ENABLED`,
  `VITE_CREATOR_BILLING_ENABLED`, and `CREATOR_REFUNDS_ENABLED` unset/false.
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

- Admin: `npm run test` (1 test), `npm run typecheck`, and `npm run build`
  passed.
- Main app: `npm test` (7 tests), `npx tsc --noEmit`, and `npm run build`
  passed. The build reports existing Vite config-loader, large-chunk, and
  ineffective dynamic-import warnings.
- `git diff --check` passed in both repositories; Git emitted line-ending
  normalization warnings. `npm audit` and a dedicated lint command were not
  run; neither package exposes a lint script.
- SQL migration execution and pgTAP integration testing were not run because
  Supabase CLI, `psql`, and an isolated staging database were unavailable.
  These local checks do not verify RLS/Storage behavior, concurrent
  publishing, Supabase Auth configuration, staging, or production.
