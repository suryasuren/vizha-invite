# Production engineering implementation

Target: all **767 applicable topics**, preserving the current visual design. Updated 18 November 2026. Work is incremental; this document does **not** certify the whole product as production ready or equivalent to another company's products.

Current verified implementation completion: **16 / 767**; **751 remain open**. The first three batches stand at **5/30, 2/30 and 9/30**. `npm run production:status` verifies the ledger and recorded source hashes. Whole-product release approval remains false.

## Tracking and completion rules

- [Implementation tracker](implementation-tracker.csv): one row for each of the 767 applicable topic IDs, its primary phase, baseline assessment, current work and remaining scope.
- [Original checklist](checklist-20-1024.csv): all 1,005 source topics, including the 238 exclusions, dependencies, acceptance criteria and production verification requirements.
- [Baseline audit](audit-2026-11-17.md): architecture, findings F01–F23, budgets and release requirements. This remains historical evidence; subsequent fixes are recorded here.

A topic is complete only after its applicable acceptance criteria and required verification pass. A shared fix may advance several topics; it does not automatically complete them. The baseline's 81 scoped verified topics still require regression coverage. Local tests do not substitute for hosted provider verification, recovery drills, manual accessibility testing or real-user measurements.

## Implementation sequence

Primary assignment counts sum to 767; cross-phase dependencies do not create duplicate topic rows. R8 is the final acceptance of all preceding work.

| Phase | Topics | Concrete work | Exit evidence |
|---|---:|---|---|
| R0 — Reliable checks | 33 | Repair fixtures/selectors; require complete reports; isolated backend/browser CI; contract, security and regression coverage. | Deliberate failures fail CI; valid fixtures; complete browser/profile coverage; required checks pass on a clean runner. |
| R1 — Security and contracts | 179 | Shared validation/errors; ownership; request deadlines and abuse limits; secret/dependency controls; focused module cleanup. | Malformed, foreign, stale and abusive requests rejected before effects; safe errors; endpoint contract and security tests. |
| R2 — Cart and data integrity | 76 | Authoritative saved versions; immutable purchases; transaction boundaries; schema/query review; concurrency and recovery. | Concurrent operations preserve exact saved/purchased content; no lost updates; query plans and migration tests. |
| R3 — Payment and delivery reliability | 138 | Durable reconciliation/outbox; worker leases/retries; private exports; idempotent delivery; refunds and storage lifecycle. | Crash/replay/reorder tests converge correctly; every purchased page delivered; uncertain work reconciles without duplicates. |
| R4 — Interface reliability | 75 | Existing error/loading states; editor lifecycle; navigation/focus/keyboard semantics; accessibility fixes that preserve the design. | Core journeys and failure recovery pass; manual accessibility evidence; visual comparison against approved references. |
| R5 — Performance | 101 | Reuse server-rendered data; bound catalogue/API payloads; measured image/font/JS improvements; cache/query tuning. | Valid-content cold/warm mobile/desktop reports meet audit budgets; no visual regressions; field measurements tracked separately. |
| R6 — Observability | 65 | Redacted structured logs; correlation; API/provider/job metrics; privacy-aware product events; SLOs and alerts. | Injected failures create actionable alerts; request-to-job investigation works; monitoring failure cannot break commerce. |
| R7 — Operations and maintenance | 100 | Environment separation; backups and restore; deployment rollback; cleanup schedules; data governance; dependency and code ownership. | Hosted configuration evidence; timed database/asset restore and rollback; retention/cleanup verified; no unresolved critical blockers. |
| R8 — Release | All above | Review the release artifact and migration compatibility; deployed smoke and operational watch. | All applicable gates pass with retained evidence. Live commerce remains disabled until the complete workflow is verified. |

Within each phase, implement one coherent change, exercise its failure cases, run relevant regression checks, review the diff, then update its topic evidence. Do not add an alternative technology merely because it appears in the source checklist.

## B01 — Checkout protection and trustworthy checks

Implemented:

1. Checkout loads the authenticated owner's committed cart under a row lock. Submitted IDs and saved versions must exactly match it. Client-submitted document/design content is replaced with the saved snapshot; missing, stale, duplicate, foreign or removed selections are rejected before payment creation.
2. Cart and payment preparation share invitation validation. Invalid layouts, identity/language mismatches, dropped pages/layers, nested page trees, excessive complexity and temporary image URLs are rejected. Normalization does not mutate caller data. Legacy basic invitations without a complete preserved layout must be reopened and saved before checkout.
3. Shared request-body reading enforces byte limits and a 15-second total deadline, handles disconnects/stalled cancellation, releases the reader and preserves the exact bytes used to verify webhook signatures. JSON media types are checked exactly.
4. Payment throttling now uses existing atomic PostgreSQL limits, with one expiring row per account/action instead of permanent per-time-bucket Blob records. Rejections include `Retry-After`. Existing expired-row cleanup can remove these records; scheduling that cleanup remains operations work. Historical Blob throttle records were not deleted.
5. Browser, visual and performance checks reject missing/blocked/empty evidence. Lighthouse budgets require all six route/profile combinations, finite metrics, valid content and category thresholds. General audits fail on accessibility findings in every phase. CI no longer ignores responsive/Lighthouse failures, and includes a high/critical dependency audit.
6. A separate CI job provisions an isolated local PostgreSQL cluster with separate application/migration roles, runs backend integration tests and the production-build desktop/mobile journey. Browser tests use fake payment configuration and intercepted provider flows. Child-process failures/signals cannot be reported as successful backend tests.
7. Duplicate request-reading and personalization-validation code was consolidated. The two baseline formatting failures were corrected. No dependencies, customer records or applied migrations were removed or rewritten.

### Verification

| Check | Result |
|---|---|
| ESLint, TypeScript, full configured Prettier check | Pass |
| `npm run test:unit` | 62 passed |
| `npm run test:studio:data` | 59 passed |
| `npm run test:backend` | 28 passed against isolated local PostgreSQL |
| Standard production build | Pass |
| Isolated production build and browser journey | Pass at 1440px and 390px |
| Malformed checkout content | Rejected before provider calls and before durable claims in unit tests |
| Saved checkout selection | Authoritative content, stale versions, duplicates, removal and foreign ownership covered by PostgreSQL tests |
| Shared payment throttle | Eight concurrent attempts admit exactly one; expired row reused; real browser requests return 409 for stale checkout and 429 with Retry-After for immediate retry |
| Request-body failure cases | Byte limits, forged Content-Length, exact UTF-8 bytes, stalled streams, never-settling cancellation, aborts and stream errors pass |
| Gate negative cases | Empty/missing/duplicate profiles, blocked results, missing/nonfinite/invalid metrics, runtime/content errors and low scores are rejected |

The browser suite exercises OTP, onboarding, persisted multi-page wording, save failure/retry, fresh-device restoration, removal, logout/login, purchase history, preview focus, payment UI duplicate-click prevention and reconciliation. Payment-provider responses are mocked; this is not a real payment or fulfilment certification. Browser evidence is written to ignored `performance-results/backend/`.

## B02 — Unavailable Studio design recovery

The production-build browser test reproduced `Cannot read properties of undefined (reading 'layers')` after an unavailable design was opened and the window resized. Selection helpers now return no current/selected layers until a document exists. The existing error screen, recovery link, disabled purchase controls, styles and markup are preserved.

The same test passes for unavailable numeric and malformed design IDs at 1440px and 390px. It verifies the existing error message, disabled preview/purchase buttons, resize safety and navigation back to invitations, then runs the complete commerce journey. No unhandled page errors were observed in that suite.

## B03 — Isolated quality checks, accessibility, lifecycle and request limits

Implemented and locally exercised:

- Approved contrast changes: home captions `#847478 → #807074` and `#7e6769 → #7a6365`, catalogue ending `#726d6b → #6f6a68`, and help number outlines `.28 → .6` opacity. User explicitly approved these changes. Login errors are now associated with the invalid field; accessible names include their visible labels.
- Quality runner builds into `.next-quality-test`, allocates its own port, seeds the isolated local database, temporarily installs fixture assets without overwriting existing assets, and cleans up owned processes/files. CI provisions the database and requires all suites. Production credentials are replaced with fixtures; email delivery is captured or explicitly mocked.
- Real account sessions are used for motion checks. Stale design IDs/selectors and unsupported fixture language assumptions were repaired. Asynchronous text insertion is awaited. The single-language fixture tests unchanged-language stability, not multi-language switching.
- Search modal handlers are delegated once to their stable container, fixing retained DOM after repeated opens. BrowserScope releases every resource even when an exit/cleanup callback throws and cannot delete another controller's newer exposed service.
- PostgreSQL rate limits cover catalogue reads, cart reads/writes, profile writes and order history. Limits use authenticated identity or a trusted deployment-supplied IP, ignore spoofed forwarding headers, return `Retry-After`, and reject writes before mutation.
- Guest cart initialization checks the public session endpoint before requesting protected cart data. Sign-in refresh and sign-out clearing are tested. Storefront pages reuse their exact server catalogue snapshot and fetch only later pages; repeated/empty continuation responses fail explicitly.
- Header emblem and catalogue lotus use Next image optimization at their displayed sizes. Original artwork and CSS dimensions are preserved. No source image was replaced.
- Lighthouse retains performance/category thresholds. Staging deliberately skips only production crawlability scoring and separately requires both noindex headers and robots exclusion; all other technical SEO audits remain. These reports do not certify production indexing.

Verification on the final B03 browser build:

