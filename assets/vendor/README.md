# QR encoder

`qrcode-generator.js` is the unmodified browser distribution from **qrcode-generator 2.0.4** (Kazuhiko Arase, MIT).

- Source: https://github.com/kazuhikoarase/qrcode-generator
- Pinned distribution: https://registry.npmjs.org/qrcode-generator/-/qrcode-generator-2.0.4.tgz
- License: `qrcode-generator-LICENSE`

It is served locally. QR content is encoded in the browser; it is not sent to a QR service. `studio-qr.js` supplies UTF-8 bytes using TextEncoder and adds SVG styling.

The independent **jsQR 1.4.0** scanner is also served locally as `jsQR.js`, with its MIT license in `jsQR-LICENSE`. The studio uses it to check QR readability in the actual watermarked output before downloading. A test copy remains under `ui-checks/studio/vendor/`.

- Source: https://github.com/cozmo/jsQR
- Version: 1.4.0
- QR images and decoded content remain in the browser.
