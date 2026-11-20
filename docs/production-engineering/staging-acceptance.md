# First 90 topics: staging acceptance

The first three batches have fixed membership in `batches.json`. Their CSV ledgers list evidence and unfinished acceptance per item. Code controls close against their implementation and clean production-build/CI checks; deployed operational controls require hosted evidence. Shared release requirements remain open under their owning topics. `acceptance-records.json` records each accepted scope and its evidence; item completion does not approve product promotion. Run `npm run production:status` to validate all 767 unique IDs and batch memberships, reconcile recorded completion states and verify accepted source hashes. Changed or missing evidence cannot silently count as current completion; the command does not rerun tests or certify deployment.

## Verified database recovery

The supplied Supabase pooler works with the existing restricted roles. Application traffic uses transaction pooling on 6543; migration and native backup work use session pooling on 5432. The public schema now includes migrations 007 and 008. Neither the application role nor its password was replaced with the administrator account.

The user-approved native backup remains in ignored `.local/backups/`, with directory mode 0700 and file mode 0600. It includes potentially sensitive customer/authentication records. Do not attach it to a PR, test artifact or support message. The archive is not itself encrypted. The manifest contains row counts/hashes and schema/grant metadata; it contains no copied row values.

Commands require the existing private staging environment. No password belongs on a command line:

```sh
npm run backend:check
npm run backend:backup:check
PG_DUMP_BINARY=/opt/homebrew/opt/postgresql@17/bin/pg_dump npm run backend:backup
PG_BIN_DIRECTORY=/opt/homebrew/opt/postgresql@17/bin npm run backend:restore:rehearse
```

Use the appropriate PostgreSQL 17 binary path on another machine. Backup and restore commands require explicit modes, verify the database identity and restrict the archive location. The rehearsal creates its own password-protected local PostgreSQL cluster, verifies the archive digest, compares data/schema/grants, rotates only the clone identity and exercises forward migrations on the clone. It stops its own cluster and removes a successful clone. Failed diagnostics remain private. It never restores over hosted staging or production.

The successful rehearsal proves this archive is restorable. It does not establish production backup retention, encryption/key custody, point-in-time recovery or an end-to-end recovery-time objective.

## Repeatable local gates

```sh
npm run test:unit
npm run test:studio:data
npm run test:backend
npm run test:quality -- http api-contracts security load cart personalization payments session-sync content-security
npm run lint
npm run typecheck
npm run format:check
npm run security:static
VIZHA_SECURITY_BUILD_DIRECTORY=.next-quality-test npm run security:public
```

The test-catalogue seed verifies that stored `test-fixture` and `legacy-v1` documents match the checked-in invitation fixture. It rejects stale documents and rolls back partial inserts rather than rewriting a revision. Each backend, browser and quality command creates a fresh `vizha_test_<run identity>` database on the isolated local cluster at `127.0.0.1:55432`, applies the real migrations and seeds only synthetic data. Both application and direct connections must match that run identity without connection-string overrides. Existing local databases are preserved.

The generated database is removed after success or handled failure, including synthetic immutable order records; business triggers stay enabled throughout testing. Private ownership records under `.local/staging/test-runs/` let the next run reclaim a registered database after its process exits unexpectedly. Cleanup verifies the recorded database OID and owner and skips active processes. Unregistered or replaced databases are never deleted automatically. Cleanup evidence is retained separately from test outcomes, so successful cleanup cannot make a failed test pass.

Use separate checkouts for concurrent browser/quality runs because build output and temporary artwork files are still checkout-owned. The runners load private local test configuration and reject hosted targets. Browser authentication captures OTP delivery locally; payment/browser cases use synthetic fixtures without contacting real providers. Hosted financial test receipts remain separately retained for reconciliation. Approved encrypted-backup recovery rehearsals use private isolated recovery storage, not these synthetic fixtures. The load suite is bounded, closed-loop and local only; its two-minute default soak is a regression check, not hosted capacity or long-soak certification.

Install the scanner with `python -m pip install -r scripts/security/requirements.txt` in an isolated Python environment. The requirements include the compatible `setuptools` runtime needed by this Semgrep release's instrumentation. Semgrep must be available on PATH, in `.local/security-tools/bin/`, or through `SEMGREP_BINARY`. Only local rules run; metrics/version checks and the cloud token are disabled. The scanner validates its positive fixtures and rejects incomplete source coverage. Reports contain rule IDs, file paths and line numbers rather than matching credential text. Credential signatures do not detect every possible secret format.

## Protected staging deployment and hosted checks

The reviewed B24 application revision `4a031704f395593aab3ef313a336d5ce777e65ad` is deployed at `https://acceptance-b24--vizhainvite.netlify.app` (Netlify deploy `6afdddebcf02165b5a76b3d5`). Staging database identity and test-only provider configuration were verified before hosted testing. The original live deploy remains unchanged. Later B25/B26 source changes have clean CI evidence but are not yet installed on this preview.

