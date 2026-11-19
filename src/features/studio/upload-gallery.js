const image = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const original = (value) =>
  typeof value === "string" && /^photo-[a-f0-9-]{36}$/.test(value);

export function readUploadGallery(raw) {
  if (typeof raw !== "string" || raw.length > 1500000) return [];
  try {
    const saved = JSON.parse(raw);
    if (!Array.isArray(saved)) return [];
    return saved
      .filter(
        (photo) =>
          photo &&
          ((typeof photo.src === "string" && image.test(photo.src)) ||
            (photo.src === null &&
              photo.localOriginal === true &&
              original(photo.originalAsset))) &&
          typeof photo.name === "string" &&
          photo.name.length <= 70 &&
          (photo.collection === undefined ||
            (typeof photo.collection === "string" &&
              photo.collection.length <= 40)) &&
          Number.isSafeInteger(photo.w) &&
          photo.w > 0 &&
          photo.w <= 1200 &&
          Number.isSafeInteger(photo.h) &&
          photo.h > 0 &&
          photo.h <= 1200,
      )
      .slice(0, 12)
      .map((photo) => ({
        src: photo.src,
        name: photo.name,
        collection: photo.collection || "",
        w: photo.w,
        h: photo.h,
        originalAsset: original(photo.originalAsset)
          ? photo.originalAsset
          : null,
      }));
  } catch {
    return [];
  }
}
