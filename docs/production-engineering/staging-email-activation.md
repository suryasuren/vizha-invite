# Hosted staging email activation proposal

Status: explicitly approved on 2026-11-19 after the access and two-message limit were explained; activation and hosted verification are pending.

The current Netlify plan does not permit Functions-only environment scopes.
Earlier automatic approval review rejected persistent standard-scoped storage of
the existing email credential: approval for two local test emails did not cover
that broader exposure. Do not reuse that approval to enable hosted delivery.

Proposed configuration:

- Create a separate sending-only Resend API key restricted to the verified
  `staging-mail.vizhainvites.com` domain. Do not reuse a full-access account key.
- Configure it only on the isolated readiness site as a standard environment
  variable. This makes it available to that site's builds and functions; it is
  not a Functions-only secret. No account plan or billing change is proposed.
- Retain the staging sender and restrict the application recipient allowlist to
  the user's two previously approved inboxes. Production email stays separate.
- Inspect the built function archives and public files for the exact credential
  signature, without printing the credential or adding it to Git.
- Send at most one additional sign-in email to each approved inbox through the
  deployed HTTPS handler. Record provider acceptance and delivery; request inbox
  confirmation without asking for OTPs. Do not sign in to the user's account.
- If verification fails, disable hosted email and revoke only the new key after
  checking that no deployment still requires it. Preserve redacted failure
  evidence. No other Resend keys or sites are changed.

Approval must cover both the persistent build/function credential exposure and
these two additional messages. The previous two-email allowance is exhausted.
