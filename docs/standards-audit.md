# Frontend and public website standards audit

Audit date: 13 November 2026, Asia/Kolkata. Source revision: `33dd6aa`.

**Verdict: the current site does not meet all applicable requirements of `FRONTEND-SYSTEM-DESIGN.md` (FSS) and `PUBLIC-WEBSITE-STANDARDS.md` (PWS).** The Next.js foundation and tested interaction journeys are sound, but accessibility, narrow-screen layout, performance, SEO configuration, truthful conversion copy, and quality-gate enforcement have confirmed gaps. Production observability and deployment controls remain unverified or incomplete.

This is a read-only application audit. No application behavior, design, dependencies, or standards were changed. A production build and isolated browser tests generated local evidence. Only audit documentation was added.

For the requested point-by-point table, see the [implementation matrix](standards-compliance-matrix.md) or [filterable CSV](standards-compliance-matrix.csv). These distinguish direct evidence from points not individually verified; section coverage is not a claim that every individual topic passed.

## Scope and interpretation

Both standards were read in full, together with `AGENTS.md`, `CLAUDE.md`, `README.md`, `docs/frontend.md`, `docs/migration.md`, the test instructions, and the CI workflow. Inspection covered route composition, metadata, shared components, feature initialization, state/storage ownership, browser lifecycle management, network handling, representative rendering/validation/upload paths, CSS organization, dependencies, and tests. Browser checks exercised public pages, account/login previews, and the studio.

The standards contain 336 frontend topics and 542 public-site topics, followed by mandatory rules and definitions of done. They also explicitly require KISS, YAGNI, applicability, and avoiding unnecessary complexity. Consequently, listing WebSockets, micro-frontends, dark mode, PWAs, optimistic mutations, or a CMS does not require adding them to this application. Their absence is not automatically a defect. Section coverage below records implemented evidence, gaps, and conditional scope; it does not pretend every listed topic has an independent passing test.

The application currently offers browsing, previewing, local saved designs, local editing, and proof exports. Real authentication, payments, checkout, cloud persistence, and email delivery are not implemented. Their server-side requirements become release blockers if those services are presented as operational. A frontend login demonstration is not an authentication boundary.

No automated audit proves universal compliance, all possible states, WCAG conformance, or production security. Passing labels in this report apply only to the named checks. No overall compliance percentage is assigned.

## Fresh verification

These results were obtained in this audit, rather than copied from the migration report.

| Check                           | Result                                                                 | Limit                                                                                                             |
| ------------------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| ESLint                          | Passed                                                                 | Config intentionally disables Next image/CSS-tag rules                                                            |
| TypeScript                      | Passed                                                                 | Legacy JavaScript is not checked with `checkJs`                                                                   |
| Prettier                        | Passed                                                                 | Configured source/test scope; public CSS is outside this command                                                  |
| Network unit tests              | 3/3 passed                                                             | Deduplication, body timeout, HTTP failure                                                                         |
| Studio domain/storage/QR tests  | 59/59 passed                                                           | Tested validation, escaping, storage failure and QR cases                                                         |
| Production build                | Passed                                                                 | Next.js 16.4.6; all listed pages statically generated                                                             |
| Navigation journeys             | 18/18 passed                                                           | Chromium, Firefox, WebKit                                                                                         |
| Motion checks                   | 42/42 records passed                                                   | 36 journeys plus 6 rapid-switch measurements; normal/reduced motion                                               |
| Interaction/memory regressions  | 14/14 passed                                                           | Includes 100 search-dialog cycles; not a proof of no leaks anywhere                                               |
| HTTP checks                     | 3/3 passed                                                             | Compression, cache validation, headers, routes, redirects, HEAD, 404                                              |
| Route/interaction audit         | 24/24 functional records passed; 50 captures generated                 | Its PASS calculation excludes accessibility violations                                                            |
| Automated WCAG audit            | Findings on 7/24 route/viewport combinations, 32 node occurrences      | Five combinations report contrast; two report studio target size, which needs equivalent-control/exception review |
| Responsive matrix               | 131/132 passed                                                         | Studio fails at 320px; all three browser engines available                                                        |
| Lighthouse budgets              | 11/18 passed; 7 failed                                                 | Six local lab profiles; TBT is not INP                                                                            |
| Dependency audit                | 0 reported vulnerabilities                                             | Registry result at audit time; not a security penetration test                                                    |
| Account catalogue failure/retry | Passed                                                                 | Simulated 503 preserved `[1101]`, displayed retry, then restored one saved card                                   |
| JavaScript-disabled inspection  | Catalogue has 33 rendered cards; homepage featured rail has zero items | Neither page provides a `noscript` notice                                                                         |
| Metadata inspection             | Public pages have titles/descriptions and one H1                       | No canonical, social metadata or JSON-LD in the inspected build; sitemap empty                                    |
| Visual inspection               | Homepage inspected at 1440, 768, 390; studio at 320                    | No new baseline-to-current pixel comparison or physical-device certification                                      |

