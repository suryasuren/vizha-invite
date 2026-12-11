# Frontend engineering standards

Applies to every public, authenticated and administrative screen, shared component, controller and browser service. Use the existing [frontend architecture](frontend.md), [system design](standards/FRONTEND-SYSTEM-DESIGN.md) and [public website standards](standards/PUBLIC-WEBSITE-STANDARDS.md) alongside this document.

## Architecture and state ownership

Keep route composition in `src/app`, shared UI in `src/components`, feature behavior in `src/features`, and reusable browser infrastructure in `src/lib`. Follow the existing React/controller ownership boundaries. Every mounted controller owns cleanup of listeners, observers, timers, requests, object URLs and animation handles. Never create a second owner for a DOM region without a migration plan.

Use the server as authority for sessions, committed carts, catalogue availability/prices, purchased snapshots and financial status. Keep standalone projects, preferences, shortlists, tab-scoped checkout details and temporary editor copies distinct. A local draft is not a confirmed save or order. Clear private in-memory UI on session invalidation without broadcasting personal content between tabs.

## Visible behavior

Preserve the approved UI, content hierarchy, brand, dimensions and interaction conventions unless the task explicitly calls for a change. Scope feature CSS and avoid global selector leakage. Reuse fonts, icons, dialogs, notifications and shared motion; do not add competing systems for routine feature work.

Every data-dependent view must distinguish loading, empty, partial, error and success. Content loading uses layout-matched skeleton shimmer instead of generic activity indicators. Reserve image space and stable text geometry, respect reduced motion, and stop placeholders on failure. For uploads/exports, show real progress or accurate pending text. Never simulate successful actions or invent catalogue/account data as a runtime fallback.

Account order/saved-design and Studio artwork placeholders share trusted markup in `src/lib/loading-skeleton.js` and reuse their loaded card/grid classes. Cart loading uses the real cart layout and summary with inert controls until authoritative data resolves; it does not mount a separate three-column approximation. Admin placeholders reuse the template identity/cover and responsive table cells. Navigation retains the outgoing page, marks the selected link busy and shimmers inside that link; it never covers navigation with a generic page overlay. Page startup failure removes loading-only surfaces and exposes the existing retry action. Deferred-image shimmer ends on load, error, removal, disposal or the 15-second deadline; its animation must not transform the image itself.

## Requests and interaction

Use shared `requestJSON` and generated contracts. Bound response sizes/deadlines, cancel stale searches or unmounted work, and do not replay mutations automatically. Reuse operation identity only where the backend defines retry-safe semantics. Preserve input and provide recovery after network failure or version conflict. Disable duplicate in-flight submissions and acknowledge success only after server confirmation.

Use semantic controls, persistent labels, linked field errors, visible keyboard focus and meaningful status announcements. Modal focus must enter, remain contained and return to its trigger; Escape/back/close behavior must preserve unsaved work or explain why dismissal is temporarily blocked. Touch, IME composition, keyboard and reduced-motion interactions are first-class paths.

## Feature acceptance

| Surface                              | Required invariants                                                                                                             |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| Home / catalogue / information pages | Working navigation, honest availability, responsive assets, semantic headings and accurate public metadata                      |
| Quick personalization                | Input focus and IME retained, language-aware text fitting, stable preview and correct cart identity                             |
| Studio                               | Valid layered documents, page order, font/image restoration, undo/history behavior, lifecycle cleanup and unsaved-work handling |
| Login / account                      | Truthful delivery/error states, correct code handling, profile validation and private history ownership                         |
| Cart / checkout                      | Independent item copies, conflict feedback, authoritative save results, reviewed totals and recoverable payment uncertainty     |
| Uploads / downloads                  | Size/type feedback, progress, cancel/retry policy, private authorization and integrity failures                                 |
| Admin                                | Same universal standards plus explicit role boundary and truthful draft/publication state                                       |

Split routes and heavy editor/export code where measured use warrants it. Keep admin-only validation and tools out of the public startup path. See [performance](PERFORMANCE_AND_OPTIMIZATION.md), [responsive standards](RESPONSIVE_DESIGN_STANDARDS.md) and [QA](TESTING_AND_QA_STANDARDS.md).
