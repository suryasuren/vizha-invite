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
import { renderPurchasedVideo } from "../../src/server/admin/video-worker";
import { prepareVideoDelivery } from "../../src/server/delivery/prepare-video.js";

const args = process.argv.slice(2);
if (!args.length) {
  console.log(
    "No delivery processed. Use --check to validate worker configuration or --process to handle one paid/live job. Hosted scheduling is separate.",
  );
} else if (args.length !== 1 || !["--check", "--process"].includes(args[0])) {
  console.error(
    "Usage: npm run backend:delivery:worker -- [--check|--process]",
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
    if (
      process.env[
        `${backend.environment.toUpperCase()}_DELIVERY_ARCHIVE_ENABLED`
      ] === "true"
    )
      downloads = privateDeliveryStore(
        deliveryArchiveConfig(backend.environment, "writer"),
      );
    const payloads = deliveryPayloadStore(settings.payloads);
    const send = createResendSender(settings.sender);
    pool = createPool(backend);
    await assertDatabaseIdentity(pool, backend);
    await assertDatabaseSchema(pool);
    await pool.query("SELECT id FROM delivery_jobs LIMIT 0");
    if (args[0] === "--check") {
      console.log(
        JSON.stringify({
          environment: backend.environment,
          configuration: "valid",
          database: "verified",
          providerAndStorageAccess: "not-tested",
          privateDownloads: deliveryArchiveCredentialStatus(
            backend.environment,
            "writer",
          ),
        }),
      );
    } else {
      videoStore = templateStorage(backend, "video");
      browser = await chromium.launch({ timeout: 10000 });
      const activeBrowser = browser;
      const result = await processDeliveryJob(
        pool,
        {
          payloads,
          prepare: async (task, signal) => {
            signal.throwIfAborted();
            if (task.item.origin === "video") {
              if (!videoStore)
                throw new Error("Video storage is not configured.");
              const prepared = await prepareVideoDelivery({
                ...task,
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
                  ),
              });
              return { itemId: prepared.itemId, message: prepared.message };
            }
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
                renderDelivery(activeBrowser, document, { ...options, signal }),
            });
            return { itemId: prepared.itemId, message: prepared.message };
          },
          send,
        },
        controller.signal,
      );
      console.log(
        JSON.stringify({
          environment: backend.environment,
          status: result.status,
        }),
      );
      if (!["idle", "accepted"].includes(result.status)) process.exitCode = 1;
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