Browser audit used Chrome 157.0.8103.52. The production build ID was `9AUHGsnr7vY6q5cQlyKqB`. Local unthrottled route timing and Lighthouse simulated mobile timing are different measurements and must not be interchanged.

## Findings and remediation

### F01 — Accessibility requirements are not met throughout the site

Priority: high. Requirements: FSS §§8, 23, 25, 27; PWS §§10, 22, 25–26.

The fresh axe audit reports serious color-contrast findings on home and catalogue at desktop/mobile, and help at mobile. Examples include `#featured-position`, `.fs-footer > span:nth-child(2)`, catalogue `aside > div > p`, mobile format availability labels, and help `.fq-num` labels. The independent homepage inspector also measures step-label contrast around 3.1:1 against its 4.5:1 text target.

Studio canvas objects are flagged for `target-size` in both sizes. Examples include Opening line, Ampersand, Time, and Venue. A canvas may have equivalent-control or essential-presentation exceptions; that must be verified against keyboard and layer-list alternatives rather than automatically accepted or dismissed. Contrast failures alone already prevent a clean accessibility result.

Fix the affected semantic color tokens/selectors, verify foreground/background combinations in actual rendered states, and review studio selection alternatives and target spacing. Run axe on open dialogs and changed states as well as initial pages. Complete manual keyboard, focus-obscuring, zoom, and screen-reader checks. Do not simply suppress axe categories.

Evidence: `performance-results/standards-audit/report.json`; homepage design report; `src/features/studio/controller/studio-document.js` generates focusable canvas objects.

### F02 — The studio header overflows at 320px

Priority: high. Requirements: FSS §§7, 23; PWS §§8, 25.28–29, 26.

At a 320×740 viewport, document scroll width is **371px**. The supplemental inspection identifies `.history-actions`, `#undo`, `#redo`, and `#download-button` outside the viewport. The screenshot confirms this affects surrounding application controls, not just the invitation canvas's intentional two-dimensional editing surface.

Reflow the header actions at narrow widths using wrapping or an accessible action menu. Keep download and history controls reachable without horizontal page scrolling. Recheck 320px, intermediate widths, landscape, 200% text enlargement, and 400% browser zoom. Existing migration documentation records the problem; recording it does not satisfy the current responsive requirements.

Evidence: `performance-results/responsive.json`, `performance-results/standards-audit/studio-320.png`, `supplemental.json`.

### F03 — Performance budgets fail, with avoidable media/CSS cost

Priority: high. Requirements: FSS §§9, 24; PWS §§6–7, 17, 26.

| Page      | Profile |     LCP |    CLS | Performance score |
| --------- | ------- | ------: | -----: | ----------------: |
| Home      | Mobile  |  5.559s | <0.001 |                79 |
| Catalogue | Mobile  | 25.805s | <0.001 |                72 |
| Studio    | Mobile  |  6.348s |  0.182 |                69 |
| Home      | Desktop |  2.637s | <0.001 |                86 |
| Catalogue | Desktop |  7.420s | <0.001 |                75 |
| Studio    | Desktop |  1.223s |  0.155 |                91 |

