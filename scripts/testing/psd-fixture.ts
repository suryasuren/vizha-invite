import { randomBytes } from "node:crypto";
// An uncompressed, 8-bit RGB PSD with three planar channels and a unique pixel.
export function psdFixture(width = 200, height = 200) {
  const bytes = Buffer.alloc(40 + width * height * 3);
  bytes.write("8BPS");
  bytes.writeUInt16BE(1, 4);
  bytes.writeUInt16BE(3, 12);
  bytes.writeUInt32BE(height, 14);
  bytes.writeUInt32BE(width, 18);
  bytes.writeUInt16BE(8, 22);
  bytes.writeUInt16BE(3, 24);
  randomBytes(16).copy(bytes, 40);
  return bytes;
}
