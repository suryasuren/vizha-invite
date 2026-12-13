# Recovering an uncertain staging payment order

Keep the immutable claim when an Orders request times out or its acknowledgement is lost. Never delete it to retry creation. The checkout itself re-attempts creation at most twice, each after a two-minute grace period and only while the receipt matches no provider order (ADR 018); this runbook covers what remains pending after that. The receipt is derived from the claim fingerprint and binds the verified account to authoritative purchase content.

An authorized operator supplies the isolated staging configuration privately through the process environment. Do not put credentials in command arguments, repository files, tickets or CI logs. Use the claim fingerprint and the verified account's actual authentication ID; authentication IDs are opaque strings, not necessarily UUIDs.

```sh
npx tsx scripts/operations/recover-payment.ts --reconcile CLAIM_FINGERPRINT VERIFIED_ACCOUNT_ID
```

The command checks the staging database identity/schema and verified account, finds exactly one provider order for the receipt, validates its amount, currency and immutable identity, repairs missing local records and reconciles current payment state. Its provider client permits GET requests only. A successful response contains a hashed order reference, payment status and zero provider writes.

A missing or ambiguous receipt, foreign owner, invalid claim or mismatched persisted identity stops recovery. Inspect the provider receipt and private records through authorized tools. Do not select an arbitrary match, replace an existing order or replay the original POST. Repeating recovery for the same valid claim is safe; financial records remain retained.

B33 exercised actual hosted encrypted-storage atomicity from six independent processes; only one insert won. Four separate processes recovered one real test order after an injected lost acknowledgement, with one creation attempt total and no payment attempt. The actual operator command also reconciled a retained captured test purchase twice; order, payment, delivery and cart effects remained unchanged. These exercises used independent local processes against hosted storage/provider APIs; they do not assert six distinct Netlify function instances.
