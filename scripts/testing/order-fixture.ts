import { createHmac, randomBytes, randomUUID } from "node:crypto";
import type { Pool } from "pg";
import assert from "node:assert/strict";
import { testDatabaseName } from "./isolated-test-database";

export const testSigningSecret = "whsec_" + randomBytes(32).toString("base64");
const demoMessage = randomUUID();

export function signedOutcome(
  type: string,
  {
    time = Date.now(),
    recipient = "meera.anand@example.test",
    timestamp = Math.floor(Date.now() / 1000),
    message = demoMessage,
  } = {},
) {
  const body = JSON.stringify({
    type,
    created_at: new Date(time).toISOString(),
    data: { email_id: message, to: [recipient], subject: "private-invitation" },
  });
  const id = "msg_" + randomUUID();
  const signature = createHmac(
    "sha256",
    Buffer.from(testSigningSecret.slice(6), "base64"),
  )
    .update([id, timestamp, body].join("."))
    .digest("base64");
  return {
    body,
    headers: {
      "Content-Type": "application/json",
      "svix-id": id,
      "svix-timestamp": String(timestamp),
      "svix-signature": "v1," + signature,
    },
  };
}

export async function seedAdminOrders(pool: Pool, userId: string) {
  assert.equal(
    (await pool.query("SELECT current_database() AS db")).rows[0].db,
    testDatabaseName(),
  );
  const ages = [0, 1, 2, 6, 7, 14, 15, 29, 30, 59, 60, 89, 90];
  const names = [
    "Meera Anand",
    "Arun Kumar",
    "Kavya Raman",
    "Priya Mohan",
    "Ravi Raj",
    "Asha Dev",
    "Sana Ali",
    "Ananya Shah",
    "Diya Raj",
    "Dev Patel",
    "Nila Bala",
    "Kiran Rao",
    "Maya S",
  ];
  for (const [i, age] of ages.entries()) {
    const status = ["paid", "pending", "paid", "failed", "refunded", "created"][
      i % 6
    ];
    const paid = status === "paid" || status === "refunded";
    const customer = {
      name: names[i],
      email: names[i].toLowerCase().replace(" ", ".") + "@example.test",
      phone: "+91900000000" + i,
      privateField: "private-billing",
    };
    const video = i % 2 === 0;
    const amount = i === 0 ? 94164 : video ? 82482 : 11682;
    const {
      rows: [{ id }],
    } = await pool.query(
      `INSERT INTO orders
      (user_id,provider_order_id,receipt,mode,currency,subtotal,discount,tax,amount,billing_snapshot,status,created_at,paid_at)
      SELECT $1,$2,$3,$4,'INR',$5::int,0,$6::int-$5::int,$6::int,$7::jsonb,$8,placed,CASE WHEN $9 THEN placed END
      FROM (SELECT now()-$10::int*interval '1 day' AS placed) t RETURNING id`,
      [
        userId,
        "order_VizhaDemo" + (200 + i),
        i === 2
          ? "demo-receipt-with-a-long-reference-123456789012"
          : "demo-receipt-" + i,
        i === 2 ? "test" : "live",
        Math.round(amount / 1.18),
        amount,
        customer,
        status,
        paid,
        age,
      ],
    );
    for (const origin of i === 0
      ? ["video", "studio"]
      : [video ? "video" : "basic"]) {
      const {
        rows: [item],
      } = await pool.query(
        `INSERT INTO order_items(order_id,source_item_id,product_id,product_name,snapshot)
        VALUES($1,$2,1,$3,$4) RETURNING id`,
        [
          id,
          origin,
          origin === "video" ? "Temple Wedding Special" : "Silk & Gold",
          // The second order predates the origin field. Design 1 is a seeded card.
          {
            origin: i === 1 ? undefined : origin,
            productCode:
              i === 1
                ? undefined
                : origin === "video"
                  ? "VZH-V-AB1234567890CDEF"
                  : "VI-01-0008",
            language: "en",
            document: "private-wording",
          },
        ],
      );
      if (paid)
        await pool.query(
          `INSERT INTO delivery_jobs(order_item_id,state,attempts,provider_message_id,payload_sha256)
        VALUES($1,$2,1,$3,repeat('a',64))`,
          [
            item.id,
            status === "refunded"
              ? "cancelled"
              : i === 2
                ? "dead"
                : origin === "video" && i === 0
                  ? "queued"
                  : "accepted",
            i === 0 && origin === "studio" ? demoMessage : randomUUID(),
          ],
        );
    }
    if (status !== "created")
      await pool.query(
        `INSERT INTO payments(order_id,provider_payment_id,amount,currency,method,status,refunded_amount)
      VALUES($1,$2,$3,'INR','upi',$4,$5)`,
        [
          id,
          "pay_demo" + i,
          amount,
          status === "refunded"
            ? "refunded"
            : paid
              ? "captured"
              : status === "pending"
                ? "authorized"
                : "failed",
          status === "refunded" ? amount : i === 2 ? 1000 : 0,
        ],
      );
    if (i === 0)
      await pool.query(
        `INSERT INTO payments(order_id,provider_payment_id,amount,currency,method,status)
      VALUES($1,'pay_retry',100,'INR','card','failed')`,
        [id],
      );
  }
}
