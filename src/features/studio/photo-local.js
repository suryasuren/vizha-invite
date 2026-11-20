const supported = (file) =>
  file instanceof Blob &&
  file.size > 0 &&
  file.size <= 5242880 &&
  ["image/png", "image/jpeg", "image/webp"].includes(file.type);

/** Materialized bytes avoid WebKit failures persisting temporary file-backed Blobs. */
export async function encodePhotoAsset(record) {
  const { file, ...metadata } = record;
  if (!supported(file)) throw Error("Invalid original photo");
  return {
    ...metadata,
    fileBytes: await file.arrayBuffer(),
    mimeType: file.type,
  };
}

export function decodePhotoAsset(record, owner) {
  if (!record || (record.owner !== undefined && record.owner !== owner))
    return null;
  let file = record.file;
  if (
    !file &&
    record.fileBytes instanceof ArrayBuffer &&
    record.fileBytes.byteLength <= 5242880
  )
    file = new Blob([record.fileBytes], { type: record.mimeType });
  if (!supported(file)) return null;
  return {
    id: record.id,
    name: record.name,
    file,
    ...(record.owner === undefined ? {} : { owner: record.owner }),
  };
}