| Check | Result |
|---|---|
| HTTP/security/cache/route checks | 3 passed |
| Desktop/mobile route accessibility audit | 24 passed |
| Chrome/Firefox/WebKit navigation | 18 passed |
| Three-browser motion and reduced-motion checks | 48 report rows passed (42 scenarios plus 6 timing measurements) |
| Behavior, retained DOM/heap and monitoring regression | 14 passed |
| Responsive route/browser/viewport combinations | 132 passed |
| Mobile notification accessibility/dismissal/cleanup | Passed in Chrome, Firefox and WebKit |
| Delayed cart CSS navigation and compact cart | Passed in all three browsers at 320, 390, 430, 540 and 768px |
| PostgreSQL backend integration | 29 passed |
| Production-build authenticated commerce journey | Passed at 1440px and 390px; providers captured/mocked |
| Lint, TypeScript, formatting, Studio domain | Passed; Studio domain 59 checks |
| Image-delivery visual comparison | Home/catalogue at 1440px/390px retain identical screenshot dimensions; 19–67 pixels differ per image at pixelmatch threshold 0.1 (under 0.004%). This is a scoped comparison, not a whole-product visual certification. |

The accessibility audit retains raw axe findings. For two small mobile Studio artwork targets it verifies the actual corresponding native Layers button is at least 24×24px, enabled, named, and selects the same artwork object before recording WCAG 2.5.8's Equivalent exception. Other target-size failures remain failures. Manual assistive-technology testing remains outstanding.

**The complete quality gate still fails performance.** The latest six Lighthouse profiles have valid content and pass accessibility, best-practices and applicable technical SEO checks. Performance scores: home mobile 80/desktop 99, catalogue mobile 77/desktop 97, Studio mobile 65/desktop 70. Mobile LCP and Studio layout shifts remain above budget. These failures are retained, not waived. Earlier responsive timeouts did not recur in the latest complete 132-case run; no separate root-cause fix is claimed.

Evidence is under ignored `performance-results/` (quality suites, optimized reports, navigation, motion, regression, responsive, budgets and image comparison). No GitHub clean-runner, deployed provider, field-metric or production readiness pass is claimed.

## B04 — Transactional delivery intent and bounded worker

Forward migration `007_delivery_jobs.sql` adds one durable job per immutable order item, backend-only RLS/grants and indexes for ready/expired jobs. It was applied **only to the isolated local test database**. Existing migrations and purchase snapshots were not rewritten. Apply the forward migration before deploying code that reconciles payments.

Live captured payments enqueue their jobs in the same PostgreSQL transaction that records payment state and removes matching purchased cart copies. Duplicate/reordered confirmations cannot create additional jobs. Test payments do not enqueue delivery. Refunds cancel queued/leased work; work already crossing the provider boundary becomes uncertain.

Workers claim with `FOR UPDATE SKIP LOCKED` and a unique lease token. Token, lease expiry and current paid/live order state fence the transition to sending. Preparation has a 90-second deadline and sending a 30-second deadline within a 180-second lease. Preparation failures back off and stop after five attempts. Sending is committed with a message SHA-256 before calling the provider. Provider acceptance is recorded separately from actual delivery; lost/expired acknowledgements remain uncertain and are never automatically resent.

`processDeliveryJob` reads the recipient and complete document from the immutable purchase, validates every page/layer, rejects recipient/item substitution, and uses a stable job-based provider key. The renderer/sender adapters remain injectable. Current tests capture both; there is **no deployed live delivery worker or scheduler**. At the B04 checkpoint the job stored a payload digest, not a durable rendered payload (B08 adds a private prepared-message store); private exports, persisted prepared packages, reconciliation commands/events, provider verification, restart-process drills and worker hosting remain required before live fulfilment.

`npm run backend:delivery:status` is read-only by default and reports aggregate counts, readiness, expired leases and age without customer identifiers or payloads. The explicit `--recover-expired` option recovers at most 100 expired jobs per invocation; concurrent recovery skips locked rows. It never resends uncertain jobs. Do not interpret an empty queue as proof of a healthy scheduler.

Local database tests cover rollback, live/test separation, duplicate capture, concurrent claiming, lease expiry/token replacement, stale send/acknowledgement rejection, retry exhaustion, ambiguous provider outcomes, refunds during rendering/sending, exact purchased wording/page retention, recipient substitution, abortable deadlines and bounded recovery. No real provider request was made. The complete PostgreSQL suite now passes 40 tests, including ten outbox/worker scenarios. The final production-build authenticated browser journey passes at both 1440px and 390px after migration 007. The unit suite passes 68 tests, Studio domain 59, and lint/type/format checks pass. A TypeScript unused-local/parameter scan also passed.

## B05 — Authenticated browser coverage and recovery fixes

The retired personalization/cart/payment migration fixtures now exercise the real captured-OTP login and isolated PostgreSQL cart APIs. The current imported two-page Tamil design replaces the retired demo design. Unsupported requested languages are verified to fall back to Tamil; this does **not** claim six-language template coverage. Tests assert server snapshots and versions, independent copies, reload/history, contact/invoice state, error/retry paths, duplicate submits, Studio handoff, keyboard focus and accessibility. Browser groups stop at their first dependent failure and retain the diagnostic report.

Two reproduced product defects were fixed without restyling: failed focus refreshes now notify the cart page so it shows its existing retry state; successful quick saves restore focus only after re-enabling the confirmation button. The obsolete wording-storage stub was removed. Public test commands now use the isolated production-build runner rather than an assumed external preview server.

Verified: 27 personalization scenarios and 21 cart scenarios across Chromium/Firefox/WebKit; payment cancellation/failure/retry/verified success/reload/outage/price-change checks at 390px and 1440px. The combined 11-suite run also passed HTTP, navigation, cart navigation, notifications, accessibility, regression, motion and responsive checks. Unit coverage includes failure/recovery/disposal of the cart focus refresh. Tests use captured OTP delivery and fake payment responses; no live provider certification is implied.

## B06 — API correlation, safe logs and transaction cleanup

Production API handlers now generate their own UUID reference and return `X-Request-ID`. Async-local context keeps concurrent requests separate. One structured completion event records the fixed operation, response status, duration, outcome and optional bounded failure category. No request URL/query, headers, cookies, body, user identity, provider payload, arbitrary exception text, stack or SQL is serialized. Unknown failures return a safe message and matching support reference. Handled failures share the same reference. Logging failures cannot turn a completed response into an error or retry.

The wrapper preserves response bodies, status, cache policy, retry headers and separate authentication cookies. Unit tests cover concurrent correlation, spoofed inbound IDs, sensitive error contents, handled/unhandled failures, invalid responses and a throwing logger. Production-build HTTP tests verify generated references across eight successful/rejected API cases, while authenticated browser journeys verify cookie behavior. This is a request-correlation foundation, not distributed tracing or a configured monitoring/alerting service.

Transaction cleanup now discards a pooled connection if rollback fails, preserving the original operation error. Five focused tests cover success, action failure, failed rollback, ambiguous commit without automatic replay and failed BEGIN. The complete backend suite passes **45 tests** against the isolated test setup. At this checkpoint the unit suite passed **74 tests**, Studio domain **59**, and lint/type/format checks passed. Further image experiments are tracked separately.

## B07 — Stable Studio loading and measured image delivery

Studio now server-renders its final toolbar controls and page-strip container, reuses a server catalogue snapshot for the requested public design, and preloads the first artwork only for a new invitation. The empty canvas no longer paints a shadow before it has dimensions. The focused loading check fell from 0.124/0.259 mobile/desktop CLS to 0.001/0.037. Original invitation canvas, preview and export sources remain full resolution. Small page-strip thumbnails use responsive delivery; thin rules remain original because re-encoding a 1×420px rule produced a browser decode failure. The corrected build passed all 132 responsive cases, 24 accessibility cases and both loading profiles.

The home occasion sprite uses responsive image delivery at its existing dimensions. Studio's empty metadata description was filled in. No layout, typography, spacing or artwork source was redesigned. Exact pixel comparison against `before-b07` currently passes 27 of 38 screenshots; the other 11 retain dimensions but differ in optimized sprite/thumbnails and small rendering details. This is **not** an all-page pixel-identical pass. A shared CSS bundling experiment was removed because it provided no meaningful performance gain.

Before the thin-rule correction, Lighthouse scores were home 81/99, catalogue 77/98, Studio 75/91 (mobile/desktop). All six CLS measurements were below 0.1, but mobile LCP remained approximately 5.1s/6.0s/9.2s. The performance gate remains red. The 18 November full regression run passed HTTP, loading, accessibility, payments, cart, personalization, navigation, delayed cart navigation, notifications, regression and motion. Responsive checks caught the thin-rule decoding defect; it is not waived.

## B08 — Durable encrypted prepared messages and cancellation

The delivery worker now requires a private payload store. It reads a previously prepared message before rendering, validates its purchased item and recipient, atomically inserts a new message, and reads it back before crossing the send boundary. A lost storage acknowledgement can retry the exact stored message without rendering again. Storage failure prevents sending. Unknown provider outcomes remain held for reconciliation and cannot be automatically resent.

The store uses AES-256-GCM with random IVs and authenticated environment/job/key identifiers, immutable insert semantics, separate staging/production namespaces, bounded messages and attachments, and versioned key IDs. Explicit retained keys allow reading old records after a key switch; unknown/altered key IDs, swapped job ciphertext, corruption and wrong keys fail closed. Netlify Blob storage is the hosted adapter; local encrypted files are an explicit isolated-test adapter. No hosted bucket or live worker was provisioned or exercised. Key management, retention/deletion, object backups and recovery still require deployed evidence.

Worker cancellation now reaches the email request and its bounded acknowledgement read. Malformed, oversized and stalled provider responses cannot be reported as accepted. Rendering cancellation closes its Chromium context and aborts artwork fetches; initialization failures also release the context. An offline render produced both original-resolution PNG pages and verified their QR codes without sending email.

Local verification: 84 unit tests and 59 Studio domain checks passed after the cancellation changes. The backend suite passed 47 tests with the durable store, including storage acknowledgement loss and unreadable-storage fencing; the versioned-key format is also covered by focused unit tests. The final backend suite, lint, TypeScript, formatting and standard production build passed; the authenticated production-build journey also passed at 390px and 1440px. See [delivery recovery contract](delivery-recovery.md) for the boundary and remaining release work.

## B09 — Bounded expired-record cleanup

