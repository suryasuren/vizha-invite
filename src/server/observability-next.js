import { after } from "next/server";
import { observed as observe } from "./observability.js";
import { scheduleOperation } from "./operations/logs.js";

export function observed(operation, handler, options = {}) {
  return observe(operation, handler, {
    ...options,
    onComplete: (event) => scheduleOperation(event, after),
  });
}
