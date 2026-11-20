# Required checks for main

Activated and read back on 2026-11-20 (Asia/Kolkata), after the owner confirmed the GitHub Pro upgrade. The owner selected the solo-maintainer policy: mandatory automated checks with no second-person approval requirement.

`required-branch-checks.json` is the active configuration for `suryasuren/vizha-invite`, branch `main`. All six GitHub Actions jobs are required: backend, frontend, specification, dependencies, static and evidence. Each check is bound to GitHub Actions app ID 15368. Strict freshness and administrator enforcement are enabled. Force pushes and branch deletion are disabled; pull-request conversations must be resolved. An administrator can still change repository settings; enforcement applies while this policy remains active.

No independent review is enforced. Only `suryasuren` was an eligible collaborator when the policy was applied. This is the owner's explicit solo-maintainer choice, not evidence of independent review.

## Verification

The complete API readback matches the prepared policy. On a disposable branch with the same policy, an administrator's fast-forward push of the existing failed-frontend commit was rejected with `Required status check "frontend" is failing`. A distinct commit with a unique file tree and no check results was rejected with `6 of 6 required status checks are expected`. Both rejections left the branch unchanged. The temporary protection and branch were then removed. No deliberately failing change was merged and main's contents were not changed.

Evidence: `evidence/batch-1-branch-protection.json`. These are actual push-enforcement checks, not a PR-merge rehearsal. GitHub's native required-check semantics can accept skipped or neutral conclusions, so this setting alone does not prove every test executed. The six current workflow jobs have no job-level skip conditions; their test scripts must continue to fail on blocked or incomplete coverage.

## Remaining acceptance

CI/CD item 65 remains in progress. Batch 1 now passes 22 of 23 local quality suites, including the repaired load/API isolation and payment browser fixtures. Mobile Lighthouse performance/LCP budgets still fail on home, catalogue and studio; thresholds remain unchanged. A fully passing current revision and verification of its primary artifact promotion, readiness and rollback remain necessary. Netlify paused primary deploys after deployment credits were exhausted; the owner explicitly chose to wait for the next billing-cycle reset. Preview testing continues to work and the temporary concurrency preview was removed after acceptance. No billing change or product release is approved by this activation. Current evidence: `evidence/batch-1.json`.

Sources: [protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches), [branch protection API](https://docs.github.com/en/rest/branches/branch-protection#update-branch-protection).