Targets are LCP ≤2.5s and CLS ≤0.1. All six TBT results pass the test script's ≤200ms budget, but TBT does not establish field INP ≤200ms. No real-user p75 evidence is available.

Specific optimization candidates are supported by current Lighthouse diagnostics:

- `public/assets/catalogue-lotus.png` is 1,601,534 bytes and is loaded at high priority despite its small rendered decoration size. Lighthouse estimates roughly 1.59MB of image savings.
- `public/assets/vizha-p7-emblem.png` is 1,298,345 bytes for a roughly 28–30px header emblem. It is low priority, but still transfers far more data than its rendered size requires.
- Catalogue cards specify dimensions and prioritize the first card, but have no responsive `srcset`/`sizes` variants. The catalogue LCP element in this run is the first product image, not the lotus.
- Catalogue Lighthouse flags render-blocking styles and about 29.5KB of compressed unused CSS across `styles.css` and `premium.css` in the measured state. This is not proof that all those rules are unused in every dialog or route.
- Studio CLS needs an initialization/layout trace and reserved initial geometry; the current loading-to-ready transition exceeds the target.

Create appropriately sized image derivatives while retaining original source artwork, set responsive delivery, reassess decoration priority, and reserve studio geometry. Refactor CSS only with route/dialog coverage. Repeat Lighthouse after changes; do not attribute all observed LCP delay to one asset without a trace. Measurements are single local samples, not production guarantees.

### F04 — CI can report success despite mandatory failures

Priority: high. Requirements: FSS §§14, 27, 29–30; PWS §§22–23, 25.38–40, 26.

`tests/performance/audit.mjs:211` collects accessibility findings, but `:341` derives page status only from page errors, network failures, and document overflow. Its final failing exit status is also limited to the phase named `optimized`. Consequently, a green functional record is not an accessibility pass.

`.github/workflows/performance.yml:35` and `:38` explicitly use `continue-on-error: true` for responsive and Lighthouse checks. `responsive.mjs` records unavailable browsers as `BLOCKED` but only fails on `FAIL`. The workflow does not run the existing visual-comparison script or a dedicated SEO/metadata assertion suite. It runs on pull requests/manual dispatch, not a documented deployment smoke check.

Make required accessibility, responsive, and performance assertions gating after remediation; make unavailable required browser engines fail the gate. Add meaningful metadata and error-path coverage. Establish a stable visual baseline with controlled browser/rendering conditions. Do not redefine passing thresholds to hide known failures. Hosted CI execution was not verified in this audit.

### F05 — SEO is only partially configured

Priority: medium; release blocker for an indexable production site. Requirements: PWS §§5, 7, 22–23, 26; FSS §§6, 18.

`src/lib/site-metadata.ts:13` leaves the origin undefined when `SITE_URL` is absent. `src/app/sitemap.ts` consequently returns an empty array, and public pages receive no canonical URL. This happened in the current build. The README correctly instructs setting the real origin, but the build and CI do not enforce that production prerequisite.

No `openGraph`, Twitter-card metadata, or JSON-LD is implemented in the inspected application. Titles, descriptions, HTML language, and one H1 per inspected page are present. Account, login and studio explicitly emit `noindex`; the robots route also disallows them. This is intentional private/demo-page indexing policy, not access control.

Require and validate the deployment origin for a production release, while permitting explicit local previews. Add shared social metadata with page overrides and a real preview asset. Add only applicable structured data based on verified business information; do not invent ratings, offers, reviews, or organization claims. Test sitemap entries, canonicals, redirects, indexability and metadata against generated HTML. Search Console and live indexing remain unverified.

### F06 — Homepage conversion copy contradicts current capabilities

Priority: high before public launch. Requirements: PWS §§2–4, 13–14, 25.25–26; FSS §22.

`src/features/storefront/HomeView.tsx:414` promises a journey from choosing a design to the inbox. Step 4 at `:519` says “Complete payment” and “Pay online in a few quick steps.” Step 5 promises delivery by email. `README.md:61`, the login preview, help page and privacy page correctly state that checkout, payments and email delivery are not active.

