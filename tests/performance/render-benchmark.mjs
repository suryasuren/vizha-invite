import {chromium} from 'playwright';
import {writeFile} from 'node:fs/promises';
const browser=await chromium.launch({channel:'chrome'}),results=[];
try{
 for(const [phase,base] of [['baseline','http://127.0.0.1:5174'],['optimized','http://127.0.0.1:5175']]){
  const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});await context.addInitScript(()=>sessionStorage.setItem('vizha-nav-location-asked','1'));const page=await context.newPage();await page.goto(base+'/e-invitations.html');await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(300);
  const result=await page.evaluate(async()=>{const samples=[],node=document.querySelector('.ec-card');for(let i=0;i<30;i++){await new Promise(r=>requestAnimationFrame(r));const start=performance.now();renderProducts();samples.push(performance.now()-start);}const a=samples.slice().sort((a,b)=>a-b);return{samples,p50:a[15],p95:a[28],retained:node===document.querySelector('.ec-card')};});
  results.push({phase,browser:browser.version(),workload:'30 identical catalogue renders, one per animation frame; synthetic JS cost, not field INP',...result});await context.close();
 }
}finally{await browser.close();}
await writeFile('performance-results/render-benchmark.json',JSON.stringify(results,null,2));console.log(results.map(({samples,...r})=>r));
