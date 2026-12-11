## Public Website Engineering Standards (MANDATORY)

For every public-facing website implementation, you MUST read and comply with:

1. `docs/standards/FRONTEND-SYSTEM-DESIGN.md` — Overall frontend architecture and engineering standards.
2. `docs/standards/PUBLIC-WEBSITE-STANDARDS.md` — Public-facing UX, visual quality, SEO, responsiveness, accessibility, performance, privacy, and conversion standards.

Both documents are mandatory and complementary.

Before implementing or modifying any public-facing page, component, interaction, or feature:

- Understand the intended user journey and website purpose.
- Inspect the existing architecture and design system.
- Reuse existing components and centralized infrastructure.
- Maintain consistent branding and visual language.
- Ensure mobile-first responsive behavior.
- Prioritize SEO, accessibility, and semantic correctness.
- Optimize loading, rendering, and interaction performance.
- Handle loading, empty, success, and error states.
- Respect privacy and security requirements.
- Verify all applicable functionality, responsive behavior, and quality checks.

Do not optimize only for code correctness. Every implementation must also meet the expected public-facing user experience and production quality.

Do not blindly rewrite existing code. Make incremental, maintainable, and architecture-aligned improvements.

Any deviation from these standards must have a clear technical justification.

These requirements apply to all new development, modifications, bug fixes, refactoring, and performance improvements.
