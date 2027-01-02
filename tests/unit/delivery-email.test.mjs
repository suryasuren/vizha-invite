import assert from "node:assert/strict";
import test from "node:test";
import {
  invitationEmail,
  videoInvitationEmail,
} from "../../src/server/delivery/email.js";
const data = {
  customerName: "Asha <Rani>",
  invitationName: "Gold & Silk\r\nEvening",
  orderNumber: "VZH-2027-0001",
  siteURL: "https://staging.vizhainvites.com/",
};
const page = { filename: "silk-page-01.jpg", width: 1440, height: 1920 };
const video = { ...data, filename: "silk-1080p.mp4", bytes: 12000000 };

test("both delivery formats include order and file details with only the Vizha logo", () => {
  const card = invitationEmail({ ...data, pages: [page] });
  const film = videoInvitationEmail(video);
  for (const [message, filename] of [
    [card, page.filename],
    [film, video.filename],
  ]) {
    assert.doesNotMatch(message.subject, /[\r\n]/);
    assert.match(message.html, /Asha &lt;Rani&gt;/);
    assert.match(message.html, /Gold &amp; Silk Evening/);
    assert.doesNotMatch(message.html, /Download your invitation|data:image/);
    assert.match(message.html, /We’ve attached/);
    assert.ok(message.text.includes(filename));
    for (const body of [message.text, message.html]) {
      assert.ok(body.includes(data.orderNumber));
      assert.ok(body.includes(data.siteURL + "account/#orders"));
      assert.ok(body.includes(data.siteURL + "help/"));
    }
    assert.equal(message.html.match(/<img /g)?.length, 1);
    assert.ok(
      message.html.includes(
        data.siteURL + "_next/image/?url=%2Fassets%2Fvizha-p7-emblem.png",
      ),
    );
    assert.doesNotMatch(message.html, /cid:/);
  }
  assert.match(card.html, /1 page · JPEG \+ PDF/);
  assert.match(card.html, /Image for sharing/);
  assert.match(card.html, /Printable invitation/);
  assert.match(card.html, /1 file/);
  assert.match(card.text, /1 page · JPEG \+ PDF/);
  assert.match(
    card.subject,
    /Your e-invitation is ready — Gold & Silk Evening/,
  );
  assert.match(
    film.subject,
    /Your video invitation is ready — Gold & Silk Evening/,
  );
  assert.doesNotMatch(card.html, /MP4|1080p/);
  assert.doesNotMatch(film.html, /JPEG|PDF|Printable invitation/);
  assert.doesNotMatch(card.text, /MP4|PNG/);
  assert.doesNotMatch(film.text, /JPEG|PDF|PNG/);
  assert.match(film.html, /12\.0 MB/);
  assert.match(film.text, /Full HD 1080p/);
});

test("private links retain query parameters and give sign-in and expiry instructions", () => {
  const options = { ...data, pages: [page], attached: false };
  assert.throws(() => invitationEmail(options), /download link/);
  const downloadURL =
    "https://staging.vizhainvites.com/download/?id=1&version=2";
  const message = invitationEmail({
    ...options,
    downloadURL,
    downloadExpiresAt: "2027-02-05T18:00:00+05:30",
  });
  assert.match(message.html, /id=1&amp;version=2/);
  assert.match(message.html, /Inside the ZIP file/);
  assert.match(message.html, /as a ZIP file containing the images and PDF/);
  assert.match(message.html, /Download your invitation/);
  assert.ok(message.text.includes(downloadURL));
  for (const body of [message.text, message.html]) {
    assert.match(body, /Sign in/);
    assert.match(body, /2027-02-05 at 12:30 UTC/);
    assert.doesNotMatch(body, /attached/i);
  }
  assert.throws(
    () => videoInvitationEmail({ ...video, siteURL: "javascript:alert(1)" }),
    /HTTPS/,
  );
});
