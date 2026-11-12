import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
const browser=await chromium.launch({channel:'chrome'}),results=[];
try{
 const page=await browser.newPage({viewport:{width:320,height:740}});
 await page.goto('http://127.0.0.1:5174/studio/?design=1101&language=ta');await page.waitForFunction(()=>document.querySelector('#workspace')?.getAttribute('aria-busy')==='false');
 results.push({finding:'Original 320px studio overflow',browser:browser.version(),viewport:'320x740',actual:await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth}))});
 await page.goto('http://127.0.0.1:5174/studio/?design=2001&language=en');await page.waitForFunction(()=>document.querySelector('#save-status')?.textContent==='Design unavailable');
 const actual=await page.locator('#canvas-wrap').innerText();assert(actual.includes('couldn’t')||actual.includes('could not'));results.push({finding:'Retired design 2001 unavailable in original build',actual});
await page.goto('http://127.0.0.1:5174/');results.push({finding:'Legacy hero selector absent in original build',actual:await page.evaluate(()=>({legacySelector:!!document.querySelector('.vh-invite-visual[role=img]'),currentPicture:!!document.querySelector('picture.vh-invite-visual img')}))});
}finally{await browser.close();}
await writeFile('performance-results/baseline-findings.json',JSON.stringify(results,null,2));console.log(results);
