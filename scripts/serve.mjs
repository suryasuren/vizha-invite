import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {securityHeaders} from './production-assets.mjs';
const production = process.argv.includes('--dist');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', production ? 'dist' : '.');
const manifest = production ? JSON.parse(await readFile(path.join(root, 'asset-manifest.json'), 'utf8')) : {};
const port = Number(process.env.PORT || 5173);
const types = {'.mp4':'video/mp4','.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.ttf':'font/ttf','.json':'application/json'};
const server = http.createServer(async (req,res) => {
  try {
    if (!['GET','HEAD'].includes(req.method)) {res.writeHead(405, {Allow:'GET, HEAD'});res.end();return;}
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const pageRoutes = {'/studio':'studio/index.html','/studio/':'studio/index.html','/':'index.html','/login':'login/index.html','/login/':'login/index.html','/account':'account/index.html','/account/':'account/index.html','/help':'help/index.html','/help/':'help/index.html','/about':'about/index.html','/about/':'about/index.html','/printing':'printing/index.html','/printing/':'printing/index.html','/shipping':'shipping/index.html','/shipping/':'shipping/index.html','/refunds':'refunds/index.html','/refunds/':'refunds/index.html','/terms':'terms/index.html','/terms/':'terms/index.html','/privacy':'privacy/index.html','/privacy/':'privacy/index.html'};
    const relative = pageRoutes[pathname] || pathname.replace(/^\/+/, '');
    if (!['studio/index.html','index.html','e-invitations.html','styles.css','app.js','favicon.svg','login/index.html','login/login.css','login/login.js','account/index.html','account/account.css','account/account.js','help/index.html','about/index.html','printing/index.html','privacy/index.html','shipping/index.html','refunds/index.html','terms/index.html'].includes(relative) && !relative.startsWith('assets/')) {
      res.writeHead(404);res.end('Not found');return;
    }
    const file = path.resolve(root, relative);
    if (!file.startsWith(root + path.sep) || !(await stat(file)).isFile()) throw new Error('Not found');
    const entry = manifest[relative];
    // Unversioned URLs must revalidate on deployments; ETags avoid repeat asset bodies.
    const headers = {...(production ? securityHeaders : {}), 'Content-Type':types[path.extname(file)] || 'application/octet-stream','Cache-Control':production?'public, max-age=0, must-revalidate':'no-cache'};
    if (entry) headers.ETag = entry.etag;
    if (entry?.compressed) headers.Vary = 'Accept-Encoding';
    if (entry && req.headers['if-none-match']?.split(',').map(s=>s.trim()).includes(entry.etag)) {res.writeHead(304, headers);res.end();return;}
    const encodings = (req.headers['accept-encoding'] || '').split(',').map(value=>value.trim().split(';')).filter(([,q])=>!q||Number(q.trim().replace('q=',''))>0).map(([name])=>name);
    const encoding = entry?.compressed && !req.headers.range ? (encodings.includes('br')?'br':encodings.includes('gzip')?'gzip':null) : null;
    const data = await readFile(file + (encoding === 'br' ? '.br' : encoding === 'gzip' ? '.gz' : ''));
    if (encoding) headers['Content-Encoding'] = encoding;
    headers['Content-Length'] = data.length;
    if (path.extname(file) === '.mp4') {
      headers['Accept-Ranges'] = 'bytes';
      if (req.headers.range) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
        const start = match?.[1] ? Number(match[1]) : Math.max(0, data.length - Number(match?.[2] || 0));
        const end = match?.[1] && match?.[2] ? Math.min(Number(match[2]), data.length - 1) : data.length - 1;
        if (!match || start > end || start >= data.length) {
          res.writeHead(416, {'Content-Range':`bytes */${data.length}`});res.end();return;
        }
        res.writeHead(206, {...headers,'Content-Length':end-start+1,'Content-Range':`bytes ${start}-${end}/${data.length}`});
        res.end(data.subarray(start,end+1));return;
      }
    }
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch { res.writeHead(404);res.end('Not found'); }
});
server.listen(port,'127.0.0.1',()=>console.log(`Vizha Invites → http://localhost:${port}`));
