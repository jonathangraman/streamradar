// Controlled browser comparison using both frontend revisions and the SAME live
// public production API. No Vercel protection bypass or account credentials.
import {chromium} from 'playwright';
import {performance} from 'node:perf_hooks';
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
const baseCommit='d44783b35ec15dd363ceea5de2db18db5e752936';
const upstream='https://streamradarjg.vercel.app';
const root=path.resolve('public');
const baseline=new Map();
for(const file of ['index.html','app.js','core.js','sports.js','styles.css','sw.js','personalization.js','release-plan.js','accounts.js','auth-client.js','library-store.js','library-sync.js','legacy-config.js','manifest.json']){
 try{baseline.set(file,execFileSync('git',['show',baseCommit+':'+file],{maxBuffer:5_000_000}));}catch(e){throw Error('Missing baseline '+file);}
}
const mime=file=>file.endsWith('.html')?'text/html':file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.png')?'image/png':file.endsWith('.json')?'application/json':'application/octet-stream';
const makeServer=async before=>{
 const server=createServer(async(req,res)=>{
  try{
   const u=new URL(req.url,'http://localhost');
   if(u.pathname.startsWith('/api/')){
    if(req.method!=='GET')return res.writeHead(405).end();
    const response=await fetch(upstream+u.pathname+u.search,{signal:AbortSignal.timeout(18000)});
    res.writeHead(response.status,{'content-type':response.headers.get('content-type')||'application/json','cache-control':'no-store'});
    return res.end(Buffer.from(await response.arrayBuffer()));
   }
   const name=u.pathname==='/'?'index.html':u.pathname.slice(1),file=path.resolve(root,name);
   if(!file.startsWith(root+path.sep))return res.writeHead(404).end();
   const bytes=before&&baseline.has(name)?baseline.get(name):await readFile(file);
   res.writeHead(200,{'content-type':mime(name),'cache-control':'no-store'});res.end(bytes);
  }catch(e){res.writeHead(502).end('Unavailable');}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 return {server,url:'http://127.0.0.1:'+server.address().port};
};
const versions={before:await makeServer(true),after:await makeServer(false)};
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const routes=[
 {name:'Home',hash:'home',ready:'#grid .card',settled:()=>document.querySelector('#count-lbl')&&!/loading|finding|checking/i.test(document.querySelector('#count-lbl').textContent)},
 {name:'Upcoming',hash:'calendar',ready:'#calendar-list .calendar-entry',settled:()=>!document.querySelector('#calendar-refresh')?.disabled},
 {name:'Sports',hash:'sports',ready:'.sports-match-card'},
 {name:'Watchlist',hash:'watchlist',ready:'#wl-grid .card'},
 {name:'For You',hash:'foryou',ready:'.pick-filters'},
 {name:'Title',hash:'detail/movie:1246049',ready:'.title-heading h1',settled:()=>!!document.querySelector('#detail-offers')&&!/checking availability/i.test(document.querySelector('#detail-offers').textContent)},
 {name:'Actor',hash:'actor/287',ready:'.actor-credit'}
];
async function run(version,route){
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 await ctx.addInitScript(()=>{if(!localStorage.getItem('sr_library_v2'))localStorage.setItem('sr_library_v2',JSON.stringify({version:2,watchlist:[{type:'movie',id:1246049,title:'Dracula',date:'2025-07-30',original_language:'fr'}],seen:[],ratings:{},recs:[],dismissed:[]}));});
 const page=await ctx.newPage();
 for(const mode of ['cold','reload']){
  let requests=0,api=0,tmdb=0,logo=0,errors=[];
  const onRequest=r=>{requests++;if(r.url().includes('/api/'))api++;if(r.url().includes('/api/tmdb?'))tmdb++;if(r.url().includes('/api/team-logo?'))logo++;};
  const onError=e=>errors.push(e.message);
  page.on('request',onRequest);page.on('pageerror',onError);
  const start=performance.now();let first=null,settled=null,status='ok';
  try{
   if(mode==='cold')await page.goto(versions[version].url+'/#'+route.hash,{waitUntil:'domcontentloaded',timeout:20000});else await page.reload({waitUntil:'domcontentloaded',timeout:20000});
   await page.locator(route.ready).first().waitFor({state:'visible',timeout:35000});
   first=Math.round(performance.now()-start);
   if(route.settled)await page.waitForFunction(route.settled,null,{timeout:35000});
   settled=Math.round(performance.now()-start);
  }catch(e){status=String(e).split('\n')[0].slice(0,180);}
  const layout=await page.evaluate(()=>{const v=document.querySelector('main.view:not([hidden])');return {client:v?.clientWidth,scroll:v?.scrollWidth}}).catch(()=>null);
  const count=await page.locator(route.ready).count().catch(()=>0);
  console.log('COMPARE '+JSON.stringify({version,page:route.name,mode,first,settled,requests,api,tmdb,logo,count,layout,errors,status}));
  page.off('request',onRequest);page.off('pageerror',onError);
 }
 await ctx.close();
}
try{
 for(const route of routes)for(const version of ['before','after'])await run(version,route);
}finally{await browser.close();for(const v of Object.values(versions))v.server.close();}
