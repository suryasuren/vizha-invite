import { requireUser } from "../auth/authorization";
import { apiError, readJSON, requireOrigin } from "../http";
import { limitOperation } from "../request-limits";
import { contractJSON } from "../api/contracts.js";
import { photoStorage } from "./storage";
import {
  listPhotos,
  startPhoto,
  photoStatus,
  putPhotoChunk,
  completePhoto,
  readPhotoChunk,
  removePhoto,
  labelPhoto,
} from "./photos";

export type PhotoContext = { params: Promise<{ id: string; part?: string }> };
type Action =
  | "list"
  | "start"
  | "status"
  | "put"
  | "complete"
  | "read"
  | "remove"
  | "label";
export async function photoRoute(
  action: Action,
  request: Request,
  context?: PhotoContext,
) {
  let storage: ReturnType<typeof photoStorage> | undefined;
  try {
    const { pool, user, config } = await requireUser(request.headers);
    const writing = ["start", "put", "complete", "remove", "label"].includes(
      action,
    );
    if (writing) requireOrigin(request, config);
    await limitOperation(
      pool,
      config,
      writing ? "photos:write" : "photos:read",
      user.id,
    );
    // Validate configuration before accepting any durable upload state.
    storage = photoStorage();
    if (action === "list")
      return contractJSON("photoUploads", await listPhotos(pool, user.id));
    if (action === "start")
      return contractJSON(
        "photoUpload",
        await startPhoto(pool, user.id, await readJSON(request)),
      );
    const { id, part } = await context!.params;
    const number =
      part !== undefined && /^(0|[1-9])$/.test(part) ? Number(part) : -1;
    if (action === "status")
      return contractJSON("photoUpload", await photoStatus(pool, user.id, id));
    if (action === "label")
      return contractJSON(
        "photoUpload",
        await labelPhoto(pool, user.id, id, await readJSON(request)),
      );
    if (action === "put")
      return contractJSON(
        "photoUpload",
        await putPhotoChunk(
          pool,
          storage,
          user.id,
          id,
          number,
          await readJSON(request, 700000),
        ),
      );
    if (action === "complete")
      return contractJSON(
        "photoUpload",
        await completePhoto(pool, storage, user.id, id),
      );
    if (action === "read")
      return contractJSON(
        "photoChunk",
        await readPhotoChunk(pool, storage, user.id, id, number),
      );
    return contractJSON("auth", await removePhoto(pool, storage, user.id, id));
  } catch (error) {
    return apiError(error);
  } finally {
    storage?.close();
  }
}
