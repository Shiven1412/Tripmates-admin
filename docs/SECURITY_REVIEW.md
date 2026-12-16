# Security Review Notes

## Scope

Source review of the standalone admin application, the main Supabase schema
and migrations, and the admin-to-main-app navigation change. No live Supabase
project, staging database, production deployment, or credentials were
available. This is not a penetration test or a production security
certification.

## Controls added

- The admin SPA restores Supabase Auth normally, verifies the current user
  remotely, and independently reads that user's role from `profiles`. Missing
  configuration, auth errors, profile errors, and non-admin roles deny access.
- The browser contains no service-role or payment secrets.
- The migration adds admin-only RLS reads for profiles and trips; trip
  archival is a reason-required `SECURITY DEFINER` RPC with a fixed
  `search_path`, strict action validation, and an audit insert.
- Existing identity/organizer review decisions remain database RPCs. New
  triggers prevent an admin from approving their own identity or organizer
  application.
- Private identity previews use short-lived signed URLs and existing Storage
  authorization. General audit records are not writable by browser admins.
- Publishing entitlement is enforced by a transaction trigger that locks the
  creator profile before counting/inserting ledger events. Drafts and edits
  that remain published do not consume additional allowance; re-publication
  after leaving a public state is counted again.
- The main app exposes the separate admin link only after a fresh Supabase
  user/role check and a valid HTTPS admin URL.
- Operational records are protected with RLS and admin-gated RPCs; support,
  abuse, disputes, refund requests, and risk decisions write audit history.
- Razorpay operations are server-side Edge Functions: user-scoped checkout,
  HMAC verification, provider amount/currency checks, signed webhook
  reconciliation, and reason-required refund requests. Browser code has no
  provider secret or service-role key.
- Abuse/dispute records can emit low/medium advisory risk signals; humans must
  review them. No risk signal directly changes account access.

## Outstanding risks and required verification

1. **High — database changes are not applied or tested.** The migrations,
   RLS, Storage access, self-review triggers, admin RPC, and publication
   concurrency behavior must pass against an isolated staging Supabase
   project before any production use.
2. **High — the existing admin role source is `profiles.role`.** Initial
   administrator provisioning is not performed by this UI and must remain a
   trusted owner-controlled process. Review existing profile policies and
   migration history for unintended role or read grants.
3. **High — Razorpay integrations are unconfigured and unverified.** The
   monthly plan is seeded inactive at INR 0 with a placeholder publication
   entitlement. Automatic recurring billing is not implemented. Checkout must
   remain disabled until price/entitlement are approved and provider test-mode
   flows pass. Refund execution additionally requires an approved policy and
   `CREATOR_REFUNDS_ENABLED=true`; unknown provider outcomes stay processing
   for manual reconciliation to avoid duplicate refunds.
4. **Medium — no staging/production configuration was supplied.** Domains,
   Auth redirect allowlists, OAuth callbacks, Supabase API rate limits,
   backup/PITR, monitoring, and error reporting need owner configuration and
   validation.
5. **Medium — the main app's embedded admin page remains available** until
   equivalent standalone access and database behavior are verified in staging.
   Remove it only after that verification; the standalone link does not itself
   provide authorization.
6. **Medium — operational workflows are new and staging-unverified.** Rate
   limits, retention, support SLAs, report appeals, dispute evidence handling,
   payment webhook delivery/replay, and risk-signal quality require operational
   policy and staging validation. Trip-expense payments, payouts, predictive
   fraud scoring, and automated restrictions remain unavailable.

## Validation evidence

The admin and main app build/type/test results are recorded in the root audit
and release checklist. The TypeScript role predicate test validates only a
small client helper; it is not evidence that RLS works. The pgTAP SQL suite is
provided for staging but was not run because no database test environment was
available. No production operation was performed.
