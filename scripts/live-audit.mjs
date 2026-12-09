import {chromium} from 'playwright';
import {performance} from 'node:perf_hooks';
const base=process.env.AUDIT_URL||'https://streamradarjg-27p5mkbz6-jonathangramans-projects.vercel.app';
const production='https://streamradarjg.vercel.app';
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const limits={timeout:25000};
let origin=base;
const probe=await browser.newPage();
try{const r=await probe.goto(base,{waitUntil:'domcontentloaded',timeout:12000});if(!r?.ok()||!await probe.locator('#app').count())throw Error('Preview not public');}
catch(e){console.log('AUDIT preview unavailable to unauthenticated browser:',String(e));origin=production;}
await probe.close();
console.log('AUDIT target:',origin);
const routes=[
 {name:'Home',hash:'home',ready:'#grid .card, #grid .empty',content:'#grid .card',settled:()=>document.querySelector('#count-lbl')&&!/loading|finding|checking/i.test(document.querySelector('#count-lbl').textContent)},
 {name:'Watchlist',hash:'watchlist',ready:'#wl-count',content:'#wl-grid .card'},
 {name:'Upcoming',hash:'calendar',ready:'#calendar-list .calendar-entry, #calendar-list .empty',content:'#calendar-list .calendar-entry',settled:()=>!document.querySelector('#calendar-refresh')?.disabled},
 {name:'Sports',hash:'sports',ready:'.sports-match-card, [data-sport-results]',content:'.sports-match-card',special:'sports'},
 {name:'For You',hash:'foryou',ready:'.pick-filters',content:'.rec-card'},
 {name:'Title',hash:'detail/movie:1246049',ready:'.title-heading h1, .det-body h1',content:'.title-heading h1',settled:()=>!(/checking availability/i.test(document.querySelector('#detail-offers')?.textContent||''))&&!!document.querySelector('#detail-offers')},
 {name:'Actor',hash:'actor/287',ready:'.compact-person h1, .actor-scroll .error-text',content:'.actor-credit'}
];
async function run(route){
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 await context.addInitScript(()=>{const item={type:'movie',id:1246049,title:'Dracula',date:'2025-07-30',original_language:'fr'};if(!localStorage.getItem('sr_library_v2'))localStorage.setItem('sr_library_v2',JSON.stringify({version:2,watchlist:[item],seen:[],ratings:{},recs:[],dismissed:[]}));});
 const page=await context.newPage();
 const results=[];
 for(const mode of ['cold','warm-reload']){
  let requests=0,api=0,failed=0,errors=[];
  const req=r=>{requests++;if(r.url().includes('/api/'))api++;},err=()=>failed++,pageErr=e=>errors.push(e.message);
  page.on('request',req);page.on('requestfailed',err);page.on('pageerror',pageErr);
  const start=performance.now();let first=null,dom=null,complete=null,status='ok';
  try{
   const response=mode==='cold'?await page.goto(origin+'/#'+route.hash,{waitUntil:'domcontentloaded',timeout:20000}):await page.reload({waitUntil:'domcontentloaded',timeout:20000});
   dom=Math.round(performance.now()-start);
   if(!response?.ok())throw Error('HTTP '+response?.status());
   await page.locator(route.ready).first().waitFor({state:'visible',...limits});
   if(route.special==='sports')await page.waitForFunction(()=>document.querySelector('.sports-match-card')||/No upcoming|unavailable/i.test(document.querySelector('[data-sport-results]')?.textContent||''),null,limits);
   first=Math.round(performance.now()-start);
   if(route.settled)await page.waitForFunction(route.settled,null,limits);
   complete=Math.round(performance.now()-start);
  }catch(e){status=String(e).split('\n')[0].slice(0,200);}
  const content=await page.locator(route.content).count().catch(()=>0);
  const overflow=await page.evaluate(()=>{const v=document.querySelector('main.view:not([hidden])');return {document:document.documentElement.scrollWidth>innerWidth+1,view:!!v&&v.scrollWidth>v.clientWidth+1}}).catch(()=>null);
  results.push({page:route.name,mode,domMs:dom,firstMs:first,settledMs:complete,requests,api,failed,pageErrors:errors,content,overflow,status});
  page.off('request',req);page.off('requestfailed',err);page.off('pageerror',pageErr);
 }
 await context.close();
 for(const r of results)console.log('AUDIT '+JSON.stringify(r));
}
try{for(let i=0;i<routes.length;i+=2)await Promise.all(routes.slice(i,i+2).map(run));}
finally{await browser.close();}