Expired authentication sessions, OTP records and request-limit rows are deleted in bounded batches (default 1,000; maximum 10,000 per table) using ordered `FOR UPDATE SKIP LOCKED` candidates. Concurrent cleanup skips locked rows, and an active renewal is preserved rather than deleted from a stale snapshot. The existing cleanup CLI now shares this tested implementation and emits only aggregate counts or a safe failure reference.

The isolated PostgreSQL suite passes 48 tests, including concurrent cleanup, lock/renewal safety, repeat execution, valid-record retention and invalid batch sizes. The standard build, lint, TypeScript and formatting passed. The authenticated production-build browser journey passed at 390px and 1440px. No hosted cleanup schedule was enabled; customer/export retention policy and hosted operational evidence remain outstanding.

## B10 — Cross-tab authentication invalidation

Sign-in and sign-out publish an opaque random invalidation token through BroadcastChannel and local storage. Other tabs immediately hide the old page, dispose pending requests and leave guards, and reload to obtain the current server-authorized state. A token cannot grant authentication or carry private data. Storage events provide a fallback; focus and back/forward restoration detect missed signals. The publishing tab ignores its own message, preventing competing reload/navigation paths.

A previously authenticated cart also invalidates its page on session expiry, rejected writes or an account-owner change. Guest initialization does not reload. Disposed mutation queues cannot issue a later write. No layout, typography, spacing or artwork changed.

Local unit coverage verifies transport deduplication, self-notification, unavailable browser capabilities, restored pages, cleanup, owner changes, revoked writes and queued-write disposal. All six sign-out cases (Chromium, Firefox, WebKit; messaging and storage fallback) pass against real isolated sessions, clearing both saved-cart UI and unsaved private Studio wording without a leave dialog. All 21 cart and 27 personalization scenarios passed across the three browsers. Navigation passed 18 scenarios on rerun; an earlier WebKit run logged intermittent prefetch access-control errors during reload/history navigation, retained as an unresolved intermittent finding. This does not certify hosted session policy or remote-device revocation.

## B11 — Canonical query and UTF-8 request contracts

Catalogue and order-history pagination now share a strict decimal-page contract. Duplicate parameters, empty values, numeric coercions (hexadecimal/exponent notation), malformed category slugs and values outside 1–10,000 return 400 `INVALID_QUERY`. They are rejected before database work. Error responses retain no-store and server-generated correlation headers.

General JSON requests, payment requests and signed payment events share fatal UTF-8 decoding; corrupt bytes cannot silently become replacement characters in saved customer content. Valid multilingual text and intentional replacement characters are preserved. Webhook authentication continues to use the original raw bytes before parsing; a correctly signed corrupt event is rejected without a durable processed-event claim.

Verified: 50 backend tests at the B11 checkpoint, 15 production HTTP rejection cases, unit webhook byte/signature/deduplication checks, lint and TypeScript. This is scoped contract coverage; it does not certify every API request/response schema.

## B12 — Trusted one-job worker and shutdown handling

A trusted CLI now composes the PostgreSQL job processor, Chromium original-resolution renderer, immutable encrypted payload store and Resend sender. Its default invocation performs no work. `--check` validates explicit environment-prefixed configuration and database identity/schema without sending or writing payloads; it does not verify hosted provider/storage access. `--process` requires an explicit enabled worker and handles at most one paid/live job. The production backend release gate remains required, and application live checkout remains disabled.

Staging always uses the sender's test mode and an allowlisted recipient. Production and staging require separate sender credentials, Blob sites/tokens and payload keys. Retained keys are bounded and cannot reuse authentication/payment/current keys. External workers can supply explicit Netlify Blob site/token credentials. None were configured or exercised against hosted services.

SIGTERM/SIGINT propagate cancellation through rendering and provider work. Cancellation before claiming consumes no attempt; preparation interruption preserves retryable work; a provider-boundary interruption stays uncertain for reconciliation. Browser/database resources are released. Default-command safety and isolated PostgreSQL shutdown cases pass. The integrated rehearsal passed: three different purchased invitations rendered six original-resolution PNGs (including QR verification), reopened three encrypted payloads, and reached the captured sender once each. A further worker invocation was idle. No email was sent. The full backend suite passes 51 tests; current unit coverage is 89 after removing two superseded in-memory-ledger tests. Studio domain coverage remains 59; lint, formatting, production builds and targeted strict TypeScript checks pass.

The unused generic `deliverOrder`/in-memory-ledger path and its superseded test-only helper were removed. Production processing has one durable PostgreSQL authority. Multi-item delivery and uncertain-outcome behavior are verified through that authority instead.

## B13 — Native database backup and restore rehearsal

The backend gate now exports a consistent read-only PostgreSQL snapshot, creates a native custom-format backup, and restores it transactionally into a uniquely named temporary database on the isolated local test cluster. It compares every public table's row count and ordered SHA-256 content fingerprint, columns/defaults, constraints, indexes, effective ACLs and row-security policies. PostgreSQL's equivalent implicit/explicit owner grants are normalized before comparing permissions.

The test rotates the restored database identity and verifies that the old expected identity is rejected, the new identity is accepted, application reads still work, and forbidden catalogue writes remain forbidden. Temporary database and backup files are removed. The command uses private temporary storage and passes credentials through the child environment, never command-line arguments or diagnostic output. Evidence is initialized as incomplete so a failed run cannot retain a stale pass.

Verified locally: all **23 tables** matched; the latest fixture archive was approximately **1.37 MB**, restored in **537 ms** (total measured work **1,405 ms**). All **52 backend tests** pass. These are tiny local fixture measurements, **not production RPO/RTO estimates**. Hosted snapshots/PITR, encrypted off-site backups, object-store recovery, secret custody, retention and a representative production-scale restore/rollback drill remain required. No hosted database was read or changed.

## B14 — Per-request script nonces

HTML responses now receive a cryptographically random per-request script nonce through Next Proxy. Incoming nonce/CSP headers are overwritten. Next server rendering applies the matching nonce to its scripts; HTML is dynamically rendered and private/no-store so nonces cannot be reused from a shared static cache. The script policy removes `unsafe-inline`, uses `strict-dynamic`, and permits development evaluation only in development. Existing dynamic artwork styles retain their separate inline-style permission. API/asset responses use a non-executable fallback policy.

Parser-inserted untrusted scripts and inline click handlers are blocked in Chromium, Firefox and WebKit, while a correctly nonced script executes. The probe verifies nonce rotation, spoofed-header rejection and normal navigation. Automation evaluation is deliberately excluded as an injection mechanism because DevTools can bypass CSP checks. Accessibility helpers use the current page's nonce; browser contexts do not globally bypass CSP.

The initial focused production run passed HTTP, checkout, notifications, navigation and cross-tab state checks. Corrected HTML-injection probes pass in all three engines. The full run passed HTTP, 24 accessibility cases, navigation, cart navigation, notifications, payments, cart, personalization, cross-tab sessions, integrated delivery, motion, regression and loading checks. Its old security-probe harness failure and one Firefox shipping initialization error are retained in `performance-results/b14/full-regression/`. The corrected security probes and all 132 responsive cases pass on rerun; the intermittent initialization failure did not recur and its cause is not claimed fixed. Error capture now retains Firefox Error details, and responsive checks require page initialization before reporting a pass. Lighthouse remains red: mobile scores are 82/77/75 for home/catalogue/Studio, with LCP about 4.9s/5.9s/9.3s; desktop scores are 98/98/92. No layout, typography, spacing or artwork was changed. Hosted Next/Netlify nonce propagation and real provider checkout remain release verification requirements.

## B15 — Backend command and fixture type checks

The standard `typecheck` command now also runs the strict inherited TypeScript configuration over backend commands and all TypeScript tests/helpers. Previously the app configuration excluded those entry points. The standalone backend CI job also requires that check before database setup. Renderer/storage boundary types were made explicit where the new worker composition exposed inference gaps.

Both app and backend type checks pass locally. The gate supplements runtime tests and does not constitute SAST or a GitHub clean-runner pass.

## B16 — Bounded payment responses and reconciliation contracts

Payment-provider reads now have a single 12-second deadline across response headers and body, a 1 MiB byte bound independent of Content-Length, fatal UTF-8 decoding and an object-envelope requirement. Unread rejection bodies are cancelled without waiting on a broken cancellation promise. Failures return one safe 502 message and never automatically repeat an order-creation POST.

Reconciliation validates payment collections and entries before paid-record writes or status callbacks. Foreign order/currency/amount entries, duplicate payment IDs, invalid captured/refund fields and unknown order/payment states fail closed. The regression first reproduced an accepted malformed collection, then passed after the fix. Coercible array identifiers are rejected before provider calls. Signed webhook envelopes reject null, scalar, array and malformed event types with 400 and no processed-event claim; valid unsupported event types remain acknowledged without effects.

