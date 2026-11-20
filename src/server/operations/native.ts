import { observed } from "../observability.js";
import { scheduleOperation } from "./logs.js";

type BackgroundContext = { waitUntil: (work: Promise<unknown>) => void };
export function observedNative(
  operation: string,
  handler: (request: Request) => Response | Promise<Response>,
) {
  return (request: Request, context?: BackgroundContext) =>
    observed(operation, handler, {
      onComplete: (event: unknown) =>
        scheduleOperation(event, (work: () => Promise<void>) => {
          if (!context?.waitUntil) throw Error("Background context required.");
          context.waitUntil(work());
        }),
    })(request);
}
