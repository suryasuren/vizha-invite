-- Complete the existing catalogue record before retiring its frontend manifest.
UPDATE products SET metadata=metadata || '{"collection":"temple","searchTerms":"Tamil wedding silk temple marriage reception Erode"}'::jsonb,
 updated_at=now() WHERE code='VZH-000001' AND legacy_design_id=1;
