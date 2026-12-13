# Commit history notes

## Commit titles

A commit title says what the change does, for example "Show cart totals after a price edit". It is what makes a change findable when something has to be rolled back or audited. Titles such as "updated" or "wip" are rejected by `.githooks/commit-msg`. Enable it once per clone:

```sh
git config core.hooksPath .githooks
```

`git commit --no-verify` bypasses it in an emergency. Merge, revert, `fixup!` and `squash!` commits are allowed as generated.

## Commits titled "updated"

Five commits on `staging` were pushed with the title "updated". Rewriting shared history is unsafe, so they keep their titles; this table records what each changed, from its file list. Two of them add database migrations, which matters for rollback: reverting the code does not reverse a migration.

| Commit    | Date        | What changed                                                                                                                                                                                                                                                        |
| --------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `f20eb0e` | 12 Dec 2026 | Personalization: invitation dialog, quick editor, imported templates and template dates; storefront styles and the loading screen; related browser tests.                                                                                                           |
| `9946ba1` | 12 Dec 2026 | Catalogue tabs and gallery layout (`CatalogueView`, `catalogue-tabs`, page surface).                                                                                                                                                                                |
| `ff4f157` | 12 Dec 2026 | Site header, menu, announcement bar and site-language switcher; home page and storefront styles.                                                                                                                                                                    |
| `6221e98` | 13 Dec 2026 | Admin template translations: translation API routes, background translation jobs, AI translation, review screens, template language handling in the editor and catalogue; test-database tooling. **Migration `015_template_languages.sql`.**                        |
| `e248989` | 13 Dec 2026 | Admin template lifecycle (listing route, archive confirmation, template cards and row menu); public catalogue outage fallback and failure diagnostics (ADR 016); temporary client-address probe (removed in `c2bdc09`). **Migration `016_template_lifecycle.sql`.** |
