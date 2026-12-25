# Authentication and commerce foundation — implementation plan

The [Render configuration](../../render.yaml) defines the Staging web service on the `staging` branch at `https://staging.vizhainvites.com`. The Production block remains commented out. Verify the selected service, database identity, DNS and delivery configuration before release using the [deployment guide](../PRODUCTION_DEPLOYMENT.md).

## Historical Staging verification, 14 November 2026

The local Node.js app was connected to the migrated Supabase project `iazmkcioiqbksdnuwukq` (Vizha Invites Staging). The following checks describe that setup. Use the migration manifest and current environment checks for later releases.

- Direct PostgreSQL TLS connection with CA and hostname verification. The CA was downloaded over HTTPS from the URL published in Supabase's official dashboard configuration: `https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt`.
- Separate generated `vizha_staging_app` and `vizha_staging_migrations` credentials. Neither role has SUPERUSER, CREATEDB, CREATEROLE or BYPASSRLS. The app role cannot create schema objects; migrations own application tables without owning Supabase's `public` schema.
- Migrations 001–005 applied, environment identity validated, 20 application/metadata tables protected by RLS. `anon`, `authenticated` and `service_role` have no table SELECT grants on these tables. End-user ownership continues to be enforced by the authenticated server APIs. The catalogue migration adds product types, categories, products, category links, variants and immutable line financials; the application role can read but cannot edit catalogue definitions/prices.
- Local persistent Node.js uses its bounded `pg` connection pool against the direct endpoint. Configure the transaction pooler separately before deploying serverless instances; no serverless pooler endpoint has been guessed or activated.
- `staging-mail.vizhainvites.com` is verified in Resend. Staging sends from `Vizha Invites Staging <noreply@staging-mail.vizhainvites.com>`. Resend's delivery status confirmed a real OTP message to the approved test recipient; this does not prove the full sign-in journey was completed by that recipient.
- Original local database settings are preserved in ignored `.local/staging/before-supabase.env`. Local integration/browser tests use `.local/staging/local-test-environment.json`; customer fixtures are never written to hosted Staging by these tests.
- Bootstrap is available via `npm run backend:supabase:bootstrap -- --project-ref=PROJECT_REF` (read-only database preflight), then `--apply` for an explicitly selected empty Staging project. It reads the private admin-password and CA files under `.local/staging`, persists generated credentials before mutation, refuses existing unrelated schemas/roles, and never prints passwords. It does not switch application settings automatically.

## Scope and sequence

1. Isolate Staging and Production configuration. Development always uses Staging. Validate each database's environment identity before serving requests. Do not migrate production from development or automatically at application startup.
2. Use Better Auth with PostgreSQL for identity and database-backed sessions. Email-only, six-digit OTP expires after 300 seconds, is hashed at rest, limited in attempts, consumed once, and sent through Resend. Google and all social sign-in are disabled by the latest user requirement. The account table is retained for future explicitly authorized providers. No password login in this product.
3. Verify identity before showing onboarding. New users complete name, read-only verified email, mobile, Indian state and WhatsApp number. Existing complete profiles skip onboarding. Store profiles separately from authentication identities. Do not disclose whether an email has an account before verification.
4. Persist authenticated carts only in PostgreSQL with optimistic item versions. Bind cart ownership to the verified session, never a submitted user ID. Preserve personalized wording and complete Studio documents; browser storage is not used for committed cart data. Unsaved editor changes may live in bounded memory until Add/Update cart succeeds. Guest cart importing is not enabled.
5. Bind payment creation to the authenticated user and complete profile. Persist immutable order items and server-calculated totals. Record provider-verified payment IDs, method, amount, currency and timestamps; never store PAN/CVV or banking credentials. Keep Razorpay test mode until a separate live rollout is reviewed.
6. Show profile and paginated purchase history through authorized APIs. Cross-user reads and writes must fail. Add logout and protect account routes.
7. Run real local PostgreSQL integration tests for OTP replay/expiry/attempts/concurrency, sessions, CSRF, ownership, cart conflicts, order recording, and environment separation. Test actual UI states with mocked provider delivery, then verify real external providers separately when configured.

## Implementation choices

