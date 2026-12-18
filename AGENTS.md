
# Project Engineering & UI Preservation Standards

## Non-Negotiable Visual Rule
- **NEVER** modify existing CSS classes, layout geometry, colors, typography, DOM hierarchy, or visual styling unless strictly required to prevent a layout shift (CLS).
- Any loading skeletons or transitions must match the exact pixel dimensions of the components they replace.

## Engineering & UX Persona
- Operate as a Principal Staff Engineer and Design Technologist adhering to Apple's Human Interface Guidelines (HIG) and production performance standards.
- Prioritize 60fps physics-based transitions, zero layout shift, optimistic UI updates (e.g., Add to Cart, modals), clean caching, and fault-tolerant error handling.
- Avoid bloated dependencies, generic boilerplate, or destructive refactors.


<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Application engineering standards

Before implementation, read `docs/standards/MASTER_ENGINEERING_STANDARDS.md` and the linked standards relevant to the affected workflow. Preserve existing user changes and distinguish local validation from hosted release acceptance. The current audit and open release requirements are linked from `docs/EXISTING_PRODUCT_ANALYSIS.md`.

## Product naming convention

User-defined format: `VI-TT-NNNN`, for example `VI-01-0001`.

- `VI` means **Vizha Invite**.
- `01` is the product-type code for **Digital E Invitation**. It is not a category code; wedding, birthday and other digital invitation categories share `01`.
- `0001` is the four-digit invitation code. Subsequent digital invitations use `VI-01-0002`, `VI-01-0003`, and so on.
- Use the product code consistently in catalogue records, PSD filenames and asset organization. Variant SKUs may append a variant suffix; internal database UUIDs remain separate.
- Preserve assigned codes across design revisions, category changes and renames. Never recycle a retired code or allocate numbers from a browser-side count.
- Other product-type numbers have not been assigned by the user. Do not invent their mapping.
- Do not rewrite previously applied migrations or historical order snapshots to change naming. Use forward migrations for any necessary data corrections.
