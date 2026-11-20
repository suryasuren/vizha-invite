import test from "node:test";
import assert from "node:assert/strict";
import { readRequestBody } from "../../src/server/request-body.js";

const request = (body, options = {}) =>
  new Request("http://localhost/api/", {
    method: "POST",
    body,
    duplex: "half",
    ...options,
  });

test("body reader enforces byte limits without trusting Content-Length and preserves signed bytes", async () => {
  const bytes = Buffer.from('{ "name": "விழா" }\n');
  assert.deepEqual(await readRequestBody(request(bytes), bytes.length), bytes);
  await assert.rejects(readRequestBody(request(bytes), bytes.length - 1), {
    status: 413,
  });
  await assert.rejects(
    readRequestBody(
      request("{}", { headers: { "Content-Length": "9999" } }),
      10,
    ),
    { status: 413 },
  );
  await assert.rejects(
    readRequestBody(request(bytes, { headers: { "Content-Length": "1" } }), 2),
    { status: 413 },
  );
  await assert.rejects(readRequestBody(request(null), 10), { status: 400 });
});

test("body deadline cancels a stalled stream even when cancellation never settles", async () => {
  let cancelled = false;
  const input = request(
    new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array([1]));
      },
      cancel() {
        cancelled = true;
        return new Promise(() => {});
      },
    }),
  );
  await assert.rejects(readRequestBody(input, 10, 10), { status: 408 });
  assert.equal(cancelled, true);
  assert.equal(input.body.locked, false);
});

test("client cancellation releases the stream and never returns a partial body", async () => {
  const controller = new AbortController();
  const input = request(new ReadableStream({}), { signal: controller.signal });
  const reading = readRequestBody(input, 10);
  controller.abort();
  await assert.rejects(reading, { status: 400 });
  assert.equal(input.body.locked, false);
});

test("stream failures propagate and successful reads remove abort listeners", async () => {
  const broken = request(
    new ReadableStream({
      pull(controller) {
        controller.error(new Error("broken body"));
      },
    }),
  );
  await assert.rejects(readRequestBody(broken, 10), /broken body/);
  assert.equal(broken.body.locked, false);
  const controller = new AbortController();
  const input = request("{}", { signal: controller.signal });
  assert.equal((await readRequestBody(input, 10)).toString(), "{}");
  controller.abort();
  assert.equal(input.body.locked, false);
});
