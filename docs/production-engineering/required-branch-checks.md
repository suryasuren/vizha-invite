# Required checks for main

Prepared, not activated. GitHub rejected protection reads with HTTP 403 on 2026-11-19 because the private repository's current plan does not support branch protection. GitHub Pro is listed at USD 4/month for a personal account; taxes and checkout currency may differ. No billing change is authorized.

`required-branch-checks.json` is the exact proposed update for `suryasuren/vizha-invite`, branch `main`. Check names and GitHub Actions app ID 15368 were confirmed from actual check runs on commit `457e23e02119c53297e22ee98102ea73c02c7c5c`. All six jobs are required, including frontend performance. Cancelled, skipped, missing or unsuccessful checks must not qualify. The branch must be current with main; administrators cannot bypass checks. Force pushes and branch deletion are disabled.

One independent approving reviewer is required, and the last push needs approval from someone other than its author. The owner must have an eligible collaborator available before adopting this review requirement; self-approval cannot satisfy it. This is a proposal, not evidence that those reviewers or protections currently exist.

After the owner upgrades and confirms the review policy, apply the JSON to the GitHub branch-protection API, read it back and compare every required check and policy. Then use a disposable branch and draft PR to demonstrate that failed and missing checks prevent merging. Do not merge a deliberately failing PR or weaken the frontend gate to pass acceptance.

Sources: [GitHub plans FAQ](https://docs.github.com/en/get-started/learning-about-github/faq-about-changes-to-githubs-plans), [protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches), [branch protection API](https://docs.github.com/en/rest/branches/branch-protection#update-branch-protection).
