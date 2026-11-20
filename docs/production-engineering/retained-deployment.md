# Retained staging deployment rehearsal

The B29 rehearsal found two upload failures that ordinary build checks missed.
Netlify CLI 27.20.0 expires its function manifest after two minutes, then bundles
the function again even with `--no-build`. That fallback omitted runtime files
and returned HTTP 502. A copied manifest also contains absolute paths from the
original checkout. Finally, a no-build upload must use the adapter's public
static directory and generated redirects/headers.

`scripts/backend/prepare-retained-functions.mjs` verifies the function archive
against the SHA-256 recorded for the successful deployment, rejects symlinks,
relocates the manifest paths, and refreshes only the CLI cache timestamp. It does
not rebuild or modify the archive. Its report preserves the prior timestamp.
The expected digest must come from the earlier accepted artifact; computing a
new expected digest from an unverified copy defeats this check.

## Procedure for the protected staging alias

1. Retain an isolated copy of the successful checkout, `.next`, `.netlify` and
   locked dependencies in a private directory. Record its revision, deployment
   ID and function archive checksum. Keep the original deployment available.
2. In that retained copy only, use the adapter-generated `.netlify/netlify.toml`
   as the upload configuration, preserving its redirects and headers. Set its
   publish directory to `.netlify/static`. Do not publish the `.next` directory
   with a standalone no-build upload.
3. Run the preparation script with the retained root and recorded SHA-256.
   Immediately run CLI 27.20.0 `deploy --no-build --dir .netlify/static` against
   the reviewed protected alias, with the staging app environment/origin
   overrides. Do not use `--skip-functions-cache`. The CLI cache window is two
   minutes; if preparation expires before upload, stop and prepare again.
4. Verify fresh HTML, every referenced script, the session and owner cart, and
   the restored deployment identifier. Use `cache: "no-store"` for asset probes;
   immutable browser cache can hide missing files. Check the retained archive
   checksum again. Record failures as well as successful recovery.
5. Sign out, verify server-side session revocation and persisted fixture state,
   then remove only the exact generated test fixtures. Remove failed unpublished
   rehearsal deployments after the healthy preview has been restored.

The CLI still bundles edge-function transport during a no-build upload. B29
establishes a byte-identical server-function archive and restored application
build, not byte identity of every provider-generated deployment envelope.

## Provider limitation and remaining acceptance

Netlify documents that [skew protection only applies to the production
context](https://docs.netlify.com/deploy/deploy-overview/#deploy-contexts).
Branch/preview URLs bypass it. Protecting all deployments also disables it.
The B29 alias is a protected branch-context deployment, even though its build
configuration was selected with `--context deploy-preview`.

The initial old-asset checks allowed browser cache. Their passes prove cached
browser continuity only; they do not establish network routing to older builds.
Uncached checks expose an old chunk returning 404. Items 382 and 406 remain open.

A complete routing rehearsal needs a separately approved, isolated staging site
using its primary deployment context, staging database and test payment keys,
with a protection configuration supported by skew routing. This is not approval
to publish the existing product, change its protection, or enable live payments.
After setup, repeat different-version rollout and rollback using uncached old
assets, actual application requests, session/cart state and fresh-client checks.
Migration compatibility and real provider operations remain separate gates.


## Verified isolated primary-context rehearsal

With explicit user approval, the separate site
`https://vizha-readiness-1a7b6313.netlify.app` uses `APP_ENV=staging`, the restricted
staging application database role, test payment keys, fresh authentication and
payment-encryption secrets, and no email-delivery credentials. Its primary URL
is public and noindex; previews remain private. The saved Netlify setting is
`sso_login=true` with `sso_login_context=non_production`. The existing product
site and team defaults are unchanged.

The different application revisions `d0ac093` and `b39c533` pass forward rollout
and native rollback. Netlify's `restoreSiteDeploy` republishes the already
successful deployment on this isolated site; it does not rebuild or repackage
functions. Verify the target site ID, deployment ownership, ready state and
context before restoring. Preserve both deployments for version routing.

The original and newer tabs pass 128 assertions including uncached script
requests, authenticated owner state and logout. Fresh clients receive the active
build, and the real application sends its compiled deployment identifier. A
reusable `hostedCookieProbes` module passes 19 HTTPS cookie assertions in an
isolated generated-fixture browser; it reports attributes, never cookie values.
Database verification and fixture cleanup pass. Evidence is retained in
`evidence/b29-hosted.json`; controls 382, 406 and 413 now meet their recorded
implementation criteria. Provider email/payment delivery, expiry monitoring,
future breaking migrations and overall release acceptance remain separate.


## B31 queued-webhook and email activation revalidation

The staging email configuration was explicitly approved and activated in B31;
the earlier no-email configuration above describes the B29 baseline. See
[the email activation record](staging-email-activation.md). With no unfinished
webhook jobs, retained revisions `4ce85d5` and `de11c67` pass 152 rollout,
rollback and restore checks on the primary staging URL. Both use migration 009.
Old/new documents keep their original deployment IDs, owner state and uncached
script availability; fresh clients select the active build. Logout revokes both
views, fixture cleanup passes, and deployment `6afeb610b8f85acbe9582449` is restored
without rebuilding. The final email allowlist/key and test-payment configuration
are verified read-only after restoration. See [B31 evidence](evidence/b31.json).
