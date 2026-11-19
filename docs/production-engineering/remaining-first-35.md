# Remaining first-35 acceptance

The fixed scope is 13 items: 397, 400, 401, 402, 403, 407, 408, 409, 410, 411, 421, 65 and 749. B32 accepted 22 of the first 35 and 33 of 767 overall. UI and production checkout remain unchanged.

## Work order

1. Hosted immutable payment-store races, real test-provider response-loss recovery, identity/content separation and a safe operator recovery procedure (400–402).
2. Durable webhook acceptance, multiple worker processes, failure/lease recovery, real test callbacks, replay/order handling and secret rotation (407–410).
3. Authentication access policy, expiry inspection scheduling, private correlated logs, retention and verified alert/recovery delivery (411, 421, 403).
4. Hosted catalogue search/filter/sort behavior, required release checks, reviewed artifact promotion and integration coverage (397, 65, 749).

Each item retains its original criteria in `first-35.json`. Local tests, synthetic provider fixtures and actual provider/hosted exercises are recorded separately. Do not label unperformed operational requirements complete.

## Confirmed external constraint

On 2026-11-19 GitHub returned HTTP 403 for both repository rulesets and branch protection: this private repository needs an eligible plan before required branch checks can be enforced. The current account has repository admin permission; the failure is a plan restriction. Do not make the repository public or change billing without explicit user approval. A release-gate script is useful but does not replace this requirement.

## Operational decisions to implement and verify

Use the existing private staging infrastructure and least-privilege credentials. Retain no raw request bodies, OTPs, cookies, email addresses or payment secrets in operational logs. Alert messages should contain only the isolated environment, finite check names, timestamps and counts. Alert recipient, message allowance and activation must be confirmed before sending any new email; earlier sign-in message approvals are exhausted. Prepare and test delivery with a captured sender first.

Financial records and immutable payment/event receipts must not be deleted as test cleanup. Generated nonfinancial fixtures can be removed after exact identity checks. Never reset a pending payment claim to retry a provider POST blindly.
