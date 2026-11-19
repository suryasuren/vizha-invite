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
