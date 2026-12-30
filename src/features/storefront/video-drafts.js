const keyFor = (id) => `vizha-video-invitation-draft-v1:${id}`;
const fieldKey = /^[\w:.-]{1,160}$/u;

function normalizedFields(fields) {
  if (!fields || typeof fields !== "object" || Array.isArray(fields))
    return {};
  return Object.fromEntries(
    Object.entries(fields)
      .filter(
        ([key, value]) => fieldKey.test(key) && typeof value === "string",
      )
      .slice(0, 100)
      .map(([key, value]) => [key, value.slice(0, 100)]),
  );
}

export function readVideoDraft(storage, id) {
  try {
    const saved = JSON.parse(storage.getItem(keyFor(id)) || "null");
    if (!saved || saved.version !== 1) return;
    return normalizedFields(saved.fields);
  } catch {
    return;
  }
}

export function writeVideoDraft(storage, id, fields) {
  const normalized = normalizedFields(fields);
  try {
    storage.setItem(
      keyFor(id),
      JSON.stringify({ version: 1, fields: normalized }),
    );
    return normalized;
  } catch {
    return null;
  }
}
