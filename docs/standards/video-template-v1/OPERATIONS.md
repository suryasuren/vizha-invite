# Video drafts and catalogue previews

## Add a design

1. Prepare the assets outside the website using the [Premiere checklist](AUTHORING.md). Keep Premiere sources and rights records in the private authoring library. Use a different stable key for each film and start at revision 1. For an updated cut, increment the previous revision by one.
2. Package only declared files at the ZIP root. The optional command below creates a new ZIP and refuses to overwrite an existing file. The source directory must include only export assets. Avoid Mac metadata, wrapper directories, scripts and archive comments.
3. In **Admin → Video Template → Add template**, enter the display title and INR price, choose the ZIP and save. Reopen an incomplete upload with the original ZIP to resume. An identical upload reuses the draft. A failed import can be retried or discarded.
4. Wait for **Private draft** and open **Preview**. Select a field to pause at a readable frame. The browser updates linked appearances as you type. Use **Individual text placements** for independent wording or to hide one appearance with an empty override. Removing an override restores the linked text.
5. **View saved proof** plays the last accepted render. Switch back to continue editing. Choose **Render preview** to submit the current values and save a new proof after validation. Closing without rendering discards local edits. Always check the rendered proof for exact shaping, timing, lighting, reflections and occlusion. Live motion is an approximation.
6. Check each placement and remove personal information before review. Use sample information only.

```sh
python3 scripts/video/pack.py /path/to/export /path/to/design.zip
```

## Choose a card clip

Open **Admin → Video Template → Card clip**. Scrub the private film and choose **Use current time**, move the slider or enter a start in whole seconds. Choose a duration of 5–10 seconds. Check the time range and use **Play clip** before **Save clip**. The end must fit within the film.

New renders start with the opening eight seconds or the available whole seconds if shorter. Films under five seconds cannot be published. Rendering a new proof resets the clip, so choose the interval after editing the text. Reviewers can change a private draft’s clip before approval. Publishers can replace a published clip without withdrawing the listing. A pending approval keeps its reviewed selection.

The worker creates a separate 720 × 1280 MP4 with the chosen frames and audio. The existing clip remains available during preparation. On failure the existing clip remains in place and the admin can retry. Public playback requires a prepared clip. The clean, full-length review sample is available only to authorised admins.

## Publish a video sample

Apply migrations through 024 with the normal migration runner before deploying the matching backend. New video products use `VI-03-NNNN` and their default SKU adds `-MP4`. Migration 023 grants the application role permission to execute `public.sync_video_product(uuid)`. Keep direct catalogue writes and video ID allocation restricted. Publication and withdrawal update the video, its product and its default variant in one transaction. A failed transaction leaves the last committed state intact. Check the draft status before retrying a failed request.

Run `npm run test:admin` against the disposable local database to check role boundaries, publishing, withdrawal and republication. For a full video test, set `VIDEO_TEST_ZIP` to an absolute path to a private test ZIP with at least ten seconds of footage and set `VIZHA_REAL_CLAMAV=true` with current scanner definitions. The default test scanner accepts PSD fixtures only.

1. Select **Review & publish** on a ready draft. Play the catalogue sample and check the title, price, English wording, field count and placements. Changes made in the live editor require **Render preview** before review.
2. Choose an active category. Pause on a clear frame and select **Use current frame**. Verify the small cover beside the player. The server validates the image, encodes it as WebP and stores it with the proof.
3. Confirm rights to the footage, music, fonts and sample details. Select **Publish video**. With separate roles, a reviewer selects **Review** and **Approve for publishing** first. A publisher then opens **Publish** and confirms the approved sample and cover.
4. Open **View catalogue** or visit `/video-invitations/` in the same environment. Visitors can see the listing and watch the selected 5–10 second clip with the approved names and audio. The homepage plays the clip muted on hover. Selecting the card on either page opens the customer editor. The cover badge shows the full invitation length when idle and “Preview” during hover playback.
5. An owner can select **Unpublish** to remove the listing and disable its preview and cover URLs for new requests. This cannot recall already downloaded or buffered data. The draft remains private. Review again to issue a new public URL.

Each review records the actor, rights confirmation, proof, cover and category. Only one revision of a template can be live per storage scope. Unpublish before rendering changes to that draft or publishing another revision. Rendering a new proof invalidates a pending approval. The worker renders the watermarked editing proof and the unwatermarked public sample from the same frames and wording. The public page serves the cover, clean short clip and full watermarked editing preview with web fonts, animation data and approved sample wording. Visitors can save the media and data their browsers receive. Keep personal information out of approved examples. The original ZIP, full clean sample, admin proof and storage identifiers remain private.

## Customer editor

