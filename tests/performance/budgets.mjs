import {readFile,writeFile} from 'node:fs/promises';
const reports=JSON.parse(await readFile('performance-results/optimized/lighthouse/summary.json'));
const budgets={'largest-contentful-paint':2500,'cumulative-layout-shift':.1,'total-blocking-time':200};
const results=reports.flatMap(r=>Object.entries(budgets).map(([metric,target])=>({route:r.route,profile:r.formFactor,metric,target,actual:r.metrics[metric],status:Number.isFinite(r.metrics[metric])&&r.metrics[metric]<=target?'PASS':'FAIL'})));
await writeFile('performance-results/budgets.json',JSON.stringify(results,null,2));console.table(results);if(results.some(r=>r.status==='FAIL'))process.exitCode=1;