- Existing Next.js App Router / Node.js application; TypeScript for new server code.
- Better Auth, pinned dependency and version-controlled generated SQL for its schema.
- PostgreSQL `pg` pool reused per process, bounded connections and timeouts. Parameterized queries, explicit transaction release, no connection per request.
- Versioned SQL migrations protected by a PostgreSQL advisory lock and checksums.
- Database-backed atomic rate limits shared by instances; independent recipient cooldown and request-rate limits. Never log OTPs, session tokens, OAuth secrets or raw provider failures.
- Session cookies scoped to the environment, HttpOnly, SameSite=Lax, Secure on HTTPS. No browser token storage. Session database checks for protected operations; no shared caching of personal data.
- Resend staging recipient allowlist. Never redirect a user's OTP to another mailbox. A verified production sender is required for customer delivery.
- The test sender `onboarding@resend.dev` can email only the Resend account owner; adding an address to our Staging allowlist does not bypass that provider restriction. Rejected delivery returns an error instead of advancing to the OTP step. A request-scoped delivery result handles Better Auth's swallowed background-task errors; this flow must continue to await delivery rather than configuring background task scheduling.
- No forced simulated wait in real API operations. Keep existing busy and success animations; derive outcomes from the server.
- Application user IDs and Google provider subject IDs are distinct. Automatic account linking is disabled; adding a provider later requires a separate reviewed flow.

## External setup required

Two separate Supabase projects, least-privilege application roles and migration credentials, connection pooling, backups/PITR, restore drills, verified Resend senders, isolated object storage, deployment secrets and monitoring. Google OAuth configuration is not required; Google remains disabled. Production is not considered ready merely because the code builds.

## Supabase connection steps

1. The current project `iazmkcioiqbksdnuwukq` is explicitly designated Staging. Create a different project for Production; do not reuse this project reference or credentials. Do not infer application environment isolation from the dashboard's branch label: our separation is two distinct project references and credentials.
2. In the Staging project click **Connect**. PostgreSQL connection strings are required, not the `https://…supabase.co` project URL and not an anon/publishable key. Keep passwords and complete connection strings out of chat and source control.
3. Prepare two database roles in that project: `vizha_staging_migrations` owns the application tables and can create them; `vizha_staging_app` has `LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS`, and must not inherit the migration/admin role. Give each a separate generated password. The project administrator revokes public schema CREATE and grants schema access during bootstrap. Normal migrations verify these grants; they do not require schema ownership. Never put the project administrator/postgres credential in the runtime URL.
4. Put the application-role connection in `STAGING_DATABASE_URL` and the migration-role connection in `STAGING_DATABASE_DIRECT_URL`. For persistent local Node.js on IPv4 use Supavisor **session mode**. For hosted serverless Node.js use **transaction mode** for runtime, while migrations use direct PostgreSQL or session mode if IPv6 is unavailable. Copy the endpoint from Connect; for a custom role via Supavisor use `role.PROJECT_REF` as username and that role's password. Percent-encode reserved password characters. Do not change the project reference or reuse the Production endpoint.
5. Set `STAGING_DATABASE_ROLE=vizha_staging_app`, a fresh UUID in `STAGING_DATABASE_ID`, and a distinct random authentication secret (at least 32 random bytes, base64 encoded). Set `STAGING_APP_ORIGIN=http://127.0.0.1:5173` for loopback development and `STAGING_APP_ORIGIN=https://staging.vizhainvites.com` on the hosted Staging service. Keep the existing local credentials in a private backup when changing to hosted Staging; the local test runner intentionally refuses a hosted database.
6. TLS certificate verification is mandatory for remote connections. If needed, add the provider's PEM CA certificate as `STAGING_DATABASE_CA`; do not use `rejectUnauthorized:false` or disable Node TLS checks. The code strips connection-string SSL overrides.
7. Run `npm run backend:migrate -- --initialize` once on the empty, identified Staging database, then `npm run backend:check`. Normal upgrades omit `--initialize`. The runner checks identity, migration checksums and an advisory lock; it refuses to claim a nonempty public schema without an identity. Migrations are never run automatically by application startup.
8. RLS is enabled on application tables; grants to Supabase `anon` and `authenticated` are revoked. The private runtime role has an explicit backend policy. End-user ownership is enforced in our authenticated API queries. Better Auth's `public.users` table is separate from Supabase Auth's `auth.users`; this implementation does not use Supabase Auth or its browser session tokens. Disable the Data API if it is unused. Never ship a service-role or database key to the browser.
9. Configure Production independently using `PRODUCTION_*` settings, a different project, credentials, database UUID and secret. Production runtime requires `NODE_ENV=production` and explicit `PRODUCTION_RELEASE=true`; production migrations also require `--production-release`. Keep that release flag false until the launch checks below are complete. `NODE_ENV=production` alone does not select our Production environment.