Make the homepage describe the actual current journey: browse, personalise, preview, save, and download a watermarked proof. Clearly label future checkout/delivery functionality if retained. This does not require implementing a payment backend as part of an audit. The inspected source did not establish fabricated testimonials or customer totals; authenticity of business/legal assertions still needs owner verification.

### F07 — Strict TypeScript does not cover the interactive engine

Priority: medium. Requirements: FSS §§10, 15, 29.13; PWS §26 engineering quality.

`tsconfig.json` enables `strict` and `allowJs`, but does not enable `checkJs`. The source inventory contains **27 non-vendor JavaScript files, approximately 12,217 lines**, including feature controllers, persistence, validation and browser services. A successful `tsc` run therefore does not establish strict type safety for most interaction logic.

The architecture document explains why the existing JavaScript engine was retained, which is a reasonable migration decision. Close the contract gap incrementally: type `BrowserScope` service consumers, catalogue records, document/layer structures, and feature initializer contexts first, then migrate or check individual modules. Keep vendored distributions excluded. Avoid converting 12K lines in one unreviewable change.

### F08 — Feature folders exist, but responsibilities and shared policies still overlap

Priority: medium. Requirements: FSS §§2–3, 5, 20–21, 28–29; PWS §25.5–6, 35.

Positive: `src/app` contains thin route modules; `src/components/site` owns the shell; `src/features` groups storefront, information, account, login and studio; `src/lib` owns browser lifecycle, motion and network helpers. `PageSurface` dynamically loads feature controllers and keeps React/imperative DOM ownership explicit.

Remaining boundaries are broad:

- `storefront.js` is 1,972 lines and combines catalogue state, search, dialogs, saved designs, carousels, language selection, navigation and content panels.
- `studio-advanced.js` is 2,670 lines and combines persistence/history, projects/pages, uploads/fonts, selection transforms and dialogs. Size alone is not the violation; the distinct responsibilities and service coupling create the maintenance burden.
- `features/information/initialize.js` imports the full storefront initializer to obtain shared interactions, including catalogue/preview dependencies, on informational pages.
- Storefront `loadCatalogue()` creates its own fetch/timeout/error path at `storefront.js:1301`, while account uses `VizhaNetwork`. Catalogue validation and saved-list storage policies are repeated rather than owned by a small shared domain service. Currency formatting is partly shared and partly repeated.
- Several information route files repeat the same stylesheet list. The removed navbar badge still has unused `.vz-nav-count` rules and a count-update selector; cleanup should follow a reference check.

Extract shared shell/dialog behavior, catalogue parsing, saved-list persistence and formatting into small focused modules. Keep feature-specific state local. Split the editor along existing domain responsibilities with tests at service boundaries. The standards do not require a new global store, new UI library, micro-frontends, or a wholesale React rewrite.

### F09 — Design tokens and CSS governance are incomplete

Priority: medium. Requirements: FSS §§4, 20–21, 23.4, 29.16–17; PWS §§2, 8, 13, 26.

Fourteen public stylesheets total **386,359 raw bytes across the project**; this is not the per-page transferred size. Shared colors and typography are redeclared in `premium.css`, `login.css` and `account.css`, with similar token names having different values. Several stylesheets contain many hardcoded colors, `!important` overrides, and layered historical rules. There is no single documented semantic token/theme contract or z-index scale.

Route-specific cascade isolation is intentional and tested; keep it while extracting shared primitive/semantic tokens and explicit surface themes. Document legitimate route variations. Do not flatten all CSS globally or mechanically replace illustration colors. Address measured readability/contrast and narrow layouts before aesthetic preferences.

### F10 — Recovery infrastructure is useful but not complete or production-observable

Priority: medium. Requirements: FSS §§12–13, 17, 26; PWS §§19–20, 26.

Positive: `BrowserScope` disposes timers, listeners, animation frames, observers, object URLs and fetches; studio recovery buffers protect failed writes during client navigation. `PageSurface` catches initializer failures and shows retry. Account request failure/retry was independently reproduced successfully.

Remaining gaps:

