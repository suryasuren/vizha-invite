import { z } from "zod";
import type { Pool } from "pg";
import { checkoutStates } from "../../features/cart/checkout-options.js";
import { BackendError } from "../environment";
import { transaction } from "../database/pool";
const phone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s()-]/g, ""))
  .transform((v) => (/^[6-9]\d{9}$/.test(v) ? `+91${v}` : v))
  .pipe(z.string().regex(/^\+[1-9]\d{7,14}$/));
const schema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2)
      .max(100)
      .refine((v) => !/[\x00-\x1f<>]/.test(v)),
    mobile: phone,
    state: z.enum(checkoutStates as [string, ...string[]]),
    whatsappMobile: phone,
  })
  .strict();
export async function saveProfile(pool: Pool, userId: string, input: unknown) {
  const parsed = schema.safeParse(input);
  if (!parsed.success)
    throw new BackendError(
      "Enter your name, valid mobile numbers, and state. Your verified email cannot be changed here.",
      400,
      "INVALID_PROFILE",
    );
  const value = parsed.data;
  await transaction(pool, async (client) => {
    await client.query(
      `INSERT INTO user_profiles(user_id,name,mobile,state,whatsapp_mobile) VALUES($1,$2,$3,$4,$5)
   ON CONFLICT(user_id) DO UPDATE SET name=excluded.name,mobile=excluded.mobile,state=excluded.state,whatsapp_mobile=excluded.whatsapp_mobile,updated_at=now()`,
      [userId, value.name, value.mobile, value.state, value.whatsappMobile],
    );
    await client.query(
      'UPDATE users SET name=$2,"updatedAt"=now() WHERE id=$1',
      [userId, value.name],
    );
    await client.query(
      "INSERT INTO account_audit_events(user_id,event) VALUES($1,'profile_saved')",
      [userId],
    );
  });
  return value;
}