Anonymous probes stop at Netlify team-login protection. Signed-in Chrome checks passed 21 HTTP contracts, 15 malformed-method/input rejections and 49 login/session/cart ownership assertions. Four database checks passed and both generated test accounts were cleaned up. See `implementation.md` and `performance-results/b24/` for exact scopes. No provider checkout or real inbox delivery is established by those checks.

```sh
npm run backend:hosted:check -- https://acceptance-b24--vizhainvite.netlify.app
node scripts/backend/tls-check.mjs https://acceptance-b24--vizhainvite.netlify.app https://api.razorpay.com https://api.resend.com https://iazmkcioiqbksdnuwukq.supabase.co
```

The first command verifies anonymous JSON contracts and deliberately fails if the hosting login gate answers. Use the shared browser probe inside an authorized signed-in staging browser for protected application acceptance; do not extract its cookies. The TLS command needs no login and performs certificate-verified TLS 1.2/1.3 handshakes only, with no HTTP payloads. It accepts credential-free HTTPS origins on port 443, bounds each connection to 15 seconds, writes `performance-results/hosted/tls.json` and exits nonzero on invalid input or a failed handshake. It does not prove internal service encryption, provider actions, certificate renewal or release approval.

The B26 application-to-pooler socket verifies TLS 1.3. The database-side `pg_stat_ssl` observation reports `ssl=false` on the separate pooled backend connection. Provider-side enforcement and internal-hop assurance remain open. Never infer end-to-end encryption from only the client socket, or plaintext client traffic from only the pooled backend observation.

## Hosted acceptance still required

Before accepting the first 90 topics:

- Run the reviewed source on clean Node 22 Linux CI and enforce required checks. A fresh local install/build pass is recorded separately.
- The full dependency audit passes after upstream withdrawal of GHSA-fc5q-39xc-vjpf; retain fresh audit and inventory evidence. Resolve the remaining Lighthouse performance failures without lowering budgets.
- Identify the staging deployment and release, install the reviewed artifact and verify HTTPS cookies, proxy trust, request deadlines, caching and correlation headers.
- Verify hosting IAM, WAF/rate limits, DDoS protections, DNS and protocol/fallback configuration through the actual hosting account. Application rate limiting does not establish those edge controls.
- Exercise provider test-account callbacks, delivery and uncertainty recovery against durable hosted storage and multiple instances.
- Record prior-artifact rollback, backup operations, long soak and failover results with realistic hosted resources.

No live payment, real email, hosting deployment, branch protection change or provider-account configuration was performed during B21. Each open requirement remains attached to its topic in the batch ledgers.

Checklist evidence consistency also runs as an independent PR workflow. A changed source dependency must reopen its acceptance record until relevant verification passes. A disposable negative probe confirms stale source hashes fail the check.

## Authentication lifetime inspection

`npx tsx scripts/backend/authentication-status.ts` performs a read-only, identity- and schema-checked inspection using the configured application role. It emits aggregate active/expired session and sign-in OTP counts, oldest expired age, and entries extending beyond seven days or five minutes from database time (with a one-minute clock tolerance). It never returns identifiers, tokens, OTP values, addresses or customer details. Excessive lifetimes and unavailable inspection both exit nonzero. Expired retained rows are reported separately; their presence alone does not prove access remains possible. The checker does not delete records or replace route-level expiry tests.

Run the command from an authorized private operator environment. Do not expose it as a public endpoint. Scheduling, operator ownership, alert delivery/recovery and retention decisions still require operational acceptance; a successful manual check does not establish those controls. Integration tests insert excessive, valid and expired fixture credentials inside a rollback-only transaction, verify detection and recovery, and verify no credentials were changed by inspection.

### Optional local capacity rehearsals

Use `VIZHA_CAPACITY_PROFILE=smoke npm run test:quality -- capacity` to validate the workload with five generated customers for one minute. The explicit profiles are `sustained` (100 customers for 30 minutes), `spike` (100 customers for two minutes, 500 for five minutes, then 100 for two minutes), and `soak` (100 customers for eight hours). These extended profiles are excluded from the default quality suite and CI. The runner allows the selected duration plus ten minutes for fixture setup, then stops its owned process group and removes its isolated database.

Each customer has a real local authenticated session and a separate cart. OTP delivery is captured locally; no provider messages, payments or refunds are sent. Measured traffic mixes catalogue, session, order-history and cart reads with revision-aware cart writes and seeded two-to-five-second think times. The harness leaves rate limits enabled throughout measurement. Catalogue traffic shares localhost's IP bucket, so throttling is recorded as a failure; it must not be bypassed to improve a capacity result.

Reports are written atomically to `performance-results/capacity-<profile>.json` with minute checkpoints, bounded latency histograms, per-operation p95 targets (300 ms reads, 500 ms writes), status counts and at most twenty sanitized failure samples. Interrupted or shortened runs cannot pass the selected profile. A successful smoke run verifies the harness only. Even a full local run does not certify hosting capacity, distributed-client limits, provider throughput, production availability or the release SLOs; those remain separate acceptance work.
