// Generated from shared response schemas. Run npm run api:browser:write.
const pattern0 = new RegExp(
  "^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))T(?:(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?(?:Z|([+-](?:[01]\\d|2[0-3]):[0-5]\\d)))$",
);
const pattern1 = new RegExp(
  "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$",
);
const pattern2 = new RegExp(
  "^(?:[A-Za-z0-9_'+\\-]+\\.)*[A-Za-z0-9_'+\\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\\-]*\\.)+[A-Za-z]{2,}$",
);
const pattern3 = new RegExp("^[a-f0-9]{64}$");
const isObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const validators = {
  adminOrders: (value) =>
    isObject(value) &&
    isObject(value["counts"]) &&
    Number.isSafeInteger(value["counts"]["all"]) &&
    value["counts"]["all"] >= 0 &&
    value["counts"]["all"] <= 9007199254740991 &&
    Number.isSafeInteger(value["counts"]["card"]) &&
    value["counts"]["card"] >= 0 &&
    value["counts"]["card"] <= 9007199254740991 &&
    Number.isSafeInteger(value["counts"]["video"]) &&
    value["counts"]["video"] >= 0 &&
    value["counts"]["video"] <= 9007199254740991 &&
    isObject(value["periods"]) &&
    Number.isSafeInteger(value["periods"]["0"]) &&
    value["periods"]["0"] >= 0 &&
    value["periods"]["0"] <= 9007199254740991 &&
    Number.isSafeInteger(value["periods"]["7"]) &&
    value["periods"]["7"] >= 0 &&
    value["periods"]["7"] <= 9007199254740991 &&
    Number.isSafeInteger(value["periods"]["15"]) &&
    value["periods"]["15"] >= 0 &&
    value["periods"]["15"] <= 9007199254740991 &&
    Number.isSafeInteger(value["periods"]["30"]) &&
    value["periods"]["30"] >= 0 &&
    value["periods"]["30"] <= 9007199254740991 &&
    Number.isSafeInteger(value["periods"]["60"]) &&
    value["periods"]["60"] >= 0 &&
    value["periods"]["60"] <= 9007199254740991 &&
    Number.isSafeInteger(value["periods"]["90"]) &&
    value["periods"]["90"] >= 0 &&
    value["periods"]["90"] <= 9007199254740991 &&
    Array.isArray(value["orders"]) &&
    value["orders"].length <= 10 &&
    value["orders"].every(
      (item1) =>
        isObject(item1) &&
        typeof item1["orderId"] === "string" &&
        typeof item1["receipt"] === "string" &&
        ["live", "test"].includes(item1["mode"]) &&
        typeof item1["mode"] === "string" &&
        ["created", "pending", "paid", "failed", "refunded"].includes(
          item1["status"],
        ) &&
        typeof item1["status"] === "string" &&
        typeof item1["createdAt"] === "string" &&
        pattern0.test(item1["createdAt"]) &&
        ((typeof item1["paidAt"] === "string" &&
          pattern0.test(item1["paidAt"])) ||
          item1["paidAt"] === null) &&
        typeof item1["name"] === "string" &&
        typeof item1["email"] === "string" &&
        typeof item1["phone"] === "string" &&
        Number.isSafeInteger(item1["subtotal"]) &&
        item1["subtotal"] >= 0 &&
        item1["subtotal"] <= 9007199254740991 &&
        Number.isSafeInteger(item1["discount"]) &&
        item1["discount"] >= 0 &&
        item1["discount"] <= 9007199254740991 &&
        Number.isSafeInteger(item1["tax"]) &&
        item1["tax"] >= 0 &&
        item1["tax"] <= 9007199254740991 &&
        Number.isSafeInteger(item1["amount"]) &&
        item1["amount"] >= 0 &&
        item1["amount"] <= 9007199254740991 &&
        Number.isSafeInteger(item1["captured"]) &&
        item1["captured"] >= 0 &&
        item1["captured"] <= 9007199254740991 &&
        Number.isSafeInteger(item1["refunded"]) &&
        item1["refunded"] >= 0 &&
        item1["refunded"] <= 9007199254740991 &&
        (typeof item1["paymentId"] === "string" ||
          item1["paymentId"] === null) &&
        (typeof item1["method"] === "string" || item1["method"] === null) &&
        Array.isArray(item1["items"]) &&
        item1["items"].every(
          (item3) =>
            isObject(item3) &&
            (typeof item3["code"] === "string" || item3["code"] === null) &&
            typeof item3["name"] === "string" &&
            ["card", "video", "unknown"].includes(item3["kind"]) &&
            typeof item3["kind"] === "string" &&
            (typeof item3["language"] === "string" ||
              item3["language"] === null) &&
            (([
              "queued",
              "leased",
              "sending",
              "accepted",
              "delivered",
              "delayed",
              "bounced",
              "failed",
              "suppressed",
              "uncertain",
              "dead",
              "cancelled",
            ].includes(item3["delivery"]) &&
              typeof item3["delivery"] === "string") ||
              item3["delivery"] === null) &&
            ((typeof item3["updated"] === "string" &&
              pattern0.test(item3["updated"])) ||
              item3["updated"] === null) &&
            ((Number.isSafeInteger(item3["attempts"]) &&
              item3["attempts"] >= 0 &&
              item3["attempts"] <= 9007199254740991) ||
              item3["attempts"] === null) &&
            (typeof item3["failure"] === "string" || item3["failure"] === null),
        ),
    ),
  adminVideoChange: (value) =>
    isObject(value) &&
    typeof value["id"] === "string" &&
    pattern1.test(value["id"]) &&
    Array.isArray(value["parts"]) &&
    value["parts"].every(
      (item1) =>
        Number.isSafeInteger(item1) &&
        item1 >= -9007199254740991 &&
        item1 <= 9007199254740991,
    ),
  adminVideos: (value) =>
    isObject(value) &&
    typeof value["hasMore"] === "boolean" &&
    Array.isArray(value["categories"]) &&
    value["categories"].every(
      (item1) =>
        isObject(item1) &&
        typeof item1["id"] === "string" &&
        pattern1.test(item1["id"]) &&
        typeof item1["name"] === "string",
    ) &&
    Array.isArray(value["drafts"]) &&
    value["drafts"].every(
      (item1) =>
        isObject(item1) &&
        typeof item1["id"] === "string" &&
        pattern1.test(item1["id"]) &&
        typeof item1["title"] === "string" &&
        Number.isSafeInteger(item1["price"]) &&
        item1["price"] >= -9007199254740991 &&
        item1["price"] <= 9007199254740991 &&
        typeof item1["state"] === "string" &&
        typeof item1["own"] === "boolean" &&
        (typeof item1["error"] === "string" || item1["error"] === null) &&
        ((Number.isSafeInteger(item1["revision"]) &&
          item1["revision"] >= -9007199254740991 &&
          item1["revision"] <= 9007199254740991) ||
          item1["revision"] === null) &&
        ((typeof item1["proof"] === "string" &&
          pattern1.test(item1["proof"])) ||
          item1["proof"] === null) &&
        ((typeof item1["publication"] === "string" &&
          pattern1.test(item1["publication"])) ||
          item1["publication"] === null) &&
        ((typeof item1["category"] === "string" &&
          pattern1.test(item1["category"])) ||
          item1["category"] === null) &&
        typeof item1["published"] === "boolean" &&
        ((Number.isSafeInteger(item1["clipStart"]) &&
          item1["clipStart"] >= -9007199254740991 &&
          item1["clipStart"] <= 9007199254740991) ||
          item1["clipStart"] === null) &&
        ((Number.isSafeInteger(item1["clipDuration"]) &&
          item1["clipDuration"] >= -9007199254740991 &&
          item1["clipDuration"] <= 9007199254740991) ||
          item1["clipDuration"] === null) &&
        typeof item1["clipPending"] === "boolean" &&
        Number.isSafeInteger(item1["placements"]) &&
        item1["placements"] >= -9007199254740991 &&
        item1["placements"] <= 9007199254740991 &&
        Number.isSafeInteger(item1["count"]) &&
        item1["count"] >= -9007199254740991 &&
        item1["count"] <= 9007199254740991 &&
        typeof item1["updated"] === "string",
    ),
  adminVideoDetail: (value) =>
    isObject(value) &&
    Number.isSafeInteger(value["fps"]) &&
    value["fps"] >= -9007199254740991 &&
    value["fps"] <= 9007199254740991 &&
    Number.isSafeInteger(value["frames"]) &&
    value["frames"] >= -9007199254740991 &&
    value["frames"] <= 9007199254740991 &&
    Number.isSafeInteger(value["revision"]) &&
    value["revision"] >= -9007199254740991 &&
    value["revision"] <= 9007199254740991 &&
    Array.isArray(value["fields"]) &&
    value["fields"].every(
      (item1) =>
        isObject(item1) &&
        typeof item1["id"] === "string" &&
        typeof item1["label"] === "string" &&
        typeof item1["group"] === "string" &&
        typeof item1["type"] === "string" &&
        typeof item1["required"] === "boolean" &&
        typeof item1["sample"] === "string" &&
        typeof item1["value"] === "string",
    ) &&
    Array.isArray(value["layers"]) &&
    value["layers"].every(
      (item1) =>
        isObject(item1) &&
        typeof item1["id"] === "string" &&
        typeof item1["field"] === "string" &&
        Number.isSafeInteger(item1["start"]) &&
        item1["start"] >= -9007199254740991 &&
        item1["start"] <= 9007199254740991 &&
        typeof item1["override"] === "boolean" &&
        (typeof item1["replacement"] === "string" ||
          item1["replacement"] === null) &&
        typeof item1["resolved"] === "string",
    ),
  adminRoleChange: (value) =>
    isObject(value) &&
    ["none", "sent", "local", "restricted", "unavailable"].includes(
      value["delivery"],
    ) &&
    typeof value["delivery"] === "string",
  adminSession: (value) =>
    isObject(value) &&
    typeof value["email"] === "string" &&
    pattern2.test(value["email"]),
  adminUpload: (value) =>
    isObject(value) &&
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
    isObject(value) &&
    Array.isArray(value["pending"]) &&
    value["pending"].length <= 3 &&
    value["pending"].every(
      (item1) =>
        isObject(item1) &&
        typeof item1["id"] === "string" &&
        pattern1.test(item1["id"]) &&
        typeof item1["name"] === "string" &&
        ["uploading", "deleting"].includes(item1["state"]) &&
        typeof item1["state"] === "string" &&
        (typeof item1["sha256"] === "string" || item1["sha256"] === null) &&
        typeof item1["filename"] === "string" &&
        Number.isSafeInteger(item1["unitAmount"]) &&
        item1["unitAmount"] <= 9007199254740991 &&
        item1["unitAmount"] > 0 &&
        typeof item1["categoryId"] === "string" &&
        pattern1.test(item1["categoryId"]),
    ) &&
    Array.isArray(value["templates"]) &&
    value["templates"].length <= 20 &&
    value["templates"].every(
      (item1) =>
        isObject(item1) &&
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
        pattern0.test(item1["createdAt"]) &&
        ["draft", "ready", "published", "archived"].includes(item1["status"]) &&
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
    isObject(value["counts"]) &&
    Number.isSafeInteger(value["counts"]["draft"]) &&
    value["counts"]["draft"] >= 0 &&
    value["counts"]["draft"] <= 9007199254740991 &&
    Number.isSafeInteger(value["counts"]["ready"]) &&
    value["counts"]["ready"] >= 0 &&
    value["counts"]["ready"] <= 9007199254740991 &&
    Number.isSafeInteger(value["counts"]["published"]) &&
    value["counts"]["published"] >= 0 &&
    value["counts"]["published"] <= 9007199254740991 &&
    Number.isSafeInteger(value["counts"]["archived"]) &&
    value["counts"]["archived"] >= 0 &&
    value["counts"]["archived"] <= 9007199254740991 &&
    Array.isArray(value["categories"]) &&
    value["categories"].every(
      (item1) =>
        isObject(item1) &&
        typeof item1["id"] === "string" &&
        pattern1.test(item1["id"]) &&
        typeof item1["name"] === "string",
    ) &&
    Number.isSafeInteger(value["page"]) &&
    value["page"] >= 1 &&
    value["page"] <= 10000 &&
    typeof value["hasMore"] === "boolean",
  adminTemplateTranslations: (value) =>
    isObject(value) &&
    typeof value["revision"] === "string" &&
    ["ta", "en", "hi", "kn", "te", "ml"].includes(value["from"]) &&
    typeof value["from"] === "string" &&
    typeof value["occasion"] === "string" &&
    isObject(value["document"]) &&
    isObject(value["languages"]) &&
    isObject(value["jobs"]),
  adminTemplateTranslationStatus: (value) =>
    isObject(value) &&
    typeof value["revision"] === "string" &&
    isObject(value["languages"]) &&
    isObject(value["jobs"]),
  adminTemplateTranslationJob: (value) =>
    isObject(value) &&
    typeof value["id"] === "string" &&
    pattern1.test(value["id"]) &&
    ["ta", "en", "hi", "kn", "te", "ml"].includes(value["language"]) &&
    typeof value["language"] === "string" &&
    ["queued", "running", "done", "failed"].includes(value["state"]) &&
    typeof value["state"] === "string" &&
    Number.isSafeInteger(value["attempts"]) &&
    value["attempts"] >= 0 &&
    value["attempts"] <= 3 &&
    (typeof value["error"] === "string" || value["error"] === null) &&
    typeof value["createdAt"] === "string" &&
    (typeof value["finishedAt"] === "string" || value["finishedAt"] === null),
  adminTemplateTranslation: (value) =>
    isObject(value) &&
    ["ta", "en", "hi", "kn", "te", "ml"].includes(value["language"]) &&
    typeof value["language"] === "string" &&
    isObject(value["state"]) &&
    typeof value["state"]["base"] === "string" &&
    Array.isArray(value["state"]["rows"]) &&
    value["state"]["rows"].length <= 400 &&
    value["state"]["rows"].every(
      (item2) =>
        isObject(item2) &&
        typeof item2["id"] === "string" &&
        typeof item2["label"] === "string" &&
        typeof item2["role"] === "string" &&
        typeof item2["method"] === "string" &&
        typeof item2["source"] === "string" &&
        (typeof item2["text"] === "string" || item2["text"] === null) &&
        typeof item2["backTranslation"] === "string" &&
        typeof item2["verdict"] === "string" &&
        typeof item2["reason"] === "string" &&
        Array.isArray(item2["flags"]) &&
        item2["flags"].every((item4) => typeof item4 === "string"),
    ) &&
    isObject(value["state"]["layers"]) &&
    typeof value["state"]["approved"] === "boolean" &&
    ((isObject(value["state"]["approvedBy"]) &&
      typeof value["state"]["approvedBy"]["id"] === "string" &&
      typeof value["state"]["approvedBy"]["email"] === "string") ||
      value["state"]["approvedBy"] === null) &&
    (typeof value["state"]["approvedAt"] === "string" ||
      value["state"]["approvedAt"] === null) &&
    (typeof value["state"]["cover"] === "string" ||
      value["state"]["cover"] === null) &&
    typeof value["state"]["translatedAt"] === "string" &&
    typeof value["state"]["updatedAt"] === "string",
  adminTemplatePart: (value) =>
    isObject(value) &&
    typeof value["base64"] === "string" &&
    value["base64"].length <= 699052 &&
    typeof value["sha256"] === "string" &&
    pattern3.test(value["sha256"]),
  auth: (value) =>
    isObject(value) &&
    value["ok"] === true &&
    typeof value["ok"] === "boolean" &&
    (!Object.hasOwn(value, "expiresIn") ||
      (value["expiresIn"] === 300 && Number.isFinite(value["expiresIn"]))),
};
export function validateAPIResponse(path, method, data) {
  path = new URL(path, "https://first-party.invalid").pathname;
  if (method === "GET" && path === "/api/admin/videos/")
    return validators.adminVideos(data);
  if (
    method === "GET" &&
    new RegExp("^/api/admin/videos/[a-zA-Z0-9-]{1,80}/$").test(path)
  )
    return validators.adminVideoDetail(data);
  if (method === "POST" && path === "/api/admin/videos/")
    return validators.adminVideoChange(data);
  if (method === "POST" && path === "/api/admin/orders/")
    return validators.adminOrders(data);
  if (method === "POST" && path === "/api/admin/roles/")
    return validators.adminRoleChange(data);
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
  if (
    method === "GET" &&
    new RegExp("^/api/admin/templates/[a-zA-Z0-9-]{1,80}/translations/$").test(
      path,
    )
  )
    return validators.adminTemplateTranslations(data);
  if (
    method === "POST" &&
    new RegExp("^/api/admin/templates/[a-zA-Z0-9-]{1,80}/translations/$").test(
      path,
    )
  )
    return validators.adminTemplateTranslationJob(data);
  if (
    method === "GET" &&
    new RegExp(
      "^/api/admin/templates/[a-zA-Z0-9-]{1,80}/translations/status/$",
    ).test(path)
  )
    return validators.adminTemplateTranslationStatus(data);
  if (
    method === "PUT" &&
    new RegExp("^/api/admin/templates/[a-zA-Z0-9-]{1,80}/translations/$").test(
      path,
    )
  )
    return validators.adminTemplateTranslation(data);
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
    method === "DELETE" &&
    new RegExp("^/api/admin/templates/[a-zA-Z0-9-]{1,80}/draft/$").test(path)
  )
    return validators.auth(data);
  if (
    method === "POST" &&
    new RegExp("^/api/admin/templates/[a-zA-Z0-9-]{1,80}/listing/$").test(path)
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