The field contract was checked against [Razorpay's order-payment API](https://razorpay.com/docs/api/payments/fetch-payments-orders) and [refund webhook examples](https://github.com/razorpay/markdown-docs/blob/master/webhooks/refunds.md). Focused verification passes 21 payment tests, covering body size/encoding, header/body stalls, never-settling cancellation, no POST replay, malformed collections, foreign/duplicate entries, identifier types and webhook envelopes. The isolated backend suite passes 52 tests. The isolated production build passes HTTP and payment journeys at 390px and 1440px; lint, formatting and both TypeScript checks pass. No UI, live provider setting or hosted data changed; real-provider operational verification remains outstanding.

## B17 — Inactive controllers and scoped page cleanup

Removed the retired FAQ-search, legal-table-of-contents and About-language-animation branches after checking the rendered views and source references. Their selectors no longer exist in the current UI. The hidden, unreachable FAQ empty-state markup and conditional audit steps for the retired controls were also removed. Initial new test attempts targeted these absent controls; those harness failures are retained and are not described as product defects.

Active storefront rail, catalogue search/sort/filter, finder and theme-picker listeners now use the existing BrowserScope cleanup. Optional targets remain safe, and disposed controllers cannot leave listeners on retained nodes. The actual privacy-page data-clear control prevents concurrent clears while another tab blocks IndexedDB deletion and avoids stale notifications after route disposal. Existing confirmation, wording, geometry, typography and artwork are preserved.

Verification: 21 navigation cases across Chromium/Firefox/WebKit, including cancellation, blocked-database recovery and preservation of unrelated browser storage; all 24 accessibility, 132 responsive, motion and regression cases passed. The regression includes 100 search-modal cycles. Exact screenshot comparison to B14 passes 36 of 38 captures; all dimensions match, with 69 pixels differing in the desktop login error capture and 60 in a mobile preview. All information-page captures are identical. Unit coverage is 99 passing checks; Studio domain coverage is 59. Lint, formatting and both TypeScript checks passed at this checkpoint.

## B18 — Dependency and configured-service evidence

On 18 November 2026, `npm audit --audit-level=high` reported 14 high-severity affected dependency entries arising from [GHSA-fc5q-39xc-vjpf](https://github.com/advisories/GHSA-fc5q-39xc-vjpf), the picomatch repeated-extglob denial-of-service advisory. The installed tree contains picomatch 2.3.2 and 4.0.7 through lint tooling. The registry's latest published version was 4.0.7; the reviewed advisory lists no patched release. The complete dependency gate remains failing, with no allowlist, forced framework downgrade or claimed remediation. `npm audit --omit=dev` reported zero known vulnerabilities in the production dependency inventory; that is not a proof of runtime exploitability or bundled-code safety.

The configured Razorpay Test Mode credentials passed a read-only order-list request; the local encrypted payment store is readable, and a webhook secret is present. No order/payment/email was created, and webhook registration, real callbacks and hosted durable storage remain unverified. The configured hosted staging database initially failed with `ENOTFOUND` before authentication. Follow-up DNS checks found no IPv4 record (`ENODATA`) but a valid IPv6 record; a direct IPv6 TCP check failed with `EHOSTUNREACH`. This identifies an unreachable IPv6-only endpoint from this machine, not evidence that the project is missing. The staging session-pooler host/port is needed for the next read-only check, consistent with [Supabase connection guidance](https://supabase.com/docs/guides/database/connecting-to-postgres). No hosted database data, schema or role permissions changed. Isolated local integration results remain separate from this failed hosted check.

## B19 — Release-schema readiness

Readiness now compares every required migration's SHA-256 identifier with the release manifest, rejecting missing or changed migrations while accepting later forward additions. The public health response remains only ready/unavailable, private/no-store, with no schema or credential details. The backend diagnostic and delivery worker run the same check before reporting readiness or claiming work.

Migration 008 adds a read-only `release_schema` view exposing only migration names and checksums. The application still cannot read or modify the underlying migration ledger, and cannot write through the view. Existing applied migrations were not edited. The isolated migration runner grants this limited view access; **008 has not been applied to hosted staging or production**. Apply the reviewed forward migration before releasing code that depends on this readiness contract.

The checked-in manifest is included in the application build. `npm run backend:schema:check` rejects stale source/manifest pairs before a standard production build. After reviewing a new forward migration, regenerate it with `node scripts/backend/schema-manifest.mjs --write`; review both files together. Backend tests cover manifest completeness, real application-role permissions, missing/altered/forward migration records and unavailable database health responses. The restore rehearsal now also compares view definitions/grants and verifies schema readiness through the restored application role. Verified: all 55 backend tests pass; native restore matches 23 tables and the metadata view, including grants. Standard production build, HTTP/security probes, lint, formatting and app/backend TypeScript checks pass. The migration is tested locally only; hosted schema, release and rollback acceptance remain open.

## B20 / Batch 01 — API contracts, retries and session acceptance (30 topics)

Work is now partitioned into **25 batches of 30 and one batch of 17**, covering all 767 applicable IDs exactly once. [batches.json](batches.json) fixes membership; [batch-01.csv](batch-01.csv) gives each of the first 30 topics its own acceptance condition, concrete local evidence and remaining production verification. Batch 01 is active. Local passes do not mark any topic or the batch production-complete, and original checklist gates remain in force.

The first batch covers API design/contracts, pagination, error handling, idempotency, webhooks and sessions. Shared Zod DTOs now validate the wire representation of all 18 supported production operations, including serialized database dates and strict response envelopes. Profile/cart schemas are shared with their existing domain handlers; payment request envelopes reject malformed identifiers and shapes before provider work. Existing session, cart and checkout success fields are preserved, including a null coupon from the current browser client. Contract failures return safe private 503 responses with correlation IDs; diagnostic input is not exposed. Separate Set-Cookie headers remain intact.

Public error codes now have one registry. Backend default codes reflect their status, payment errors include additive codes, rate errors retain Retry-After, and unknown provider authentication codes cannot become arbitrary public values. Redundant JSON response helpers were removed. A compatibility test caught an overly narrow email-error allowlist during development; the existing EMAIL_TEST_RECIPIENT response was restored and the regression passes.

[The generated OpenAPI document](../api/openapi.json) contains 18 operations and 24 schemas with auth, request/response, body bound, cache, timeout, pagination and retry policies. Standard builds reject source/spec drift. Unit checks cover all route files or explicit exclusions and resolve local references. The current URL surface is documented as compatibility version 1; framework HEAD/OPTIONS/405, disabled auth paths and the development-only email route have explicit behavior. A local additional check against the official OpenAPI structure schema passed with its meta extension statically bound to JSON Schema 2020-12; that check does not assert format annotations and is separate from the committed build/reference checks.

New real PostgreSQL tests cover 52 catalogue results and 21 orders across page boundaries, deterministic ties, lookahead, empty high pages, archived/unknown categories and separate owners. Fixtures roll back. Session tests verify the seven-day lifetime and expired-cookie rejection through protected routes. Webhook tests prove that reconciliation failure does not create a processed-event marker and concurrent retries retain one immutable event record; existing SQL tests cover unique business effects. Reconciliation may run more than once during races; no exactly-once network claim is made.

Verification: **106 unit tests, 57 backend tests and 59 Studio domain checks pass**. The isolated production build passes HTTP checks and eight API contract scenarios, 21 cart and 27 personalization cases across three engines, mobile/desktop checkout at 390px/1440px, and all six Chromium/Firefox/WebKit cross-tab logout cases. The normal production build, lint, formatting and app/backend type checks pass. At B20, the backend GitHub workflow included the specification, unit and production HTTP/API gates but had not yet run on a clean GitHub runner. Evidence is archived under `performance-results/b20/`. No UI source, styling, artwork or visual behavior was changed in this batch.

Hosted acceptance remains open: staging currently uses an unreachable IPv6-only database endpoint; a trusted session-pooler endpoint is still needed. Actual HTTPS cookies, trusted proxy/edge budgets, deployment deadlines, hosted stored-data compatibility, real provider callbacks and recovery, durable multi-instance storage, rolling deployment/rollback and CI evidence remain topic-specific gates. Production checkout stays disabled. B20 does not certify those controls from local fixtures.

## B21 / Batches 01–03 — hosted database recovery, security gates and shared HTTP

The active scope is the first **90 fixed topics** in [batches.json](batches.json). [Batch 01](batch-01.csv), [Batch 02](batch-02.csv) and [Batch 03](batch-03.csv) retain topic-specific evidence and remaining acceptance. No production-complete count is inferred from passing local tests. At the B21 checkpoint: **0 production-complete, 181 in progress, 49 baseline verified awaiting final acceptance, 537 queued**; total 767.

The supplied Supabase pooler now works with the existing restricted application role on port 6543 and the migration role through the session pooler on 5432. Passwords were preserved in the ignored private local environment. Hosted database identity, role and schema checks pass. Following explicit user approval, a consistent native PostgreSQL 17 public-schema backup was saved under private `.local/backups/` with restricted permissions and no upload. Migrations 007 and 008 were then applied to hosted staging without rewriting earlier migration checksums.

The actual pre-migration staging archive restores into a disposable password-protected PostgreSQL 17 cluster. All **22 table counts/data hashes, columns, constraints, indexes, policies, views and grants match**; the clone rejects the old deployment identity, accepts its rotated identity, preserves application-role restrictions and forward-migrates through 007/008. The comparison normalizes timestamp rendering to UTC and restores the caller's timezone. Local regression explicitly tests a different restore timezone. Native archive restore timing does not establish a production RTO. Backup retention, encryption/key management and operational recovery remain open; the native local dump is not itself encrypted.

`src/lib/browser/http.js` now centralizes first-party JSON transport for login, cart, catalogue, orders and checkout. One bounded deadline covers headers/body/backoff; responses have byte and UTF-8 limits; caller abort and route disposal cancel work. Only safe GET reads retry transient network errors or 429/502/503/504, with exponential full jitter and Retry-After as a minimum. Mutations never replay automatically. Existing UI markup, typography, spacing and artwork were not changed in this batch.

Renderer assets now require the exact project storage origin and public artwork bucket, validated metadata, MIME, byte limit and checksum. The publisher's project guard understands verified Supabase pooler URLs. Deterministic adversarial tests cover 2,000 altered HMAC inputs, 2,000 invalid payment envelopes and hostile renderer destinations. PostgreSQL fault injection kills only the test client's connection and proves rollback plus pool recovery. Five new dynamic HTTP scenarios test two-user ownership, missing/foreign/cross-site origins, stored markup/corrupt input, private file exposure and SQL-shaped pagination.

The focused Semgrep gate checks seven local rules against positive fixtures, scans every owned source file, rejects scanner errors/omissions and scans built public assets for credential signatures. Metrics and cloud upload are disabled, and evidence retains only rule/file/line metadata. This is scoped SAST and signature scanning, not a comprehensive penetration test or proof that all secrets are absent. GitHub workflows pin action commits; dependency auditing is now an independent failing job so it cannot prevent unrelated tests from running. Backend CI includes HTTP contracts, dynamic security and bounded load. Clean GitHub execution and branch-required checks remain unverified.

Verification: **116 unit tests, 59 PostgreSQL tests and 59 Studio domain checks pass**. Nine selected production-build suites pass: HTTP, API contracts, dynamic security, six load phases, cart, personalization, payments, cross-tab sessions and CSP. Cart (21 cases) and personalization (27 cases) run in Chromium, Firefox and WebKit; checkout runs at 390/1440px; session invalidation passes six transport/engine combinations. A fresh source copy without private environment files passes lockfile installation, production build, 116 unit tests, lint and both TypeScript checks. This local clean-copy test used Node 26.7 and does not substitute for Node 22 Linux CI.

The project example configuration identifies `https://vizhainvite.netlify.app`. Unauthenticated read-only checks confirm valid HTTPS, HTTP/2, HSTS, safe cache policies and current public response shapes, but health/session/payment-config responses all lack the current request-correlation header. The hosted parity gate therefore **fails**. Its environment/release identity is not established; no hosted login, payment, email or deployment was attempted. The URL's availability is not evidence that the current changes are deployed.

Evidence is retained under `performance-results/b21/`, with current restore/security/hosted reports also under their named directories. The full dependency audit still reports **14 high** tooling dependency entries from GHSA-fc5q-39xc-vjpf; the refreshed runtime-only inventory reports zero known vulnerabilities. Fresh Lighthouse results remain failing: mobile home/catalogue/Studio scores **81/77/75**, with LCP **4.97/5.94/9.16 seconds**; desktop scores are **99/97/92**. The final six-phase local load gate passes **1,800 requests**, including a two-minute short soak; application connections remain bounded at four including the observer. No exception, forced framework downgrade or relaxed performance threshold is used to mark acceptance complete. See [staging acceptance commands and remaining gates](staging-acceptance.md).

## B22 — Individual control acceptance and clean CI

The user approved closing each item against its own relevant requirements. Code controls require verified implementation and production-build/clean-CI evidence; operational controls require evidence from the deployed environment. Shared product requirements remain assigned to their owning topics. Item completion does not approve product promotion.

[Acceptance records](acceptance-records.json) record each completed scope, implementation digests, verified commit and evidence. Topic 762 (SAST) is now **production implementation complete**: clean Ubuntu/Node 22/Python 3.12 CI verifies all seven detection fixtures, scans all 215 owned source files and 456 built/public files, and retains redacted evidence. Its earlier scanner startup failure correctly blocked the job. The scanner's instrumentation required `pkg_resources`; the compatible setuptools runtime is now pinned alongside Semgrep. Wider security review (761), dependency audit (764), hosted environment (776) and release pipeline requirements (778–780) remain open.

The public error registry now freezes its nested status lists, and runtime response validation rejects code/status mismatches. Authentication aliases cannot force an OTP error code onto an incompatible status. Tests exercise every registered code and allowed status plus incompatible status pairs; invalid output becomes a safe correlated 503. All **117 unit tests** and **59 PostgreSQL tests** pass locally, as do production HTTP/contracts/security and the authenticated desktop/mobile journey.

The dedicated browser journey contained outdated checkout fixtures: missing required details caused 400 before it could exercise stale-cart 409 and rate-limit 429. Valid stale payloads now reach the intended boundaries without provider calls. Nine new real-browser recovery cases pass across Chromium, Firefox and WebKit: Retry-After waits at least one second before a successful GET retry, a failed logout POST is not replayed, and leaving the account route cancels pending backoff.

[Draft PR #1](https://github.com/suryasuren/vizha-invite/pull/1) contains the reviewable implementation and clean CI gates. The original working directory and private configuration are preserved. No merge or deployment has been performed. Source evidence is archived under `performance-results/b22/`; later item closures will be recorded individually rather than inferred from the overall workflow result.

Five individual implementations met their recorded acceptance at the initial B22 checkpoint: **762 SAST, 391 Centralized Error Codes, 387 OpenAPI Specification, 277 Exponential Backoff and 278 Jitter**. The tracker contains 767 unique items. Later source changes explicitly reopen affected records for CI revalidation. The OpenAPI job validates 18 operations and 24 schemas offline against pinned official OAS schemas, verifies format checking and rejects three deliberate defects. All 118 unit tests pass on clean Node 22 Linux. Retry acceptance combines those deterministic tests with nine production-build browser recovery cases; the browser artifact explicitly passes even though the encompassing frontend job fails its separate performance gate.

Clean frontend CI passes **19 of 20 suites**. Lighthouse still fails: mobile home/catalogue/Studio scores are **80/77/71**, with LCP approximately **5.09/5.90/9.73 seconds**; desktop Studio scores 89. These failures remain enforced. Dependency scanning also remains failing. No successful individual control grants product release approval.

Further DTO review found the webhook envelope duplicated its schema incompletely: non-object payloads were accepted, including before duplicate acknowledgments. The handler now validates the shared request schema after authenticating the original bytes and before accessing event state. Signed malformed payloads and invalid replays fail without changing stored events. All 118 unit tests and the production-build API/payment suites pass locally; this follow-up still requires clean CI before DTO acceptance can close.

The follow-up consolidates authentication email/OTP and checkout selection checks onto the shared request DTOs. All **60 PostgreSQL tests** pass, including rejection of malformed authentication input before delivery, verification or rate-state writes. The clean CI browser failure occurred after reloading onboarding while streamed fallback/active markup was still present; the journey now waits for initialization and asserts exactly one profile form before interacting.

Real HTTP stall testing exposed a WebKit cancellation defect: returning native fetch directly left its composed signal without a JavaScript reference. An isolated probe remained hung at 22 seconds with the connection open. Retaining the signal until headers settle changed the result to TimeoutError at 15 seconds with the connection closed. A production-build suite uses a read-only loopback proxy to stall headers and bodies without replacing browser fetch. All nine deadline/disposal cases and all nine retry/backoff cases pass across Chromium, Firefox and WebKit without instrumentation; all **119 unit tests** pass. Late responses after cancellation are discarded and their bodies cancelled. Initial interception/instrumentation experiments are diagnostic evidence only, not acceptance evidence.

Backend CI now includes both browser transport suites and retains their reports. Backend/frontend runs cancel superseded runs for the same PR. Items whose recorded sources changed (277, 278 and 391) are explicitly pending revalidation until the new clean CI completes; prior evidence is retained with its verified commit. No extra completion is claimed while those checks are pending.

### B22 follow-up acceptance checkpoint

Revision `f0b182323418c259fe1cbb3b5edfcf866a762954` passes clean Ubuntu/Node 22 backend CI: **119 unit tests, 60 PostgreSQL tests, authenticated journeys at 390/1440px, and all six HTTP/contracts/recovery/deadlines/security/load suites**. Both frontend and backend evidence independently pass all nine real-network deadline cases and nine recovery cases across Chromium, Firefox and WebKit. The first backend attempt was interrupted during slow Ubuntu package downloads; the second attempt passed without a source change. The interrupted attempt is retained as infrastructure evidence, not a test pass.

At the API checkpoint, the ledger recorded **6 production implementation complete, 2 pending revalidation, 173 in progress, 49 baseline verified and 537 queued**, totaling 767. Newly accepted controls are **389 Request and Response DTOs, 390 Consistent API Response Structure and 392 Error Response Standardization**; **391 Centralized Error Codes** is revalidated. Each acceptance records the exact verified revision, criteria, shared operational requirements and current source digests. `npm run production:status` checks all 767 IDs, batch membership, evidence records and source hashes so changed implementation cannot silently retain a counted completion.

Latest frontend CI passes **19 of 21 suites**. One of 132 responsive cases fails on WebKit desktop catalogue with same-origin speculative RSC request access-control errors; its cause remains under investigation. A fresh local production run passes all 132 cases without suppressing errors or changing the responsive test; this does not establish a root-cause fix. Lighthouse also fails: mobile scores **79/76/67** with LCP **5.10/5.92/9.97 seconds**; desktop scores **98/98/89**. Neither gate is waived. The SAST and offline OpenAPI jobs pass; the dependency audit still fails.

The exact reviewed revision packages successfully with Netlify CLI 27.20.0 and the locked Next adapter 5.16.6 in offline deploy-preview context. The generated server ZIP is 6,853,583 bytes and contains no private environment/backup files; the built static scan passes 456 files with zero findings/errors. This was macOS arm64/Node 26 packaging, not a hosted Linux deployment. There is no linked Netlify project/account or repository deployment integration. Hosted acceptance requires the staging connection or a deployment of the reviewed branch; no upload or deployment was performed.

A subsequent transport review found HTTP-date Retry-After could be shortened by a fast device clock. The fix uses a valid response Date as the timing reference and preserves the seconds form and invalid-date fallback. Local unit coverage now passes **120 tests** and all **12 recovery cases** pass in Chromium, Firefox and WebKit, including clock-skew minimums. All nine real-network deadline cases also pass. Clean CI for this revision is required before retry controls close. The UI is unchanged.

Revision `c14cc5c12dce395a2f582587d4dcc4c4bdeabd4a` subsequently passes clean backend CI with **120 unit tests, 60 database tests and all six production transport/API/security/load suites**. The retained artifacts pass 12 recovery and nine deadline cases. Checklist consistency, SAST and offline OpenAPI also pass. A final Retry-After compatibility review found the parser accepted only IMF-fixdate; RFC 9110 requires recipients to accept RFC 850 and asctime forms too. The parser now accepts all three in UTC, rejects impossible calendar dates and applies the 50-year rule to obsolete two-digit years. Including the isolated-database guard, **125 unit tests, 18 three-engine recovery cases and nine real-network deadline cases pass locally**, with no UI changes. These final source changes need clean CI before transport acceptance closes.

### Test database isolation follow-up

Review found the test-environment helper returned early when only the application URL was local, leaving a possibly hosted migration URL unchecked. A synthetic no-network probe reproduces that acceptance in the old helper and confirms rejection by the fix. Both URLs must now identify the isolated loopback cluster, database and expected roles, with nonempty credentials and no query/fragment overrides. Saved configuration must be complete and valid before any environment field changes; local role/TLS settings are normalized even for already-local input. Four regression tests cover mixed targets, host/port/database/protocol/role/query substitutions, malformed files and missing identity/secret. **124 local unit tests, 60 PostgreSQL tests, backend types, production HTTP/API contracts and authenticated journeys at 390/1440px pass**; the guard follow-up still needs clean CI.

GitHub's branch-protection endpoint returns **403: this private repository's current account plan does not support branch protection**. No visibility or billing change was made. Enforced required checks remain blocked until the repository is on a supporting private-repository plan; passing workflow runs alone do not establish that gate.

### B22 verified transport acceptance

Revision `e97edbfc64af35c13adeff4aca84c4d6bff9ee3b` passes [clean backend CI](https://github.com/suryasuren/vizha-invite/actions/runs/44343670546/job/134940158635): **125 unit tests, 60 PostgreSQL tests, authenticated desktop/mobile journeys, eight API contract scenarios, five HTTP security scenarios, 18 three-engine recovery cases, nine real-network deadline cases and the bounded load gate**. The stricter test-database guard is included. Nine transport controls now meet their own recorded implementation acceptance: **267, 272, 273, 274, 275, 276, 277, 278 and 279**. Prior backoff/jitter acceptance evidence is retained in their history. All completion source digests match the exact verified revision.

The current total is **15 complete, 166 in progress, 49 baseline verified awaiting acceptance and 537 queued**, with no pending revalidation at this checkpoint. All 767 IDs and all 26 batch memberships remain intact. This closes implementation controls only; the first 90 items still have 75 open items, including hosted and operational verification.

The same revision builds as a Netlify deploy-preview package offline: a **6,854,046-byte** server archive, **23,867,496 bytes** uncompressed, 1,568 files, no private environment/backup entries, and a public scan covering **456 files with zero configured-signature findings/errors**. This remains local macOS/Node 26 packaging with no upload or hosted acceptance. Required private-repository branch protection remains blocked by the account-plan API response. The wider frontend/performance and dependency gates remain separately enforced and open.

### B23 — Remove unused Studio browser code

The public Studio exposes cart actions and QR creation, but no customer export or guest-copy dialog entry point. Caller inventory confirms the legacy export dialog was never invoked, and the guest-copy handler had no rendered trigger. Those unreachable functions, their PDF/blob helpers and the eager browser `jsQR` dependency are removed. The canvas renderer used by the invitation colour sampler remains. The independent decoder remains in delivery rendering and its tests, with its original license. UI markup, styles, artwork, fonts and visible controls are unchanged.

Before cleanup, the Studio chunk containing the decoder was **298,781 bytes raw / 102,696 bytes gzip**. The new production client chunks contain no decoder implementation; this is a bundle inventory observation, not a claimed equivalent reduction in transferred bytes. **125 unit tests and 59 Studio domain checks pass**. All 21 navigation cases pass in a fresh three-engine diagnostic run, including QR creation and undo. An earlier run reproduced the existing WebKit speculative-RSC access-control console failure; this intermittent issue is retained as open, not claimed fixed by rerunning. Navigation failure reports now include request failure type and public prefetch/RSC flags without request bodies or credentials.

Local Lighthouse after cleanup remains below mobile budgets: **80/77/75**, LCP **5.19/5.94/8.94 seconds** for home/catalogue/Studio. Desktop scores are **99/98/92**, with Studio LCP 1.83 seconds; loading-shift checks pass. These local timings are not directly comparable with a different CI runner. No performance threshold is relaxed and topic 774 remains open. The cleanup still needs its own clean CI and visual/interaction release verification.

The final B22 full frontend run on `e97edbf` completed **20 of 21 suites successfully**: all 21 navigation and 132 responsive cases pass; only Lighthouse fails. Its mobile scores are **81/76/74**, with LCP **5.09/5.89/9.65 seconds**, and desktop scores **99/98/90**. This confirms the fifteen recorded implementation controls without approving the overall product release.

## B24 — Hosted staging preview and reusable edge checks

Reviewed application revision `4a031704f395593aab3ef313a336d5ce777e65ad` is deployed to [the protected staging preview](https://acceptance-b24--vizhainvite.netlify.app), Netlify deploy `6afdddebcf02165b5a76b3d5`. The original live deploy `6af9568010afab1e34f21c1e` remains published. The preview uses the verified staging database identity, test payment settings and the staging email allowlist. Origin overrides apply only to this deploy. No application UI files changed in this checkpoint.

The linked Netlify build and pinned public/source security scans pass. The server package is 6,514,300 bytes with 1,567 entries; checks found no private environment/backup files or exact configured credential matches. Private configuration inspection was explicitly approved; values are not in source, reports or Git. Redacted provenance is retained in `performance-results/b24/deployment.json`, with package and scan evidence alongside it.

Unauthenticated hosted probes receive Netlify's team-login page (HTTP 401 HTML), before reaching application handlers. This is an access gate, not successful application acceptance. The read-only checker now shares its implementation between Node and a signed-in browser: seven GET contracts plus fourteen HEAD/OPTIONS checks. It verifies guest rejection, no-store policies, request IDs, security headers and method bodies. Login HTML is rejected without recording its content. Four focused checker tests pass; all 129 unit tests and lint pass. The signed-in Chrome run now passes all 21 checks. Read requests can update ordinary rate counters; the earlier raw report wording “no database mutations” was too broad. Fifteen additional unsupported-method/invalid-input cases pass. A captured-OTP fixture run passes 49 assertions for actual HTTPS login, profile gating, POST/PUT/DELETE cart behavior, stale-update rejection, logout and guest access after logout. Four database assertions confirm unchanged owner data, an empty second account cart, revoked sessions and no orders. Both generated accounts and all owned fixture data were removed; cleanup evidence is retained. Browser cookies were not extracted, and the temporary Apple Events JavaScript permission was disabled. Cookie attributes, real inbox/provider delivery and broader operational acceptance remain open.

The latest clean backend CI on `4a03170` passes [run 44355616703](https://github.com/suryasuren/vizha-invite/actions/runs/44355616703). The independent [security and dependency run](https://github.com/suryasuren/vizha-invite/actions/runs/44355616683) also passes. Its full npm audit reports zero findings across the resolved inventory. [GHSA-fc5q-39xc-vjpf](https://github.com/advisories/GHSA-fc5q-39xc-vjpf) was withdrawn upstream at `2026-11-18T15:38:56Z`; no package update, suppression or patched-version claim explains this result. The previous failing evidence remains historical. A lockfile-derived CycloneDX 1.5 inventory records 633 components under `performance-results/b24/dependencies.cdx.json`. The security workflow now retains the inventory alongside the audit, with review ownership/cadence in [dependency review](dependency-review.md). Clean Node 22 CI of that workflow change passes on `c3ec877`, retaining its 697-component inventory and zero-finding full audit. A loopback advisory-service outage probe exits nonzero without a successful audit summary. Topic 764 is implementation complete; topic 762 is revalidated against the updated workflow, with all seven fixtures, 219 owned files and 456 built/public files passing. Exact jobs, scopes and source digests are in the acceptance records.

## B25 — Accessible names follow visible labels

The saved-invitation controller previously overwrote the catalogue's “View your shortlist” accessible name with “Saved invitations”. Saved triggers now derive their names from their visible label, excluding the header's count badge, and append the saved count without accumulating stale suffixes. Featured preview cards now separate the price and action text in the DOM, matching their existing accessible name; the flex layout and visible styling are unchanged. Editable Studio text objects include their visible invitation wording before the layer description instead of announcing only a generic layer label.

The automated route audit now includes the previously omitted `wcag21a` tag, so label-in-name failures are part of the required gate. The initial production run passes all 24 desktop/mobile route audits and all 21 navigation cases across Chromium, Firefox and WebKit. The final direct-label implementation also passes all 24 route audits, with no remaining label-in-name failures. Unit (129), Studio domain (59), lint, app/backend types and formatting checks pass. These scoped fixes do not complete manual assistive-technology or whole-product accessibility acceptance. No styles, artwork, fonts, visible captions or layout dimensions are changed. Evidence is retained under `performance-results/b25/`.

## Remaining work and limits

- F01's reproduced malformed Studio checkout path is fixed; wider contract/security coverage remains. F02's earlier empty-cart timeout did not reproduce in fresh runs; its root cause is not claimed fixed. F03's reproduced unavailable-design resize crash is fixed. F06/F07/F09 are advanced, not fully closed.
- Clean GitHub checks now run on PR #1 with Node 22 and Ubuntu. The SAST job passes; independent backend/frontend and dependency outcomes are tracked per item.
- B05 ports the older browser suites to authenticated fixtures and verifies them across their stated browser/viewport coverage. CI clean-runner and hosted verification remain separate requirements.
- B03 repairs the isolated frontend fixtures and establishes scoped cross-browser/accessibility evidence. The Lighthouse performance gate remains open; bounded local load now passes, while long hosted soak, manual accessibility and hosted/field evidence remain outstanding.
- The full dependency audit and inventory implementation now pass; ongoing dependency maintenance and release enforcement remain separate controls. The pooler database blocker is resolved. The protected staging application is deployed and authorized signed-in Chrome API/session checks pass. Anonymous automation still stops at the intentional Netlify team-login gate.
- Production payment-to-delivery integration, private exports, scheduled reconciliation/cleanup, observability, hosted application secrets/configuration, production recovery operations and release rollback remain incomplete. The actual staging database backup/restore drill now passes. No live provider configuration, real payment, real email or production deployment was performed. B24 creates a protected staging preview only.
- B01/B02 preserved visual source. B03 includes the four user-approved contrast adjustments, invisible accessibility associations, image delivery and catalogue data reuse. Full visual coverage remains an R0/R4 task.
- Cleanup is evidence-based: remove only code/assets/dependencies proven unused, retain useful invariant/security comments, and run affected tests. Broad deletion or cosmetic rewrites are not substitutes for correctness.

Next work: finish the first three batches against a confirmed staging deployment and clean CI runner, close the item-specific ingress/deadline/provider/storage/rollout gaps, maintain the passing dependency gate and resolve the performance gate, and retain every failed or blocked item explicitly. Performance, private export/storage, reconciliation and worker operations remain required in their assigned batches; preserve artwork and UI geometry throughout.

### B24 hosted method acceptance

Topic **380 HTTP Methods and Semantics** is now production implementation complete, based on clean CI of the deployed revision and the protected hosted method/mutation checks above. The ledger now records **17 of 767 complete**, with first-three-batch totals **6/30, 2/30 and 9/30**. All other session, provider and release requirements retain their own open acceptance scope; the product is not approved for release. Raw redacted reports are retained under `performance-results/b24/`.

### B25 clean CI result

Revision `ba700f54607c81e8bc84780da290d9e0ef964dc6` completes the full frontend run with **20/21 suites passing**, including the expanded WCAG audit, navigation, responsive checks, session synchronization and API/security suites. Lighthouse alone fails: mobile home/catalogue/Studio scores **81/78/73**, with LCP **5.08/5.46/9.59 seconds** against the unchanged 2.5-second budget. Desktop scores are **99/98/90**. Evidence is retained under `performance-results/b25/ci/frontend/`; [run 44362695180](https://github.com/suryasuren/vizha-invite/actions/runs/44362695180) is an overall failure, not a release pass. The independent backend run was cancelled at its time limit during browser dependency installation, after unit/database/type checks passed. Its browser/build stages did not run; this is retained as an incomplete infrastructure run, not a backend acceptance pass.

## B26 — Bounded page initialization and recovery

The initial page controller previously waited indefinitely if a lazy module, stylesheet or controller never completed. Startup now has one 15-second deadline across all three phases. Failure disposes the page scope and exposes the existing retry message; late imports/initializers cannot mark the failed or abandoned page ready. Route navigation cancels the deadline without a stale error, and global navigation listeners now belong to scope cleanup. Normal page markup, styles, fonts and artwork are unchanged.

The new browser regression holds the actual storefront JavaScript response, checks the timeout and late-response guard, and clicks the existing retry action to confirm successful reinitialization. Its initial WebKit run exposed speculative footer requests cancelled during reload; footer links now disable automatic viewport prefetch. Existing page-level hover/focus prefetch remains available while the scope is active. No browser errors are filtered to pass this check. Six focused startup unit tests pass; the complete unit suite has 135 passing tests. A temporary deliberately failing test makes the actual `npm run test:unit` command exit 1 and is removed afterward.

Performance experiments were rejected: concatenating the unchanged route styles and generating glyph-preserving Latin font subsets did not materially improve mobile Lighthouse results. Both experiments were removed from application source/assets. The original 24-route accessibility audit and the final audit pass. The strict screenshot comparison matches 36/38 images exactly, with 60 differing pixels in each of two invitation-preview screenshots; it remains recorded as a failed exact-pixel comparison, not a waived visual gate. Navigation and loading checks pass. Final frontend CI passes the new recovery suite in all three engines; the overall job remains failed on Lighthouse as detailed below.

The new regression changed the shared quality runner, temporarily reopening the nine transport records that hash it. Clean backend CI revalidated them as described below; prior acceptance history remains intact.

### B26 transport revalidation

Clean backend CI on `601cf53764cfa5367ee7699875e94a2678bfc24d` passes 135 unit tests, 60 database tests, authenticated desktop/mobile journeys and all API/security/recovery/deadline/load suites. The nine transport controls are revalidated with matching source hashes, restoring **17/767** verified implementation completions. Prior acceptance history is retained. The first frontend run failed on two reserved test-variable names; those names are corrected in `99634bb`, whose lint/type/format and unit steps pass. The final frontend result is recorded below.

### B26 TLS observations — acceptance remains open

Certificate-verified TLS 1.2 and 1.3 handshakes pass for the protected preview, Razorpay API, Resend API and the configured Supabase project API. Eight explicit legacy-handshake attempts are rejected by the peers. Wrong-hostname and untrusted-authority probes also fail closed. These are read-only connection checks, not payment/email delivery evidence. The staging application socket to the Supabase shared pooler negotiates verified TLS 1.3. The separately queried PostgreSQL backend connection reports `ssl=false`; this does not describe the application-to-pooler socket and does not establish end-to-end encryption. Provider-side enforcement/configuration and the internal connection remain unresolved, so topic 49 stays open. Supabase documents incoming enforcement separately in https://supabase.com/docs/guides/platform/ssl-enforcement. Redacted evidence is retained under `performance-results/b26/tls/`.

### B26 unit gate acceptance

The final implementation revision `99634bb7d567fe1fb790127d0b57198a6580fc5b` passes [clean Node 22 backend CI](https://github.com/suryasuren/vizha-invite/actions/runs/44384409359/job/135085144835): 135 unit tests and 60 PostgreSQL tests, with zero failures, skips or TODOs, plus both authenticated browser viewports and all six API/transport/security/load suites. Topic **748 Unit Testing** is accepted for its documented isolated behavior and required failure-propagating gate. The actual package command rejects an injected failing test. Its 96 recorded source/dependency/workflow digests match the verified commit. [The coverage map](unit-testing.md) states the assertions, fixtures and separate integration/release requirements.

The ledger now records **18/767 verified implementation completions, 749 open**, with first-three-batch totals **6/30, 3/30 and 9/30**. Product release approval remains false. The final frontend workflow fails its Lighthouse gate; a passing unit gate does not waive performance or visual failures.

The reusable TLS checker passes eight verified TLS 1.2/1.3 handshakes and five invalid-input probes; malformed or credential-bearing origins fail without echoing their contents. The focused local scanner passes all seven positive rule fixtures and scans 222 owned source files, including this checker. Initial local scanner attempts failed at certificate-store initialization and an unwritable user log; rerunning with the system CA file and explicit temporary log/settings paths passes. TLS topic 49 remains open for the reasons above.

### B26 final frontend CI

[Run 44383201021](https://github.com/suryasuren/vizha-invite/actions/runs/44383201021/job/135080719902) on `99634bb` passes **21/22 suites**, including real stalled-module recovery in Chromium, Firefox and WebKit, route accessibility, navigation, responsive layouts, loading stability, sessions, payments and delivery-worker regression. Lint, application/backend types, formatting, 135 unit tests, 59 Studio domain checks and 60 database tests pass. Lighthouse alone fails: mobile home/catalogue/Studio scores are **81/76/74**, with LCP **4.98/5.93/9.36 seconds** against 2.5 seconds. Desktop scores are **98/98/90**. No budget or failure threshold was relaxed. Final-source reports are retained under `performance-results/b26/ci/final-frontend/`.

The two local mobile-preview screenshot differences are confined to 60 pixels each, with a maximum channel difference of 2; all other pixels and screenshot dimensions match. This observation narrows the visual investigation but does not convert the strict comparisons to passes.

## B27 — Reject stale or misdirected test fixtures

The test-catalogue seeder previously ignored revision conflicts, allowing an existing local database to retain a document different from the checked-in fixture. It also guarded only the application connection, leaving its direct connection dependent on its caller’s validation. Both connections now require the exact loopback host, port and test database, with no query/hash overrides. Seeding locks the target product, inserts or verifies both immutable test revisions and updates catalogue metadata inside one transaction. A missing product or mismatched document fails instead of accepting stale data; any partial insertion is rolled back. Hosted and production data are not touched.

Two PostgreSQL regressions verify repeatable seeding, stale-document rejection with rollback, and ten invalid-target cases across both connection strings. Failure-injection mutations are restored and pools close in `finally`. All **62 local database tests**, project lint, backend type checks and changed-file formatting pass. The prior CI result remains 60 database tests at `99634bb`; clean CI of this additional seed change is pending. Topic 775 remains in progress, with representative-data maintenance and fixture lifecycle acceptance still open. No UI code or release approval changes.

### B27 clean CI

Revision `671a151ea64e37851d1e29283b3e978b9566d9de` passes [backend CI 44388879366](https://github.com/suryasuren/vizha-invite/actions/runs/44388879366/job/135100975692), including 135 unit tests, 62 PostgreSQL tests, authenticated browser journeys and the complete backend transport/security/load gates.

## B28 — Next 50 acceptance and hosted cache failure

`next-50.json` freezes the next 50 incomplete items in existing batch order. It excludes the 18 previously accepted items; revalidation of an existing item does not count as a new completion. `launch-targets.json` records proposed capacity, latency, soak and recovery targets requested by the user; they are not achieved results or approval for destructive failover/paid platform changes.

Reviewed revision `671a151` was packaged and scanned, then deployed only to protected `https://acceptance-b28--vizhainvite.netlify.app` (deploy `6afe0bcc7018e7d5e782a810`). The 6,514,658-byte server archive has 1,567 entries; 456 public/build files and nine exact configured secret signatures were checked with no private files or secret matches. No production publish was requested. Staging identity and test payment configuration were verified.

The current signed-in Chrome passes all 21 hosted edge/method contracts, but expanded query probes reproduce a real cache-key failure: after caching catalogue page 1, page 2, page 10000, invalid pages and category filters can receive that cached response. Edge `Cache-Status` and identical response correlation IDs confirm hits on the wrong variant. The installed Netlify Next adapter defaults to varying only on its framework query parameters. The catalogue handler now emits `Netlify-Vary: query` on both success and rejection, preserving all page/category values and duplicate-query distinctions. A regression exercises actual adapter header merging and a warm cache, preserving valid caching while requiring correct pages and 400 responses. Official behavior is documented at https://docs.netlify.com/build/caching/caching-overview/. Hosted verification of the fixed revision remains pending.

A shared rollback-only pagination rehearsal invokes the real catalogue query against 1,000 synthetic products. Local and pinned hosted staging runs pass, verify first/repeated/final/empty/max-offset pages, retain three real `EXPLAIN (ANALYZE, BUFFERS)` plans and verify no synthetic categories or products remain. Hosted query round trips are 37–48 ms. Writes stay uncommitted, so no visitor sees the fixtures. This establishes a bounded query/data-volume result, not API concurrency or soak capacity.

A concurrent-rate test also exposed stale PostgreSQL transaction time in Retry-After calculation. A deterministic regression demonstrates the old expression reporting four seconds for a fresh three-second window. The response now computes remaining time with `clock_timestamp()` while retaining atomic counter updates and server-minimum rounding. All 138 unit tests and 65 local PostgreSQL tests pass; backend types, lint and formatting pass. The initial rehearsal SKU violated the fixture constraint and was corrected before any hosted run. Five prior records (380, 389, 390, 392, 748) are explicitly pending revalidation because their recorded source/test digests changed; prior evidence is retained.


## B29 — resume and close verified acceptance

Recovered exact-revision CI for `d0ac093`: backend CI 44423619407 passes 140 unit tests, 65 PostgreSQL tests, desktop/mobile authenticated journeys and all six backend HTTP suites. Frontend CI 44423619432 passes 20/22 suites; navigation (WebKit ResizeObserver delivery loop) and Lighthouse remain failed. The ten transport/unit records are revalidated against their recorded implementation criteria. Hosted deployment continuity remains a separate open control.

Items 393 and 394 now meet their recorded acceptance: 1,000 uncommitted hosted products and 1,000 orders, all three real application queries, nine query plans, owner/category isolation, page boundaries, maximum offsets, edge query preservation, and verified rollback cleanup. Evidence and artifact digests are retained in `evidence/b28.json`. The consistent count is 20/767, including two of the selected next 50. Overall product release is not approved.

The editor resize observer now coalesces fitting into a scope-owned animation frame rather than changing layout during resize notification delivery. Navigation, motion and editor regression suites pass locally with the error collector unchanged; clean CI and hosted verification follow. No CSS, typography, layout or artwork was changed.


B29 deployment rehearsal found and fixed a retained-upload packaging failure: CLI 27.20.0 silently repackages an expired function cache, producing a missing runtime module/HTTP 502. A checksum-verified manifest preparation tool preserves archive bytes, relocates paths and refreshes the CLI cache metadata. Three regressions cover unchanged archives, tampering and symlinks; all 143 unit tests pass. The recovered upload also uses the adapter-generated static mapping and redirects. Fresh HTML/scripts pass uncached checks, the owner cart survives, logout revokes the session, and the generated test account is removed. Failed results are retained as evidence.

Netlify documents that preview/branch contexts bypass version pinning, and protection of all deployments disables it. Earlier cached asset checks are not proof of network version routing. An uncached old chunk returns 404; controls 382/406 remain open. No existing production site or protection setting was changed. See `retained-deployment.md` for the corrected procedure and the separately approved staging topology needed for full acceptance.


After explicit approval, an isolated primary-context staging site was created with staging-only application configuration, fresh secrets, test payments and no email-delivery credentials. Its primary URL is public/noindex and previews remain private; the existing product site is unchanged. Different revisions d0ac093 and b39c533 pass forward rollout and native exact-deployment rollback. Both generations of tabs pass uncached asset/session/cart checks; the complete reports contain 128 assertions. Fresh-client build selection and the real application's deployment header pass. A reusable browser cookie probe passes 19 checks, including Secure/HttpOnly/SameSite/domain/path, seven-day lifetime, forwarded-header resistance, deletion and revoked-cookie replay. Database verification and exact-fixture cleanup pass.

Controls 382, 406 and 413 are now accepted in `evidence/b29-hosted.json`. The consistent total is **23/767**, with **5/50** selected next items complete and **744** remaining. Clean backend CI 44464561256 passes on deployed b39c533 (143 unit and 65 PostgreSQL tests plus authenticated journeys and HTTP suites). The prior 574b466 frontend run confirms the editor navigation fix; responsive and Lighthouse remain failed. The responsive harness now isolates each route in its own page so late cancellations from a prior hard navigation cannot contaminate the next route's result; its error checks and thresholds are unchanged, and all 132 responsive cases now pass locally across Chromium, Firefox and WebKit. Overall release approval remains false.


Final deployed-revision frontend CI 44464561413 on b39c533 passes 20/22 suites, including navigation and responsive. Motion and Lighthouse fail: WebKit retains one animation after the Studio tool-switch test's fixed wait, and mobile LCP is 5.09/5.47/9.51 seconds for home/catalogue/Studio. These failures are preserved and no threshold is relaxed. The follow-up responsive harness independently passes all 132 local checks; focused local security checks pass for 227 files and seven rules.

## B30 — Session renewal, revocation and logout acceptance

Hosted lifecycle testing exposed a session-renewal defect: PostgreSQL expiry advanced while the browser received no renewed cookie. Revision `09f9153cf7e7d68b764bbd9c73b0a788a91181ea` confines renewal to `/api/session`, forwards the authentication library's response headers, prevents authorization-only reads from silently extending expiry, and treats concurrent session deletion as a guest response. The regression failed before the fix and passes afterward. Expired sessions also clear the browser cookie. No UI markup, styles, typography or artwork changed.

[Backend CI 44470884064, attempt 2](https://github.com/suryasuren/vizha-invite/actions/runs/44470884064/job/135386120203) passes 143 unit tests, 67 PostgreSQL tests, authenticated desktop/mobile journeys and six backend HTTP suites. On the isolated staging site, lifecycle probes pass 49 checks, cookie checks pass 19, and logout checks pass 66 across Chromium, Firefox and WebKit. Real Back/Forward navigation does not restore private account/cart documents; no forced private BFcache restoration is claimed. Concurrent renewal cannot recreate a revoked session. Both retained deployment versions reject revoked cookies before, during and after native rollback. Old/new authenticated tab continuity passes 128 checks, and generated fixtures are verified and removed.

Items **422 Session Revocation** and **423 Secure Logout** now meet their recorded acceptance. Eight previously accepted controls are revalidated after the session changes. The consistent ledger records **25/767 complete, 742 remaining**, including **7/50** selected next items. First-three-batch totals are **13/30, 3/30 and 9/30**. Exact source hashes, CI links, hosted scope and report digests are retained in [B30 evidence](evidence/b30.json). Product release approval remains false.

Frontend CI on the deployed application passes 20/22 suites. Motion fails because WebKit's rendering timeline advanced only 152 ms of a 180 ms animation during a fixed 260 ms test-process sleep. The follow-up harness waits for actual browser completion with a two-second functional timeout while separately enforcing the documented 220 ms maximum duration and effective end time. All 48 local motion cases pass; clean CI of this harness follow-up is pending. Mobile Lighthouse remains failed at home/catalogue/Studio scores 82/74/69 and LCP 4.71/5.91/9.54 seconds against the unchanged 2.5-second budget. A below-fold image lazy-loading experiment produced no meaningful gain and was reverted.

Exactly two explicitly approved sign-in emails were sent through the reviewed staging auth handler, executed locally against the staging database with the existing provider credential held only in memory. Resend reports both delivered, and the user confirms both arrived. Inbox versus Spam placement was not specified. No recipient account was signed in or modified. Hosted sending remains disabled: Netlify rejects function-only variable scopes under the current plan, and automatic approval review rejected broader non-secret credential configuration as outside the two-email authorization. No email credential remains configured on the isolated site. Provider delivery is recorded separately and does not close hosted email acceptance.


## B31 — Hosted email, bounded payment callbacks and durable reconciliation

The isolated staging site now sends sign-in codes through a separate sending-only
key restricted to `staging-mail.vizhainvites.com`. The user explicitly approved
the current Netlify plan's standard build/function exposure and two additional
messages. Both hosted requests returned 200, both deliveries were confirmed by
Resend, and the user confirmed both arrived in Inbox. Unapproved recipients and
cross-origin send requests return 403. The key cannot access domain administration.
The two-message allowance is exhausted; no recipient account was signed in.

The payment-config read no longer extends a session without renewing its cookie.
Bounded Netlify storage calls fixed stalled order creation. A real sandbox payment
was committed from provider callbacks before browser verification; its repeated
verification and foreign-account checks pass. Provider receipt recovery also
passes after an intentionally lost order response.

Provider acknowledgements initially exceeded five seconds. Migration 009 adds a
durable inbox, and a small native function now validates and stores callbacks at
the same API URL before a scheduled worker reconciles them. The final eight-way
burst stays below five seconds; the worker's retry and expired-lease recovery
checks pass. Synthetic queue fixtures were removed, with financial records and
real provider receipts retained. Restore rehearsal also exposed a collation-sensitive
checksum; binary row ordering now verifies equivalent data across different
collations. No visible UI was changed.

The restricted email setup and three function archives passed a seven-signature
secret scan, including 456 public files. Local validation passes 150 unit tests,
71 PostgreSQL tests, backend types, lint and formatting. Clean security and OpenAPI
CI pass on `de11c67`. All fourteen reopened records are revalidated. The
152-check retained rollout/rollback rehearsal passes with migration 009 present,
and the current deployment is restored. New controls 386 (API Contract Design),
412 (Authorization Architecture), 750 (API Testing) and 751 (Contract Testing)
meet their recorded criteria. The consistent total is **29/767**, including
**18/35** priority items; **738** checklist items remain. Earlier acceptance and
failed attempts remain in the ledger history.

A full sandbox refund remains blocked: both the documented API and Test Mode
dashboard reject it with `invalid request sent`. No refund was created, so a
real refund callback has not been verified. The current frontend CI passes 21/22 suites but fails the unchanged mobile
Lighthouse budgets: LCP is 5102 ms on home, 5469 ms on catalogue and 9011 ms
in studio, against 2500 ms. Wider operational, capacity, rotation and final-domain
release acceptance remain open. The exact
results, retained failures, revision scope and artifact hashes are in
[B31 evidence](evidence/b31.json). Product release approval remains false.
