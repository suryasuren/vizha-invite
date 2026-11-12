import {readdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {brotliCompressSync,gzipSync,constants} from 'node:zlib';
import path from 'node:path';
export const securityHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'"
};
export async function prepareAssets(root) {
  const manifest = {};
  async function visit(dir) {
    for (const entry of await readdir(dir,{withFileTypes:true})) {
      const file=path.join(dir,entry.name);
      if(entry.isDirectory()){await visit(file);continue;}
      const bytes=await readFile(file),relative=path.relative(root,file).split(path.sep).join('/');
      manifest[relative]={etag:'W/"'+createHash('sha256').update(bytes).digest('hex').slice(0,24)+'"',size:bytes.length};
      if(/\.(?:html|css|js|json|svg)$/.test(file)&&bytes.length>1024){
        await writeFile(file+'.br',brotliCompressSync(bytes,{params:{[constants.BROTLI_PARAM_QUALITY]:9}}));
        await writeFile(file+'.gz',gzipSync(bytes,{level:9}));
        manifest[relative].compressed=true;
      }
    }
  }
  await visit(root);
  await writeFile(path.join(root,'asset-manifest.json'),JSON.stringify(manifest));
  await writeFile(path.join(root,'_headers'),'/*\n'+Object.entries(securityHeaders).map(([name,value])=>`  ${name}: ${value}`).join('\n')+'\n  Cache-Control: public, max-age=0, must-revalidate\n');
}
