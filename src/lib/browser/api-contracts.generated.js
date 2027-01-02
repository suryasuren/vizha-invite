// Generated from shared response schemas. Run npm run api:browser:write.
const pattern0 = new RegExp(
  "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$",
);
const pattern1 = new RegExp("^[a-f0-9]{64}$");
const pattern2 = new RegExp(
  "^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))T(?:(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?(?:Z|([+-](?:[01]\\d|2[0-3]):[0-5]\\d)))$",
);
const pattern3 = new RegExp("^[A-Za-z0-9+/]+={0,2}$");
const pattern4 = new RegExp(
  "^(?:[A-Za-z0-9_'+\\-]+\\.)*[A-Za-z0-9_'+\\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\\-]*\\.)+[A-Za-z]{2,}$",
);
const pattern5 = new RegExp("^[a-zA-Z0-9-]{1,80}$");
const isObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const validators = {
  photoUpload: (value) =>
    isObject(value) &&
    isObject(value["upload"]) &&
    typeof value["upload"]["id"] === "string" &&
    pattern0.test(value["upload"]["id"]) &&
    typeof value["upload"]["sha256"] === "string" &&
    pattern1.test(value["upload"]["sha256"]) &&
    Number.isSafeInteger(value["upload"]["bytes"]) &&
    value["upload"]["bytes"] >= 1 &&
    value["upload"]["bytes"] <= 5242880 &&
    ["image/png", "image/jpeg", "image/webp"].includes(
      value["upload"]["mimeType"],
    ) &&
    typeof value["upload"]["mimeType"] === "string" &&
    typeof value["upload"]["name"] === "string" &&
    value["upload"]["name"].length >= 1 &&
    value["upload"]["name"].length <= 70 &&
    typeof value["upload"]["collection"] === "string" &&
    value["upload"]["collection"].length <= 40 &&
    ["pending", "complete"].includes(value["upload"]["state"]) &&
    typeof value["upload"]["state"] === "string" &&
    value["upload"]["chunkBytes"] === 524288 &&
    Number.isFinite(value["upload"]["chunkBytes"]) &&
    Array.isArray(value["upload"]["parts"]) &&
    value["upload"]["parts"].length <= 10 &&
    value["upload"]["parts"].every(
      (item2) => Number.isSafeInteger(item2) && item2 >= 0 && item2 <= 9,
    ) &&
    typeof value["upload"]["expiresAt"] === "string" &&
    pattern2.test(value["upload"]["expiresAt"]),
  photoUploads: (value) =>
    isObject(value) &&
    typeof value["userId"] === "string" &&
    value["userId"].length >= 1 &&
    Array.isArray(value["uploads"]) &&
    value["uploads"].length <= 12 &&
    value["uploads"].every(
      (item1) =>
        isObject(item1) &&
        typeof item1["id"] === "string" &&
        pattern0.test(item1["id"]) &&
        typeof item1["sha256"] === "string" &&
        pattern1.test(item1["sha256"]) &&
        Number.isSafeInteger(item1["bytes"]) &&
        item1["bytes"] >= 1 &&
        item1["bytes"] <= 5242880 &&
        ["image/png", "image/jpeg", "image/webp"].includes(item1["mimeType"]) &&
        typeof item1["mimeType"] === "string" &&
        typeof item1["name"] === "string" &&
        item1["name"].length >= 1 &&
        item1["name"].length <= 70 &&
        typeof item1["collection"] === "string" &&
        item1["collection"].length <= 40 &&
        ["pending", "complete"].includes(item1["state"]) &&
        typeof item1["state"] === "string" &&
        item1["chunkBytes"] === 524288 &&
        Number.isFinite(item1["chunkBytes"]) &&
        Array.isArray(item1["parts"]) &&
        item1["parts"].length <= 10 &&
        item1["parts"].every(
          (item3) => Number.isSafeInteger(item3) && item3 >= 0 && item3 <= 9,
        ) &&
        typeof item1["expiresAt"] === "string" &&
        pattern2.test(item1["expiresAt"]),
    ),
  photoChunk: (value) =>
    isObject(value) &&
    typeof value["sha256"] === "string" &&
    pattern1.test(value["sha256"]) &&
    typeof value["base64"] === "string" &&
    value["base64"].length >= 4 &&
    value["base64"].length <= 699052 &&
    pattern3.test(value["base64"]),
  health: (value) =>
    isObject(value) &&
    ["ready", "unavailable"].includes(value["status"]) &&
    typeof value["status"] === "string",
  webVitals: (value) =>
    isObject(value) &&
    value["accepted"] === true &&
    typeof value["accepted"] === "boolean",
  auth: (value) =>
    isObject(value) &&
    value["ok"] === true &&
    typeof value["ok"] === "boolean" &&
    (!Object.hasOwn(value, "expiresIn") ||
      (value["expiresIn"] === 300 && Number.isFinite(value["expiresIn"]))),
  session: (value) =>
    (isObject(value) && value["user"] === null) ||
    (isObject(value) &&
      isObject(value["user"]) &&
      typeof value["user"]["id"] === "string" &&
      value["user"]["id"].length >= 1 &&
      typeof value["user"]["email"] === "string" &&
      pattern4.test(value["user"]["email"]) &&
      typeof value["user"]["name"] === "string" &&
      ((isObject(value["profile"]) &&
        typeof value["profile"]["name"] === "string" &&
        typeof value["profile"]["mobile"] === "string" &&
        typeof value["profile"]["state"] === "string" &&
        typeof value["profile"]["whatsapp_mobile"] === "string" &&
        typeof value["profile"]["onboarding_completed_at"] === "string" &&
        pattern2.test(value["profile"]["onboarding_completed_at"])) ||
        value["profile"] === null) &&
      typeof value["needsOnboarding"] === "boolean" &&
      ["staging", "production"].includes(value["environment"]) &&
      typeof value["environment"] === "string"),
  profile: (value) =>
    isObject(value) &&
    isObject(value["profile"]) &&
    typeof value["profile"]["name"] === "string" &&
    typeof value["profile"]["mobile"] === "string" &&
    typeof value["profile"]["state"] === "string" &&
    typeof value["profile"]["whatsappMobile"] === "string" &&
    (!Object.hasOwn(value["profile"], "photo") ||
      typeof value["profile"]["photo"] === "string" ||
      value["profile"]["photo"] === null),
  cart: (value) =>
    isObject(value) &&
    Number.isSafeInteger(value["revision"]) &&
    value["revision"] >= 0 &&
    value["revision"] <= 9007199254740991 &&
    Array.isArray(value["items"]) &&
    value["items"].length <= 5 &&
    value["items"].every(
      (item1) =>
        isObject(item1) &&
        item1["version"] === 1 &&
        Number.isFinite(item1["version"]) &&
        typeof item1["id"] === "string" &&
        pattern5.test(item1["id"]) &&
        Number.isSafeInteger(item1["design"]) &&
        item1["design"] <= 9007199254740991 &&
        item1["design"] > 0 &&
        ["ta", "te", "kn", "ml", "hi", "en"].includes(item1["language"]) &&
        typeof item1["language"] === "string" &&
        ["basic", "studio", "video"].includes(item1["origin"]) &&
        typeof item1["origin"] === "string" &&
        (!Object.hasOwn(item1, "basic") || true) &&
        (!Object.hasOwn(item1, "document") || true) &&
        (!Object.hasOwn(item1, "videoId") ||
          (typeof item1["videoId"] === "string" &&
            pattern0.test(item1["videoId"]))) &&
        (!Object.hasOwn(item1, "fields") ||
          (isObject(item1["fields"]) &&
            Object.entries(item1["fields"]).every(
              ([key3, entry3]) =>
                typeof key3 === "string" &&
                key3.length >= 1 &&
                key3.length <= 100 &&
                typeof entry3 === "string" &&
                entry3.length <= 500,
            ))) &&
        (!Object.hasOwn(item1, "fontStyle") ||
          (typeof item1["fontStyle"] === "string" &&
            item1["fontStyle"].length <= 80)) &&
        Number.isFinite(item1["updatedAt"]) &&
        item1["updatedAt"] >= 0,
    ) &&
    typeof value["userId"] === "string" &&
    value["userId"].length >= 1 &&
    Array.isArray(value["products"]) &&
    value["products"].every(
      (item1) =>
        isObject(item1) &&
        Number.isSafeInteger(item1["id"]) &&
        item1["id"] <= 9007199254740991 &&
        item1["id"] > 0 &&
        typeof item1["catalogProductId"] === "string" &&
        pattern0.test(item1["catalogProductId"]) &&
        typeof item1["code"] === "string" &&
        item1["code"].length >= 1 &&
        typeof item1["name"] === "string" &&
        typeof item1["description"] === "string" &&
        typeof item1["image"] === "string" &&
        (!Object.hasOwn(item1, "images") ||
          (isObject(item1["images"]) &&
            (!Object.hasOwn(item1["images"], "en") ||
              typeof item1["images"]["en"] === "string") &&
            (!Object.hasOwn(item1["images"], "ta") ||
              typeof item1["images"]["ta"] === "string") &&
            (!Object.hasOwn(item1["images"], "te") ||
              typeof item1["images"]["te"] === "string") &&
            (!Object.hasOwn(item1["images"], "kn") ||
              typeof item1["images"]["kn"] === "string") &&
            (!Object.hasOwn(item1["images"], "ml") ||
              typeof item1["images"]["ml"] === "string") &&
            (!Object.hasOwn(item1["images"], "hi") ||
              typeof item1["images"]["hi"] === "string"))) &&
        Array.isArray(item1["categories"]) &&
        item1["categories"].every(
          (item3) => typeof item3 === "string" && item3.length >= 1,
        ) &&
        Number.isFinite(item1["price"]) &&
        item1["price"] >= 0 &&
        Number.isSafeInteger(item1["unitAmount"]) &&
        item1["unitAmount"] >= 0 &&
        item1["unitAmount"] <= 9007199254740991 &&
        typeof item1["format"] === "string" &&
        item1["format"].length >= 1 &&
        typeof item1["language"] === "string" &&
        item1["language"].length >= 1 &&
        typeof item1["languageLabel"] === "string" &&
        item1["languageLabel"].length >= 1 &&
        Array.isArray(item1["languages"]) &&
        item1["languages"].every(
          (item3) => typeof item3 === "string" && item3.length >= 1,
        ) &&
        (typeof item1["template"] === "string" || item1["template"] === null) &&
        (isObject(item1["templateDocument"]) ||
          item1["templateDocument"] === null) &&
        (typeof item1["templateRevision"] === "string" ||
          item1["templateRevision"] === null) &&
        Number.isSafeInteger(item1["pageCount"]) &&
        item1["pageCount"] <= 9007199254740991 &&
        item1["pageCount"] > 0 &&
        typeof item1["collection"] === "string" &&
        typeof item1["searchTerms"] === "string" &&
        typeof item1["status"] === "string" &&
        item1["status"].length >= 1 &&
        typeof item1["available"] === "boolean" &&
        typeof item1["url"] === "string" &&
        (!Object.hasOwn(item1, "videoId") ||
          (typeof item1["videoId"] === "string" &&
            pattern0.test(item1["videoId"]))),
    ),
  cartWrite: (value) =>
    isObject(value) &&
    Number.isSafeInteger(value["revision"]) &&
    value["revision"] >= 0 &&
    value["revision"] <= 9007199254740991 &&
    Array.isArray(value["items"]) &&
    value["items"].length <= 5 &&
    value["items"].every(
      (item1) =>
        isObject(item1) &&
        item1["version"] === 1 &&
        Number.isFinite(item1["version"]) &&
        typeof item1["id"] === "string" &&
        pattern5.test(item1["id"]) &&
        Number.isSafeInteger(item1["design"]) &&
        item1["design"] <= 9007199254740991 &&
        item1["design"] > 0 &&
        ["ta", "te", "kn", "ml", "hi", "en"].includes(item1["language"]) &&
        typeof item1["language"] === "string" &&
        ["basic", "studio", "video"].includes(item1["origin"]) &&
        typeof item1["origin"] === "string" &&
        (!Object.hasOwn(item1, "basic") || true) &&
        (!Object.hasOwn(item1, "document") || true) &&
        (!Object.hasOwn(item1, "videoId") ||
          (typeof item1["videoId"] === "string" &&
            pattern0.test(item1["videoId"]))) &&
        (!Object.hasOwn(item1, "fields") ||
          (isObject(item1["fields"]) &&
            Object.entries(item1["fields"]).every(
              ([key3, entry3]) =>
                typeof key3 === "string" &&
                key3.length >= 1 &&
                key3.length <= 100 &&
                typeof entry3 === "string" &&
                entry3.length <= 500,
            ))) &&
        (!Object.hasOwn(item1, "fontStyle") ||
          (typeof item1["fontStyle"] === "string" &&
            item1["fontStyle"].length <= 80)) &&
        Number.isFinite(item1["updatedAt"]) &&
        item1["updatedAt"] >= 0,
    ),
  catalogue: (value) =>
    isObject(value) &&
    Number.isSafeInteger(value["page"]) &&
    value["page"] >= 1 &&
    value["page"] <= 10000 &&
    typeof value["hasMore"] === "boolean" &&
    Array.isArray(value["products"]) &&
    value["products"].length <= 50 &&
    value["products"].every(
      (item1) =>
        isObject(item1) &&
        typeof item1["id"] === "string" &&
        pattern0.test(item1["id"]) &&
        ((Number.isSafeInteger(item1["designId"]) &&
          item1["designId"] <= 9007199254740991 &&
          item1["designId"] > 0) ||
          item1["designId"] === null) &&
        typeof item1["code"] === "string" &&
        item1["code"].length >= 1 &&
        typeof item1["slug"] === "string" &&
        item1["slug"].length >= 1 &&
        typeof item1["name"] === "string" &&
        typeof item1["description"] === "string" &&
        (typeof item1["previewImage"] === "string" ||
          item1["previewImage"] === null) &&
        typeof item1["productType"] === "string" &&
        item1["productType"].length >= 1 &&
        typeof item1["variantId"] === "string" &&
        pattern0.test(item1["variantId"]) &&
        typeof item1["sku"] === "string" &&
        item1["sku"].length >= 1 &&
        Number.isSafeInteger(item1["unitAmount"]) &&
        item1["unitAmount"] >= 0 &&
        item1["unitAmount"] <= 9007199254740991 &&
        typeof item1["currency"] === "string" &&
        item1["currency"].length >= 1 &&
        Array.isArray(item1["categories"]) &&
        item1["categories"].every(
          (item3) =>
            isObject(item3) &&
            typeof item3["slug"] === "string" &&
            item3["slug"].length >= 1 &&
            typeof item3["name"] === "string",
        ),
    ) &&
    Array.isArray(value["productTypes"]) &&
    value["productTypes"].every(
      (item1) =>
        isObject(item1) &&
        typeof item1["id"] === "string" &&
        pattern0.test(item1["id"]) &&
        typeof item1["code"] === "string" &&
        item1["code"].length >= 1 &&
        typeof item1["name"] === "string" &&
        typeof item1["description"] === "string" &&
        typeof item1["status"] === "string" &&
        item1["status"].length >= 1,
    ) &&
    Array.isArray(value["categories"]) &&
    value["categories"].every(
      (item1) =>
        isObject(item1) &&
        typeof item1["id"] === "string" &&
        pattern0.test(item1["id"]) &&
        typeof item1["slug"] === "string" &&
        item1["slug"].length >= 1 &&
        typeof item1["name"] === "string" &&
        typeof item1["description"] === "string",
    ),
  storefront: (value) =>
    isObject(value) &&
    Array.isArray(value["products"]) &&
    value["products"].length <= 50 &&
    value["products"].every(
      (item1) =>
        isObject(item1) &&
        Number.isSafeInteger(item1["id"]) &&
        item1["id"] <= 9007199254740991 &&
        item1["id"] > 0 &&
        typeof item1["catalogProductId"] === "string" &&
        pattern0.test(item1["catalogProductId"]) &&
        typeof item1["code"] === "string" &&
        item1["code"].length >= 1 &&
        typeof item1["name"] === "string" &&
        typeof item1["description"] === "string" &&
        typeof item1["image"] === "string" &&
        (!Object.hasOwn(item1, "images") ||
          (isObject(item1["images"]) &&
            (!Object.hasOwn(item1["images"], "en") ||
              typeof item1["images"]["en"] === "string") &&
            (!Object.hasOwn(item1["images"], "ta") ||
              typeof item1["images"]["ta"] === "string") &&
            (!Object.hasOwn(item1["images"], "te") ||
              typeof item1["images"]["te"] === "string") &&
            (!Object.hasOwn(item1["images"], "kn") ||
              typeof item1["images"]["kn"] === "string") &&
            (!Object.hasOwn(item1["images"], "ml") ||
              typeof item1["images"]["ml"] === "string") &&
            (!Object.hasOwn(item1["images"], "hi") ||
              typeof item1["images"]["hi"] === "string"))) &&
        Array.isArray(item1["categories"]) &&
        item1["categories"].every(
          (item3) => typeof item3 === "string" && item3.length >= 1,
        ) &&
        Number.isFinite(item1["price"]) &&
        item1["price"] >= 0 &&
        Number.isSafeInteger(item1["unitAmount"]) &&
        item1["unitAmount"] >= 0 &&
        item1["unitAmount"] <= 9007199254740991 &&
        typeof item1["format"] === "string" &&
        item1["format"].length >= 1 &&
        typeof item1["language"] === "string" &&
        item1["language"].length >= 1 &&
        typeof item1["languageLabel"] === "string" &&
        item1["languageLabel"].length >= 1 &&
        Array.isArray(item1["languages"]) &&
        item1["languages"].every(
          (item3) => typeof item3 === "string" && item3.length >= 1,
        ) &&
        (typeof item1["template"] === "string" || item1["template"] === null) &&
        (isObject(item1["templateDocument"]) ||
          item1["templateDocument"] === null) &&
        (typeof item1["templateRevision"] === "string" ||
          item1["templateRevision"] === null) &&
        Number.isSafeInteger(item1["pageCount"]) &&
        item1["pageCount"] <= 9007199254740991 &&
        item1["pageCount"] > 0 &&
        typeof item1["collection"] === "string" &&
        typeof item1["searchTerms"] === "string" &&
        typeof item1["status"] === "string" &&
        item1["status"].length >= 1 &&
        typeof item1["available"] === "boolean" &&
        typeof item1["url"] === "string" &&
        (!Object.hasOwn(item1, "videoId") ||
          (typeof item1["videoId"] === "string" &&
            pattern0.test(item1["videoId"]))),
    ) &&
    Number.isSafeInteger(value["page"]) &&
    value["page"] >= 1 &&
    value["page"] <= 10000 &&
    typeof value["hasMore"] === "boolean" &&
    Array.isArray(value["featuredIds"]) &&
    value["featuredIds"].length <= 50 &&
    value["featuredIds"].every(
      (item1) =>
        Number.isSafeInteger(item1) && item1 <= 9007199254740991 && item1 > 0,
    ) &&
    Array.isArray(value["homeFeaturedIds"]) &&
    value["homeFeaturedIds"].length <= 50 &&
    value["homeFeaturedIds"].every(
      (item1) =>
        Number.isSafeInteger(item1) && item1 <= 9007199254740991 && item1 > 0,
    ),
  orders: (value) =>
    isObject(value) &&
    Number.isSafeInteger(value["page"]) &&
    value["page"] >= 1 &&
    value["page"] <= 10000 &&
    typeof value["hasMore"] === "boolean" &&
    isObject(value["counts"]) &&
    Number.isSafeInteger(value["counts"]["all"]) &&
    value["counts"]["all"] >= 0 &&
    value["counts"]["all"] <= 9007199254740991 &&
    Number.isSafeInteger(value["counts"]["paid"]) &&
    value["counts"]["paid"] >= 0 &&
    value["counts"]["paid"] <= 9007199254740991 &&
    Number.isSafeInteger(value["counts"]["failed"]) &&
    value["counts"]["failed"] >= 0 &&
    value["counts"]["failed"] <= 9007199254740991 &&
    Number.isSafeInteger(value["counts"]["cancelled"]) &&
    value["counts"]["cancelled"] >= 0 &&
    value["counts"]["cancelled"] <= 9007199254740991 &&
    Array.isArray(value["orders"]) &&
    value["orders"].length <= 20 &&
    value["orders"].every(
      (item1) =>
        isObject(item1) &&
        typeof item1["id"] === "string" &&
        pattern0.test(item1["id"]) &&
        typeof item1["orderId"] === "string" &&
        item1["orderId"].length >= 1 &&
        ["test", "live"].includes(item1["mode"]) &&
        typeof item1["mode"] === "string" &&
        typeof item1["status"] === "string" &&
        item1["status"].length >= 1 &&
        typeof item1["currency"] === "string" &&
        item1["currency"].length >= 1 &&
        Number.isSafeInteger(item1["amount"]) &&
        item1["amount"] >= 0 &&
        item1["amount"] <= 9007199254740991 &&
        Number.isSafeInteger(item1["subtotal"]) &&
        item1["subtotal"] >= 0 &&
        item1["subtotal"] <= 9007199254740991 &&
        Number.isSafeInteger(item1["discount"]) &&
        item1["discount"] >= 0 &&
        item1["discount"] <= 9007199254740991 &&
        Number.isSafeInteger(item1["tax"]) &&
        item1["tax"] >= 0 &&
        item1["tax"] <= 9007199254740991 &&
        typeof item1["createdAt"] === "string" &&
        pattern2.test(item1["createdAt"]) &&
        ((typeof item1["paidAt"] === "string" &&
          pattern2.test(item1["paidAt"])) ||
          item1["paidAt"] === null) &&
        (!Object.hasOwn(item1, "refunds") ||
          (Array.isArray(item1["refunds"]) &&
            item1["refunds"].every(
              (item3) =>
                isObject(item3) &&
                typeof item3["id"] === "string" &&
                [
                  "requested",
                  "approved",
                  "rejected",
                  "pending",
                  "failed",
                  "processed",
                ].includes(item3["status"]) &&
                typeof item3["status"] === "string" &&
                Number.isSafeInteger(item3["amount"]) &&
                item3["amount"] >= 0 &&
                item3["amount"] <= 9007199254740991 &&
                (typeof item3["bank"] === "string" || item3["bank"] === null),
            ))) &&
        Array.isArray(item1["payments"]) &&
        item1["payments"].every(
          (item3) =>
            isObject(item3) &&
            typeof item3["paymentId"] === "string" &&
            item3["paymentId"].length >= 1 &&
            (typeof item3["method"] === "string" || item3["method"] === null) &&
            Number.isSafeInteger(item3["amount"]) &&
            item3["amount"] >= 0 &&
            item3["amount"] <= 9007199254740991 &&
            typeof item3["status"] === "string" &&
            item3["status"].length >= 1 &&
            Number.isSafeInteger(item3["refundedAmount"]) &&
            item3["refundedAmount"] >= 0 &&
            item3["refundedAmount"] <= 9007199254740991 &&
            typeof item3["verifiedAt"] === "string" &&
            pattern2.test(item3["verifiedAt"]),
        ) &&
        Array.isArray(item1["items"]) &&
        item1["items"].every(
          (item3) =>
            isObject(item3) &&
            typeof item3["name"] === "string" &&
            Number.isSafeInteger(item3["productId"]) &&
            item3["productId"] <= 9007199254740991 &&
            item3["productId"] > 0 &&
            (!Object.hasOwn(item3, "videoDelivery") ||
              ([
                "not_queued",
                "queued",
                "leased",
                "sending",
                "accepted",
                "uncertain",
                "dead",
                "cancelled",
              ].includes(item3["videoDelivery"]) &&
                typeof item3["videoDelivery"] === "string")),
        ),
    ),
  paymentConfig: (value) =>
    isObject(value) &&
    value["enabled"] === true &&
    typeof value["enabled"] === "boolean" &&
    value["mode"] === "test" &&
    typeof value["mode"] === "string" &&
    ((typeof value["pendingOrderId"] === "string" &&
      value["pendingOrderId"].length >= 1) ||
      value["pendingOrderId"] === null),
  paymentStatus: (value) =>
    isObject(value) &&
    ["created", "pending", "paid", "failed", "refunded"].includes(
      value["status"],
    ) &&
    typeof value["status"] === "string" &&
    typeof value["orderId"] === "string" &&
    value["orderId"].length >= 1 &&
    value["mode"] === "test" &&
    typeof value["mode"] === "string" &&
    (!Object.hasOwn(value, "paymentId") ||
      (typeof value["paymentId"] === "string" &&
        value["paymentId"].length >= 1)) &&
    (!Object.hasOwn(value, "declined") ||
      typeof value["declined"] === "boolean") &&
    (!Object.hasOwn(value, "refundedAmount") ||
      (Number.isSafeInteger(value["refundedAmount"]) &&
        value["refundedAmount"] >= 0 &&
        value["refundedAmount"] <= 9007199254740991)) &&
    (!Object.hasOwn(value, "amount") ||
      (Number.isSafeInteger(value["amount"]) &&
        value["amount"] >= 0 &&
        value["amount"] <= 9007199254740991)) &&
    (!Object.hasOwn(value, "receipt") ||
      (isObject(value["receipt"]) &&
        typeof value["receipt"]["id"] === "string" &&
        pattern0.test(value["receipt"]["id"]) &&
        typeof value["receipt"]["paidAt"] === "string" &&
        pattern2.test(value["receipt"]["paidAt"]) &&
        Number.isSafeInteger(value["receipt"]["itemCount"]) &&
        value["receipt"]["itemCount"] <= 9007199254740991 &&
        value["receipt"]["itemCount"] > 0)),
  paymentOrder: (value) =>
    isObject(value) &&
    ["created", "pending", "paid", "failed", "refunded"].includes(
      value["status"],
    ) &&
    typeof value["status"] === "string" &&
    typeof value["orderId"] === "string" &&
    value["orderId"].length >= 1 &&
    value["mode"] === "test" &&
    typeof value["mode"] === "string" &&
    (!Object.hasOwn(value, "paymentId") ||
      (typeof value["paymentId"] === "string" &&
        value["paymentId"].length >= 1)) &&
    (!Object.hasOwn(value, "declined") ||
      typeof value["declined"] === "boolean") &&
    (!Object.hasOwn(value, "refundedAmount") ||
      (Number.isSafeInteger(value["refundedAmount"]) &&
        value["refundedAmount"] >= 0 &&
        value["refundedAmount"] <= 9007199254740991)) &&
    Number.isSafeInteger(value["amount"]) &&
    value["amount"] >= 0 &&
    value["amount"] <= 9007199254740991 &&
    (!Object.hasOwn(value, "receipt") ||
      (isObject(value["receipt"]) &&
        typeof value["receipt"]["id"] === "string" &&
        pattern0.test(value["receipt"]["id"]) &&
        typeof value["receipt"]["paidAt"] === "string" &&
        pattern2.test(value["receipt"]["paidAt"]) &&
        Number.isSafeInteger(value["receipt"]["itemCount"]) &&
        value["receipt"]["itemCount"] <= 9007199254740991 &&
        value["receipt"]["itemCount"] > 0)) &&
    typeof value["keyId"] === "string" &&
    value["keyId"].length >= 1 &&
    value["currency"] === "INR" &&
    typeof value["currency"] === "string" &&
    isObject(value["totals"]) &&
    Number.isSafeInteger(value["totals"]["subtotal"]) &&
    value["totals"]["subtotal"] >= 0 &&
    value["totals"]["subtotal"] <= 9007199254740991 &&
    Number.isSafeInteger(value["totals"]["discount"]) &&
    value["totals"]["discount"] >= 0 &&
    value["totals"]["discount"] <= 9007199254740991 &&
    Number.isSafeInteger(value["totals"]["tax"]) &&
    value["totals"]["tax"] >= 0 &&
    value["totals"]["tax"] <= 9007199254740991 &&
    Number.isSafeInteger(value["totals"]["total"]) &&
    value["totals"]["total"] >= 0 &&
    value["totals"]["total"] <= 9007199254740991 &&
    isObject(value["prefill"]) &&
    typeof value["prefill"]["name"] === "string" &&
    typeof value["prefill"]["email"] === "string" &&
    pattern4.test(value["prefill"]["email"]) &&
    typeof value["prefill"]["contact"] === "string",
  webhook: (value) =>
    isObject(value) &&
    value["received"] === true &&
    typeof value["received"] === "boolean",
};
export function validateAPIResponse(path, method, data) {
  path = new URL(path, "https://first-party.invalid").pathname;
  if (method === "GET" && path === "/api/photo-uploads/")
    return validators.photoUploads(data);
  if (method === "POST" && path === "/api/photo-uploads/")
    return validators.photoUpload(data);
  if (
    method === "GET" &&
    new RegExp("^/api/photo-uploads/[a-zA-Z0-9-]{1,80}/$").test(path)
  )
    return validators.photoUpload(data);
  if (
    method === "PATCH" &&
    new RegExp("^/api/photo-uploads/[a-zA-Z0-9-]{1,80}/$").test(path)
  )
    return validators.photoUpload(data);
  if (
    method === "DELETE" &&
    new RegExp("^/api/photo-uploads/[a-zA-Z0-9-]{1,80}/$").test(path)
  )
    return validators.auth(data);
  if (
    method === "GET" &&
    new RegExp("^/api/photo-uploads/[a-zA-Z0-9-]{1,80}/chunks/[0-9]/$").test(
      path,
    )
  )
    return validators.photoChunk(data);
  if (
    method === "PUT" &&
    new RegExp("^/api/photo-uploads/[a-zA-Z0-9-]{1,80}/chunks/[0-9]/$").test(
      path,
    )
  )
    return validators.photoUpload(data);
  if (
    method === "POST" &&
    new RegExp("^/api/photo-uploads/[a-zA-Z0-9-]{1,80}/complete/$").test(path)
  )
    return validators.photoUpload(data);
  if (method === "GET" && path === "/api/health/")
    return validators.health(data);
  if (method === "GET" && path === "/api/session/")
    return validators.session(data);
  if (
    method === "POST" &&
    path === "/api/auth/email-otp/send-verification-otp/"
  )
    return validators.auth(data);
  if (method === "POST" && path === "/api/auth/sign-in/email-otp/")
    return validators.auth(data);
  if (method === "POST" && path === "/api/auth/sign-out/")
    return validators.auth(data);
  if (method === "POST" && path === "/api/profile/")
    return validators.profile(data);
  if (method === "GET" && path === "/api/cart/") return validators.cart(data);
  if (method === "PUT" && path === "/api/cart/")
    return validators.cartWrite(data);
  if (
    method === "PUT" &&
    new RegExp("^/api/cart/items/[a-zA-Z0-9-]{1,80}/$").test(path)
  )
    return validators.cart(data);
  if (
    method === "DELETE" &&
    new RegExp("^/api/cart/items/[a-zA-Z0-9-]{1,80}/$").test(path)
  )
    return validators.cart(data);
  if (method === "GET" && path === "/api/catalogue/")
    return validators.catalogue(data);
  if (method === "GET" && path === "/api/storefront/catalogue/")
    return validators.storefront(data);
  if (method === "GET" && path === "/api/orders/")
    return validators.orders(data);
  if (method === "GET" && path === "/api/payments/config/")
    return validators.paymentConfig(data);
  if (method === "POST" && path === "/api/payments/orders/")
    return validators.paymentOrder(data);
  if (method === "POST" && path === "/api/payments/status/")
    return validators.paymentStatus(data);
  if (method === "POST" && path === "/api/payments/verify/")
    return validators.paymentStatus(data);
  if (method === "POST" && path === "/api/delivery/webhook/")
    return validators.webhook(data);
  if (method === "POST" && path === "/api/payments/webhook/")
    return validators.webhook(data);
  if (method === "POST" && path === "/api/vitals/")
    return validators.webVitals(data);
  return false;
}