- There is a route `error.tsx` and custom 404, but no custom `global-error.tsx` for root-layout failures. Next provides its built-in fallback; this is not an assertion that root errors have no boundary at all. The installed Next documentation confirms that the route boundary does not catch its own root layout.
- The error component uses `reset`; installed Next 16.4.6 still supports it. `retry` is now the documented refetch-and-render mechanism. Evaluate the intended recovery behavior rather than reporting `reset` as a broken API.
- `PerformanceMonitor` starts a dynamic import without a rejection recovery path. Noncritical diagnostics should not create an unhandled rejection if that chunk fails.
- `BrowserScope.dispose()` invokes exit/cleanup callbacks without isolating exceptions, and `fetch()` retains abort listeners until scope teardown. These are code-level resilience/retention risks; existing tests did not reproduce a user-visible failure or establish a leak from them.
- `src/lib/performance.js` stores local bounded diagnostics. No reporting endpoint is configured, no release/error context is sent to an operational service, and no alerts or real-user p75 dashboard are demonstrated. Generic runtime-error counters are insufficient to diagnose production failures.

Add fault-injection tests for initialization/chunk failure, root errors, disposal exceptions and interrupted operations. Introduce minimal privacy-aware operational reporting only with a defined endpoint, data policy, release identifiers and ownership. Do not silently enable session replay or collect invitation contents.

### F11 — Progressive enhancement and action semantics need improvement

Priority: medium. Requirements: FSS §§6, 20.9, 25–26; PWS §§5, 9–10, 19, 21, 25.15–17.

Catalogue HTML contains 33 server-rendered product cards without JavaScript, which is a strong foundation. However, the homepage's featured rail starts empty and remains empty with JavaScript disabled, with no explicit fallback. Basic discovery is still possible through other homepage links; the whole page is not blank.

`SiteHeader`, `MenuDialog` and `SiteFooter` use `href="#collection"` for actions such as opening format/language dialogs. On six informational pages, this target does not exist. With JavaScript those links are intercepted and work as dialog triggers, so these are not broken normal-JavaScript navigation journeys. They remain misleading link semantics and dead fragment fallbacks. Account hash links are intentional controller routes and were not classified as broken links merely because there is no matching ID.

Use buttons for dialog actions, real URLs for navigation, and meaningful fallback destinations where progressive enhancement is intended. Server-render a small featured selection from the existing catalogue source or provide a useful fallback link/state. Test slow/failed feature loading, not just successful hydration.

### F12 — Production delivery and compatibility claims remain incomplete

Priority: release verification. Requirements: FSS §§12, 16–18; PWS §§12, 16, 18, 20–23, 26.

The local app sets CSP, anti-framing, MIME-sniffing, referrer and permissions headers; production omits `unsafe-eval`. CSP still permits inline scripts/styles for the current rendering/editor model. This is a documented protection tradeoff, not proof of an exploitable XSS issue. Dynamic HTML and import validation require continued adversarial tests. The passing dependency audit does not cover all application vulnerabilities.

No deployed origin was audited. HTTPS enforcement, edge/CDN settings, production caching, health checks, rollback process, release monitoring and production alerting cannot be certified from localhost. The current workflow is a quality workflow, not a demonstrated deployment pipeline. Static image/CSS files use stable public paths; a deliberate cache invalidation/versioning strategy is needed before giving them immutable long-lived caching.

Browser engine tests pass, but there is no explicit supported browser/version policy tied to the audience. Physical iOS/Android devices, Edge, screen readers, actual browser zoom, mobile virtual keyboards, OS high contrast, and production p75 vitals were not verified. Six invitation-language previews and local preferences are implemented; they are not a fully localized website with translated routes, locale metadata and RTL support. Those are conditional requirements if full website localization is offered.

## Architecture assessment

Keep the existing application shape:

```text
app route + metadata
  -> feature server view + shared SiteShell
  -> PageSurface (client lifecycle and lazy feature import)
      -> feature controller / studio modules
          -> shared browser services and BrowserScope
          -> localStorage / IndexedDB / same-origin static resources
```

