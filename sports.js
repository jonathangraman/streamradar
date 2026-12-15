import {MLB_LOOKUP,MLB_TEAMS,readMlbMarket,saveMlbMarket,clearMlbMarket,applyMlbMarket} from './mlb-market.js';
import {readPersonal,favoriteGame,groupFavoriteGames} from './personalization.js';
import {escapeHTML as esc,isNflScheduleVisible,nflViewingWeek} from './core.js';
const nflSourceNames={nfl:'NFL',coverage:'NFL Coverage Maps',insider:'Programming Insider',awful:'Awful Announcing'};
export const leagues=['NFL','NBA','NHL','MLB'];
export const providers={netflix:'Netflix',prime:'Prime Video',peacock:'Peacock',paramount:'Paramount+',apple:'Apple TV',max:'HBO Max',disney:'Disney/Hulu',espn:'ESPN',youtube:'YouTube',fox:'FOX One',nflplus:'NFL+',sundayticket:'NFL Sunday Ticket',leaguepass:'NBA League Pass',nbatv:'NBA TV',nhln:'NHL Network',mlbtv:'MLB.TV',mlbnetwork:'MLB Network',regional:'Regional TV',other:'Other broadcasts'};
export function selectSports(events,{league='all',provider='all',now=Date.now()}={}){
 const week=nflViewingWeek(now);
 return events.filter(e=>e&&typeof e.title==='string'&&leagues.includes(e.league)&&(Object.hasOwn(providers,e.provider)||e.provider==='unknown')&&e.region==='US'&&typeof e.source==='string'&&e.source.startsWith('https://')&&Number.isFinite(Date.parse(e.start))&&(e.league==='NFL'?isNflScheduleVisible(e,now,week):Date.parse(e.start)>=now)&&(league==='all'||e.league===league)&&(provider==='all'||e.provider===provider)).sort((a,b)=>Date.parse(a.start)-Date.parse(b.start));
}
const nflTeams={cardinals:'ari',falcons:'atl',ravens:'bal',bills:'buf',panthers:'car',bears:'chi',bengals:'cin',browns:'cle',cowboys:'dal',broncos:'den',lions:'det',packers:'gb',texans:'hou',colts:'ind',jaguars:'jax',chiefs:'kc',raiders:'lv',chargers:'lac',rams:'lar',dolphins:'mia',vikings:'min',patriots:'ne',saints:'no',giants:'nyg',jets:'nyj',eagles:'phi',steelers:'pit','49ers':'sf',seahawks:'sea',buccaneers:'tb',titans:'ten',commanders:'wsh'};
const nbaTeams={hawks:'atl',celtics:'bos',nets:'bkn',hornets:'cha',bulls:'chi',cavaliers:'cle',mavericks:'dal',nuggets:'den',pistons:'det',warriors:'gs',rockets:'hou',pacers:'ind',clippers:'lac',lakers:'lal',grizzlies:'mem',heat:'mia',bucks:'mil',timberwolves:'min',pelicans:'no',knicks:'ny',thunder:'okc',magic:'orl','76ers':'phi',suns:'phx',blazers:'por',kings:'sac',spurs:'sa',raptors:'tor',jazz:'utah',wizards:'wsh'};
const teamMarkup=(name,league,logo,teamCode)=>{const code=/^[a-z0-9]{2,4}$/.test(teamCode||'')?teamCode:(league==='NFL'?nflTeams:league==='NBA'?nbaTeams:{})[name.trim().split(/\s+/).pop().toLowerCase()];const url=code?'/api/team-logo?league='+league.toLowerCase()+'&team='+code:'';return '<span class="sports-team">'+(url?'<img loading="lazy" alt="" width="72" height="72" src="'+esc(url)+'">':'<span class="sports-team-fallback" aria-hidden="true">'+esc(name.slice(0,2).toUpperCase())+'</span>')+'<span>'+esc(name)+'</span></span>';};
const matchup=e=>{const teams=e.title.split(/\s+vs\.?\s+/i);return teams.length===2?'<div class="sports-matchup">'+teamMarkup(teams[1],e.league,e.awayLogo,e.awayTeamCode)+'<span class="sports-versus">@</span>'+teamMarkup(teams[0],e.league,e.homeLogo,e.homeTeamCode)+'</div>':'<strong>'+esc(e.title)+'</strong>';};
const providerLabel=e=>{const p=providers[e.provider]||(e.league==='NBA'?'Broadcast TBD':'Streaming TBD');const n=e.network||'';if(e.league==='NFL'){if(n&&!/^(nfl )?sunday ticket$/i.test(n.trim()))return n.toUpperCase();if(e.provider==='sundayticket'||n)return 'Broadcast TBD';}if(e.provider==='regional'||e.provider==='other')return n||p;return n&&n.toLowerCase()!==p.toLowerCase()&&!(/prime video/i.test(n)&&e.provider==='prime')?n.toUpperCase()+' / '+p:p;};
// Provider artwork from the existing TMDB US watch-provider catalog. Unsupported services retain text.
const serviceLogos={netflix:'rK1KljqmbvO9HQa1PBFLILWah72',prime:'gMZdpavHmxFNnLpMHwVxfqeux2g',apple:'v9SnyvYt0U3KGgBH3Sbh3z4yODe',disney:'5eZ872CghnHFLB1j8grszbrx0dx',paramount:'4N4BMd0Mm0kHAmF7RZgL5lW3cwc',peacock:'a1UIdq5BrkcAxnxcUhFsNbXnxeu',max:'skypuy7SXuugIQeYg0IglmzoKaS',fox:'4ZP1ns91pBkc90BOGmLBFKWeta1',youtube:'5Maob4o5w8oZnNeYpCDyVFD3M7X'};
const logoMarkup=e=>{const slug=e.provider==='disney'&&/hulu/i.test(e.network||'')?'44uAnmSqvA4yBOdbPWN8YgQHjWm':e.provider==='youtube'&&/youtube tv/i.test(e.network||'')?'48bVXEIyCLSL9pZUQ7gB9ToyWto':serviceLogos[e.provider];return slug?'<img class="sports-service-logo" src="https://image.tmdb.org/t/p/w92/'+slug+'.png" alt="" loading="lazy" width="40" height="40">':'';};
const isNational=e=>['NHL','MLB'].includes(e.league)?e.national===true&&!e.outOfMarket:e.league==='NBA'&&typeof e.national==='boolean'?e.national&&e.provider!=='leaguepass'&&!e.delayed:e.league==='NFL'?(e.national===true||['prime','peacock','espn','netflix'].includes(e.provider))&&!/regional/i.test(e.availability||''):e.league==='NBA'&&['prime','peacock','espn','nbatv'].includes(e.provider)&&!/regional/i.test(e.availability||'');
// Apply the default at game level so a national game is retained even when
// a service filter selects a different broadcast row for that game.
export function filterNationalLocal(rows,allEvents,showAll=false){
 if(showAll)return rows;
 const eligible=new Set(allEvents.filter(e=>['NBA','NHL'].includes(e.league)&&(isNational(e)||e.nbaLocal===true||e.nhlLocal===true||e.nbaMarketUnconfirmed===true)).map(e=>e.league+':'+e.id));
 return rows.filter(e=>!['NBA','NHL'].includes(e.league)||eligible.has(e.league+':'+e.id));
}
const pills=rows=>{const labels=new Map();for(const e of rows){const label=providerLabel(e)+(e.delayed?' · Delayed':e.expected&&e.league!=='NFL'?' · Expected':'');if(!labels.has(label))labels.set(label,e);}return [...labels].map(([label,e])=>'<span class="sports-provider-pill">'+logoMarkup(e)+'<span>'+esc(label)+'</span></span>').join('');};

