import { after } from "next/server";
import { observed as observe } from "./observability.js";
import { scheduleOperation } from "./operations/logs.js";

export function observed(operation, handler) {
  return observe(operation, handler, {
    onComplete: (event) => scheduleOperation(event, after),
  });
}
