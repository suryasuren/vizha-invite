import assert from "node:assert/strict";
import test from "node:test";
import {
  loginDestination,
  isInvitationDownload,
} from "../../src/lib/login-destination.js";

test("login returns only to known app pages or a canonical invitation download", () => {
  const download =
    "/downloads/invitations/12345678-1234-1234-1234-123456789012/";
  for (const path of ["/", "/cart/", "/account/", download])
    assert.equal(loginDestination(path), path);
  assert(isInvitationDownload(download));
  for (const path of [
    undefined,
    [download],
    "https://example.com/",
    "//example.com/",
    "/\\evil/",
    "javascript:alert(1)",
    download + "?next=//evil",
    download + "#secret",
    download + "../",
    "/downloads/invitations/invalid/",
    "%2f%2fevil",
  ])
    assert.equal(loginDestination(path), "/");
  assert.equal(loginDestination(undefined, "/account/"), "/account/");
});