// Apply only dated, explicit Sunday regional coverage. Never infer blackout from missing data.
export function applyNflCoverage(events,coverage,now=Date.now()){
 if(Array.isArray(coverage?.weeks))return coverage.weeks.reduce((rows,week)=>applyNflCoverage(rows,week,now),events);
 if(coverage?.status!=='available'||coverage.preview||!Array.isArray(coverage.assignments)||!(Date.parse(coverage.expiresAt)>now))return events;
 const groups=new Map();
 for(const e of events){if(e.league!=='NFL')continue;if(!groups.has(e.id))groups.set(e.id,[]);groups.get(e.id).push(e);}
 const replacements=new Map();
 const network=e=>/^CBS$/i.test(e.network||'')?'cbs':/^FOX$/i.test(e.network||'')?'fox':e.provider==='paramount'?'cbs':e.provider==='fox'?'fox':null;
 const slateConfirmed=coverage.assignments.every(a=>events.some(e=>e.league==='NFL'&&e.espnEventId===a.espnId&&typeof e.start==='string'&&e.start.slice(0,10)===coverage.date&&network(e)===a.network));
 for(const [id,rows] of groups){
  const e=rows[0],stamp=Date.parse(e.start);
  if(!Number.isFinite(stamp)||e.start.slice(0,10)!==coverage.date||rows.some(isNational))continue;
  const hour=Number(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',hourCycle:'h23'}).format(new Date(stamp)));
  if(hour<13||hour>=17)continue;
  const assignment=coverage.assignments.find(a=>['cbs','fox'].includes(a.network)&&(a.espnId&&rows.some(r=>r.espnEventId===a.espnId)));
  if(assignment&&(!rows.some(network)||rows.some(r=>network(r)===assignment.network))){
   const provider=assignment.network==='cbs'?'paramount':'fox';
   const station=[assignment.station,assignment.channel].filter(Boolean).join(' ');
   const regional={...e,provider,network:assignment.network.toUpperCase(),watchUrl:'',availability:'Local market'+(station?' · '+station:'')+(coverage.preview?' · Preview data':'')+' · Check subscription',expected:false,nflLocal:true,networkSources:coverage.preview?e.networkSources:['coverage'],networkCrossVerified:coverage.preview?e.networkCrossVerified:false};
   replacements.set(id,[regional,...rows.filter(x=>!network(x)&&!['unknown','sundayticket'].includes(x.provider)).map(x=>({...x,nflLocal:true}))]);
   continue;
  }
  if(assignment)continue;
  const networks=[...new Set(rows.map(network).filter(Boolean))];
  // Only classify out-of-market when the schedule has an exact ESPN game ID.
  if(!slateConfirmed||networks.length!==1||coverage.complete?.[networks[0]]!==true||!rows.some(r=>r.espnEventId))continue;
  const provider=networks[0]==='cbs'?'paramount':'fox';
  const original=rows.find(x=>x.provider===provider);
  if(!original||rows.some(x=>!network(x)&&!['unknown','sundayticket','nflplus'].includes(x.provider)))continue;
  replacements.set(id,[{...original,provider:'sundayticket',network:networks[0].toUpperCase(),watchUrl:'',availability:'Out of market',expected:true,nflLocal:false},...rows.filter(x=>!network(x)&&!['unknown','sundayticket'].includes(x.provider))]);
 }
 return events.flatMap(e=>{if(e.league!=='NFL'||!replacements.has(e.id))return [e];const out=replacements.get(e.id);replacements.set(e.id,[]);return out;});
}

// Only verified NHL ZIP territories are used to remove out-of-market options.
export function markUnconfirmedNflCoverage(events){
 return events.map(e=>e.league==='NFL'&&['paramount','fox'].includes(e.provider)&&!e.nflLocal?{...e,expected:true,availability:'Regional broadcast · ZIP availability unconfirmed'}:e);
}
export function applyNhlMarket(events,teams){
 if(!Array.isArray(teams)||!teams.length)return events;
 const ids=new Set(teams.map(t=>t.abbr));
 const groups=new Map();
 for(const e of events)if(e.league==='NHL'){if(!groups.has(e.id))groups.set(e.id,[]);groups.get(e.id).push(e);}
 const replacements=new Map();
 for(const [id,rows] of groups){
  const game=rows[0],local=ids.has(game.homeMarketTeam)||ids.has(game.awayMarketTeam);
  if(!local)continue;
  const localRows=rows.filter(r=>!r.outOfMarket&&(!r.broadcastTeam||ids.has(r.broadcastTeam)));
  replacements.set(id,(localRows.length?localRows:[{...game,provider:'unknown',network:'',outOfMarket:false,national:false,expected:false,watchUrl:'',availability:'Local broadcast not confirmed'}]).map(r=>({...r,nhlLocal:true})));
 }
 return events.flatMap(e=>{if(e.league!=='NHL'||!replacements.has(e.id))return [e];const rows=replacements.get(e.id);replacements.set(e.id,[]);return rows;});
}

// NBA territory matching is shared by cards, details and the personal agenda.
// ESPN supplies team names, the official feed supplies NBA numeric IDs.
const nbaName=value=>String(value||'').toLowerCase().replace(/[^a-z0-9]/g,'');
function nbaMarketMatcher(teams){
 const ids=new Set(teams.map(t=>String(t.teamId)).filter(x=>/^\d+$/.test(x))),names=new Set(teams.flatMap(t=>[nbaName(t.name),nbaName(t.city+' '+t.name)]).filter(Boolean));
 const matches=(id,name)=>ids.has(String(id))||names.has(nbaName(name))||names.has(nbaName(String(name||'').trim().split(/\s+/).pop()));
 return {matches,local:e=>e.league==='NBA'&&(matches(e.homeTeamId,e.title.split(/\s+vs\.?\s+/i)[0])||matches(e.awayTeamId,e.title.split(/\s+vs\.?\s+/i)[1]))};
}
export function applyNbaMarket(events,teams){
 if(!Array.isArray(teams))return events.map(e=>e.league==='NBA'?{...e,nbaMarketUnconfirmed:true}:e);
 if(!teams.length)return events;
 const {matches,local}=nbaMarketMatcher(teams);
 const byGame=new Map(),out=[];
 for(const e of events){if(!local(e)){out.push(e);continue;}if(!byGame.has(e.id))byGame.set(e.id,[]);byGame.get(e.id).push(e);}
 for(const rows of byGame.values()){
  const eligible=rows.filter(e=>e.provider!=='leaguepass'&&!(e.provider==='regional'&&(e.teamId||e.broadcastTeam)&&!matches(e.teamId,e.broadcastTeam)));
  out.push(...(eligible.length?eligible:[{...rows[0],provider:'unknown',network:'',expected:false,watchUrl:'',national:false,availability:'Local broadcast not confirmed'}]).map(e=>({...e,nbaLocal:true})));
 }
 return out;
}

// One ZIP lookup per market and freshness window across Sports and Upcoming.
const zipRequests=new Map(),zipCache=new Map();
async function marketRequest(path,zip){
 const key=path+'?zip='+encodeURIComponent(zip),hit=zipCache.get(key);
 if(hit&&Date.now()-hit.time<300000&&(!hit.data.expiresAt||Date.parse(hit.data.expiresAt)>Date.now()))return hit.data;
 if(!zipRequests.has(key)){
 const task=fetch(key,{signal:AbortSignal.timeout(path==='/api/nfl-coverage'?16000:8000)}).then(r=>{if(!r.ok)throw Error('Market unavailable');return r.json();}).then(data=>{if(data&&typeof data==='object'){zipCache.set(key,{data,time:Date.now()});while(zipCache.size>24)zipCache.delete(zipCache.keys().next().value);}return data;}).finally(()=>zipRequests.delete(key));
 zipRequests.set(key,task);
 }
 return zipRequests.get(key);
}
const marketLookups=zip=>Promise.allSettled(['/api/nba-blackouts','/api/nfl-coverage','/api/nhl-blackouts'].map(path=>marketRequest(path,zip)));

let cached, pending;
async function schedule(){
 if(cached&&Date.now()-cached.time<300000)return cached.events;
 if(!pending)pending=fetch('/api/sports',{signal:AbortSignal.timeout(20000)}).then(r=>{if(!r.ok)throw Error('Schedule unavailable');return r.json();}).then(data=>{if(!Array.isArray(data.events))throw Error('Invalid schedule');cached={time:Date.now(),events:data.events,partial:data.partial===true,leagueStatus:data.leagueStatus||{},fetchedAt:data.fetchedAt||null};return data.events;}).finally(()=>pending=null);
 return pending;
}
function scheduleNotice(league){
 const status=cached?.leagueStatus||{};
 if((league==='NBA'||league==='all')&&status.NBA?.broadcastsMissing>0)return '<p class="data-note">Some NBA broadcast channels are unconfirmed.</p>';
 if(status[league]?.status==='partial'||status[league]?.status==='unavailable'||league==='all'&&cached?.partial)return '<p class="data-note">Some games may be missing.</p>';
 return '';
}
// Shared schedule and ZIP resolution for the personal calendar.
export async function personalSports(prefs=readPersonal()){
 const zip=readSportsZip();
 const [rows,lookups]=await Promise.all([schedule(),zip?marketLookups(zip):Promise.resolve([])]);
 if(!zip)return groupFavoriteGames(markUnconfirmedNflCoverage(rows),prefs);
 const [nba,nfl,nhl]=lookups;
 const data=x=>x.status==='fulfilled'?x.value:null;
 let adjusted=applyNhlMarket(applyNflCoverage(rows,data(nfl)),data(nhl)?.teams);
 adjusted=applyNbaMarket(adjusted,data(nba)?.teams);
 return groupFavoriteGames(markUnconfirmedNflCoverage(applyMlbMarket(adjusted,readMlbMarket(zip))),prefs);
}
const sportsZipKey='sr_sports_zip';
function readSportsZip(){try{const own=localStorage.getItem(sportsZipKey);const zip=own===null?JSON.parse(localStorage.getItem('sr_theater_zip')||'""'):JSON.parse(own);return typeof zip==='string'&&/^\d{5}$/.test(zip)?zip:'';}catch{return '';}}
export async function renderSports(target,provider='all',gameId=null,state=null,openDialog=(dialog,open)=>open()){
 const prefs=readPersonal();
 const token=String(Number(target.dataset.sportsRun||0)+1);target.dataset.sportsRun=token;
 target.innerHTML='<div class="sports-panel"><div class="sports-quick"><div class="sports-league-pills" role="group" aria-label="League"></div><div class="sports-quick-actions"><button type="button" class="quick-pill" data-sports-filter-toggle aria-expanded="false">⚙ Filters</button><button type="button" class="quick-pill" data-sports-zip-toggle aria-expanded="false">📍 ZIP</button></div></div><div class="filter-row sports-advanced"><label><span class="filter-label"><svg class="filter-icon purple" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 4v16m8-16v16M3 9h5m8 0h5M3 15h5m8 0h5"/></svg>League</span><select data-sport-league><option value="all">All leagues</option>'+leagues.map(l=>'<option>'+esc(l)+'</option>').join('')+'</select></label><label><span class="filter-label"><svg class="filter-icon green" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m8 2 4 3 4-3"/></svg>Service</span><select data-sport-provider><option value="all">All services</option>'+(prefs.services.length?'<option value="mine">My services</option>':'')+Object.entries(providers).map(([id,name])=>'<option value="'+id+'">'+esc(name)+'</option>').join('')+'</select></label><form class="sports-zip-form"><label>ZIP code<span class="sports-zip-controls"><input name="zip" inputmode="numeric" autocomplete="postal-code" maxlength="5" pattern="[0-9]{5}" placeholder="Optional" aria-label="US ZIP code"><button type="submit">Save</button><button type="button" data-clear-zip aria-label="Clear ZIP code">×</button></span></label><label style="display:flex;flex-direction:row;align-items:center;gap:6px;justify-content:flex-start"><input style="width:auto;margin:0;accent-color:#29965b" type="checkbox" data-local-only disabled> Local only</label><small data-zip-status aria-live="polite"></small></form><details class="mlb-market-settings" hidden><summary>MLB viewing settings</summary><div data-mlb-market></div></details><button type="button" class="text-button" data-action="settings">Settings</button><button type="button" class="svc" data-show-all-games aria-pressed="false" hidden>Show all games</button><button type="button" class="svc" data-favorites aria-pressed="false">★ Favorites</button></div><div data-sport-results role="status">Loading sports…</div></div>';
 const league=target.querySelector('[data-sport-league]'),svc=target.querySelector('[data-sport-provider]'),out=target.querySelector('[data-sport-results]');svc.value=Object.hasOwn(providers,provider)?provider:'all';if(gameId)svc.value='all';const favorites=target.querySelector('[data-favorites]');let favoritesOnly=state?.favoritesOnly===true;
 league.value=state?.league||(Object.hasOwn(providers,provider)?'all':'NFL');
 const quick=target.querySelector('.sports-quick'),advanced=target.querySelector('.sports-advanced'),leaguePills=target.querySelector('.sports-league-pills'),filterToggle=target.querySelector('[data-sports-filter-toggle]'),zipToggle=target.querySelector('[data-sports-zip-toggle]');
 const leagueSymbols={all:'🏆',NFL:'🏈',NBA:'🏀',NHL:'🏒',MLB:'⚾'};
 leaguePills.innerHTML=['all',...leagues].map(l=>'<button type="button" class="quick-pill" data-quick-league="'+esc(l)+'" aria-pressed="false">'+leagueSymbols[l]+' '+(l==='all'?'All':esc(l))+'</button>').join('');
 const syncLeaguePills=()=>leaguePills.querySelectorAll('[data-quick-league]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.quickLeague===league.value)));
 syncLeaguePills();league.addEventListener('change',syncLeaguePills);
 leaguePills.addEventListener('click',e=>{const b=e.target.closest('[data-quick-league]');if(b){league.value=b.dataset.quickLeague;league.dispatchEvent(new Event('change'));}});
 league.closest('label').hidden=true;
 const svcLabel=svc.closest('label');svcLabel.hidden=true;
 const allGames=target.querySelector('[data-show-all-games]');let showAll=state?.showAll===true;const syncAllGames=()=>{allGames.hidden=!['NBA','NHL','all'].includes(league.value);allGames.setAttribute('aria-pressed',String(showAll));allGames.classList.toggle('on',showAll);allGames.textContent=showAll?'National + local':'Show all games';};syncAllGames();league.addEventListener('change',syncAllGames);
 if(state){svc.value=state.service;if(!svc.value)svc.value='all';}
 favorites.setAttribute('aria-pressed',String(favoritesOnly));favorites.classList.toggle('on',favoritesOnly);
 const zipForm=target.querySelector('.sports-zip-form'),zipInput=zipForm.elements.zip,zipStatus=zipForm.querySelector('[data-zip-status]');
 zipInput.value=readSportsZip();
 const zipLabel=zipForm.querySelector('label');zipLabel.hidden=true;
 const updateZipLabel=()=>{zipToggle.textContent='📍 '+(readSportsZip()||'Set ZIP');};updateZipLabel();
 filterToggle.onclick=()=>{const open=filterToggle.getAttribute('aria-expanded')!=='true';filterToggle.setAttribute('aria-expanded',String(open));svcLabel.hidden=!open;advanced.classList.toggle('sports-filters-open',open);};
 zipToggle.onclick=()=>{const open=zipToggle.getAttribute('aria-expanded')!=='true';zipToggle.setAttribute('aria-expanded',String(open));zipLabel.hidden=!open;if(open)zipInput.focus();};
 quick.querySelector('.sports-quick-actions').prepend(favorites,allGames);
 
 const localOnly=target.querySelector('[data-local-only]');let market=null,marketIds=new Set(),nbaMarket=null,nflCoverage=null,nhlMarket=null,mlbMarket=readMlbMarket(zipInput.value),lookupRun=0,refresh=()=>{};
 const isLocal=e=>e.nflLocal===true||e.nhlLocal===true||e.nbaLocal===true||e.mlbLocal===true;
 const mlbBox=target.querySelector('[data-mlb-market]');const mlbSettings=mlbBox.closest('details');const toggleMlbSettings=()=>{mlbSettings.hidden=league.value!=='MLB';if(mlbSettings.hidden)mlbSettings.open=false;};toggleMlbSettings();league.addEventListener('change',toggleMlbSettings);
 const renderMlb=()=>{
  const zip=zipInput.value;
  if(!/^\d{5}$/.test(zip)||zip==='00000'){mlbBox.innerHTML='<p class="data-note">Save your viewing ZIP first.</p>';return;}
  const options=Object.entries(MLB_TEAMS).sort((a,b)=>a[1].localeCompare(b[1]));
  mlbBox.innerHTML='<p class="data-note">Check your ZIP on <a href="'+MLB_LOOKUP+'" target="_blank" rel="noopener noreferrer">MLB’s official lookup</a>, then select the exact teams listed. This is not an automatic ZIP lookup.</p><div class="mlb-team-options">'+options.map(([id,name])=>'<label><input type="checkbox" value="'+id+'" '+(mlbMarket?.teams.includes(id)?'checked':'')+'> '+esc(name)+'</label>').join('')+'</div><label class="mlb-confirm"><input type="checkbox" data-mlb-confirm> I checked the official lookup for this ZIP (including if no teams were listed).</label><div class="mlb-market-actions"><button type="button" class="text-button" data-mlb-save>Save territory</button><button type="button" class="text-button" data-mlb-clear>Clear</button></div><p class="data-note" data-mlb-status>'+ (mlbMarket?'User-verified · review within 30 days':'Not verified')+'</p>';
  mlbBox.querySelector('[data-mlb-save]').onclick=()=>{
   const status=mlbBox.querySelector('[data-mlb-status]');
   if(!mlbBox.querySelector('[data-mlb-confirm]').checked){status.textContent='Confirm the official lookup before saving.';return;}
   if(readSportsZip()!==zip){status.textContent='Save the ZIP first.';return;}
   try{mlbMarket=saveMlbMarket(zip,[...mlbBox.querySelectorAll('.mlb-team-options input:checked')].map(x=>x.value));localOnly.disabled=false;renderMlb();refresh();}catch{status.textContent='Could not save territory.';}
  };
  mlbBox.querySelector('[data-mlb-clear]').onclick=()=>{try{clearMlbMarket();mlbMarket=null;localOnly.disabled=market===null&&!nflCoverage&&!nhlMarket;localOnly.checked=false;renderMlb();refresh();}catch{}};
 };
 const showZip=async()=>{const run=++lookupRun,zip=zipInput.value;market=null;marketIds=new Set();nbaMarket=null;nflCoverage=null;nhlMarket=null;mlbMarket=readMlbMarket(zip);renderMlb();localOnly.checked=false;localOnly.disabled=true;refresh();zipStatus.textContent=zip?'Checking local markets…':'';if(!zip)return;
  const [nba,nfl,nhl]=await marketLookups(zip);
  if(run!==lookupRun||zip!==zipInput.value)return;
  const labels=[];
  if(nba.status==='fulfilled'&&Array.isArray(nba.value.teams)){nbaMarket=nba.value.teams;marketIds=new Set(nba.value.teams.map(t=>Number(t.teamId)));market=nba.value.teams.map(t=>String(t.name).toLowerCase());labels.push(market.length?nba.value.teams.map(t=>t.city+' '+String(t.name).replace(/^./,c=>c.toUpperCase())).join(', '):'No NBA local teams');}
  else labels.push('NBA market unavailable');
  if(nfl.status==='fulfilled'&&nfl.value.status==='available'&&!nfl.value.preview){nflCoverage=nfl.value;labels.push('NFL: '+nflCoverage.market+(nflCoverage.preview?' (preview)':''));}
  else labels.push(nfl.status==='fulfilled'&&nfl.value.status==='expired'?'NFL coverage expired':'NFL ZIP unconfirmed');
  if(nhl.status==='fulfilled'&&nhl.value.status==='available'&&Array.isArray(nhl.value.teams)&&nhl.value.teams.length){nhlMarket=nhl.value.teams;labels.push('NHL: '+nhlMarket.map(t=>t.name).join(', '));}else labels.push('NHL market unavailable');
  localOnly.disabled=market===null&&!nflCoverage&&!nhlMarket&&!mlbMarket;if(run===1&&state?.localOnly&&!localOnly.disabled)localOnly.checked=true;zipStatus.textContent=nbaMarket===null?'NBA market unavailable · showing all NBA games':localOnly.disabled?'Local coverage unavailable':'';refresh();
 };
 showZip();
 const saveZip=zip=>{try{localStorage.setItem(sportsZipKey,JSON.stringify(zip));localStorage.setItem('sr_theater_zip',JSON.stringify(zip));zipInput.value=zip;updateZipLabel();showZip();}catch{zipStatus.textContent='Could not save ZIP';}};
 zipForm.addEventListener('submit',ev=>{ev.preventDefault();const zip=zipInput.value.trim();if(zip&&!/^\d{5}$/.test(zip)){zipInput.setCustomValidity('Enter a five-digit US ZIP code');zipInput.reportValidity();return;}saveZip(zip);});
 zipInput.addEventListener('input',()=>{zipInput.setCustomValidity('');zipStatus.textContent='';});
 zipForm.querySelector('[data-clear-zip]').addEventListener('click',()=>{zipInput.setCustomValidity('');saveZip('');});
 try{const baseEvents=await schedule();if(target.dataset.sportsRun!==token)return;let events=markUnconfirmedNflCoverage(applyMlbMarket(applyNbaMarket(applyNhlMarket(applyNflCoverage(baseEvents,nflCoverage),nhlMarket),nbaMarket),mlbMarket));
 target.querySelector('.sports-panel').addEventListener('error',ev=>{const img=ev.target;if(img.tagName==='IMG'&&img.classList.contains('sports-service-logo')){img.remove();return;}if(img.tagName==='IMG'&&img.closest('.sports-team')){const fallback=document.createElement('span');fallback.className='sports-team-fallback';fallback.textContent=img.nextElementSibling?.textContent?.slice(0,2).toUpperCase()||'';img.replaceWith(fallback);}},true);
 const dialog=document.createElement('dialog');dialog.className='sports-detail-dialog';dialog.setAttribute('aria-label','Game details');target.querySelector('.sports-panel').append(dialog);
 const date=e=>new Date(e.start).toLocaleString(undefined,{weekday:'long',month:'long',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
 const networkAttribution=x=>{const names=(x.networkSources||[]).map(id=>nflSourceNames[id]).filter(Boolean);return names.length?'<small>'+esc(names.join(' / '))+(x.networkCrossVerified?' · Cross-verified':'')+'</small>':'';};
 const watchLink=x=>{try{const u=new URL(x.watchUrl);if(u.protocol==='https:')return '<a href="'+esc(u.href)+'" target="_blank" rel="noopener noreferrer">Watch</a>';}catch{}return '';};
 const crewMarkup=e=>{const crew=e.broadcastCrew;if(e.league!=='NFL'||!crew?.playByPlay||!crew?.analyst)return '';const fields=[['Play-by-play',crew.playByPlay],['Analyst',crew.analyst],['Sideline',Array.isArray(crew.reporters)?crew.reporters.join(', '):'']].filter(x=>x[1]);return '<h3>Announcers</h3><dl class="sports-crew">'+fields.map(([label,value])=>'<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>').join('')+'</dl>'+(crew.source?'<small class="data-note">'+esc(crew.source)+(crew.crossVerified?' · Cross-verified':'')+'</small>':'');};
 const details=e=>{const matches=events.filter(x=>x.id===e.id&&!(isLocal(e)&&x.provider==='leaguepass'));dialog.innerHTML='<div class="sports-detail-head"><strong>'+esc(e.league)+'</strong><button type="button" data-close-sports aria-label="Close">×</button></div><div class="sports-dialog-matchup">'+matchup(e)+'</div><p class="sports-game-time">'+esc(date(e))+'</p><h3>Where to watch</h3>'+matches.map(x=>'<div class="sports-watch-row">'+logoMarkup(x)+'<div class="sports-watch-text"><strong>'+esc(providerLabel(x))+'</strong>'+(x.availability?'<small>'+esc(x.availability)+'</small>':'')+networkAttribution(x)+'</div>'+watchLink(x)+'</div>').join('')+crewMarkup(e)+(e.localOptions?.length?'<h3>Team streaming options</h3>'+e.localOptions.filter(t=>!e.nbaLocal||nbaMarketMatcher(nbaMarket||[]).matches(null,t.team)).map(t=>'<div class="sports-detail-provider"><strong>'+esc(t.service)+'</strong><small>'+esc(t.team)+' · Local season option; game and ZIP restrictions apply</small></div>').join(''):'');dialog.querySelector('[data-close-sports]').onclick=()=>dialog.close();if(!dialog.open)dialog.showModal();};
 dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
 out.addEventListener('click',e=>{const button=e.target.closest('[data-game-details]');if(button){const game=events.find(x=>x.id===button.dataset.gameDetails);if(game)openDialog(dialog,()=>details(game));}});
 const render=()=>{events=markUnconfirmedNflCoverage(applyMlbMarket(applyNbaMarket(applyNhlMarket(applyNflCoverage(baseEvents,nflCoverage),nhlMarket),nbaMarket),mlbMarket));const rows=filterNationalLocal(selectSports(events,{league:league.value,provider:svc.value==='mine'?'all':svc.value}),events,showAll).filter(e=>svc.value!=='mine'||prefs.services.includes(e.provider)).filter(e=>!favoritesOnly||favoriteGame(e,prefs)).filter(e=>!localOnly.checked||isLocal(e)).filter(e=>!(isLocal(e)&&e.provider==='leaguepass'));const days=new Map();for(const e of rows){const day=new Date(e.start).toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'});if(!days.has(day))days.set(day,new Map());const games=days.get(day);const key=e.league+':'+e.id;if(!games.has(key))games.set(key,[]);games.get(key).push(e);}out.innerHTML=scheduleNotice(league.value)+([...days].map(([day,games])=>'<section class="sports-day"><h3>'+esc(day)+'</h3><div class="sports-grid">'+[...games.values()].map(group=>{const e=group[0];const full=events.filter(x=>x.id===e.id);const crew=full.find(x=>x.broadcastCrew?.playByPlay&&x.broadcastCrew?.analyst)?.broadcastCrew;return '<button type="button" class="sports-card sports-match-card'+(full.some(isNational)?' sports-national':isLocal(e)?' sports-local':'')+(isLocal(e)&&!full.some(isNational)?'" style="border-color:#29965b':'')+'" data-game-details="'+esc(e.id)+'"><span class="sports-card-top"><small>'+esc(e.league)+(favoriteGame(e,prefs)?' <span class="favorite-star" aria-label="Favorite team">★</span>':'')+(full.some(isNational)?' <span class="sports-national-label">National'+(full.some(x=>isNational(x)&&!x.expected)?'':' · Expected')+'</span>':'')+(isLocal(e)?' <span style="color:#55bd83">Local market</span>':'')+'</small><strong>'+esc(new Date(e.start).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}))+'</strong></span>'+matchup(e)+'<span class="sports-pills">'+pills(group)+(isLocal(e)&&!full.some(isNational)?(e.localOptions||[]).filter(t=>market?.includes(t.team.split(/\s+/).pop().toLowerCase())).map(t=>'<span class="sports-provider-pill">'+esc(t.service)+' · Check availability</span>').join(''):'')+'</span>'+(crew?'<span class="sports-card-crew"><svg class="filter-icon blue" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3"/></svg>'+esc(crew.playByPlay+' · '+crew.analyst)+'</span>':'')+'</button>';}).join('')+'</div></section>').join('')||'<p>No upcoming games found.</p>');};
 refresh=render;allGames.addEventListener('click',()=>{showAll=!showAll;if(showAll){svc.value='all';favoritesOnly=false;favorites.setAttribute('aria-pressed','false');favorites.classList.remove('on');localOnly.checked=false;}syncAllGames();render();});favorites.addEventListener('click',()=>{favoritesOnly=!favoritesOnly;favorites.setAttribute('aria-pressed',String(favoritesOnly));favorites.classList.toggle('on',favoritesOnly);render();});localOnly.addEventListener('change',render);league.addEventListener('change',render);svc.addEventListener('change',render);const game=gameId&&events.find(e=>e.id===gameId);if(game&&!state){league.value=game.league;syncLeaguePills();toggleMlbSettings();syncAllGames();}render();if(game)details(game);
 }catch{out.innerHTML='<div class="empty"><p>Sports schedule unavailable.</p><button type="button" class="text-button" data-retry-sports>Try again</button></div>';out.querySelector('[data-retry-sports]').onclick=()=>renderSports(target,provider,gameId,state,openDialog);}
}

