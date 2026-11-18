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

export function categoryParameter(params: URLSearchParams) {
  const value = singleParameter(params, "category");
  if (value === undefined) return undefined;
  if (!/^[a-z][a-z0-9-]{1,79}$/.test(value))
    throw new BackendError("Invalid category.", 400, "INVALID_QUERY");
  return value;
}