The editor loads on demand. The template’s field groups determine the steps. Selecting a field pauses at a readable frame and updates linked appearances in the browser. The Review step shows all values and supports replay from the beginning. Checkout saves English wording with the template lettering in the purchased snapshot. Independently edited placements retain their own text. See [staging invitation tests](../../production-engineering/delivery-recovery.md#staging-invitation-tests) for the separate delivery worker and test email configuration.

The editor uses the publication URL with `?editor=layout` for the customer form and web lettering data and `?editor=film` for the 540 × 960 video. The worker bakes the diagonal watermark into that video. Each request checks the publication, storage scope and current proof. Withdrawing a listing disables both endpoints. If the editor assets cannot load, the visitor can retry or watch the approved short clip. Never substitute the clean full film.

### Earlier publications

Earlier publications without a clip stay hidden. To prepare an opening clip for an existing publication with permission to show it, run the following command with its public UUID in the intended environment.

```sh
npm run backend:video:worker -- --prepare-sample <publication-uuid>
```

The worker uses the stored full sample when available. Otherwise it verifies the original archive, renders the approved values and placement overrides, checks the text and matches the cover frame. It attaches the clip only if the same publication and proof are still current. Repeat runs skip a prepared clip. For an older private draft, render a new preview before publishing.

### Supported intake

Single regular ZIP, stored or deflated, up to 2 GiB and 64 entries. Supply the [v1 documents](README.md), silent background, watermarked proxy, WebP cover, declared audio if present, and a matching OFL notice for every standalone TrueType face. Pair each `Fonts/name.ttf` with `Fonts/name-ofl.txt`. A notice is not verification of licensing. The current worker accepts en-IN, text, character, date and time fields, nonnegative tracking, sizes 12–240 px and the two documented profiles. Photo layers are unsupported. Use H.264 with explicit BT.709 colour tags on both films. The worker adds its own watermark to the private proof.

## Data and permissions

- The website stores only reusable application code, schemas and common brand assets. The database stores draft metadata, editable field descriptions, revision identifiers, SHA-256 hashes, processing state and the accepted proof values. The display title and integer paise amount come from the authenticated form. No video product number is allocated.
- The existing environment-specific admin storage settings select the private R2 bucket. The `admin-videos/` prefix separates immutable source and proof objects from the PSD namespace. Each object group uses a server UUID. Never serve the private bucket publicly. With no bucket, local Staging alone permits an external development directory under the account home.
- Upload permission covers intake, resuming and retrying owned uploads. Owners can discard failed or incomplete uploads. Uploaders can also discard their own incomplete and failed uploads. Reviewers can render new proofs. Review and publish access permit viewing proofs. The server checks current permissions on every proof, live stream and lettering layout request. Both video variants support authenticated byte ranges.
- The browser hashes the file incrementally, then sends up to two 3 MiB parts at a time. The server verifies every part and stores it conditionally. A PostgreSQL row records progress. The worker verifies the reassembled ZIP and private proof checksums. Do not use the uploaded title, file paths or private storage keys as access credentials.

## Live preview

The worker derives a private, diagonally watermarked 540 × 960 background with short keyframe intervals from the validated master. This avoids stacking a second watermark over the uploaded proxy. It also prepares the validated title tracks and deduplicated WOFF fonts with their notices. Keep the common Capriola face in the worker image. The layout and video share a private object prefix, independent of the replaceable proof. Text edits run locally, without an upload or queue request. The admin browser uses the saved proof if the layout exceeds 10 MiB, a font fails to load or the live stream fails.

For a ready draft imported before live previews were available, run the following command with its database UUID in the correct environment. It verifies the archive and conditionally attaches the new assets only if the accepted proof is still current. Repeating the command skips a prepared draft. The existing proof keeps its watermark until the next successful render.

```sh
npm run backend:video:worker -- --prepare-live "$DRAFT_UUID"
```

## Run the worker

Use an isolated non-root worker with a writable private temporary directory, pinned Python dependencies, a current ClamAV installation and the same environment, database and private storage configuration as the admin site. Set `VIDEO_PYTHON` to the worker virtual environment interpreter. Set `ADMIN_CLAMAV_DATABASE` when using a custom signature directory. Keep signatures current. The scanner rejects definitions older than three days. For development the package directory below is also supported.

```sh
python3 -m pip install --target .local/video-tools -r scripts/video/requirements.txt
npm run backend:video:worker -- --check
npm run backend:video:worker -- --watch
```

The check verifies database identity and schema and constructs the storage client. Test actual bucket access, scanning and rendering with a private draft. Run one supervised worker initially. Use `--once` for one poll. The web application does not spawn the worker. Use a separate compute service for hosted operation. Do not run sustained video processing in a web request.

The worker claims a single eligible row with a 30-minute lease and releases the database connection before transfer and rendering. A separate process receives only its working directory and tool settings. Its deadline is 20 minutes. After a transient error, the queue delays the retry. After three attempts the library reports a failure. A failed replacement keeps the last playable proof. Expired leases are reclaimable and stale workers cannot overwrite accepted work. Repeated preview requests require another successful claim. Scale with additional independent worker processes after measuring memory, disk, network and render throughput.

Before public deployment enforce OS-level CPU, memory, network and filesystem isolation for media decoding. Monitor queue age, scanner freshness, failed jobs, abandoned uploads and orphan proof prefixes. Reconcile against live database references before deleting private objects. The admin library shows 20 templates per page and the public catalogue shows 24. Verify hosted storage, roles, playback, withdrawal and monitoring in the deployment environment before release.
