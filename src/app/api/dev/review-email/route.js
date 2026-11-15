import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { deliverySettings } from "@/server/delivery/config";
import {
  localReviewRequest,
  readReviewPayload,
  reviewTestEnabled,
} from "@/server/delivery/review-test";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const stateKey = Symbol.for("vizha.review-email-test");
const state = (globalThis[stateKey] ||= { busy: false, lastStarted: 0 });
const json = (body, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export function GET() {
  if (!reviewTestEnabled()) return json({ enabled: false }, 404);
  return json({ enabled: true });
}

export async function POST(request) {
  if (!localReviewRequest(request))
    return json(
      {
        error:
          "Test email delivery is only available on the local development site.",
      },
      403,
    );
  if (deliverySettings().errors.length)
    return json(
      {
        error:
          "Test email setup is incomplete. Run npm run email:check locally.",
      },
      503,
    );
  if (state.busy || Date.now() - state.lastStarted < 15000)
    return json(
      {
        error:
          "A test email is already being prepared or was just requested. Please wait a moment.",
      },
      429,
    );
  state.busy = true;
  let payload;
  try {
    payload = await readReviewPayload(request);
  } catch {
    state.busy = false;
    return json(
      {
        error:
          "Could not read the saved invitations. This local test supports up to five invitations and 12 MB of editing data.",
      },
      400,
    );
  }
  state.lastStarted = Date.now();
  try {
    const result = await new Promise((resolveResult, reject) => {
      const child = spawn(
        process.execPath,
        [
          resolve(
            /*turbopackIgnore: true*/ process.cwd(),
            "scripts/send-cart-review-test.mjs",
          ),
        ],
        {
          cwd: /*turbopackIgnore: true*/ process.cwd(),
          env: process.env,
          stdio: ["pipe", "pipe", "pipe"],
        },
      );
      let output = "";
      const timer = setTimeout(() => {
        child.kill("SIGTERM");
        reject(new Error("timeout"));
      }, 240000);
      child.stdout.on("data", (data) => {
        output += data;
        if (output.length > 64000) {
          child.kill("SIGTERM");
          reject(new Error("output"));
        }
      });
      // Worker diagnostics must never expose credentials or customer snapshots.
      child.stderr.resume();
      child.stdin.on("error", () => {});
      child.on("error", (error) => {
        clearTimeout(timer);
        reject(error);
      });
      child.on("close", (code) => {
        clearTimeout(timer);
        try {
          if (code !== 0) throw new Error("worker");
          resolveResult(JSON.parse(output));
        } catch {
          reject(new Error("worker"));
        }
      });
      child.stdin.end(JSON.stringify(payload));
    });
    return json(result);
  } catch {
    return json(
      {
        error:
          "The test email could not be completed. Check Resend before trying again; your cart is unchanged.",
      },
      502,
    );
  } finally {
    state.busy = false;
  }
}
