import { BackendError } from "./environment";

function singleParameter(params: URLSearchParams, key: string) {
  const values = params.getAll(key);
  if (values.length > 1)
    throw new BackendError("Duplicate query parameter.", 400, "INVALID_QUERY");
  return values[0];
}

export function pageParameter(params: URLSearchParams) {
  const value = singleParameter(params, "page");
  if (value === undefined) return 1;
  if (!/^[1-9]\d{0,4}$/.test(value) || Number(value) > 10000)
    throw new BackendError("Invalid page.", 400, "INVALID_QUERY");
  return Number(value);
}

export function orderParameters(params: URLSearchParams) {
  const status = singleParameter(params, "status") ?? "all";
  const q = singleParameter(params, "q") ?? "";
  if (
    !["all", "paid", "failed", "cancelled"].includes(status) ||
    q.length > 100 ||
    q.includes("\0")
  )
    throw new BackendError("Invalid order filter.", 400, "INVALID_QUERY");
  return { page: pageParameter(params), status, q: q.trim() };
}

export function categoryParameter(params: URLSearchParams) {
  const value = singleParameter(params, "category");
  if (value === undefined) return undefined;
  if (!/^[a-z][a-z0-9-]{1,79}$/.test(value))
    throw new BackendError("Invalid category.", 400, "INVALID_QUERY");
  return value;
}

export function storefrontParameters(params: URLSearchParams) {
  const page = pageParameter(params);
  const summary = singleParameter(params, "summary");
  const design = singleParameter(params, "design");
  if (summary !== undefined && summary !== "true" && summary !== "false")
    throw new BackendError("Invalid summary mode.", 400, "INVALID_QUERY");
  if (
    design !== undefined &&
    (!/^[1-9]\d{0,9}$/.test(design) ||
      Number(design) > 2147483647 ||
      page !== 1 ||
      summary === "true")
  )
    throw new BackendError("Invalid design selection.", 400, "INVALID_QUERY");
  return {
    page,
    summary: summary === "true",
    design: design === undefined ? undefined : Number(design),
  };
}
