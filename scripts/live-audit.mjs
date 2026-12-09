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

async function interactionAudit(){
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 const page=await context.newPage();
 let requests=0,api=0;page.on('request',r=>{requests++;if(r.url().includes('/api/'))api++;});
 const metrics=async(name,action,ready)=>{
  const start=performance.now(),before=requests,beforeApi=api;let status='ok';
  try{await action();if(ready)await ready();}catch(e){status=String(e).split('\n')[0].slice(0,180);}
  console.log('AUDIT action '+JSON.stringify({name,ms:Math.round(performance.now()-start),requests:requests-before,api:api-beforeApi,status}));
 };
 await page.goto(origin+'/#home',{waitUntil:'domcontentloaded'});
 await page.locator('#grid .card, #grid .empty').first().waitFor(limits).catch(()=>{});
 // Inspect viewport overflow and visible control dimensions; horizontal scroll strips are intentionally exempt.
 for(const width of [320,390,412,1365]){
  await page.setViewportSize({width,height:844});
  const ui=await page.evaluate(()=>{
   const view=document.querySelector('main.view:not([hidden])');if(!view)return null;
   const vr=view.getBoundingClientRect();
   const outside=[...view.querySelectorAll('*')].filter(el=>{
    const r=el.getBoundingClientRect(),style=getComputedStyle(el);
    if(!r.width||!r.height||style.display==='none'||style.visibility==='hidden'||el.closest('.svcs-wrap, #browse-controls .filter-row, .cast-row, .sr-only'))return false;
    return r.right>vr.right+2||r.left<vr.left-2;
   }).slice(0,12).map(el=>({tag:el.tagName,id:el.id,cls:String(el.className).slice(0,90),width:Math.round(el.getBoundingClientRect().width)}));
   return {viewWidth:view.clientWidth,scrollWidth:view.scrollWidth,documentOverflow:document.documentElement.scrollWidth>innerWidth+1,outside};
  });
  console.log('AUDIT home-layout '+JSON.stringify({width,...ui}));
 }
 await page.setViewportSize({width:390,height:844});
 await metrics('Settings dialog',()=>page.locator('#v-home [data-action="settings"]').click(),()=>page.locator('#personal-settings').waitFor({state:'visible',...limits}));
 await page.locator('[data-action="close-settings"]').click().catch(()=>{});
 await metrics('Account dialog',()=>page.locator('#v-home [data-account-open]').click(),()=>page.locator('#account-dialog').waitFor({state:'visible',...limits}));
 await page.locator('[data-account-close]').click().catch(()=>{});
 await metrics('Search Dracula',()=>page.locator('#home-search-input').fill('Dracula'),()=>page.locator('#grid .search-result').first().waitFor(limits));
 await metrics('About',()=>page.goto(origin+'/#about',{waitUntil:'domcontentloaded'}),()=>page.locator('#v-about h1').waitFor(limits));
 await metrics('For You recommendation generation',async()=>{await page.goto(origin+'/#foryou',{waitUntil:'domcontentloaded'});await page.locator('[data-action="recommend"]').click();},()=>page.waitForFunction(()=>!document.querySelector('[data-action="recommend"]')?.disabled,null,{timeout:35000}));
 console.log('AUDIT picks '+JSON.stringify({count:await page.locator('.rec-card').count(),status:await page.locator('#ai-picks-status').textContent().catch(()=>null)}));
 await context.close();
}

try{await interactionAudit();}
finally{await browser.close();}
