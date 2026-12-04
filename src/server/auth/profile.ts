import sharp from "sharp";
import type { Pool } from "pg";
import { profileInputSchema as schema } from "../api/contracts.js";
import { BackendError } from "../environment";
import { transaction } from "../database/pool";
export async function saveProfile(pool: Pool, userId: string, input: unknown) {
  const parsed = schema.safeParse(input);
  if (!parsed.success)
    throw new BackendError(
      "Enter your name, valid mobile numbers, and state. Your verified email cannot be changed here.",
      400,
      "INVALID_PROFILE",
    );
  const value = parsed.data;
  if (value.photo) {
    try {
      const input = Buffer.from(value.photo.split(",")[1], "base64");
      const image = await sharp(input, {
        limitInputPixels: 16000000,
        animated: false,
      })
        .rotate()
        .resize(256, 256, { fit: "cover" })
        .flatten({ background: "#faf7f2" })
        .jpeg({ quality: 85 })
        .toBuffer();
      value.photo = `data:image/jpeg;base64,${image.toString("base64")}`;
    } catch {
      throw new BackendError(
        "Choose a valid JPG, PNG or WebP profile photo.",
        400,
        "INVALID_PROFILE",
      );
    }
  }
  await transaction(pool, async (client) => {
    await client.query(
      `INSERT INTO user_profiles(user_id,name,mobile,state,whatsapp_mobile) VALUES($1,$2,$3,$4,$5)
   ON CONFLICT(user_id) DO UPDATE SET name=excluded.name,mobile=excluded.mobile,state=excluded.state,whatsapp_mobile=excluded.whatsapp_mobile,updated_at=now()`,
      [userId, value.name, value.mobile, value.state, value.whatsappMobile],
    );
    await client.query(
      'UPDATE users SET name=$2,image=CASE WHEN $3::boolean THEN $4 ELSE image END,"updatedAt"=now() WHERE id=$1',
      [userId, value.name, Object.hasOwn(value, "photo"), value.photo ?? null],
    );
    await client.query(
      "INSERT INTO account_audit_events(user_id,event) VALUES($1,'profile_saved')",
      [userId],
    );
  });
  return value;
}
