# Request correlation and log contract

The API returns a server-generated UUID in `X-Request-ID`. Unexpected-error JSON also contains the same `requestId`. Incoming request IDs are ignored. A reference identifies the server response that produced it; a publicly cached response can retain that original reference.

Each wrapped API invocation writes one JSON `request.completed` event to the application's stdout. Fields are `timestamp`, `requestId`, a static `operation`, numeric HTTP `status`, nonnegative `durationMs`, and `outcome` (`success`, `rejected`, `error`). Unexpected failures may add `failure`: `dependency_unavailable`, `dependency_timeout`, `database_conflict`, or `unexpected`. Timing ends when the handler produces its response, not when the customer finishes downloading it. Health failures still produce status-based events. Local developer-only review-email endpoints are outside this production API wrapper.

Every reported failure also writes one `request.failure` JSON line to stderr with the same `requestId` and `failure`, plus `errorName` (class name), an allow-listed `errorCode` (for example a PostgreSQL SQLSTATE) and up to 12 `stack` frame locations relative to the project root. Error messages, details, query strings and inputs are never included: the message header is removed from the stack before frames are kept. Correlate a customer-visible request reference with this line to locate the fault. `request.completed` keeps its strict shape.

Never append customer details, URLs/query strings, headers, cookies, tokens, request/response bodies, rendered invitations, provider responses, raw exceptions, SQL or credentials to these events. The logger does not accept arbitrary metadata. Authentication operations use a fixed label rather than the user-supplied catch-all path. Logging exceptions are contained; they must not cause another payment, delivery or cart write.

For an incident, obtain the response reference and search the deployment's application logs for that exact `requestId`. Inspect the operation, status and duration. Correlate with aggregate database/provider health through authorized operator tooling. Do not ask customers to send session cookies or payment payloads. A reference is not authorization to view customer records.

Serialization failures, invalid response DTOs and incompatible payload/status pairs produce the finite classification `response_contract_invalid`. The public response remains a safe correlated 503. No invalid payload, schema diagnostic or serialization exception is included in the log.

After a deployment, export that deployment's function logs privately as JSON Lines and run:

```sh
node scripts/testing/api-contract-status.mjs <private-log-export> <start-ISO-time> <end-ISO-time> [expected-request-ids.json]
```

The window must be at most 24 hours; exports are limited to 16 MiB. The check accepts application JSON events and host JSON Lines log records containing an application event in `message`. It deduplicates request references, prints aggregate counts only, and exits unsuccessfully for any response-contract failure or missing/malformed evidence. For acceptance, supply a JSON array of the expected probe UUIDs: any missing reference makes the result incomplete. The reference file is limited to 512 KiB and 10,000 entries. A passing result covers only events in that export.

Historical provider queries can omit events without a pagination cursor. B32 recovered all synthetic-fault references with five-second query windows; a live log subscription captured all five normal API references when historical exports remained incomplete. Start a live provider log stream before acceptance probes, retain the export privately, and validate every expected reference. Never infer complete collection from an HTTP 200 export response or from observing some healthy events.

The final B32 session-route rehearsal produced one intentional contract alarm from a generated account with invalid stored output data. All three expected references (healthy, failed, recovered) appeared in the live stream. The invalid value was absent from the public error and provider logs; restoring the data produced a healthy event, and the fixture was removed. The monitor correctly exited as failed for the fault window and passed for the recovery reference.

On failure, use the request reference privately to locate the operation, fix the serializer or DTO mapping, rerun contract tests, and verify a clean deployed request and log event. Do not suppress the category or relax a schema merely to clear the monitor.

This code does not configure a hosted log sink, retention, access controls, dashboards or alerts. Before release, verify collection for the actual deployment, exercise denied requests and a dependency outage, confirm alert delivery/recovery, and record retention and access decisions. Group latency/error rates by the finite operation name; do not introduce user-level metric labels. Separate expected 4xx rejection/429 abuse limits from service 5xx failures. Thresholds require representative hosted traffic and an agreed service objective. Async-local correlation currently ends at the API boundary; durable job correlation and distributed provider tracing remain open.

## Real-visitor page speed (`web_vitals`)

After the first paint, each page loads `src/lib/performance.js`, which records Core Web Vitals (LCP, CLS, INP, FCP, TTFB) and long tasks. When the page is hidden it sends them to `POST /api/vitals/`, the address named by the `vizha-performance-endpoint` meta tag. The server writes one `web_vitals` line to the Render log. It contains the page reduced to a known route (any other path becomes `other`; query strings are dropped), `mobile` or `desktop`, the browser's network class, each metric's rounded value, rating and navigation type, and long-task totals. It never contains an account, address, query string or free text. Each metric's `id` is random per page view; a page hidden more than once sends again, so count each `id` once.

The endpoint accepts same-origin JSON only. It has a per-client limit of 30 readings a minute and a per-instance total of 600 a minute, both in memory and never logged, and excess readings get 429. It makes no database or operations-storage writes; the usual `request.completed` line (`web_vitals.record`) still appears.

To read it, search the Render log for `"event":"web_vitals"`, filter by `route` and `viewport`, and take the 75th percentile of each metric. Judge against the targets in `docs/standards/PERFORMANCE_AND_OPTIMIZATION.md` (LCP ≤ 2.5 s, CLS ≤ 0.1, INP ≤ 200 ms). Render's free log retention is short, so export a sample before it expires if you need a longer baseline.
