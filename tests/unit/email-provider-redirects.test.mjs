import assert from "node:assert/strict";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { createResendSender } from "../../src/server/delivery/resend.js";
import { operationalAlertSender } from "../../src/server/operations/alerts.js";

test("delivery and operations never forward private messages through provider redirects", async () => {
  let requests = 0;
  let forwarded = 0;
  let redirect = true;
  const server = createServer((request, response) => {
    request.resume();
    if (request.url === "/unexpected") forwarded++;
    else requests++;
    if (redirect && request.url !== "/unexpected") {
      response.writeHead(307, { Location: "/unexpected" });
      response.end();
    } else {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end('{"id":"generated-acknowledgement"}');
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  try {
    const transport = (url, options) => {
      assert.equal(url, "https://api.resend.com/emails");
      assert.equal(options.cache, "no-store");
      return fetch(`http://127.0.0.1:${server.address().port}/emails`, options);
    };
    const delivery = createResendSender(
      {
        RESEND_API_KEY: "synthetic-key",
        RESEND_TEST_EMAIL: "owner@example.com",
      },
      transport,
    );
    const alert = operationalAlertSender(
      {
        key: "synthetic-key",
        from: "ops@example.invalid",
        recipient: "owner@example.invalid",
      },
      transport,
    );
    const attempts = [
      () =>
        delivery(
          {
            to: "owner@example.com",
            subject: "generated fixture",
            text: "private fixture",
            html: "private fixture",
          },
          "generated-fixture",
        ),
      () =>
        alert({
          id: randomUUID(),
          observedAt: new Date().toISOString(),
          status: "PASS",
          failedChecks: [],
        }),
    ];
    for (const attempt of attempts) {
      const before = requests;
      redirect = true;
      await assert.rejects(attempt());
      assert.equal(requests, before + 1, "No automatic POST replay");
      assert.equal(
        forwarded,
        0,
        "No private payload reaches the redirect target",
      );
      redirect = false;
      await attempt();
      assert.equal(
        requests,
        before + 2,
        "A subsequent normal request recovers",
      );
    }
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});
