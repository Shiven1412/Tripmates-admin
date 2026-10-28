# TripMates Admin

Standalone administrator console for the TripMates Supabase project. The
browser uses only the Supabase URL and public anon key. It checks the signed-in
user against `profiles.role` and relies on database RLS/RPC authorization for
every protected operation; a client-side route is not an authorization
boundary.

## Supported workflows

- Database-backed overview counts, paginated profile lookup, and paginated trip
  lookup.
- Reason-required trip archival through `public.moderate_trip`.
- Identity document review using short-lived private Storage URLs.
- Organizer application decisions through the audited review RPCs.
- Read-only review and operational audit records.
- Finance and creator subscription records, reasoned provider refund requests,
  support-case management, abuse report review, dispute intake/resolution, and
  advisory risk signal review. Risk signals never automatically restrict
  accounts.

Paid checkout uses one-time Razorpay orders for a fixed-duration entitlement;
automatic recurring billing is not implemented. Checkout stays unavailable
until the owner approves plan price/entitlement, activates the plan, configures
provider secrets, and verifies staging. Refund execution is separately gated
until the owner approves the refund policy. Wallets, payouts, and payment
processing for trip expenses remain unavailable.

## Local setup

Requirements: Node.js 22 and npm.

```powershell
Copy-Item .env.example .env.local
# Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to the shared Supabase project.
npm ci
npm run dev
```

`npm run test`, `npm run typecheck`, and `npm run build` run the focused unit
check, TypeScript check, and production build. `npm run preview` serves the
built app locally. No service-role key belongs in this project. A normal
Supabase Auth session is established independently on the admin origin; the
main app does not transfer tokens in URLs or share privileged cookies.

## Configuration inventory

| Variable | Visibility | Purpose |
|---|---|---|
| `VITE_SUPABASE_URL` | Public build-time value | Shared Supabase project URL. |
| `VITE_SUPABASE_ANON_KEY` | Public build-time value | Supabase browser key; safety depends on RLS and database grants. |

Use placeholder values only in committed examples. Do not add service-role,
payment, webhook, or database-owner credentials to this app.

## Deployment

The repository includes Vercel SPA rewrites and security headers in
[`vercel.json`](./vercel.json). Create a separate Vercel project rooted at
this repository; build with `npm ci && npm run build`, output directory
`dist`. Configure the two public variables above independently for
development/preview/production. Configure HTTPS and the intended admin
hostname only after domain ownership is confirmed.

In Supabase Auth, configure the exact admin origin as a site URL/allowed
redirect URL and configure each enabled OAuth provider callback for that
origin. Also configure the main app's exact origins. Cross-subdomain
`localStorage` sessions are not shared: users sign in on the admin origin
through Supabase's normal flow. Do not pass session tokens through query
parameters or fragments.

For production, use the same release procedure and safety gates in
[`docs/DEPLOYMENT_RUNBOOK.md`](./docs/DEPLOYMENT_RUNBOOK.md). A successful
static health check only confirms that the SPA is served; it does not prove
database authorization or migration correctness.

## Development status

The admin deployment is not production-ready until the pending migrations are
reviewed and applied to staging, the Supabase policy tests pass there, and an
authorized browser smoke test is completed. See
[`docs/RELEASE_CHECKLIST.md`](./docs/RELEASE_CHECKLIST.md).
