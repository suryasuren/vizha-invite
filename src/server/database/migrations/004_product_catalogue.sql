-- Additive catalogue: preserve legacy editor IDs and all purchased snapshots.
CREATE TABLE product_types (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 code text NOT NULL UNIQUE CHECK(code ~ '^[a-z][a-z0-9-]{1,63}$'),
 name text NOT NULL CHECK(char_length(name) BETWEEN 1 AND 120),
 description text NOT NULL DEFAULT '',
 status text NOT NULL CHECK(status IN ('available','coming_soon','archived')),
 sort_order integer NOT NULL DEFAULT 0,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE product_categories (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 slug text NOT NULL UNIQUE CHECK(slug ~ '^[a-z][a-z0-9-]{1,79}$'),
 name text NOT NULL CHECK(char_length(name) BETWEEN 1 AND 120),
 description text NOT NULL DEFAULT '',
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','archived')),
 sort_order integer NOT NULL DEFAULT 0,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE products (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 legacy_design_id integer UNIQUE CHECK(legacy_design_id > 0),
 type_id uuid NOT NULL REFERENCES product_types(id) ON DELETE RESTRICT,
 code text NOT NULL UNIQUE CHECK(code ~ '^[A-Z0-9][A-Z0-9-]{2,63}$'),
 slug text NOT NULL UNIQUE CHECK(slug ~ '^[a-z0-9][a-z0-9-]{1,119}$'),
 name text NOT NULL CHECK(char_length(name) BETWEEN 1 AND 200),
 description text NOT NULL DEFAULT '',
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','active','archived')),
 template_key text, preview_image text,
 metadata jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(metadata)='object'),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), published_at timestamptz
);
CREATE INDEX products_type_status ON products(type_id,status,id);
CREATE TABLE product_category_links (
 product_id uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
 category_id uuid NOT NULL REFERENCES product_categories(id) ON DELETE RESTRICT,
 PRIMARY KEY(product_id,category_id)
);
CREATE INDEX product_category_reverse ON product_category_links(category_id,product_id);
CREATE TABLE product_variants (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 product_id uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
 sku text NOT NULL UNIQUE CHECK(sku ~ '^[A-Z0-9][A-Z0-9-]{2,79}$'),
 name text NOT NULL CHECK(char_length(name) BETWEEN 1 AND 120),
 is_default boolean NOT NULL DEFAULT false,
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','archived')),
 currency text NOT NULL DEFAULT 'INR' CHECK(currency='INR'),
 unit_amount integer NOT NULL CHECK(unit_amount > 0),
 attributes jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(attributes)='object'),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(id,product_id)
);
CREATE UNIQUE INDEX product_default_variant ON product_variants(product_id) WHERE is_default;
CREATE INDEX product_variants_product ON product_variants(product_id);

INSERT INTO product_types(code,name,status,sort_order) VALUES
 ('digital-e-invitation','Digital E Invitation','available',1),
 ('printed-card','Printed Card','coming_soon',2),
 ('video-invitation','Video Invitation','coming_soon',3),
 ('web-invitation','Web Invitation','coming_soon',4);
INSERT INTO product_categories(slug,name,sort_order) VALUES
 ('wedding','Wedding',1),('engagement','Engagement',2),('birthday','Birthday',3),
 ('baby-shower','Baby Shower',4),('house-warming','House Warming',5),
 ('ear-piercing','Ear Piercing',6),('naming-ceremony','Naming Ceremony',7),
 ('coming-of-age','Coming of Age',8),('reception','Reception',9);
INSERT INTO products(legacy_design_id,type_id,code,slug,name,description,status,template_key,preview_image,metadata,published_at)
 SELECT 1,id,'VZH-000001','silk-and-temple','Silk & Temple',
 'A two-page Tamil wedding invitation with red and gold silk, ivory flowers and temple artwork. Includes separate wedding and reception venue QR codes.',
 'active','invitation-0001','/assets/vow-and-bloom/silk-and-temple.webp','{"languages":["ta"],"pageCount":2}',now()
 FROM product_types WHERE code='digital-e-invitation';
INSERT INTO product_variants(product_id,sku,name,is_default,unit_amount)
 SELECT id,'VZH-000001-DIGITAL','Digital invitation',true,24900 FROM products WHERE legacy_design_id=1;
INSERT INTO product_category_links(product_id,category_id)
 SELECT p.id,c.id FROM products p CROSS JOIN product_categories c WHERE p.legacy_design_id=1 AND c.slug IN ('wedding','reception');

-- Legacy cart/history IDs keep working; new writes also carry a checked UUID reference.
ALTER TABLE cart_items ADD COLUMN catalog_product_id uuid REFERENCES products(id) ON DELETE RESTRICT;
ALTER TABLE cart_items ADD COLUMN variant_id uuid;
ALTER TABLE cart_items ADD CONSTRAINT cart_variant_product FOREIGN KEY(variant_id,catalog_product_id) REFERENCES product_variants(id,product_id);
UPDATE cart_items i SET catalog_product_id=p.id,variant_id=v.id FROM products p JOIN product_variants v ON v.product_id=p.id AND v.is_default WHERE i.product_id=p.legacy_design_id;
CREATE INDEX cart_items_catalog_product ON cart_items(catalog_product_id,cart_id);

-- Financial facts are separate so legacy immutable order_items never need rewriting.
CREATE TABLE order_item_financials (
 order_item_id uuid PRIMARY KEY REFERENCES order_items(id) ON DELETE RESTRICT,
 product_id uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
 variant_id uuid NOT NULL,
 product_code text NOT NULL, sku text NOT NULL,
 quantity integer NOT NULL CHECK(quantity > 0),
 unit_amount integer NOT NULL CHECK(unit_amount >= 0),
 subtotal integer NOT NULL CHECK(subtotal >= 0),
 discount integer NOT NULL CHECK(discount >= 0 AND discount <= subtotal),
 tax integer NOT NULL CHECK(tax >= 0),
 amount integer NOT NULL CHECK(amount >= 0),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(variant_id,product_id) REFERENCES product_variants(id,product_id),
 CHECK(subtotal::bigint = unit_amount::bigint * quantity),
 CHECK(amount::bigint = subtotal::bigint - discount + tax)
);
CREATE INDEX order_item_financials_product ON order_item_financials(product_id,order_item_id);
CREATE INDEX order_items_product_order ON order_items(product_id,order_id);
CREATE INDEX orders_mode_paid ON orders(mode,paid_at,id) WHERE paid_at IS NOT NULL;
CREATE TRIGGER order_item_financials_immutable BEFORE UPDATE OR DELETE ON order_item_financials FOR EACH ROW EXECUTE FUNCTION prevent_order_item_change();
ALTER TABLE product_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_category_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_item_financials ENABLE ROW LEVEL SECURITY;
