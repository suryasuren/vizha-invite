import { setTimeout as sleep } from "node:timers/promises";
import { recoverExpiredDeliveries } from "../../src/server/delivery/jobs";
import { stagingDeliveryRecipient } from "../../src/server/delivery/staging";
import nextEnv from "@next/env";
import { chromium } from "playwright";
import { backendConfig } from "../../src/server/environment";
import { assertDatabaseSchema } from "../../src/server/database/schema";
import {
  createPool,
  assertDatabaseIdentity,
} from "../../src/server/database/pool";
import { processDeliveryJob } from "../../src/server/delivery/worker";
import { deliveryWorkerConfig } from "../../src/server/delivery/worker-config.js";
import { deliveryPayloadStore } from "../../src/server/delivery/payload-store.js";
import { prepareInvitationDelivery } from "../../src/server/delivery/prepare.js";
import { createResendSender } from "../../src/server/delivery/resend.js";
import { renderDelivery } from "../lib/render-delivery.mjs";
import { reportFailure } from "../../src/server/observability.js";
import {
  deliveryArchiveConfig,
  deliveryArchiveCredentialStatus,
} from "../../src/server/delivery/archive-config.js";
import { privateDeliveryStore } from "../../src/server/delivery/archive-store.js";
import { publishDeliveryDownload } from "../lib/publish-delivery.mjs";
import { templateStorage } from "../../src/server/admin/storage";
import {
  checkVideoRuntime,
  renderPurchasedVideo,
} from "../../src/server/admin/video-worker";
import { prepareVideoDelivery } from "../../src/server/delivery/prepare-video.js";

const args = process.argv.slice(2);
if (!args.length) {
  console.log(
    "No delivery processed. Use --check to validate worker configuration or --process to handle one eligible job, or --watch for staging invitation delivery.",
  );
} else if (
  args.length !== 1 ||
  !["--check", "--process", "--watch"].includes(args[0])
) {
  console.error(
    "Usage: npm run backend:delivery:worker -- [--check|--process|--watch]",
  );
  process.exitCode = 1;
} else {
  let pool: ReturnType<typeof createPool> | undefined;
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
  let downloads: ReturnType<typeof privateDeliveryStore> | undefined;
  let videoStore: ReturnType<typeof templateStorage> | undefined;
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
  try {
    nextEnv.loadEnvConfig(process.cwd(), true);
    const backend = backendConfig();
    const settings = deliveryWorkerConfig(backend);
    const testRecipient = stagingDeliveryRecipient(backend);
    const watch = args[0] === "--watch";
    if (backend.environment === "staging" && !testRecipient)
      throw Error(
        "Staging delivery requires an allowlisted test mailbox and test modes.",
      );
    if (watch && !testRecipient)
      throw Error("Watch mode is restricted to staging invitation tests.");
    if (testRecipient) {
      videoStore = templateStorage(backend, "video");
      await checkVideoRuntime(controller.signal);
    }
    if (
      !testRecipient &&
      process.env[
        `${backend.environment.toUpperCase()}_DELIVERY_ARCHIVE_ENABLED`
      ] === "true"
    )
      downloads = privateDeliveryStore(
        deliveryArchiveConfig(backend.environment, "writer"),
      );
    pool = createPool(backend);
    const payloads = deliveryPayloadStore({ ...settings.payloads, pool });
    const send = createResendSender(settings.sender);
    await assertDatabaseIdentity(pool, backend);
    await assertDatabaseSchema(pool);
    await pool.query("SELECT id FROM delivery_jobs LIMIT 0");
    const cardBrowser = async () => {
      if (!browser?.isConnected())
        browser = await chromium.launch({
          timeout: 10000,
          channel:
            testRecipient && process.platform === "darwin"
              ? "chrome"
              : undefined,
        });
      return browser;
    };
    if (args[0] === "--check") {
      await cardBrowser();
      console.log(
        JSON.stringify({
          environment: backend.environment,
          configuration: "valid",
          cardRuntime: "verified",
          videoRuntime: testRecipient ? "verified" : "not-tested",
          database: "verified",
          providerAndStorageAccess: "not-tested",
          privateDownloads: deliveryArchiveCredentialStatus(
            backend.environment,
            "writer",
          ),
        }),
      );
    } else {
      if (!testRecipient) videoStore = templateStorage(backend, "video");
      const processOne = () =>
        processDeliveryJob(
          pool!,
          {
            testRecipient: testRecipient ?? undefined,
            payloads,
            prepare: async (task, signal) => {
              signal.throwIfAborted();
              if (task.product.format === "video-invitation") {
                if (!videoStore)
                  throw new Error("Video storage is not configured.");
                const prepared = await prepareVideoDelivery({
                  ...task,
                  siteURL: settings.siteURL,
                  render: (
                    id: string,
                    values: Record<string, string>,
                    language: string,
                    fontStyle: string,
                  ) =>
                    renderPurchasedVideo(
                      pool!,
                      videoStore!,
                      id,
                      values,
                      language,
                      fontStyle,
                      signal,
                    ),
                });
                return { itemId: prepared.itemId, message: prepared.message };
              }
              if (task.product.format !== "digital-e-invitation")
                throw Error("Unknown invitation type.");
              const activeBrowser = await cardBrowser();
              signal.throwIfAborted();
              const prepared = await prepareInvitationDelivery({
                ...task,
                siteURL: settings.siteURL,
                downloadURL: undefined,
                publishDownload: downloads
                  ? (
                      pages: Parameters<
                        typeof publishDeliveryDownload
                      >[0]["pages"],
                    ) =>
                      publishDeliveryDownload({
                        itemId: task.item.id,
                        pages,
                        siteURL: settings.siteURL,
                        storage: downloads!,
                        signal,
                      })
                  : undefined,
                render: (
                  document: Parameters<typeof renderDelivery>[1],
                  options: object,
                ) =>
                  renderDelivery(activeBrowser, document, {
                    ...options,
                    signal,
                  }),
              });
              return { itemId: prepared.itemId, message: prepared.message };
            },
            send,
          },
          controller.signal,
        );
      do {
        try {
          if (watch) {
            await assertDatabaseIdentity(pool, backend);
            const recovered = await recoverExpiredDeliveries(pool, 100, "test");
            if (recovered)
              console.log(
                JSON.stringify({ event: "delivery.recovered", recovered }),
              );
          }
          const result = await processOne();
          if (!watch || result.status !== "idle")
            console.log(
              JSON.stringify({
                environment: backend.environment,
                status: result.status,
                jobId: result.jobId,
              }),
            );
          if (!watch && !["idle", "accepted"].includes(result.status))
            process.exitCode = 1;
          if (watch && result.status === "idle")
            await sleep(10000, undefined, { signal: controller.signal });
        } catch (error) {
          if (!watch) throw error;
          if (controller.signal.aborted) break;
          console.error("Delivery worker unavailable. Retrying in 30 seconds.");
          await sleep(30000, undefined, { signal: controller.signal }).catch(
            () => {},
          );
        }
      } while (watch && !controller.signal.aborted);
    }
  } catch (error) {
    reportFailure(error);
    console.error(
      "Delivery worker stopped. Verify configuration and the delivery recovery runbook.",
    );
    process.exitCode = 1;
  } finally {
    controller.abort();
    downloads?.close();
    videoStore?.close();
    await browser?.close().catch(() => {
      process.exitCode = 1;
    });
    await pool?.end();
    process.removeListener("SIGTERM", stop);
    process.removeListener("SIGINT", stop);
  }
}
