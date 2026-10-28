# Deployment Runbook

## Environments and variables

Keep development, staging, and production Supabase projects separate where
available. For each admin Vercel environment configure only:

- `VITE_SUPABASE_URL` — public project URL.
- `VITE_SUPABASE_ANON_KEY` — public anon/publishable key.

These are public browser values, not secrets. Never configure a service-role
key, database password, payment secret, webhook secret, or access token in a
`VITE_` variable. Razorpay credentials belong only in Supabase Edge Function
secrets.

## Release sequence

1. Confirm the target hostname, Vercel project, Supabase project, Auth
   redirects, OAuth callbacks, and authorized administrator identities with
   the system owner.
2. Take a database backup and verify that the documented restore path is
   usable. Use synthetic identities/documents in staging.
3. Review and apply the main repository migrations to staging in order:
   `20261027_prevent_client_privilege_escalation.sql`,
   `20261028_organizer_verification_workflows.sql`,
   `20261029_admin_and_creator_entitlements.sql`, and
   `20261030_operational_workflows.sql`, and
   `20261031_customer_finance_actions.sql`.
4. Run `supabase test db` in the main repository against the isolated staging
   database, including both `admin_workflows.test.sql` and
   `operational_workflows.test.sql`. The SQL tests require pgTAP and valid disposable Supabase
   credentials; do not point them at production.
5. Verify the policies on `profiles`, `trips`, `identity_verifications`,
   `organizer_applications`, `admin_review_audit`, `admin_action_audit`,
   `support_cases`, `support_case_events`, `abuse_reports`, `platform_disputes`,
   `platform_risk_signals`, `creator_payment_orders`, and refund tables, and
   the private `identity-verification` bucket. RLS policies are additive;
   investigate any unexpected existing permissive policies.
6. Configure only the public environment variables in the admin Vercel
   project. Configure the admin HTTPS origin in Supabase Auth allowlists and
   OAuth providers. Do not assume cookies or `localStorage` are shared between
   the main and admin origins.
7. Deploy a preview build. Test session restoration, sign-out, expired
   sessions, ordinary-user denial, admin reads, identity review, organizer
   review, trip archival/reason/audit, pagination, empty states, and network
   failures.
8. Complete [`RELEASE_CHECKLIST.md`](./RELEASE_CHECKLIST.md) and obtain explicit
   production approval before applying production migrations or promoting a
   deployment.

## Razorpay staged setup

Deploy `creator-checkout`, `verify-creator-payment`,
`process-creator-refund`, and `razorpay-webhook` as Supabase Edge Functions.
Configure `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
`SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`,
`RAZORPAY_WEBHOOK_SECRET`, and comma-separated `ALLOWED_ORIGINS` as function
secrets (Supabase project values may be predefined). Register the webhook URL
with Razorpay for captured payments and refund status events. The webhook
function does not use a user JWT; deploy it with JWT verification disabled
only for that endpoint and rely on its HMAC signature check.

The seeded `CREATOR_MONTHLY` plan is inactive at INR 0 and allows one
publication per 30-day term as a placeholder. Do not activate it until the
owner approves the price and entitlement. Then update the row through an
owner-controlled database session and re-check the exact plan values before
enabling checkout. This is a one-time checkout with manual renewal, not
automatic recurring billing. Leave
`CREATOR_REFUNDS_ENABLED` unset until the owner approves the refund policy.
Test order creation, payment amount/currency/signature verification, duplicate
webhook delivery, subscription activation, refund reservation, provider
timeouts, and dashboard reconciliation in Razorpay test mode.

## Build, deployment, and status checks

```powershell
npm ci
npm run test
npm run typecheck
npm run build
npm run preview
```

The static `/` response is a liveness check only. It must not return tokens,
profile data, or admin counts. The application has no independent readiness
endpoint; verify readiness through authenticated, least-privilege staging
smoke tests.

## Security operations

- Review Vercel deployment logs and browser error reports without capturing
  access tokens, passwords, signed document URLs, document content, or
  unnecessary personal data.
- Use the Supabase dashboard's API/connection protections and rate limits for
  the target project. The values and alerts are project-specific and were not
  available during this implementation.
- Review admin membership through an authorized, out-of-band process. The
  browser cannot assign roles.
- Alert on failed privileged RPCs and unusual reviewer/moderation volume using
  server-side telemetry that excludes secrets and identity evidence.
- Enable and periodically test managed database backups/PITR as supported by
  the selected Supabase plan. Store recovery credentials separately.
- Identity document retention, deletion, appeals, and reviewer procedures
  must be approved before production evidence is accepted.

## Rollback and recovery

If a deployment fails, roll back the Vercel deployment to the previous
validated build and disable admin access at the database authorization layer
if needed. Do not treat a frontend rollback as a database rollback.

The migration is additive and records publication/review history. Do not
drop entitlement ledgers or audit tables to roll back application code. Prefer
a forward-fix migration. Database restore is an owner-approved disaster
recovery action: it can discard changes after the backup, so document and
reconcile those changes before restoring. No production migration or
deployment has been executed by this task.
