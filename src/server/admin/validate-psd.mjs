// Run in a short-lived child with no application credentials. Parse metadata
// and check the encoded rows without allocating a full canvas for every layer.
import { readFile } from "node:fs/promises";
import { inflateSync } from "node:zlib";
import { readPsd } from "ag-psd";

function check(condition) {
  if (!condition) throw Error("Invalid PSD data");
}
let budget = 1024 * 1024 * 1024;
function checkPixels(data, compression, width, rows, depth) {
  const stride = Math.ceil((width * depth) / 8);
  const length = stride * rows;
  check(width >= 0 && rows >= 0 && (budget -= length) >= 0);
  if (!length) {
    check(!data?.length);
    return;
  }
  check(data?.length);
  if (compression === 0) return check(data.length === length);
  if (compression === 2 || compression === 3) {
    check(length <= 128 * 1024 * 1024);
    const result = inflateSync(data, { maxOutputLength: length, info: true });
    return check(
      result.buffer.length === length &&
        result.engine.bytesWritten === data.length,
    );
  }
  check(compression === 1 && rows * 2 <= data.length);
  let offset = rows * 2;
  for (let row = 0; row < rows; row++) {
    const end = offset + data[row * 2] * 256 + data[row * 2 + 1];
    check(end <= data.length);
    let decoded = 0;
    while (offset < end) {
      const control = data[offset++];
      if (control === 128) continue;
      offset += control < 128 ? control + 1 : 1;
      decoded += control < 128 ? control + 1 : 257 - control;
    }
    check(offset === end && decoded === stride);
  }
  check(offset === data.length);
}

try {
  const file = await readFile(process.argv[2]);
  const psd = readPsd(file, {
    useRawData: true,
    skipThumbnail: true,
    strict: true,
    totalMemoryLimit: 128 * 1024 * 1024,
  });
  const depth = psd.bitsPerChannel;
  const composite = psd.rawCompositeData;
  check(
    composite?.length >= 2 &&
      psd.channels >= (psd.colorMode === 3 ? 3 : psd.colorMode === 4 ? 4 : 1),
  );
  checkPixels(
    composite.subarray(2),
    composite[0] * 256 + composite[1],
    psd.width,
    psd.height * psd.channels,
    depth,
  );
  const layers = [...(psd.children || [])];
  let count = 0;
  while (layers.length) {
    const layer = layers.pop();
    check(++count <= 4096);
    if (layer.children) layers.push(...layer.children);
    for (const channel of layer.rawData?.channels || []) {
      const bounds =
        channel.id === -2
          ? layer.mask
          : channel.id === -3
            ? layer.realMask
            : layer;
      check(bounds);
      checkPixels(
        channel.data,
        channel.compression,
        bounds.right - bounds.left,
        bounds.bottom - bounds.top,
        depth,
      );
    }
  }
} catch {
  process.exitCode = 2;
}
