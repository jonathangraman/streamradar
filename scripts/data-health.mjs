import {appendFile,writeFile} from 'node:fs/promises';
import {collectHealth,markdownReport} from '../lib/data-health.js';
const origin='https://streamradarjg.vercel.app';
const get=async path=>{
 const response=await fetch(origin+path,{signal:AbortSignal.timeout(25000),cache:'no-store'});
 if(!response.ok)throw Error('HTTP '+response.status);
 return response.json();
};
const rows=await collectHealth({get,expectedCommit:process.env.EXPECTED_COMMIT||null});
const report=markdownReport(rows);
console.log(report);
if(process.env.GITHUB_STEP_SUMMARY)await appendFile(process.env.GITHUB_STEP_SUMMARY,report);
if(process.env.HEALTH_REPORT)await writeFile(process.env.HEALTH_REPORT,report);
for(const row of rows.filter(r=>r.status!=='pass'))console.log('::'+(row.status==='fail'?'error':'warning')+'::'+row.name.replace(/[\r\n]/g,' ')+' — '+row.detail.replace(/[\r\n]/g,' '));
if(rows.some(r=>r.status==='fail'))process.exitCode=1;
