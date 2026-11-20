import assert from "node:assert/strict";
import test from "node:test";
import guard, {
  config,
} from "../../netlify/edge-functions/image-source-guard.mjs";

test("both image-CDN entry points allow only unambiguous public artwork paths", () => {
  for (const path of config.path) {
    for (const source of [
      "/assets/vow-and-bloom/silk-and-temple.webp",
      "/assets/invitations/invitation-0001/page-1.png",
      "/assets/image.hash-1.avif",
    ]) {
      const request = new Request(
        `https://staging.invalid${path}?${new URLSearchParams({ url: source, w: "640", q: "75" })}`,
      );
      assert.equal(guard(request), undefined);
    }
    for (const source of [
      "/api/session/",
      "/api/photo-uploads/generated-fixture/",
      "/assets/../api/session/",
      "/assets/%2e%2e/api/session/",
      "/assets/a%2fb.png",
      "/assets/a\\b.png",
      "/assets/a.png?url=/api/session/",
      "/assets/a.png#fragment",
      "//127.0.0.1/private.png",
      "https://169.254.169.254/latest/meta-data/",
      "https://assets.vizhainvites.com/example.webp",
      "data:image/png;base64,AAAA",
      "/assets/secret.json",
      "/assets/a.png\n",
      "",
    ]) {
      const request = new Request(
        `https://staging.invalid${path}?${new URLSearchParams({ url: source })}`,
      );
      const response = guard(request);
      assert.equal(response.status, 400, source);
      assert.equal(response.headers.get("cache-control"), "no-store");
      assert.equal(
        response.headers.get("x-vizha-image-policy"),
        "public-assets-only",
      );
    }
    assert.equal(
      guard(new Request(`https://staging.invalid${path}`)).status,
      400,
    );
    assert.equal(
      guard(
        new Request(
          `https://staging.invalid${path}?url=/assets/a.png&url=/assets/b.png`,
        ),
      ).status,
      400,
    );
  }
});