The server-rendered composition and scoped imperative engine are a documented incremental migration. They are not inherently incompatible with Next.js or these standards. The important next step is narrower typed contracts, shared policy ownership, lighter resource delivery and enforcing the actual quality requirements. Replacing the framework or adding speculative infrastructure would not address the confirmed failures.

## Section-by-section coverage

“Partial” means useful implementation exists but the section is not fully satisfied. “Conditional” means requirements depend on features not presently offered. “Unverified” means the needed environment or evidence was unavailable. These are section-level assessments, not blanket pass claims for every listed topic.

### FRONTEND-SYSTEM-DESIGN.md

| Section                       | Assessment and evidence                                                                                                 |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 1 Core objective              | Partial: functional foundation, but F01–F12 prevent production-grade completion                                         |
| 2 Architecture                | Partial: feature folders/layers present; broad controllers and shared-policy overlap, F08                               |
| 3 Components                  | Partial: reusable shell, views and grid renderer; contracts and responsibilities need work, F07–F08                     |
| 4 Design system               | Partial: CSS variables exist; token/theme/z-index governance incomplete, F09                                            |
| 5 State/centralization        | Partial: feature-local state, URL state, storage/recovery present; shared policies duplicated, F08                      |
| 6 Routing                     | Tested client navigation/history/redirects/404; action-link fallback semantics need work, F11                           |
| 7 Responsive UI               | Fails narrow studio reflow, F02; other tested viewport records pass                                                     |
| 8 UX/accessibility            | Partial: keyboard/dialog/motion checks pass; contrast and target findings remain, F01                                   |
| 9 Rendering/performance       | Static rendering and feature imports present; budget failures, F03                                                      |
| 10 API/data                   | Partial: bounded network client and validation; separate storefront request path, F07–F08; realtime/polling conditional |
| 11 Forms/input                | Preview validation, field associations, upload checks and drafts present; real submission/server validation conditional |
| 12 Security/privacy           | Partial: headers, escaping, local data and dependency checks; production/security assurance unverified, F12             |
| 13 Resilience                 | Partial: tested recovery and cleanup; root/error-reporting/cleanup-exception gaps, F10                                  |
| 14 Testing                    | Broad functional suites; gates and missing coverage prevent full compliance, F04                                        |
| 15 Code quality               | Lint/format/TS pass within scope; unchecked legacy JS and policy duplication remain, F07–F09                            |
| 16 Delivery                   | Build and local HTTP verified; actual deployment/rollback/edge configuration unverified, F12                            |
| 17 Observability              | Local diagnostics only; no production monitoring/alerts demonstrated, F10                                               |
| 18 Localization/content       | Partial: six-language invitation previews and INR formatting; full site localization conditional, F12                   |
| 19 Advanced scalability       | Feature isolation useful; federation/micro-frontends/cross-team runtime not justified at present                        |
| 20 Engineering principles     | Partial: simple stack and ownership boundaries; duplication and graceful-enhancement gaps, F08–F11                      |
| 21 Centralization rules       | Partial: BrowserScope/network/motion shared; catalogue/storage/formatting policies overlap, F08                         |
| 22 Quality attributes         | Evaluated across this report; accessibility/performance/responsiveness/observability remain incomplete                  |
| 23 Responsive requirements    | F01–F02; safe areas, zoom and physical keyboard/device conditions need further verification                             |
| 24 Performance requirements   | Fails measured LCP/CLS; field p75/INP unavailable, F03                                                                  |
| 25 Accessibility requirements | Fails confirmed contrast; semantics and target review incomplete, F01/F11                                               |
| 26 Stability requirements     | Partial: tested HTTP/storage recovery; runtime failure paths and production reporting incomplete, F10                   |
| 27 Quality gates              | Not satisfied: known failures remain non-gating, F04                                                                    |
| 28 Implementation priority    | Remediation below follows foundation/shared policies, experience, performance, quality and operations                   |
| 29 Agent engineering rules    | Standards read; no unrelated application rewrite; evidence and limits explicit; current implementation gaps remain      |
| 30 Definition of done         | Not met: known accessibility, layout, performance and verification gaps                                                 |
| 31 Final principle            | Not yet met across all applicable attributes                                                                            |

