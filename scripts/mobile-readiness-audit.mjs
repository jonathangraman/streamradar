// Deterministic browser regression checks. Start npm start first, then run
// npm run test:browser (install Chromium once with npx playwright install chromium).
import {chromium,webkit,firefox} from 'playwright';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {readFile} from 'node:fs/promises';
let server;
if(!process.env.BASE_URL){server=spawn(process.execPath,['scripts/dev-server.js'],{cwd:new URL('..',import.meta.url),env:{...process.env,PORT:'8766'},stdio:['ignore','pipe','pipe']});await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);server.once('exit',code=>reject(new Error('Preview server exited '+code)));});}
process.on('exit',()=>server?.kill());
const now=new Date(),day=offset=>{const d=new Date(now);d.setDate(d.getDate()+offset);return d.toISOString().slice(0,10);};
const movie={id:1246049,type:'movie',title:'Dracula',original_language:'fr',release_date:'2025-07-30',genre_ids:[27],genres:[{id:27,name:'Horror'}],vote_average:7.3,runtime:130};
const upcoming={id:2,type:'movie',title:'Upcoming Test Film',original_language:'en',release_date:day(-30),genre_ids:[18],genres:[{id:18,name:'Drama'}]};
const show={id:42,type:'tv',name:'Review Series',title:'Review Series',original_language:'en',first_air_date:'2020-01-01',genre_ids:[18],genres:[{id:18,name:'Drama'}],networks:[{id:4330}],seasons:[{season_number:1,air_date:'2020-01-01',episode_count:2},{season_number:2,air_date:day(7),episode_count:2}],last_episode_to_air:{season_number:1,episode_number:2,air_date:day(-1)},next_episode_to_air:{season_number:2,episode_number:1,air_date:day(7),name:'New season'}};
show.overview='A detective investigates a mysterious disappearance. '+('Each clue reveals a new connection in the town. ').repeat(12);
show.credits={cast:[{id:77,name:'Test Actor',character:'Detective'}]};
const tonightShow={...show,id:44,title:'Tonight Test Series',name:'Tonight Test Series',last_episode_to_air:{season_number:2,episode_number:1,air_date:day(0),name:'Today episode'},next_episode_to_air:{season_number:2,episode_number:2,air_date:day(7),name:'Next week'}};
const batchShow={...show,id:43,name:'Full Season Series',title:'Full Season Series',seasons:[show.seasons[0],{...show.seasons[1],episode_count:8}]};
const newShow={...show,id:46,name:'First Season Series',title:'First Season Series',first_air_date:day(7),seasons:[{season_number:1,air_date:day(7),episode_count:2}],last_episode_to_air:null,next_episode_to_air:{season_number:1,episode_number:1,air_date:day(7),name:'Pilot'}};
const pageTwoShow={...newShow,id:47,name:'Second Page Premiere',title:'Second Page Premiere'};
const dates=id=>({results:[{iso_3166_1:'US',release_dates:[{type:3,release_date:'2025-01-01',note:''},{type:4,release_date:id===2?day(14):day(-10),note:'Paramount+'}]}]});
const engine=process.env.BROWSER_ENGINE||'chromium';const browserType={chromium,webkit,firefox}[engine];if(!browserType)throw Error('Unknown browser '+engine);const browser=await browserType.launch({headless:true,...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{}),...(engine==='chromium'?{args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']}: {})});
const context=await browser.newContext({viewport:{width:412,height:915},hasTouch:process.env.MOBILE_TOUCH==='1',...(engine!=='firefox'&&process.env.MOBILE_TOUCH==='1'?{isMobile:true}:{}),serviceWorkers:'block'}),errors=[];
context.on('page',page=>page.on('pageerror',e=>errors.push(e.message)));
await context.route('**/api/tmdb?*',async route=>{
 const q=new URL(route.request().url()).searchParams,path=q.get('path');let data={results:[]};
 if(path.startsWith('/watch/providers/'))data={results:[{provider_id:2616,provider_name:'Paramount Plus Essential'},{provider_id:8,provider_name:'Netflix'}]};
 else if(path==='/discover/movie')data={page:1,total_pages:1,results:q.get('release_date.gte')===day(0)?[upcoming]:[movie]};
 else if(path==='/discover/tv')data={page:Number(q.get('page')||1),total_pages:q.has('first_air_date.gte')?2:1,results:q.get('air_date.gte')===day(0)&&q.get('air_date.lte')===day(0)?[tonightShow]:q.has('first_air_date.gte')?(q.get('page')==='2'?[pageTwoShow]:[newShow]):[show,batchShow]};
 else if(path.startsWith('/trending/tv/'))data={page:1,total_pages:1,results:[show,tonightShow,{...show,id:45,name:'Unavailable Trend',title:'Unavailable Trend'}]};
 else if(path.startsWith('/trending/movie/'))data={page:1,total_pages:1,results:[movie]};
 else if(path==='/search/movie')data={results:[movie]};
 else if(path==='/search/tv')data={results:[show]};
 else if(path==='/tv/153312/watch/providers'){const plans=[{provider_id:2303,provider_name:'Paramount Plus Premium'},{provider_id:2616,provider_name:'Paramount Plus Essential'},{provider_id:1853,provider_name:'Paramount Plus Apple TV channel'},{provider_id:582,provider_name:'Paramount+ Amazon Channel'},{provider_id:633,provider_name:'Paramount+ Roku Premium Channel'}];data={results:{US:{flatrate:plans,free:[plans[1]]}}};}
 else if(path==='/tv/45/watch/providers')data={results:{US:{}}};
 else if(path.endsWith('/watch/providers'))data={results:{US:{link:'https://www.themoviedb.org/tv/42/watch',flatrate:[{provider_id:2616,provider_name:'Paramount Plus Essential',logo_path:'/uPWQPyF4nqwtfPNmGcFcenU57HG.png'}],rent:[{provider_id:2,provider_name:'Apple TV Store'}]}}};
 else if(path==='/person/77')data={name:'Test Actor',known_for_department:'Acting',birthday:'1980-01-01',place_of_birth:'Texas',biography:'Test Actor is known for film and television. '+('This is a detailed sentence about their career. ').repeat(30)};
 else if(path==='/person/77/combined_credits')data={cast:[{...show,media_type:'tv',character:'Detective',popularity:15},{...movie,media_type:'movie',character:'Count',popularity:40},...Array.from({length:30},(_,i)=>({id:100+i,title:'Other Film '+i,media_type:'movie',original_language:'en',release_date:'2018-01-01',character:'Guest',popularity:1}))]};
 else if(path.endsWith('/release_dates'))data=dates(Number(path.split('/')[2]));
 else if(path.startsWith('/tv/42/season/')){const season=Number(path.split('/').at(-1));data={episodes:season===1?[{episode_number:1,name:'Pilot',air_date:'2020-01-01'},{episode_number:2,name:'Second',air_date:day(-1)}]:[{episode_number:1,name:'New season',air_date:day(7)},{episode_number:2,name:'Week two',air_date:day(14)}]};}
 else if(path==='/tv/44/season/2')data={episodes:[{episode_number:1,name:'Today episode',air_date:day(0)},{episode_number:2,name:'Next week',air_date:day(7)}]};
 else if(path==='/tv/43/season/2')data={episodes:Array.from({length:8},(_,i)=>({episode_number:i+1,name:'Chapter '+(i+1),air_date:day(7)}))};
 else if(path==='/tv/46/season/1')data={episodes:[{episode_number:1,air_date:day(7),name:'Pilot'},{episode_number:2,air_date:day(14),name:'Next episode'}]};
 else if(path.startsWith('/movie/')){const id=Number(path.split('/')[2]);data={...(id===1246049?movie:id===2?upcoming:{id,type:'movie',title:'Other movie',original_language:'en',release_date:'2020-01-01'}),release_dates:dates(id)};}
 else if(path.startsWith('/tv/')){
  const id=Number(path.split('/')[2]);
  data=id===47?pageTwoShow:id===46?newShow:id===44?tonightShow:id===45?{...show,id:45,name:'Unavailable Trend',title:'Unavailable Trend'}:id===42||id===43?{...(id===43?batchShow:show),external_ids:{imdb_id:'tt0944947'}}:{id,name:'Other series',original_language:'en',networks:[]};
 }
 await route.fulfill({json:data});
});
await context.route('**/api/digital-prices?*',r=>r.fulfill({json:{matched:true,status:'listed',provider:'Apple TV Store',currency:'USD',url:'https://tv.apple.com/us/movie/test/umc.test',rent:[{format:'HD',amount:19.99}],buy:[{format:'HD',amount:24.99}],checkedAt:new Date().toISOString()}}));
await context.route('**/api/ratings?*',r=>{
 const {searchParams}=new URL(r.request().url());
 const ratings=searchParams.get('type')==='tv'?
  [{source:'imdb',value:9.2},{source:'tomatoes',value:89,url:'/tv/game_of_thrones'},{source:'tomatoesaudience',value:85},{source:'metacritic',value:86,url:'/tv/game-of-thrones'}]:
  [{source:'imdb',value:7},{source:'tomatoes',value:80,url:'//untrusted.test/m/example'},{source:'metacritic',value:75}];
 return r.fulfill({json:{ratings}});
});
await context.route('**/api/ai-picks*',r=>r.fulfill({json:{enabled:false}}));
await context.route('**/auth/v1/settings',r=>r.fulfill({json:{external:{google:false}}}));
await context.route('https://image.tmdb.org/**',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="92" height="92"><rect width="92" height="92" fill="#123456"/></svg>'}));
const base=process.env.BASE_URL||'http://127.0.0.1:8766';

// Dedicated diagnostic pass: do not hide failures behind a single assertion.
const findings=[],errorsByCase=[];
const cases=[{name:'small-phone',width:320,height:568,touch:true},{name:'android',width:360,height:800,touch:true},{name:'iphone',width:393,height:852,touch:true},{name:'large-phone',width:430,height:932,touch:true},{name:'tablet',width:768,height:1024,touch:true},{name:'landscape',width:844,height:390,touch:true},{name:'laptop',width:1366,height:768,touch:false},{name:'desktop',width:1920,height:1080,touch:false}];
const routes=['home','browse','watchlist','calendar','sports','foryou','detail/tv:42','actor/77','about'];
for(const device of cases){
 const page=await context.newPage();await page.setViewportSize({width:device.width,height:device.height});
 await page.addInitScript(()=>{localStorage.setItem('sr_setup_completed','true');});
 for(const route of routes){
  try{
   await page.goto(base+'/#'+route,{waitUntil:'domcontentloaded'});
   const setup=page.locator('#first-setup[open]');
   if(await setup.isVisible())await setup.locator('[data-setup-action="skip-all"]').click();
   const view=page.locator('main.view:not([hidden])');await view.first().waitFor({state:'visible',timeout:12000});
   await page.waitForTimeout(450);
   const metrics=await page.evaluate(()=>{
    const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'&&!e.closest('[hidden],[inert]')};
    const active=document.querySelector('main.view:not([hidden])'),targets=[...document.querySelectorAll('button,input:not([type=hidden]),select,summary,a[href]')].filter(visible);
    const overflow=[...active?.querySelectorAll('*')||[]].filter(e=>visible(e)&&e.clientWidth>0&&e.scrollWidth>e.clientWidth+3&&getComputedStyle(e).overflowX==='visible').slice(0,12).map(e=>({tag:e.tagName,id:e.id,cls:String(e.className).slice(0,80),delta:e.scrollWidth-e.clientWidth}));
    const small=targets.filter(e=>{const r=e.getBoundingClientRect();return r.width<44||r.height<44}).slice(0,30).map(e=>({label:(e.getAttribute('aria-label')||e.innerText||e.id||e.tagName).trim().slice(0,80),w:Math.round(e.getBoundingClientRect().width),h:Math.round(e.getBoundingClientRect().height)}));
    const unnamed=targets.filter(e=>!e.getAttribute('aria-label')&&!e.getAttribute('aria-labelledby')&&!e.innerText?.trim()&&!e.labels?.length&&!e.title&&!e.getAttribute('alt')&&e.tagName!=='SUMMARY').map(e=>({tag:e.tagName,id:e.id,action:e.dataset.action})).slice(0,30);
    return {viewport:innerWidth,documentOverflow:document.documentElement.scrollWidth-innerWidth,active:active?.id,overflow,small,unnamed,smallText:[...active?.querySelectorAll('p,small,label,button,span')||[]].filter(e=>visible(e)&&e.childElementCount===0&&e.textContent.trim()&&parseFloat(getComputedStyle(e).fontSize)<12).length};
   });
   findings.push({engine,device:device.name,route,...metrics});
   await page.screenshot({path:join(tmpdir(),'audit-'+engine+'-'+device.name+'-'+route.replaceAll('/','-').replaceAll(':','-')+'.png'),fullPage:false});
  }catch(e){errorsByCase.push({device:device.name,route,error:String(e.message).slice(0,600)});}
 }
 await page.close();
}
console.log('MOBILE_AUDIT_JSON '+JSON.stringify({engine,findings,errorsByCase,pageErrors:errors}));
await context.close();await browser.close();server?.kill();
if(errorsByCase.length||errors.length||findings.some(f=>f.documentOverflow>1))process.exitCode=1;
