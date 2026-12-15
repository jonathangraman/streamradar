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
const setupPage=await context.newPage();await setupPage.goto(base+'/');
await setupPage.locator('#first-setup[open]').waitFor();
await setupPage.locator('[data-setup-service="netflix"]').click();
await setupPage.locator('#setup-next').click();
await setupPage.locator('#setup-zip').fill('123');await setupPage.locator('#setup-next').click();
await setupPage.locator('#setup-error').getByText('Enter a five-digit US ZIP code.',{exact:true}).waitFor();assert.equal(await setupPage.locator('#setup-zip').getAttribute('aria-invalid'),'true');
assert.equal(await setupPage.locator('#setup-zip').isVisible(),true);
await setupPage.locator('#setup-zip').fill('75024');await setupPage.locator('#setup-next').click();
await setupPage.locator('[data-setup-action="guest"]').click();
await setupPage.locator('#first-setup').waitFor({state:'hidden'});
assert.deepEqual(await setupPage.evaluate(()=>JSON.parse(localStorage.getItem('sr_personalization_v1')).services),['netflix']);
assert.equal(await setupPage.evaluate(()=>JSON.parse(localStorage.getItem('sr_sports_zip'))),'75024');
await setupPage.reload();assert.equal(await setupPage.locator('#first-setup').isVisible(),false);
await setupPage.evaluate(()=>localStorage.clear());await setupPage.close();
const page=await context.newPage();await page.goto(base+'/#browse');
await page.locator('#grid .card[data-key="tv:42"]').waitFor();
assert.equal(await page.locator('#browse-advanced').isHidden(),true);await page.locator('#browse-filter-toggle').click();assert.equal(await page.locator('#browse-advanced').isVisible(),true);assert.equal(await page.locator('#browse-advanced').evaluate(el=>el.open),true);await page.keyboard.press('Escape');await page.locator('#browse-advanced').waitFor({state:'hidden'});await page.locator('#browse-filter-toggle').click();await page.locator('#browse-apply').click();await page.locator('#browse-advanced').waitFor({state:'hidden'});
await page.locator('#grid .card[data-key="tv:42"]').click();
const scores=page.locator('#critic-scores');
const scoreLink=source=>scores.locator('.score-'+source);
await scoreLink('imdb').waitFor();
assert.equal(await scoreLink('imdb').getAttribute('href'),'https://www.imdb.com/title/tt0944947/');
assert.equal(await scoreLink('tomatoes').getAttribute('href'),'https://www.rottentomatoes.com/tv/game_of_thrones');
assert.equal(await scoreLink('tomatoesaudience').getAttribute('href'),await scoreLink('tomatoes').getAttribute('href'));
const metacriticURL='https://www.metacritic.com/tv/game-of-thrones';
await context.route(metacriticURL,r=>r.fulfill({body:'Review page'}));
const reviewTab=page.waitForEvent('popup');
await scoreLink('metacritic').click();
const reviewPage=await reviewTab;
assert.equal(reviewPage.url(),metacriticURL);
await reviewPage.close();
await page.locator('#episode-list .episode-row').first().waitFor();
await page.getByRole('button',{name:'Follow series',exact:true}).click();assert.equal(await page.getByRole('button',{name:'Following',exact:true}).getAttribute('aria-pressed'),'true');
await page.locator('[data-episode="1:1"]').check();
await page.getByRole('button',{name:'Add to watchlist',exact:true}).click();
await page.getByRole('button',{name:'WATCHLIST',exact:true}).click();
await page.locator('#wl-search').fill('Review');assert.equal(await page.locator('#wl-grid .card').count(),1);
const watchlistTabs=page.getByRole('group',{name:'Watchlist views'});
assert.equal(await watchlistTabs.getByRole('button',{name:'To Watch'}).getAttribute('aria-pressed'),'true');
for(const width of [320,1365]){
 await page.setViewportSize({width,height:915});
 assert.equal(await page.locator('#v-watchlist').evaluate(node=>node.scrollWidth>node.clientWidth),false);
 for(const selector of ['#wl-search','#wl-type','#wl-service','#wl-status-filter','#wl-sort']){
  const control=page.locator(selector);
  assert.notEqual(await control.evaluate(node=>getComputedStyle(node).backgroundColor),'rgba(0, 0, 0, 0)');
  assert((await control.boundingBox()).height>=42);
 }
}
await page.setViewportSize({width:412,height:915});
assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);assert((await page.locator('#wl-grid .card').first().boundingBox()).width<150);await page.screenshot({path:join(tmpdir(), "streamradar-watchlist-mobile.png"),fullPage:true});
await page.setViewportSize({width:412,height:500});const watchlistHeaderTop=(await page.locator('#v-watchlist .wl-hdr').boundingBox()).y;assert(await page.locator('#v-watchlist').evaluate(el=>el.scrollHeight-el.clientHeight>50),'Watchlist fixture must have scrollable content');await page.locator('#v-watchlist').evaluate(el=>{el.scrollTop=160;});assert((await page.locator('#v-watchlist .wl-hdr').boundingBox()).y<watchlistHeaderTop-50);await page.locator('#v-watchlist').evaluate(el=>{el.scrollTop=0;});await page.setViewportSize({width:412,height:915});
await page.locator('#wl-type').selectOption('movie');assert.equal(await page.locator('#wl-grid .card').count(),0);
await page.locator('#wl-type').selectOption('tv');assert.equal(await page.locator('#wl-grid .card').count(),1);
await page.locator('#wl-grid .card').click();await page.locator('[data-episode="1:1"]').waitFor();assert(await page.locator('[data-episode="1:1"]').isChecked());
await page.reload();await page.locator('[data-episode="1:1"]').waitFor();assert(await page.locator('[data-episode="1:1"]').isChecked());
// An account refresh while searching must retain the actual search models.
await page.getByRole('button',{name:'HOME',exact:true}).click();await page.locator('[data-action="browse-search"]').click();await page.getByRole('searchbox',{name:'Search movies and series',exact:true}).fill('Dracula');await page.locator('#grid .search-result').first().waitFor();
assert.match(await page.locator('#grid').innerText(),/Dracula/);
// Import a valid backup through the real file-input listener.
await page.getByRole('button',{name:'WATCHLIST',exact:true}).click();
await page.locator('#v-watchlist [data-action="settings"]').click();await page.locator('#personal-settings').waitFor({state:'visible'});await page.locator('[data-settings-section="account"] summary').click();await page.locator('#import-backup').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({version:2,watchlist:[{id:2,type:'movie',title:'Imported movie',original_language:'en',date:'2020-01-01'}],seen:[],ratings:{},recs:[],dismissed:[]}))});
await page.getByText('Backup merged with your library.',{exact:true}).waitFor();await page.locator('[data-action="close-settings"]').click();
await page.locator('#wl-search').fill('');await page.locator('#wl-type').selectOption('all');assert.equal(await page.locator('#wl-grid .card').count(),2);
await page.getByRole('button',{name:'UPCOMING',exact:true}).click();
await page.waitForFunction(()=>!document.getElementById('calendar-refresh').disabled,{},{timeout:15000});
await page.locator('#calendar-month').selectOption(day(7).slice(0,7));
await page.locator('[data-calendar-release="streaming"]').click();await page.locator('#calendar-type').selectOption('tv');
const batchEntry=page.locator('.calendar-entry').filter({hasText:'Full Season Series'});
assert.equal(await batchEntry.count(),1);
assert.match(await batchEntry.innerText(),/Season 2 · All 8 episodes/);
assert.match(await page.locator('.calendar-entry').filter({hasText:'S2 E1 · New season'}).innerText(),/Review Series/);
await page.locator('#calendar-type').selectOption('new-series');
const newEntries=page.locator('#calendar-list .calendar-entry');
assert.equal(await newEntries.count(),2);
assert.match(await newEntries.allTextContents().then(x=>x.join(' ')),/First Season Series/);
assert.match(await newEntries.allTextContents().then(x=>x.join(' ')),/Second Page Premiere/);
const premieresDownload=page.waitForEvent('download');
await page.getByRole('button',{name:'Export month',exact:true}).click();
const premieresICS=await readFile(await (await premieresDownload).path(),'utf8');
assert.match(premieresICS,/SUMMARY:First Season Series/);
assert.doesNotMatch(premieresICS,/SUMMARY:Full Season Series|SUMMARY:Review Series|Next episode/);
await page.locator('#calendar-type').selectOption('all');
const monthDownload=page.waitForEvent('download');
await page.getByRole('button',{name:'Export month',exact:true}).click();
const monthICS=await readFile(await (await monthDownload).path(),'utf8');
assert.equal((monthICS.match(/^SUMMARY:Full Season Series/gm)||[]).length,1);
assert.match(monthICS,/SUMMARY:Full Season Series — Season 2 · All 8 episodes/);
await batchEntry.getByRole('button',{name:'Full Season Series',exact:true}).click();
await page.locator('#detail-actions').getByText(/Season 2 · All 8 episodes/).waitFor();
await page.getByRole('button',{name:'UPCOMING',exact:true}).click();
await page.locator('#calendar-month').selectOption(day(14).slice(0,7));
assert.match(await page.locator('.calendar-entry').filter({hasText:'S2 E2 · Week two'}).innerText(),/Review Series/);
await page.locator('[data-calendar-release="all"]').click();await page.locator('#calendar-type').selectOption('all');
await page.locator('.calendar-entry').filter({hasText:'Upcoming Test Film'}).filter({hasText:'Streaming premiere'}).waitFor();
const trackingRow=page.locator('.calendar-entry').filter({hasText:'Upcoming Test Film'}).filter({hasText:'Streaming premiere'});await trackingRow.getByRole('button',{name:'Remove from watchlist',exact:true}).waitFor();await trackingRow.getByRole('button',{name:'Remove from watchlist',exact:true}).click();await trackingRow.getByRole('button',{name:'Add to watchlist',exact:true}).waitFor();await trackingRow.getByRole('button',{name:'Add to watchlist',exact:true}).click();await trackingRow.getByRole('button',{name:'Remove from watchlist',exact:true}).waitFor();
await page.locator('.calendar-entry').filter({hasText:'Upcoming Test Film'}).filter({hasText:'Streaming premiere'}).getByRole('button',{name:'Upcoming Test Film',exact:true}).click();await page.locator('#detail-actions').waitFor();assert.match(await page.locator('#detail-actions').innerText(),/Streaming premiere/);const halfStar=page.getByRole('button',{name:'Rate Upcoming Test Film 3.5 of 5 stars',exact:true});assert((await halfStar.boundingBox()).height>=44);assert.equal(await page.locator('#detail-actions .rating-options').count(),0);assert.equal(await page.locator('#detail-actions .rating-inline .rating-star').count(),5);await halfStar.click();await page.getByText('Your rating: 3.5 of 5',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Rate Upcoming Test Film 3.5 of 5 stars',exact:true}).getAttribute('aria-pressed'),'true');await page.getByRole('button',{name:'Rate Upcoming Test Film 4.5 of 5 stars',exact:true}).click();await page.getByText('Your rating: 4.5 of 5',{exact:true}).waitFor();assert.equal(await page.locator('#movie-journey').isVisible(),false);await page.getByRole('button',{name:'Release timeline',exact:true}).click();await page.locator('#movie-journey').filter({hasText:'Rent from $19.99'}).waitFor();assert.doesNotMatch(await page.locator('#movie-journey').innerText(),/Buy from/);
await Promise.all([page.waitForFunction(()=>history.state?.dialog!==true),page.getByRole('button',{name:'Close release timeline',exact:true}).click()]);assert.equal(await page.locator('#movie-journey-dialog').isVisible(),false);
assert.equal(await scoreLink('imdb').getAttribute('href'),'https://www.imdb.com/find/?q=Upcoming%20Test%20Film');
assert.equal(await scoreLink('tomatoes').getAttribute('href'),'https://www.rottentomatoes.com/search?search=Upcoming%20Test%20Film');
assert.equal(await scoreLink('metacritic').getAttribute('href'),'https://www.metacritic.com/search/Upcoming%20Test%20Film/');
assert.equal(await page.getByRole('button',{name:'Add to calendar',exact:true}).count(),0);
await page.reload();await page.getByText('Your rating: 4.5 of 5',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Rate Upcoming Test Film 4.5 of 5 stars',exact:true}).getAttribute('aria-pressed'),'true');
assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
// Two stale tabs write different titles concurrently; neither save may disappear.
const second=await context.newPage();await Promise.all([page.goto(base+'/#detail/movie:3'),second.goto(base+'/#detail/movie:4')]);
await Promise.all([page.getByRole('button',{name:'Add to watchlist',exact:true}).waitFor(),second.getByRole('button',{name:'Add to watchlist',exact:true}).waitFor()]);
await Promise.all([page.getByRole('button',{name:'Add to watchlist',exact:true}).click(),second.getByRole('button',{name:'Add to watchlist',exact:true}).click()]);
await page.getByRole('button',{name:'WATCHLIST',exact:true}).click();await page.locator('#wl-search').fill('');await page.locator('#wl-type').selectOption('all');
assert.equal(await page.locator('#wl-grid .card[data-key="movie:3"][data-action="detail"]').count(),1);assert.equal(await page.locator('#wl-grid .card[data-key="movie:4"][data-action="detail"]').count(),1);
await page.getByRole('button',{name:'UPCOMING',exact:true}).click();await page.locator('#calendar-month').selectOption(day(14).slice(0,7));
assert.equal(await page.getByRole('button',{name:'UPCOMING',exact:true}).getAttribute('aria-current'),'page');
await page.screenshot({path:join(tmpdir(), "streamradar-upcoming-mobile.png"),fullPage:true});
await page.setViewportSize({width:1365,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
await page.screenshot({path:join(tmpdir(), "streamradar-upcoming-desktop.png"),fullPage:true});
// Personalization and calendar regressions. Deterministic schedule and market responses.
const sportsStart=new Date(Date.now()+86400000).toISOString();
const stars={id:'nhl-test-dal',title:'Dallas Stars vs Toronto Maple Leafs',league:'NHL',region:'US',source:'https://www.nhl.com/gamecenter/1',start:sportsStart,homeTeamCode:'dal',awayTeamCode:'tor',homeMarketTeam:'DAL',awayMarketTeam:'TOR',provider:'prime',network:'Prime Video',national:false,broadcastTeam:'DAL'};
const other={...stars,id:'nhl-test-ny',title:'New York Rangers vs Boston Bruins',homeTeamCode:'nyr',awayTeamCode:'bos',homeMarketTeam:'NYR',awayMarketTeam:'BOS',provider:'espn',network:'ESPN+',national:true,broadcastTeam:''};
await context.route('**/api/sports',r=>r.fulfill({json:{events:[stars,{...stars,provider:'espn',network:'ESPN+',outOfMarket:true,broadcastTeam:''},other]}}));
await context.route('**/api/nhl-blackouts?*',r=>r.fulfill({json:{status:'available',teams:[{abbr:'DAL',name:'Dallas Stars'}]}}));
await context.route('**/api/nba-blackouts?*',r=>r.fulfill({json:{teams:[]}}));
await context.route('**/api/nfl-coverage?*',r=>r.fulfill({json:{status:'unknown'}}));
await page.getByRole('button',{name:'HOME',exact:true}).click();
await page.setViewportSize({width:320,height:640});
await page.locator('#v-home .hdr [data-action="settings"]').click();
await page.locator('#personal-settings').waitFor({state:'visible'});
if(!await page.locator('[data-settings-section="streaming"]').evaluate(e=>e.open))await page.locator('[data-settings-section="streaming"] summary').click();
await page.locator('[data-personal-service="prime"]').check();
await page.locator('[data-personal-service="paramount"]').check();
await page.locator('#personal-only').check();
if(!await page.locator('[data-settings-section="sports"]').evaluate(e=>e.open))await page.locator('[data-settings-section="sports"] summary').click();
await page.locator('#favorite-league').selectOption('NHL');
await page.locator('#favorite-search').fill('Dallas');
await page.getByLabel('Dallas Stars',{exact:true}).check();
for(const width of [320,390,412,1365]){
 await page.setViewportSize({width,height:width<500?800:900});
 const box=await page.locator('#personal-settings').boundingBox();
 assert(box&&box.x>=0&&box.x+box.width<=width+1,'Settings dialog overflows viewport '+width);
 assert.equal(await page.locator('#personal-settings').evaluate(el=>el.scrollWidth>el.clientWidth+1),false);
 await page.screenshot({path:join(tmpdir(), "streamradar-settings-" + width + ".png")});
}
await page.getByRole('button',{name:'Save settings',exact:true}).click();
await page.getByRole('button',{name:'BROWSE',exact:true}).click();await page.locator('#svcs [data-service="mine"][aria-pressed="true"]').waitFor();
await page.reload();
await page.locator('#svcs [data-service="mine"][aria-pressed="true"]').waitFor();
await page.getByRole('button',{name:'SPORTS',exact:true}).click();
assert.equal(await page.locator('[data-sport-league]').inputValue(),'NFL');
await page.locator('[data-quick-league="NHL"]').click();
if(await page.locator('.sports-zip-form input[name=zip]').isHidden())await page.locator('[data-sports-zip-toggle]').click();await page.locator('.sports-zip-form input[name=zip]').fill('75025');
if(await page.locator('.sports-zip-form input[name=zip]').isHidden())await page.locator('[data-sports-zip-toggle]').click();await page.locator('.sports-zip-form button[type=submit]').click();
await page.locator('[data-game-details="nhl-test-dal"]').waitFor();
assert.equal(await page.locator('[data-sport-provider]').inputValue(),'all');
assert.equal(await page.locator('[data-game-details="nhl-test-ny"]').count(),1);
if(await page.locator('[data-sport-provider]').isHidden())await page.locator('[data-sports-filter-toggle]').click();await page.locator('[data-sport-provider]').selectOption('mine');
assert.equal(await page.locator('[data-game-details="nhl-test-ny"]').count(),0);
await page.locator('[data-show-all-games]').click();
assert.equal(await page.locator('[data-sport-provider]').inputValue(),'all');
assert.equal(await page.locator('[data-game-details="nhl-test-ny"]').count(),1);
await page.locator('[data-show-all-games]').click();
await page.locator('[data-favorites]').click();
assert.equal(await page.locator('[data-game-details="nhl-test-ny"]').count(),0);
await page.locator('[data-game-details="nhl-test-dal"]').click();
await page.locator('.sports-detail-dialog').waitFor({state:'visible'});
await page.locator('[data-close-sports]').click();
await page.getByRole('button',{name:'UPCOMING',exact:true}).click();
await page.getByRole('button',{name:'Next 7 days',exact:true}).click();
await page.locator('[data-game-id="nhl-test-dal"]').waitFor();
assert.equal(await page.locator('[data-game-id="nhl-test-ny"]').count(),0);
assert.equal(await page.locator('#calendar-export').isVisible(),false);
assert.equal(await page.locator('#personal-calendar-export').isVisible(),true);
for(const width of [320,390,412,1365]){
 await page.setViewportSize({width,height:width<500?800:900});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false,'Calendar overflow '+width);
 await page.screenshot({path:join(tmpdir(), "streamradar-personal-calendar-" + width + ".png")});
}
const personalDownload=page.waitForEvent('download');
await page.locator('#personal-calendar-export').click();
const personalICS=await readFile(await (await personalDownload).path(),'utf8');
assert.match(personalICS,/UID:nhl-test-dal@streamradar/);
assert.equal((personalICS.match(/UID:nhl-test-dal@streamradar/g)||[]).length,1);
await page.locator('[data-game-id="nhl-test-dal"]').click();
await page.locator('.sports-detail-dialog').waitFor({state:'visible'});
await page.locator('[data-close-sports]').click();
await page.getByRole('button',{name:'FOR YOU',exact:true}).click();
assert(await page.locator('.pick-services input[value="paramount"]').isChecked());
console.log('PASS: personalization persistence, filters, favorite-game drilldown, ICS export and responsive checks at 320/390/412/1365 px.');

// Verify opening a sports deep-link does not request the hidden Home catalog.
const deepLink=await context.newPage(),startupRequests=[];
deepLink.on('request',r=>{if(r.url().includes('/api/tmdb?'))startupRequests.push(new URL(r.url()).searchParams.get('path'));});
await deepLink.goto(base+'/#sports');
assert.equal(await deepLink.locator('[data-sport-league]').inputValue(),'NFL');
await deepLink.locator('[data-quick-league="all"]').click();
await deepLink.locator('[data-show-all-games]').click();
await deepLink.locator('[data-game-details="nhl-test-dal"]').waitFor();
await deepLink.waitForTimeout(150);
assert.equal(startupRequests.filter(p=>p?.startsWith('/discover/')||p?.startsWith('/watch/providers/')).length,0);
console.log('PERF: Sports deep link issued zero Home discovery/provider requests');
await deepLink.close();

const nflPage=await context.newPage();
await nflPage.addInitScript(()=>localStorage.setItem('sr_sports_zip',JSON.stringify('')));
const nflSunday=new Date();
nflSunday.setUTCDate(nflSunday.getUTCDate()+(7-nflSunday.getUTCDay())%7+7);
nflSunday.setUTCHours(19,0,0,0);
const nflDate=nflSunday.toISOString().slice(0,10);
const nflGame={...stars,id:'nfl-next-week',espnEventId:'12345',title:'Dallas Cowboys vs Philadelphia Eagles',
 league:'NFL',provider:'fox',network:'FOX',source:'https://www.espn.com/nfl/game/_/gameId/12345',start:nflSunday.toISOString(),
 broadcastCrew:{playByPlay:'Sample Play By Play',analyst:'Sample Analyst',source:'Programming Insider / Awful Announcing',crossVerified:true}};
const outOfMarketGame={...nflGame,id:'nfl-out-of-market',espnEventId:'67890',title:'Green Bay Packers vs Chicago Bears'};
const oldNflGame={...nflGame,id:'nfl-previous-week',espnEventId:'98765',start:new Date(Date.now()-14*86400000).toISOString(),nflGameState:'post'};
await nflPage.route('**/api/sports',r=>r.fulfill({json:{events:[oldNflGame,nflGame,outOfMarketGame,stars]}}));
await nflPage.route('**/api/nfl-coverage?*',r=>{
 const zip=new URL(r.request().url()).searchParams.get('zip');
 const week={status:'available',date:nflDate,expiresAt:new Date(nflSunday.getTime()+86400000).toISOString(),market:'Dallas–Fort Worth',
  complete:{fox:true},assignments:[{network:'fox',espnId:'12345',station:'KDFW',channel:'4'}]};
 return r.fulfill({json:zip==='75025'?{...week,weeks:[week]}:{status:'unknown'}});
});
await nflPage.goto(base+'/#sports');
if(await nflPage.locator('[data-sport-provider]').isHidden())await nflPage.locator('[data-sports-filter-toggle]').click();await nflPage.locator('[data-sport-provider]').selectOption('all');
const nflCard=nflPage.locator('[data-game-details="nfl-next-week"]');
await nflCard.waitFor();
assert.equal(await nflPage.locator('[data-game-details="nfl-previous-week"]').count(),0,'Completed NFL games from previous weeks must not appear');
assert.equal(await nflPage.locator('[data-sport-league]').inputValue(),'NFL');
assert.equal(await nflPage.locator('[data-game-details="nhl-test-dal"]').count(),0);
assert.match(await nflCard.innerText(),/Sample Play By Play/);
assert.doesNotMatch(await nflCard.innerText(),/Local market/);
const nflZip=nflPage.getByRole('textbox',{name:'US ZIP code'});
if(await nflPage.locator('.sports-zip-form input[name=zip]').isHidden())await nflPage.locator('[data-sports-zip-toggle]').click();
await nflZip.fill('75025');
await nflPage.locator('.sports-zip-form').getByRole('button',{name:'Save'}).click();
await nflCard.getByText('Local market').waitFor();
const outOfMarketCard=nflPage.locator('[data-game-details="nfl-out-of-market"]');
assert.equal(await outOfMarketCard.locator('.sports-pills').innerText(),'FOX');
await outOfMarketCard.click();
const outOfMarketDialog=nflPage.getByRole('dialog',{name:'Game details'});
assert.match(await outOfMarketDialog.innerText(),/FOX\s+Out of market/);
assert.doesNotMatch(await outOfMarketDialog.innerText(),/Sunday Ticket/);
await outOfMarketDialog.getByRole('button',{name:'Close'}).click();
for(const width of [320,390,412,1365]){
 await nflPage.setViewportSize({width,height:844});
 await nflCard.click();
 const nflDialog=nflPage.getByRole('dialog',{name:'Game details'});
 assert.match(await nflDialog.innerText(),/KDFW 4/);
 assert.match(await nflDialog.innerText(),/Programming Insider \/ Awful Announcing · Cross-verified/);
 assert.equal(await nflDialog.evaluate(node=>node.scrollWidth>node.clientWidth+1),false);
 await nflDialog.getByRole('button',{name:'Close'}).click();
}
if(await nflPage.locator('.sports-zip-form input[name=zip]').isHidden())await nflPage.locator('[data-sports-zip-toggle]').click();
await nflZip.fill('75020');
await nflPage.locator('.sports-zip-form').getByRole('button',{name:'Save'}).click();
await nflCard.getByText('Local market').waitFor({state:'hidden'});
await nflPage.close();
console.log('PASS: upcoming NFL announcers, ZIP-specific local station, unknown ZIP fallback, source attribution and Sports details at four widths.');


// Compact title and actor details, real provider logo paths, internal navigation.
const detailPage=await context.newPage();await detailPage.goto(base+'/#detail/tv:42');
await detailPage.locator('.title-heading h1').waitFor();await detailPage.locator('#detail-offers .provider-tile').first().waitFor();
assert.match(await detailPage.locator('.title-heading .genres').innerText(),/Drama/);
assert.match(await detailPage.locator('.summary-copy').innerText(),/A detective investigates/);
assert.equal(await detailPage.locator('.summary-more').evaluate(el=>el.open),false);
assert.equal(await detailPage.getByText('Open watch options',{exact:false}).count(),0);
assert.equal(await detailPage.getByText('More title information',{exact:false}).count(),0);
assert.equal(await detailPage.locator('#detail-offers img.provider-art').first().getAttribute('src'),'https://image.tmdb.org/t/p/w92/uPWQPyF4nqwtfPNmGcFcenU57HG.png');
assert.match(await detailPage.locator('.title-next').innerText(),/S2 E1/);
await detailPage.locator('.cast-card[data-id="77"]').click();
await detailPage.locator('.compact-person h1').waitFor();
assert.equal(await detailPage.locator('.actor-bio .summary-more').evaluate(el=>el.open),false);
assert((await detailPage.locator('.actor-bio .summary-copy').innerText()).length<=310);
const biography=detailPage.locator('.actor-bio .summary-more');await biography.locator('summary').click();await biography.locator('.summary-expanded').waitFor();assert(await biography.evaluate(el=>{const section=el.closest('.actor-bio');return el.open&&section.scrollHeight<=section.clientHeight+1;}));await biography.locator('summary').click();assert.equal(await biography.evaluate(el=>el.open),false);
await detailPage.locator('[data-actor-media="tv"]').click();assert.equal(await detailPage.locator('.actor-credit').count(),1);await detailPage.locator('[data-actor-media="all"]').click();
assert.equal(await detailPage.locator('.actor-credit').count(),24);
await detailPage.locator('#actor-more').click();assert.equal(await detailPage.locator('.actor-credit').count(),32);
await detailPage.locator('#actor-media').selectOption('tv');assert.equal(await detailPage.locator('.actor-credit').count(),1);
assert.match(await detailPage.locator('.actor-credit').innerText(),/Detective/);
await detailPage.locator('#actor-media').selectOption('all');await detailPage.locator('#actor-search').fill('Dracula');assert.equal(await detailPage.locator('.actor-credit').count(),1);
await detailPage.locator('#actor-search').fill('');await detailPage.locator('#actor-sort').selectOption('popular');assert.match(await detailPage.locator('.actor-credit').first().innerText(),/Dracula/);
for(const width of [320,390,412,1365]){
 await detailPage.setViewportSize({width,height:width<500?800:900});
 assert.equal(await detailPage.locator('#actor-inner').evaluate(el=>el.scrollWidth>el.clientWidth+1),false,'Actor details overflow '+width);
 assert((await detailPage.locator('.actor-credit img,.actor-credit-placeholder').first().boundingBox()).width<=60);
 await detailPage.screenshot({path:join(tmpdir(), "streamradar-actor-" + width + ".png")});
}
await detailPage.locator('.actor-credit').first().click();await detailPage.locator('.title-heading h1').waitFor();assert.match(await detailPage.locator('.title-heading h1').innerText(),/Dracula/);
for(const width of [320,390,412,1365]){
 await detailPage.setViewportSize({width,height:width<500?800:900});
 assert.equal(await detailPage.locator('#det-inner').evaluate(el=>el.scrollWidth>el.clientWidth+1),false,'Title details overflow '+width);
 await detailPage.screenshot({path:join(tmpdir(), "streamradar-title-" + width + ".png")});
}
await detailPage.close();
console.log('PASS: compact title synopsis, provider artwork, no competitor links, collapsed actor biography, filmography paging, search, sort, filters and responsive layouts.');

// Trending and Tonight: verify availability and calendar date boundaries.
const trendPage=await context.newPage(),trendRequests=[];
trendPage.on('request',r=>{if(r.url().includes('/api/tmdb?'))trendRequests.push(new URL(r.url()).searchParams.get('path'));});
await trendPage.goto(base+'/#browse');
if(await trendPage.locator('#browse-advanced').isHidden())await trendPage.locator('#browse-filter-toggle').click();
await trendPage.locator('#kind').selectOption('tv');
if(await trendPage.locator('#browse-advanced').isHidden())await trendPage.locator('#browse-filter-toggle').click();
await trendPage.locator('#when').selectOption('trend-day');
await trendPage.locator('#grid .card[data-key="tv:44"]').waitFor();
const trendingCard=trendPage.locator('#grid .card[data-key="tv:44"]');
assert.equal(await trendingCard.locator('.card-img > .trend-corner').count(),1);assert.match(await trendingCard.locator('.trend-corner').getAttribute('aria-label'),/Trending today · TMDB rank/);assert.equal(await trendingCard.locator('.card-body .trend-corner').count(),0);
assert.equal(await trendPage.locator('#grid .card[data-key="tv:45"]').count(),0);
assert(trendRequests.includes('/trending/tv/day'));
if(await trendPage.locator('#browse-advanced').isHidden())await trendPage.locator('#browse-filter-toggle').click();
await trendPage.locator('#when').selectOption('trend-week');
await trendPage.getByText(/trending titles · This week/).waitFor();
assert(trendRequests.includes('/trending/tv/week'));
await trendPage.locator('#browse-apply').click();
await trendPage.locator('#svcs [data-service="netflix"]').click();
await trendPage.getByText('No trending titles match these filters.',{exact:false}).waitFor();
await trendPage.getByRole('button',{name:'HOME',exact:true}).click();await trendPage.locator('#home-dashboard [data-section="tonight"] .dashboard-see-all').click();
await trendPage.locator('#calendar-personal .calendar-entry').filter({hasText:'Tonight Test Series'}).waitFor();
assert.match(await trendPage.locator('#personal-calendar-list').innerText(),/Today episode/);
assert.doesNotMatch(await trendPage.locator('#personal-calendar-list').innerText(),/Next week/);
assert.equal(await trendPage.locator('#calendar-month').isVisible(),false);
assert.equal(await trendPage.locator('[data-game-id="nhl-test-dal"]').count(),0);
for(const width of [320,390,412,1365]){
 await trendPage.setViewportSize({width,height:width<500?800:900});
 assert.equal(await trendPage.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
}
await trendPage.close();
console.log('PASS: daily/weekly trending, subscription verification, Tonight shortcut, today-only episodes and responsive layouts.');

// Verify all top-level pages remain within the viewport, including the new header.
for(const action of ['home','browse','watchlist','upcoming','sports','foryou']){
 await page.locator('.bnav [data-action="'+action+'"]').click();
 for(const width of [320,390,412,1365]){
  await page.setViewportSize({width,height:844});
  const dimensions=await page.evaluate(()=>{const v=document.querySelector('main.view:not([hidden])');return {client:v.clientWidth,scroll:v.scrollWidth};});
  assert(dimensions.scroll<=dimensions.client+1,action+' internal horizontal overflow at '+width+': '+JSON.stringify(dimensions));
 }
}
console.log('PASS: all five main navigation pages fit 320/390/412/1365px widths; library administration available from Settings.');
// Separate Home, auto-expanded previews, season filters, and provider grouping.
const dashboardPage=await context.newPage();
await dashboardPage.goto(base+'/#home');await dashboardPage.locator('#home-dashboard details[data-section="trending"] .dashboard-item').first().waitFor();
assert.equal(await dashboardPage.locator('#home-dashboard details').count(),4);
assert.equal(await dashboardPage.locator('#home-dashboard details[open]').count(),4);
assert.equal(await dashboardPage.locator('#grid').isVisible(),false);
assert.equal(await dashboardPage.locator('#browse-controls').isVisible(),false);
assert.equal(await dashboardPage.locator('#home-dashboard details[data-section="trending"] .dashboard-item').filter({hasText:'Unavailable Trend'}).count(),0);
assert(await dashboardPage.locator('#home-dashboard details[data-section="trending"] .dashboard-item').count()<=3);
await dashboardPage.locator('#home-dashboard details[data-section="trending"] .dashboard-see-all').click();
await dashboardPage.locator('#v-browse').waitFor();assert.equal(await dashboardPage.locator('#when').inputValue(),'trend-day');
await dashboardPage.getByRole('button',{name:'HOME',exact:true}).click();
await dashboardPage.locator('[data-action="browse-search"]').click();
await dashboardPage.locator('#home-search-input').fill('Dracula');
await dashboardPage.locator('#grid .search-result').first().waitFor();
assert.equal(await dashboardPage.locator('#home-dashboard').isVisible(),false);
await dashboardPage.locator('#home-search-clear').click();
if(await dashboardPage.locator('#browse-advanced').isHidden())await dashboardPage.locator('#browse-filter-toggle').click();
await dashboardPage.locator('#when').selectOption('season-christmas');
await dashboardPage.getByText(/movies · Christmas movies/).waitFor();
assert.equal(await dashboardPage.locator('#kind').isDisabled(),true);
await dashboardPage.locator('#browse-apply').click();
await dashboardPage.getByRole('button',{name:'HOME',exact:true}).click();
await dashboardPage.locator('#home-dashboard [data-action="settings"]').click();
const homeSettings=dashboardPage.locator('[data-settings-section="home"]');
if(!await homeSettings.evaluate(el=>el.open))await homeSettings.locator('summary').click();
await dashboardPage.locator('[data-dashboard-section="trending"]').uncheck();
await dashboardPage.locator('#personal-form button[type="submit"]').click();
assert.equal(await dashboardPage.locator('#home-dashboard details[data-section="trending"]').count(),0);
await dashboardPage.waitForFunction(()=>history.state?.view==='home'&&!history.state.dialog);
await dashboardPage.reload();await dashboardPage.locator('#home-dashboard').waitFor();
assert.equal(await dashboardPage.locator('#home-dashboard details[data-section="trending"]').count(),0);
for(const width of [320,390,412,1365]){
 await dashboardPage.setViewportSize({width,height:844});
 assert.equal(await dashboardPage.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false,'Dashboard overflow '+width);
}
await dashboardPage.goto(base+'/#detail/tv:153312');
await dashboardPage.locator('#detail-offers .provider-tile').first().waitFor();
assert.equal(await dashboardPage.locator('#detail-offers .provider-tile').count(),1);
assert.match(await dashboardPage.locator('#detail-offers').innerText(),/Premium \/ Essential/);
assert.match(await dashboardPage.locator('#detail-offers').innerText(),/Add-ons: Apple TV, Prime Video, Roku/);
await dashboardPage.close();
console.log('PASS: dedicated Home, expanded previews, Browse and search navigation, seasonal collections, provider grouping and mobile layouts.');
// Theaters: obscure and limited releases must be opt-in, not the default.
const theaterPage=await context.newPage();
const theaterFilms=[
 {id:190001,title:'Popular Test Movie',popularity:80,vote_count:120,original_language:'en',release_date:day(-7),genre_ids:[28]},
 {id:190002,title:'Thebes: The Musical',popularity:0.0388,vote_count:0,original_language:'en',release_date:day(-1),genre_ids:[10402]},
 {id:190003,title:'POPCORN!',popularity:1.43,vote_count:0,original_language:'en',release_date:day(0),genre_ids:[35]}
];
await theaterPage.route('**/api/tmdb?*',async r=>{
 const q=new URL(r.request().url()).searchParams,p=q.get('path');
 if(p==='/discover/movie'&&q.get('region')==='US'&&['2','3'].includes(q.get('with_release_type'))){
  return r.fulfill({json:{results:q.get('with_release_type')==='2'?[theaterFilms[2]]:theaterFilms.slice(0,2),total_pages:1}});
 }
 const film=theaterFilms.find(x=>p==='/movie/'+x.id||p==='/movie/'+x.id+'/release_dates');
 if(film){
  if(p.endsWith('/release_dates'))return r.fulfill({json:{results:[{iso_3166_1:'US',release_dates:[{type:film.id===190003?2:3,release_date:film.release_date+'T00:00:00Z'}]}]}});
  return r.fulfill({json:film});
 }
 return r.fallback();
});
await theaterPage.goto(base+'/#browse');
await theaterPage.locator('#svcs [data-service="theaters"]').click();
await theaterPage.getByText('1 US theatrical releases',{exact:true}).waitFor();
assert.equal(await theaterPage.locator('#theater-release').inputValue(),'popular');
assert.equal(await theaterPage.locator('#grid .card[data-key="movie:190001"]').count(),1);
assert.equal(await theaterPage.locator('#grid .card[data-key="movie:190002"]').count(),0);
assert.equal(await theaterPage.locator('#grid .card[data-key="movie:190003"]').count(),0);
if(await theaterPage.locator('#browse-advanced').isHidden())await theaterPage.locator('#browse-filter-toggle').click();
await theaterPage.locator('#theater-release').selectOption('all');
await theaterPage.getByText('3 US theatrical releases',{exact:true}).waitFor();
assert.equal(await theaterPage.locator('#grid .card').first().getAttribute('data-key'),'movie:190001');
assert.equal(await theaterPage.locator('#grid .card').last().getAttribute('data-key'),'movie:190003');
if(await theaterPage.locator('#browse-advanced').isHidden())await theaterPage.locator('#browse-filter-toggle').click();
await theaterPage.locator('#theater-release').selectOption('limited');
await theaterPage.getByText('1 US theatrical releases',{exact:true}).waitFor();
assert.equal(await theaterPage.locator('#grid .card[data-key="movie:190003"]').count(),1);
for(const width of [320,390,412,1365]){
 await theaterPage.setViewportSize({width,height:844});
 assert.equal(await theaterPage.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
}
await theaterPage.close();
console.log('PASS: popular theater defaults, limited/all filters, ranking and mobile layout.');

// Hide kids is reversible, persisted, and does not treat animation as a kids genre.
const kidsPage=await context.newPage();
await kidsPage.route('**/api/tmdb?*',async r=>{
 const q=new URL(r.request().url()).searchParams,p=q.get('path');
 if(p==='/search/movie')return r.fulfill({json:{results:[{id:195001,title:'Family Test Movie',original_language:'en',release_date:day(-3),genre_ids:[10751,16]},{id:195002,title:'Adult Animated Test Movie',original_language:'en',release_date:day(-2),genre_ids:[16,27]}]}});
 if(p==='/search/tv')return r.fulfill({json:{results:[{id:195003,name:'Kids Test Series',original_language:'en',first_air_date:day(-5),genre_ids:[10762]}]}});
 return r.fallback();
});
await kidsPage.goto(base+'/#browse');

await kidsPage.locator('#hide-kids').waitFor();
assert.equal(await kidsPage.locator('#hide-kids').isChecked(),false);
await kidsPage.locator('#home-search-input').fill('Test');
await kidsPage.locator('#grid [data-key="movie:195001"]').waitFor();
assert.equal(await kidsPage.locator('#grid [data-key="tv:195003"]').count(),1);
assert.equal(await kidsPage.locator('#browse-controls').isVisible(),false);
assert.equal(await kidsPage.locator('#hide-kids').isVisible(),true);
await kidsPage.locator('#hide-kids').check();
await kidsPage.getByText('1 matches',{exact:true}).waitFor();
assert.equal(await kidsPage.locator('#grid [data-key="movie:195001"]').count(),0);
assert.equal(await kidsPage.locator('#grid [data-key="tv:195003"]').count(),0);
assert.equal(await kidsPage.locator('#grid [data-key="movie:195002"]').count(),1);
await kidsPage.reload();
await kidsPage.locator('#hide-kids').waitFor();
assert.equal(await kidsPage.locator('#hide-kids').isChecked(),true);
await kidsPage.locator('#home-search-input').fill('Test');
await kidsPage.getByText('1 matches',{exact:true}).waitFor();

await kidsPage.locator('#hide-kids').uncheck();
await kidsPage.getByText('3 matches',{exact:true}).waitFor();
assert.equal(await kidsPage.locator('#grid [data-key="movie:195001"]').count(),1);
for(const width of [320,390,412,1365]){
 await kidsPage.setViewportSize({width,height:844});
 assert.equal(await kidsPage.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
}
await kidsPage.close();
console.log('PASS: Hide kids toggle, search filtering, adult animation retention, persistence and mobile layout.');

// Seasonal collections use release dates for discovery and merge, not popularity.
const seasonPage=await context.newPage();
const seasonalFilms=[
 {id:196001,title:'Old Holiday Favorite',popularity:900,original_language:'en',release_date:'1990-12-01',genre_ids:[35]},
 {id:196002,title:'Newest Holiday Movie',popularity:1,original_language:'en',release_date:day(-1),genre_ids:[35]},
 {id:196003,title:'Middle Holiday Movie',popularity:40,original_language:'en',release_date:'2024-12-01',genre_ids:[35]}
];
const seasonalRequests=[];
await seasonPage.route('**/api/tmdb?*',async r=>{
 const q=new URL(r.request().url()).searchParams,p=q.get('path');
 if(p==='/discover/movie'&&q.get('with_keywords')==='207317'){
  seasonalRequests.push(q.get('sort_by'));
  return r.fulfill({json:{results:seasonalFilms,total_pages:1}});
 }
 return r.fallback();
});
await seasonPage.goto(base+'/#browse');
if(await seasonPage.locator('#browse-advanced').isHidden())await seasonPage.locator('#browse-filter-toggle').click();
await seasonPage.locator('#when').selectOption('season-christmas');
await seasonPage.getByText('3 movies · Christmas movies',{exact:true}).waitFor();
assert.deepEqual(await seasonPage.locator('#grid .card').evaluateAll(nodes=>nodes.map(n=>n.dataset.key)),['movie:196002','movie:196003','movie:196001']);
assert(seasonalRequests.length>0&&seasonalRequests.every(x=>x==='primary_release_date.desc'));
await seasonPage.close();
console.log('PASS: seasonal discovery and displayed movies sorted newest release first.');

// Direct movie timeline access from Upcoming and the dedicated timeline view.
await page.getByRole('button',{name:'UPCOMING',exact:true}).click();
await page.locator('[data-action="calendar-mode"][data-mode="all"]').click();
await page.locator('#calendar-month').selectOption(day(14).slice(0,7));
await page.locator('[data-calendar-release="all"]').click();await page.locator('#calendar-type').selectOption('all');
await page.locator('#calendar-type').selectOption('all');
await page.locator('#calendar-service').selectOption('all');
const movieRow=page.locator('#calendar-list .calendar-entry').filter({hasText:'Upcoming Test Film'}).first();
await movieRow.locator('.timeline-preview').waitFor();
assert.equal(await page.locator('#calendar-list .calendar-entry').filter({hasText:'Review Series'}).locator('.timeline-preview').count(),0);
await page.setViewportSize({width:1365,height:820});
assert.equal(await movieRow.evaluate(e=>{const a=e.querySelector('.calendar-card-main').getBoundingClientRect(),b=e.querySelector('.timeline-preview').getBoundingClientRect();return b.left>=a.right-1;}),true);
await movieRow.locator('.timeline-preview').click();
await page.locator('#movie-journey-dialog').waitFor();
assert.equal(await page.locator('#v-calendar').isVisible(),true);
assert.equal(await page.locator('#movie-journey .journey-step').count(),3);
await page.getByText('Rent from $19.99',{exact:true}).waitFor();
for(const width of [320,390,412,1365]){await page.setViewportSize({width,height:820});assert(await page.locator('#movie-journey-dialog').evaluate(e=>e.scrollWidth<=e.clientWidth+1));}
await page.getByRole('button',{name:'Close release timeline',exact:true}).click();
await page.getByRole('button',{name:'Movie timelines',exact:true}).click();
await page.locator('#calendar-timelines .timeline-movie-card').filter({hasText:'Upcoming Test Film'}).waitFor();
assert.equal(await page.locator('#calendar-standard').isVisible(),false);
await page.locator('[data-calendar-release="theater"]').click();
assert.equal(await page.locator('#calendar-timelines .timeline-movie-card').filter({hasText:'Upcoming Test Film'}).count(),0);
await page.locator('[data-calendar-release="all"]').click();
await page.getByRole('button',{name:'Release calendar',exact:true}).click();
assert.equal(await page.locator('#calendar-standard').isVisible(),true);
console.log('PASS: movie timelines view, direct Upcoming modal, rental and responsive design.');

const backPage=await context.newPage();
await backPage.goto(base+'/#browse');
await backPage.locator('#home-search-input').fill('Review');await backPage.locator('#home-search-input').fill('Review Series');
await backPage.locator('#grid .search-result').filter({hasText:'Review Series'}).click();
await backPage.locator('#det-inner h1').waitFor();
await backPage.locator('.cast-card').filter({hasText:'Test Actor'}).click();
await backPage.locator('#actor-search').fill('Other Film 10');
await backPage.locator('.actor-credit').filter({hasText:'Other Film 10'}).click();
await backPage.locator('#det-inner h1').waitFor();
await backPage.locator('#det-inner [data-action="back"]').click();
assert.equal(await backPage.locator('#actor-search').inputValue(),'Other Film 10');
await backPage.goBack();
await backPage.locator('#det-inner h1').waitFor();
assert.match(await backPage.locator('#det-inner h1').innerText(),/Review Series/);
await backPage.goBack();
await backPage.locator('#grid .search-result').first().waitFor();
assert.equal(await backPage.locator('#home-search-input').inputValue(),'Review Series');

await backPage.getByRole('button',{name:'UPCOMING',exact:true}).click();
await backPage.locator('#calendar-month').selectOption(day(7).slice(0,7));
await backPage.locator('#calendar-type').selectOption('new-series');
await backPage.locator('#calendar-list .calendar-entry').filter({hasText:'First Season Series'}).filter({hasText:'Season'}).getByRole('button',{name:'First Season Series',exact:true}).first().click();
await backPage.locator('#det-inner h1').waitFor();
await backPage.reload();
await backPage.locator('#det-inner [data-action="back"]').click();
await backPage.locator('#v-calendar').waitFor();
assert.equal(await backPage.locator('#calendar-type').inputValue(),'new-series');
assert.equal(await backPage.locator('#calendar-month').inputValue(),day(7).slice(0,7));
await backPage.locator('#calendar-type').selectOption('all');
await backPage.locator('#calendar-service').selectOption('all');
await backPage.getByRole('button',{name:'Release timeline for Upcoming Test Film',exact:true}).first().click();
await backPage.getByRole('button',{name:/View movie details/}).click();
await backPage.locator('#det-inner h1').waitFor();
await backPage.locator('#det-inner [data-action="back"]').click();
await backPage.locator('#movie-journey-dialog').waitFor();
await backPage.goBack();
await backPage.locator('#movie-journey-dialog').waitFor({state:'hidden'});
assert.equal(await backPage.locator('#v-calendar').isVisible(),true);
await backPage.locator('#v-calendar').getByRole('button',{name:'Settings'}).click();
const appSettings=backPage.locator('[data-settings-section="app"]');
 if(!await appSettings.evaluate(el=>el.open))await appSettings.locator('summary').click();
 await backPage.getByRole('button',{name:'About StreamRadar'}).click();
await backPage.locator('#v-about [data-action="back"]').click();
await backPage.locator('#personal-settings').waitFor();
await backPage.goBack();
await backPage.locator('#personal-settings').waitFor({state:'hidden'});
assert.equal(await backPage.locator('#v-calendar').isVisible(),true);
await backPage.locator('#v-calendar').getByRole('button',{name:'Back',exact:true}).click();
await backPage.locator('#v-browse').waitFor();
assert.equal(await backPage.locator('#home-search-input').inputValue(),'Review Series');
await backPage.close();
console.log('PASS: app and browser Back restore searches, filters, dialogs, and the previous page after refresh.');

const chatPage=await context.newPage();
await chatPage.route('https://gdfuisnznbzwhskhxlcp.supabase.co/rest/v1/**',r=>r.fulfill({json:r.request().url().includes('account_preferences')?null:[]}));
await chatPage.addInitScript(()=>{
 const user={id:'00000000-0000-4000-8000-000000000001',email:'test@example.invalid'};
 localStorage.setItem('sr_auth_v1',JSON.stringify({access_token:'browser-test-token',refresh_token:'fixture-refresh',expires_at:Math.floor(Date.now()/1000)+3600,user}));
});
const chatCalls=[];
await chatPage.route('**/api/ai-picks',r=>{
 if(r.request().method()!=='POST')return r.fulfill({json:{enabled:true}});
 assert.equal(r.request().headers().authorization,'Bearer browser-test-token');
 chatCalls.push(r.request().postDataJSON());
 if([2,4,5].includes(chatCalls.length))return r.fulfill({status:429,headers:{'Retry-After':'1'},json:{error:'Limit reached'}});
 const pick={id:2,type:'movie',title:'Upcoming Test Film',original_language:'en',date:'2026-01-02',poster:'/fixture-chat.jpg',vote_average:7.4,year:'2026',reason:'A tense investigation.',availability:'Stream on Netflix'};
 const picks=[pick,...Array.from({length:11},(_,i)=>({...pick,id:500+i,title:'Chat Test Film '+(i+2)}))];
 return r.fulfill({json:{reply:'Here are a few matches.',picks}});
});
await chatPage.setViewportSize({width:320,height:760});
await chatPage.goto(base+'/#foryou');
const chatInput=chatPage.getByRole('textbox',{name:'What are you in the mood for?'});
await chatInput.fill('A gritty cop movie newer than 1990');
await chatInput.press('Enter');
const chatLog=chatPage.getByRole('log',{name:'Movie chat conversation'});
const chatResults=chatPage.getByRole('region',{name:'Chat picks'});
const allChatCards=chatResults.locator('.rec-card'),chatCard=allChatCards.first();
await chatCard.locator('.card-title').getByText('Upcoming Test Film',{exact:true}).waitFor();
assert.match(await chatCard.innerText(),/Stream on Netflix/);
assert.match(await chatCard.locator('img').getAttribute('src'),/fixture-chat.jpg$/);
assert(await chatCard.getByRole('button',{name:'Add to watchlist',exact:true}).isVisible());
assert(await chatCard.getByRole('button',{name:'Seen It',exact:true}).isVisible());
assert.equal(await chatLog.locator('.rec-card').count(),0);
assert.equal(await allChatCards.count(),8);
await chatResults.getByRole('button',{name:'Show more',exact:true}).click();
assert.equal(await allChatCards.count(),12);
assert.equal(chatCalls.length,1);
await chatInput.fill('Something more recent');
await chatPage.getByRole('button',{name:'Send',exact:true}).click();
await chatPage.getByText('Message queued. Retrying in 1 second.',{exact:true}).waitFor();
await chatLog.getByText('Here are a few matches.',{exact:true}).nth(1).waitFor();
assert.deepEqual(chatCalls[1],{mode:'chat',turns:[{request:'A gritty cop movie newer than 1990',suggested:['Upcoming Test Film',...Array.from({length:11},(_,i)=>'Chat Test Film '+(i+2))]},{request:'Something more recent',suggested:[]}]});
assert.deepEqual(chatCalls[2],chatCalls[1]);
assert.equal(await allChatCards.count(),8);
assert.equal(await chatPage.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
await chatCard.locator('button[data-action="detail"]').click();
await chatPage.waitForURL('**/#detail/movie:2');
await chatPage.goBack();
await chatCard.locator('.card-title').getByText('Upcoming Test Film',{exact:true}).waitFor();
await chatInput.fill('One more');
await chatInput.press('Enter');
await chatPage.getByText('The shared AI limit is still active. Your message is ready to send again.',{exact:true}).waitFor();
assert.equal(await chatInput.inputValue(),'One more');
assert.equal(chatCalls.length,5);
assert.deepEqual(chatCalls[3],chatCalls[4]);
await chatPage.getByRole('button',{name:'New chat',exact:true}).click();
assert.equal(await chatLog.isVisible(),false);
assert.equal(await chatResults.isVisible(),false);
await chatInput.fill('A conspiracy thriller');await chatInput.press('Enter');
await chatCard.locator('button[data-action="detail"]').click();
await chatPage.getByRole('button',{name:'Find similar titles',exact:true}).click();
await chatPage.locator('.similar-context').getByText('Upcoming Test Film',{exact:true}).waitFor();
assert.equal(await chatPage.getByRole('heading',{name:'Ask what to watch'}).isVisible(),false);
await chatPage.goBack();await chatPage.waitForURL('**/#detail/movie:2');
await chatPage.goBack();await chatPage.waitForURL('**/#foryou');
await chatCard.locator('.card-title').getByText('Upcoming Test Film',{exact:true}).waitFor();
assert.equal(await chatPage.locator('.similar-context').count(),0);
await chatPage.close();
console.log('PASS: signed-in movie chat, full title cards, cooldown retry, follow-up context, mobile layout and Back navigation.');


assert.deepEqual(errors,[]);
await page.screenshot({path:process.env.BROWSER_SCREENSHOT||join(tmpdir(), "streamradar-mobile-check.png"),fullPage:true});
await context.close();await browser.close();server?.kill();console.log('PASS: mobile navigation, episode persistence, watchlist filters, backup import, upcoming streaming events, calendar download, detail date and no page errors.');
