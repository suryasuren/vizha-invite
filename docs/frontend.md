# Frontend architecture

The application has one Next.js root layout. Public pages are statically rendered and use shared React components. `SiteBody` renders each route's original body attributes during server rendering, so the correct theme and image sizing apply before hydration.

Immutable internal destinations use Next's `Link`. `LiveLink` reads destinations updated by editor/form controllers from the current element. Links created inside interactive DOM regions use the same Next router through `PageSurface`; modified clicks, downloads, external links and local anchors keep their native behavior. All routes share the browser document.

## Interactive ownership

`PageSurface` initializes only the current feature bundle. A keyed surface owns its DOM subtree. React supplies the initial structure; the feature controller owns changing canvas layers, catalogue results, dialogs and form state. Do not add React state reconciliation inside a controller-owned region without migrating that region's ownership at the same time.

The existing editor is preserved as modular JavaScript behind this lifecycle boundary. New React components and infrastructure use strict TypeScript. This avoids rewriting a working canvas/document engine merely to change frameworks. It is an intentional boundary, not a second application or an iframe.

Each feature creates its own service context. Invitation rendering, document validation, locale preferences and the bounded network client are shared modules. The catalogue grid uses one escaped card renderer for both its server output and client filtering; prices and product records come from the same catalogue source.

Use `BrowserScope` for listeners, observers, timers, animation frames, fetches and object URLs. It releases persistent resources on route changes and flushes existing page-exit callbacks before disposal. Listeners on transient DOM controls do not retain detached controls in a global cleanup list. Studio IndexedDB connections close on disposal. Failed storage writes retain a temporary in-memory recovery copy across client navigation; successful saves and the privacy clear-data action remove it. The existing unsaved-change check also runs before internal link navigation. This recovery lasts only until the browser document is closed or refreshed. `window.VizhaEditor` is a temporary diagnostics bridge available only while the studio is mounted.

## Visual contract

Tab and route motion uses the shared `ViewMotion` controller. Content fades take 180ms; route content takes 220ms. Semantic state and focus update immediately. A new switch cancels previous motion in that region, closing a dialog cancels its motion, and route disposal releases all animations and media-query listeners. Reduced-motion preferences disable these effects, including preference changes during a session. The CSS in `src/app/motion.css` transitions control colors without changing their final styling or geometry.

Catalogue filtering retains cards by product ID and content signature, preserving existing image elements when a design appears in multiple categories. Changed catalogue records replace only the affected cards. Hovering or focusing an internal destination warms its feature controller alongside Next's normal route prefetching. Keep motion separate from required state changes: functionality must never depend on an animation completing.

Catalogue occasion tabs use one decorative pill that moves to the selected button over 200ms. A new selection retargets it from its current visual position; labels keep a consistent weight so switching does not resize the tabs. A scoped resize observer keeps the pill aligned after responsive or font changes. The grid uses a short opacity fade while retaining card nodes. Selection, results and keyboard focus update immediately, and reduced motion disables both animations.

Original stylesheets remain in `public/` and load in their original order for each route. Route removal also removes its stylesheets. This prevents studio, account and storefront styling from leaking into one another. Manual stylesheet links are intentional here: combining route styles globally would change the existing cascade.

Original image bytes and dimensions are retained. Native images preserve the approved rendering rather than introducing a new image transformation pipeline. SVG symbols, shell components, dialogs, navigation and the footer are shared. Source artwork and previous design references live outside `public/`.

Keep the CSS cascade, font files, responsive breakpoints and editor geometry unchanged unless a design change is explicitly requested. The existing 320px-wide studio overflow is documented in migration verification rather than silently changing its layout.

## Data, privacy and security

The frontend has no backend API or real authentication. Browser storage keys are unchanged. The network service bounds requests through body consumption, deduplicates concurrent reads, reports failures and permits retries. Requests belong to the active page scope.

Web Vitals diagnostics remain local by default through `window.VizhaPerformance`. No monitoring endpoint is configured. The production CSP permits the inline bootstrap scripts required by statically rendered Next pages and inline styles used by the editor, while restricting external resources, object embedding, framing and form destinations. Development additionally permits Next's development tooling.

The pinned QR encoder is qrcode-generator 2.0.4 (Kazuhiko Arase, MIT); the independent scanner is jsQR 1.4.0 (Apache-2.0). Their unmodified distributions and licenses are in `src/features/studio/vendor/`. QR content stays in the browser. Web Vitals uses the pinned npm package. Artwork provenance remains in `public/assets/sources.json` and the retained design source records.

The minimatch override applies a patched version to the TypeScript ESLint dependency. Keep it until that dependency updates its declared range, and rerun lint/type/build checks when changing it.
