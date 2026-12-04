// Generated from shared response schemas. Run npm run api:browser:write.
const pattern0 = new RegExp(
  "^(?:[A-Za-z0-9_'+\\-]+\\.)*[A-Za-z0-9_'+\\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\\-]*\\.)+[A-Za-z]{2,}$",
);
const pattern1 = new RegExp(
  "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$",
);
const pattern2 = new RegExp(
  "^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))T(?:(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?(?:Z|([+-](?:[01]\\d|2[0-3]):[0-5]\\d)))$",
);
const pattern3 = new RegExp("^[a-f0-9]{64}$");
const validators = {
  adminSession: (value) =>
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    typeof value["email"] === "string" &&
    pattern0.test(value["email"]),
  adminUpload: (value) =>
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    typeof value["id"] === "string" &&
    pattern1.test(value["id"]) &&
    ["uploading", "complete", "deleting"].includes(value["state"]) &&
    typeof value["state"] === "string" &&
    Array.isArray(value["parts"]) &&
    value["parts"].every(
      (item1) => Number.isSafeInteger(item1) && item1 >= 0 && item1 <= 599,
    ) &&
    ((typeof value["productId"] === "string" &&
      pattern1.test(value["productId"])) ||
      value["productId"] === null),
  adminTemplates: (value) =>
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Array.isArray(value["pending"]) &&
    value["pending"].length <= 3 &&
    value["pending"].every(
      (item1) =>
        item1 !== null &&
        typeof item1 === "object" &&
        !Array.isArray(item1) &&
        typeof item1["id"] === "string" &&
        pattern1.test(item1["id"]) &&
        typeof item1["name"] === "string" &&
        ["uploading", "deleting"].includes(item1["state"]) &&
        typeof item1["state"] === "string",
    ) &&
    Array.isArray(value["templates"]) &&
    value["templates"].length <= 20 &&
    value["templates"].every(
      (item1) =>
        item1 !== null &&
        typeof item1 === "object" &&
        !Array.isArray(item1) &&
        typeof item1["id"] === "string" &&
        pattern1.test(item1["id"]) &&
        typeof item1["code"] === "string" &&
        typeof item1["name"] === "string" &&
        typeof item1["category"] === "string" &&
        Number.isSafeInteger(item1["unitAmount"]) &&
        item1["unitAmount"] <= 9007199254740991 &&
        item1["unitAmount"] > 0 &&
        typeof item1["filename"] === "string" &&
        Number.isSafeInteger(item1["bytes"]) &&
        item1["bytes"] <= 9007199254740991 &&
        item1["bytes"] > 0 &&
        typeof item1["createdAt"] === "string" &&
        pattern2.test(item1["createdAt"]) &&
        ["draft", "ready", "published"].includes(item1["status"]) &&
        typeof item1["status"] === "string" &&
        (typeof item1["revision"] === "string" || item1["revision"] === null) &&
        (typeof item1["preparationError"] === "string" ||
          item1["preparationError"] === null) &&
        typeof item1["categorySlug"] === "string" &&
        ((Number.isSafeInteger(item1["designId"]) &&
          item1["designId"] <= 9007199254740991 &&
          item1["designId"] > 0) ||
          item1["designId"] === null) &&
        (typeof item1["previewImage"] === "string" ||
          item1["previewImage"] === null),
    ) &&
    Array.isArray(value["categories"]) &&
    value["categories"].every(
      (item1) =>
        item1 !== null &&
        typeof item1 === "object" &&
        !Array.isArray(item1) &&
        typeof item1["id"] === "string" &&
        pattern1.test(item1["id"]) &&
        typeof item1["name"] === "string",
    ) &&
    Number.isSafeInteger(value["page"]) &&
    value["page"] >= 1 &&
    value["page"] <= 10000 &&
    typeof value["hasMore"] === "boolean",
  adminTemplatePart: (value) =>
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    typeof value["base64"] === "string" &&
    value["base64"].length <= 699052 &&
    typeof value["sha256"] === "string" &&
    pattern3.test(value["sha256"]),
  auth: (value) =>
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    value["ok"] === true &&
    typeof value["ok"] === "boolean" &&
    (!Object.hasOwn(value, "expiresIn") ||
      (value["expiresIn"] === 300 && Number.isFinite(value["expiresIn"]))),
};
export function validateAPIResponse(path, method, data) {
  path = new URL(path, "https://first-party.invalid").pathname;
  if (
    method === "POST" &&
    new RegExp("^/api/admin/templates/[a-zA-Z0-9-]{1,80}/prepare/$").test(path)
  )
    return validators.auth(data);
  if (
    method === "POST" &&
    new RegExp("^/api/admin/templates/[a-zA-Z0-9-]{1,80}/publish/$").test(path)
  )
    return validators.auth(data);
  if (method === "GET" && path === "/api/admin/session/")
    return validators.adminSession(data);
  if (method === "GET" && path === "/api/admin/templates/")
    return validators.adminTemplates(data);
  if (method === "POST" && path === "/api/admin/templates/")
    return validators.adminUpload(data);
  if (
    method === "DELETE" &&
    new RegExp("^/api/admin/templates/[a-zA-Z0-9-]{1,80}/$").test(path)
  )
    return validators.auth(data);
  if (
    method === "GET" &&
    new RegExp(
      "^/api/admin/templates/[a-zA-Z0-9-]{1,80}/chunks/(?:0|[1-9][0-9]{0,2})/$",
    ).test(path)
  )
    return validators.adminTemplatePart(data);
  if (
    method === "PUT" &&
    new RegExp(
      "^/api/admin/templates/[a-zA-Z0-9-]{1,80}/chunks/(?:0|[1-9][0-9]{0,2})/$",
    ).test(path)
  )
    return validators.adminUpload(data);
  if (
    method === "POST" &&
    new RegExp("^/api/admin/templates/[a-zA-Z0-9-]{1,80}/complete/$").test(path)
  )
    return validators.adminUpload(data);
  return false;
}