## Release and operations checks still required

- Verify each hosted origin, HTTPS, separate deployment secret scopes and trusted proxy/client-IP handling. A client IP header is trusted only when `TRUSTED_CLIENT_IP_HEADER` names one the hosting edge is verified to overwrite. Unknown proxy traffic shares a conservative rate-limit bucket.
- Confirm the business and privacy contacts in `src/lib/support.ts` and the data-retention details in the public policy pages before launch. Authentication/storage descriptions now reflect the implemented behavior; this does not complete legal policy review.
- Verify Resend sending domains and actual inbox delivery. Local tests capture the provider call; they do not prove delivery. Staging customer mail requires an allowlisted recipient. For admin invitations and sign-in, follow the [member grant and sender rules](../admin.md#role-management). Configure a customer-capable verified sender for Production and validate SPF/DKIM/DMARC as appropriate to that domain.
- Choose a Supabase plan and backup retention meeting the recovery objectives, enable the required backup/PITR features and prove a restore into an isolated project. The earlier setup notes recorded **No backups**. Verify current coverage on the selected project. Database backups do not replace object storage file backups.
- Schedule `npm run backend:cleanup` hourly in each environment to remove expired sessions, OTP challenges and rate-limit entries in bounded batches. Record job failures. Establish retention/deletion rules for contact profiles, security events and accounting records before launch.
- Add hosted uptime/error/latency alerts, database pool and capacity monitoring, email failures, webhook failures, reconciliation alerts and an incident/restore runbook with an owner. Agree an availability target and measured recovery times; no zero-failure guarantee is implied.
- The public product cover is now in Supabase Storage. Connect separate private storage for purchased exports, signed access URLs, lifecycle rules and restore tests before automated delivery. Committed personalized carts are private PostgreSQL JSONB; standalone Studio projects and shortlists retain their existing local behavior.
- Razorpay is test-only and Production checkout is explicitly disabled. Existing encrypted payment records use local storage or the PostgreSQL object store plus PostgreSQL purchase history. A live release needs isolated durable storage, live merchant configuration, webhook secrets, retry/reconciliation monitoring and end-to-end fulfilment/refund checks. Prior guest test purchases are not automatically linked by email.
- Run migrations and integration/browser tests on Staging, then release the same reviewed build. Perform dependency/security review and production load testing. Migrations must remain compatible with the previous deployed application for rollback; do not edit applied SQL files or rely on reversing a destructive migration.

## Verification

`npm run test:backend` exercises real PostgreSQL: environment isolation, disabled providers, CSRF, hashed six-digit OTPs with 300-second expiry, resend cooldown, invalid/replayed/expired/exhausted codes, concurrent consumption, session revocation, profile validation, ownership, optimistic cart writes, immutable snapshots, duplicate payment recording and restricted database permissions.

`npm run test:backend:browser` uses a dedicated test database and a disposable port-5176 server. It captures email sending in the test runner only; the application has no test OTP bypass. Both desktop and mobile cover onboarding, returning users, secure cookie attributes, database cart persistence, rejected stale writes, failed-save feedback, removal, fresh-device quick/Studio restoration, purchase history and logout. Provider payments in this browser test are fixtures, not real Razorpay transactions.

## Evidence / official guidance reviewed

- Next.js bundled guide: node_modules/next/dist/docs/01-app/02-guides/authentication.md
- https://better-auth.com/docs/plugins/email-otp — expiry, attempts, OTP hashing, sign-in
- https://better-auth.com/docs/reference/security — origin protection, cookies, OAuth and secret rotation
- https://better-auth.com/docs/concepts/rate-limit — shared atomic rate limiting
- https://better-auth.com/docs/concepts/users-accounts — identity linking and verified emails
- https://better-auth.com/docs/adapters/postgresql — PostgreSQL adapter and migrations
- https://developers.google.com/identity/openid-connect/openid-connect — subject identity, token validation, OAuth setup
- https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html
- https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html
- https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html
- https://razorpay.com/docs/webhooks/validate-test/ — signature verification, duplicates and ordering
- https://supabase.com/docs/guides/database/connecting-to-postgres — direct, session and transaction connections
- https://supabase.com/docs/guides/api/securing-your-api — API exposure and grants
- https://supabase.com/docs/guides/platform/backups — plan-specific backups and recovery

These are public standards and vendor contracts, not claims about private Facebook, Instagram or Apple database implementations. No implementation can promise zero failures; release gates, recovery and tested isolation are required.
