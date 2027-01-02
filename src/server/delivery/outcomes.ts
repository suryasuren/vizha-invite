// Both order views match the signed receipt to the purchased recipient and
// message. Keep provider IDs internal and preserve the worker's send state.
export const deliveryOutcomeJoin = `LEFT JOIN delivery_jobs j ON j.order_item_id=i.id
  LEFT JOIN object_store receipt ON j.state='accepted' AND receipt.store='resend-outcomes'
    AND receipt.key=encode(sha256(convert_to(lower(j.provider_message_id)||':'||lower(trim(o.billing_snapshot->>'email')),'UTF8')),'hex')`;