### PUBLIC-WEBSITE-STANDARDS.md

| Section                    | Assessment and evidence                                                                                                        |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 1 Core objective           | Partial: browse/edit experience works; confirmed release gaps remain                                                           |
| 2 Experience architecture  | Partial: clear browsing/preview journeys; payment promise mismatches capability, F06                                           |
| 3 Landing page             | Product/CTA visible at reviewed widths; performance/readability/content issues, F01/F03/F06                                    |
| 4 Content architecture     | Shared shell and meaningful sections; homepage and policy capability statements conflict, F06                                  |
| 5 SEO                      | Partial: rendered content/titles/descriptions; empty sitemap and missing canonical/social/schema, F05                          |
| 6 Performance              | Fails measured budgets; media and CSS candidates identified, F03                                                               |
| 7 Rendering/delivery       | Static pages, bounded feature initialization; homepage featured content depends on JS, F11                                     |
| 8 Responsive design        | 131/132 matrix checks pass; studio 320px fails, F02; untested device/zoom dimensions remain                                    |
| 9 Interactions             | Tested normal/reduced motion and keyboard flows; dialog action semantics need work, F11                                        |
| 10 Accessibility           | Confirmed contrast failures; studio target exceptions and manual AT checks unresolved, F01                                     |
| 11 Public forms            | Demo email/code validation and local upload controls present; server submissions/auth/spam controls conditional                |
| 12 Security/privacy        | Partial local evidence; real auth/payment/server authorization conditional; deployment assurance unverified, F12               |
| 13 Trust/brand             | Brand is coherent; capabilities must be stated consistently, F06; business assertions require owner verification               |
| 14 Conversion              | Discovery/editing flow works; payment/delivery are not available, F06                                                          |
| 15 Search/discovery        | Tested local filtering, history, empty states and retained cards; full search analytics/ranking services conditional           |
| 16 Localization            | Invitation previews implemented; full localized site/RTL/hreflang not offered, F12                                             |
| 17 Images/media            | Dimensions, lazy loading and WebP exist; oversized PNGs/responsive variants require work, F03                                  |
| 18 Integrations            | Small dependency surface and local assets; no active payment/marketing/map widgets to certify; future integrations conditional |
| 19 Error handling          | Local recovery passes; root/initializer failure coverage and production diagnostics incomplete, F10                            |
| 20 Analytics/observability | No unnecessary tracking observed in inspected implementation; operational RUM/errors/alerts not established, F10               |
| 21 Compatibility           | Three engines tested; support policy, physical devices, zoom and assistive technologies unverified, F12                        |
| 22 QA                      | Extensive scripts, but confirmed failures and missing gating/SEO/error coverage, F04                                           |
| 23 Deployment              | Build/local routing verified; live origin, delivery, health/rollback and post-deploy verification absent, F05/F12              |
| 24 Quality attributes      | Assessed throughout report; not all satisfied                                                                                  |
| 25 Non-negotiable rules    | Current site fails applicable accessibility/layout/performance/content/verification requirements                               |
| 26 Definition of done      | Not met; passing build/tests alone is insufficient                                                                             |
| 27 Final principle         | Not met for a fully production-ready public release                                                                            |

## Visual review notes

The frontend review skill's inspector found 13 aesthetic FAIL categories and 7 WARN categories on the homepage; its source linter found 10 occurrences. Those house-style checks are **not identical to the two requested standards**. For example, real ordered process steps are semantically legitimate, and adding decorative motion solely to meet a motion-count heuristic would conflict with PWS §9. The inspector also read an existing direction sheet; its “font-not-dealt” warning is not evidence that the user requested those fonts here. No redesign is justified by that warning alone.

ROUND 1 — review only

