# Testing and QA standards

Applies to the entire application. Select tests from the affected user journey and dependency boundary, then complete release gates appropriate to the risk. A module's successful test run does not certify untested routes or providers.

## Common gates

```sh
npm run typecheck
npm run lint
npm run format:check
npm run test:unit
npm run backend:schema:check
npm run api:spec:check
npm run build
```

Record existing unrelated failures distinctly from regressions; do not silently change acceptance thresholds or claim a failed gate passed. A documentation-only correction needs document/link/command validation, not an invented new application test result.

## Journey and failure coverage

| Area                     | Required checks                                                                                                          | Existing entry points                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| Storefront/navigation    | Route transitions, links, assets, metadata, loading/error and visual preservation                                        | `test:quality -- navigation`, `test:performance:regression`                 |
| Personalization / Studio | Six-language typing/IME, text fit, layered/pages fidelity, independent copies, cart handoff, repeated mount/disposal     | `test:studio:data`, `test:personalization`, `test:studio`                   |
| Auth/account             | OTP expiry/replay/attempts, provider rejection, onboarding, cookies, session revocation and history ownership            | `test:backend`, `test:backend:browser`                                      |
| Cart/checkout            | Version conflicts, failed saves, cross-tab changes, quote validation, totals and edit restoration                        | `test:cart`, backend transaction suites                                     |
| Payments/webhooks        | Invalid signatures, duplicate/reordered events, uncertain provider outcomes, concurrency, refund/cancellation boundaries | `test:payments`, backend transaction/inbox/recovery suites                  |
| Delivery/downloads       | Leases, stale workers, eligibility changes, uncertain sends, payload integrity, private entitlement and expired access   | Backend delivery suites; relevant `test:quality` suites                     |
| Customer media           | Bounds, ownership, resume/conflict, content/hash validation and cleanup failures                                         | Backend photo suites; `test:quality -- photo-uploads`                       |
| Admin                    | Guest/non-admin/revoked access, origin checks, exact price, PSD retry/completion/download and modal usability            | `test:admin`, `test:admin:browser`                                          |
| Security/operations      | Isolation, CSP, injection, redirects, secrets, backups/restore and alert/recovery behavior                               | `security:static`, `test:security`, relevant backup/recovery commands       |
| Performance/capacity     | Vitals, interaction latency, resource bounds and representative load                                                     | `test:performance`, `test:lighthouse`, `test:load`, quality capacity suites |

The exact supported suite names and invocation options live in `package.json` and `scripts/testing/quality.ts`. Inspect those before scheduling a test. Backup, restore, provider-send and deployment commands have side effects and require the intended environment and task authorization.

`npm run test:quality -- loading-states` verifies delayed cart/account requests, loading-to-content geometry, responsive saved images, failed-order recovery, static reduced-motion treatment and retained navigation in Chrome, Firefox and WebKit. It runs in the default frontend CI suite. Admin loading states are included in `npm run test:admin:browser`. The deferred-image unit cases cover success/error, deadlines, cached media, DOM removal and route disposal. These supplement the existing complete journey tests; they do not certify physical-device behavior or unknown-result heights.

## Browser, accessibility and visual evidence

Verify supported Chrome/Chromium, Firefox and WebKit/Safari behavior across the responsive matrix. Include keyboard-only navigation, focus restoration, touch, zoom/reflow, assistive-technology checks where supported, reduced motion and slow/failed network paths. Automatic axe/Lighthouse checks supplement manual acceptance and do not prove complete WCAG 2.2 AA conformance.

For visible changes, record a baseline of affected existing routes and compare the same state/viewport after implementation. Examine actual screenshots, not only source or pixel-difference counts. Test loading, empty, partial, failed and successful states, long content and failed media. Preserve approved public UI and investigate unexpected changes.

## Isolation, CI and reporting

Use the existing unique disposable local PostgreSQL harness for destructive fixtures. Browser tests use disposable accounts/profiles and captured provider delivery; no test OTP bypass belongs in production code. Mock providers for deterministic failure paths, then verify real integration separately in an authorized environment.

CI definitions exist in `.github/workflows` for contracts, backend, security, performance and acceptance. Verify their current trigger, artifact, required-branch-check and environment settings; filenames alone do not demonstrate enforcement. Keep lockfiles and schema/API generated artifacts synchronized.

Each report states commit/artifact, environment, command, fixture/provider mode, browser/device, result, failures, evidence paths and remaining limits. Use `performance-results/` for generated evidence and dated production-engineering records for acceptance decisions. Do not extend historical admin results into an application-wide completion claim.
