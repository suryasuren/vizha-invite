import assert from 'node:assert/strict';
import {request} from 'node:http';
import {brotliDecompressSync,gunzipSync} from 'node:zlib';
import {readFile,writeFile} from 'node:fs/promises';
const origin=process.env.AUDIT_URL||'http://127.0.0.1:5175';
const results=[];
const get=(pathname,headers={},method='GET')=>new Promise((resolve,reject)=>{const req=request(new URL(pathname,origin),{headers,method},res=>{const chunks=[];res.on('data',b=>chunks.push(b));res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks)}));});req.on('error',reject);req.end();});
async function test(name,fn){try{results.push({name,status:'PASS',actual:await fn()});}catch(e){results.push({name,status:'FAIL',error:e.message});}}
await test('Brotli and gzip decode to exact source, cache validators and security headers',async()=>{
 const raw=await get('/app.js'),br=await get('/app.js',{'Accept-Encoding':'br'}),gz=await get('/app.js',{'Accept-Encoding':'gzip'}),etag=await get('/app.js',{'If-None-Match':raw.headers.etag});
 const source=await readFile('app.js');assert.deepEqual(raw.body,source);assert.deepEqual(brotliDecompressSync(br.body),source);assert.deepEqual(gunzipSync(gz.body),source);assert.equal(etag.status,304);assert.equal(etag.body.length,0);assert.equal(br.headers.vary,'Accept-Encoding');assert.equal(raw.headers['x-content-type-options'],'nosniff');assert(raw.headers['content-security-policy'].includes("object-src 'none'"));return {uncompressed:raw.body.length,brotli:br.body.length,gzip:gz.body.length,revalidationStatus:etag.status};
});
await test('HEAD, unsupported method, missing route, quality-zero compression',async()=>{
 assert.equal((await get('/',{},'HEAD')).body.length,0);assert.equal((await get('/',{},'POST')).status,405);assert.equal((await get('/no-such-page/')).status,404);const r=await get('/app.js',{'Accept-Encoding':'br;q=0, gzip;q=0'});assert(!r.headers['content-encoding']);return 'Expected HTTP behavior';
});
await test('Local delivery concurrency (100 GETs; not production capacity)',async()=>{
 const times=await Promise.all(Array.from({length:100},async()=>{const start=performance.now();const r=await get('/assets/catalogue.json');assert.equal(r.status,200);return performance.now()-start;}));times.sort((a,b)=>a-b);return{requests:100,p50:times[50],p95:times[95],p99:times[99]};
});
await writeFile('performance-results/http.json',JSON.stringify(results,null,2));console.log(results);if(results.some(r=>r.status==='FAIL'))process.exitCode=1;
