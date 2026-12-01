import nextEnv from '@next/env';
import { backendConfig } from '../../src/server/environment.ts';
import { createPool, assertDatabaseIdentity } from '../../src/server/database/pool.ts';
nextEnv.loadEnvConfig(process.cwd(), true);
const config=backendConfig(), pool=createPool(config);
try {
 await assertDatabaseIdentity(pool,config);
 const products=await pool.query("SELECT code,legacy_design_id,status FROM products WHERE code IN ('VI-01-0009','VI-01-0010') OR legacy_design_id=10 ORDER BY code");
 const category=await pool.query("SELECT slug,status FROM product_categories WHERE slug='wedding'");
 console.log(JSON.stringify({environment:config.environment,products:products.rows,category:category.rows,siteURL:process.env.SITE_URL||null}));
} finally {await pool.end();}
for (const origin of ['http://127.0.0.1:5173','https://vizha-readiness-1a7b6313.netlify.app','https://vizhainvite.netlify.app']) {
 try {const r=await fetch(origin+'/api/catalogue/?category=wedding',{signal:AbortSignal.timeout(15000)});const text=await r.text();console.log(JSON.stringify({origin,status:r.status,catalogue:r.ok&&text.includes('products'),usageExceeded:/usage exceeded/i.test(text)}));}catch(e){console.log(JSON.stringify({origin,error:e.message}));}
}