- Seen in one second: a South Indian invitation storefront with clear product imagery and an Explore designs CTA.
- Idea: invitation artwork, language and ceremony-specific imagery make the product itself the main visual subject.
- Live thing: occasion filtering and personalised invitation previews.
- Layout words by section: hero=split/stacked; occasions=grid; featured=horizontal rail; process=ordered steps; formats=grid; footer=columns.
- Scores: design 7 · usability 6.5 · creativity 6.5 · content 5.5 → raw 6.65; skill FAIL cap → 6.0. This is a subjective design rubric, not an engineering compliance score.
- Caps applied: unresolved inspector FAIL categories; decorative/typographic house-style findings remain. No direction was drawn or changed because this was a review.
- Top three changes: correct the payment/email promise in `desktop-page-01.jpg` and `mobile-page-01.jpg`; increase contrast/readability of availability/process/featured helper labels visible in the captures; optimise the image-heavy first load while retaining the product imagery seen in all three fold captures.

All six homepage fold/contact-sheet images and the narrow-studio screenshot were opened and inspected. Screenshots do not replace keyboard or assistive-technology tests.

## Ordered remediation and acceptance criteria

1. **Establish honest release gates.** Add assertions for currently reported accessibility/SEO failures and fail required checks when browsers are blocked. Keep failures visible; do not suppress them. Exit: red checks accurately identify known issues.
2. **Fix confirmed user-facing defects.** Resolve contrast, review studio target alternatives, reflow its 320px header, replace action links where appropriate, and make homepage copy match current services. Exit: tested states pass automated checks and manual keyboard/reflow review.
3. **Reduce measured delivery cost.** Resize/encode emblem and decoration derivatives, introduce responsive card delivery, reserve studio geometry, and trim measured CSS with visual verification. Exit: repeated local performance profiles pass agreed budgets; production p75 monitoring is planned separately.
4. **Complete production SEO configuration.** Validate the real origin, populate sitemap/canonicals/social metadata and justified structured data. Exit: built HTML and deployed endpoints pass metadata/indexability tests.
5. **Strengthen contracts and failure isolation incrementally.** Type shared service/document/catalogue contracts, consolidate duplicated policies, separate shared shell initialization, isolate cleanup failures and cover recovery. Exit: relevant modules are checked and fault-injection/regression suites pass without changing established behavior.
6. **Establish production operations and support policy.** Verify hosting headers/HTTPS/cache invalidation, deploy/rollback/health procedures, privacy-aware monitoring and browser/device targets. Exit: recorded hosted smoke checks, monitoring ownership, physical-device/AT review and field-metric collection.

Micro-frontends, a new state library, a CMS, a PWA, session replay, full site translation and a payment backend are not prerequisites for fixing this frontend's confirmed compliance gaps. If product scope later includes those features, their conditional requirements must be reassessed.

## Evidence and reproduction

Generated evidence is intentionally ignored by Git under `performance-results/`:

- `standards-audit/report.json`: 24 route records, axe findings, controls, resource/runtime results, and 50 capture filenames.
- `standards-audit/lighthouse/`: six Lighthouse reports and summary.
- `standards-audit/dependency-audit.json`: dependency registry result.
- `standards-audit/supplemental.mjs` and `supplemental.json`: metadata/fragments, no-JavaScript rendering, 503 recovery, and header overflow diagnostics.
- `standards-audit/design/`: inspector report and six homepage images.
- `standards-audit/studio-320.png`: narrow studio screenshot.
- `next-navigation.json`, `motion.json`, `regression.json`, `http.json`, `responsive.json`, `budgets.json`, `studio-domain.json`: fresh existing-suite output. These root filenames can be overwritten by subsequent runs.

The supplemental audit initially timed out because its selector selected a retry button inside a hidden panel. The selector was narrowed to the visible saved-design panel and the run passed; that harness error is not counted as an application defect. The audit scripts also required permission to launch local browsers/listen on loopback outside the filesystem sandbox.

Reproduce using the README checks with a production preview on `127.0.0.1:5175`, then run the browser scripts documented in `tests/performance/README.md`. Set `AUDIT_PHASE=standards-audit` for route/Lighthouse captures. Inspect report contents, because the current route script does not turn accessibility findings into a failure. Run Lighthouse separately from other browser workloads.

For production certification, supply deployment evidence and complete the manual checks above. Until those are done and the confirmed failures are fixed, a claim of “100% compliant” would contradict both the measurements and the standards' prohibition on claiming unperformed verification.
