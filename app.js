import {applyDynamicEpisodeDates,setDynamicVerifiedOffers,mergeTrendingFeeds,trendingIndicators} from './core.js';
import {reconcileCalendarPremieres} from './core.js';
import {renderSports,personalSports} from './sports.js';
import {readPersonal,savePersonal,setActivePersonal,normalizePersonal,serviceChoices,teamChoices,personalEntries,localDay} from './personalization.js';
import {homeSections,normalizeDashboard,loadDashboardSection} from './home-dashboard.js';
import {PreferenceSync,normalizePreferences,writeGuestPreferences} from './preference-sync.js';
import {buildReleasePlan,movieWindowEvents,formatDigitalQuote,showMovieJourney,releaseTimelineStages,hasReleaseJourney,upcomingTheaterInRange} from './release-plan.js';
import {filterKidsTitles,classifyTheatricalRelease,matchesTheaterFilter,theaterBrowseCompare,displayOfferGroups,seasonalCollections,featuredSeason,seasonalQueries,createRequestCache,theaterNewestFirst,validRating,eligibleCalendarSeries,mergeRemembered,setEpisodeProgress,hasNewEpisodes,filterWatchlist,resolvedEvent,movieStreamingEvents,futureMovieQuery,episodeLabelsAllowed,streamingArrival,streamingArrivalQuery,matchesOriginalSeries,matchesOriginalMovie,matchesReality,catalogBatchTarget,catalogScanLimit,scheduledVerifiedReleases,browseGenres,matchesBrowseGenre,activeVerifiedOffers,withVerifiedUSOffers,unseenTitles,matchesPickYear,rankRecommendations,pickSubscriptionOffers,upcomingPremiere,upcomingSeasonQuery,isOriginalSeries,keyOf,isEnglish,isNarrativeMovie,pickGenres,pickGenreIds,pickKeyword,matchesPick,parseRoute,normalize,escapeHTML as esc,formatDate,today,shiftedDate,activityDate,recentActivityFirst,contentLabels,calendarSeasonEpisodes,releaseMilestone,newestFirst,catalogQuery,normalizeZip,theaterURL,calendarEvent,emptyLibrary,migrateLegacy,updateLibrary,commitLibrary,createSequence,serviceDefinitions,providerIds} from './core.js';
import {mountAccounts,accountState} from './accounts.js';
import {client as accountClient,initialSession,recoveryRequested,callbackError,googleAvailable} from './auth-client.js';
import {recommendationSeeds,tasteProfile} from './core.js';
import {commitGuestLibrary,readGuestLibrary,mergeGuestLibrary} from './library-sync.js';

const $=id=>document.getElementById(id), IMG='https://image.tmdb.org/t/p/';
let library=emptyLibrary(),type='movie',service='all',kind='all',genre='all',when='now',network='all',page=1,totalPages=1,catalog=[],results=[],searchTimer,searchController,wlTab='watchlist',detailItem=null,installPrompt;
const region='US';
let theaterZip=normalizeZip(readJSON('sr_theater_zip',''));
const preferences=readJSON('sr_preferences_v1',{});
let personal=readPersonal(),dashboardSections=normalizeDashboard(readJSON('sr_dashboard_v1',undefined));
const catalogPersonal=()=>personal.services.filter(id=>serviceDefinitions.some(s=>s.id===id&&!['all','theaters'].includes(id)));
const defaultService=()=>personal.only&&catalogPersonal().length?'mine':'all';
service=defaultService();
let catalogController=null,homeLoaded=false,searchResults=[],searchOfferText=new Map();
let hideWatched=preferences.hideWatched!==false,hideKids=preferences.hideKids===true;
let scope=preferences.catalogScope==='catalog'?'catalog':'originals',reality='exclude';
let pickMedia=['all','movie','tv'].includes(preferences.media)?preferences.media:'all',pickGenre=pickGenres.some(g=>g.id===preferences.genre)?preferences.genre:'all';
const pickYears=Array.from({length:new Date().getFullYear()-1899},(_,i)=>String(new Date().getFullYear()-i));
let pickYear=pickYears.includes(String(preferences.year))?String(preferences.year):'all',similarSeed=null;
const similarResults=new Map();
let personalPickState=null;
let pickServices=Array.isArray(preferences.services)?preferences.services.filter(id=>serviceDefinitions.some(s=>s.id===id&&!['all','theaters'].includes(id))):[];
if(personal.only&&catalogPersonal().length)pickServices=catalogPersonal();
function currentPreferences(){return normalizePreferences({personal,dashboard:dashboardSections,browse:{hideWatched,hideKids,catalogScope:scope,reality,media:pickMedia,genre:pickGenre,year:pickYear,services:pickServices}});}
function persistPreferences(){const value=currentPreferences();if(accountState.user)preferenceSync.save(value);else writeGuestPreferences(localStorage,value);}
const visibleTitles=titles=>filterKidsTitles(unseenTitles(titles,library,hideWatched),hideKids);
function refreshHome(){if(route.view==='home'){renderHomeDashboard();return;}if(route.view!=='browse')return;const q=$('home-search-input').value.trim();return q?search(q):loadCatalog();}

const initialRoute=parseRoute(location.hash);
let route={view:'home'},loading=false,toastTimer;
const items=new Map(),cachedRequest=createRequestCache(),sequence=createSequence(),detailSequence=createSequence(),actorSequence=createSequence();
const remember=item=>{const x=normalize(item);if(x){const merged=mergeRemembered(x,items.get(keyOf(x)));items.set(keyOf(x),merged);return merged;}return x;};
const image=(path,size='w342')=> typeof path==='string'&&/^\/[\w.\/-]+$/.test(path)?IMG+size+path:'';
function poster(item){const src=image(item.poster);return src?`<img src="${src}" srcset="${image(item.poster,'w185')} 185w, ${src} 342w" sizes="(max-width:500px) 30vw, 160px" alt="" loading="lazy" decoding="async">`:'<div class="no-img" aria-hidden="true">🎬</div>';}
function tags(item,placement){return contentLabels(item).filter(label=>!placement||(placement==='poster'?label.kind==='season':label.kind!=='season')).map(label=>`<span class="content-tag tag-${label.kind}"${label.description?` title="${esc(label.description)}"`:''}>${esc(label.text)}</span>`).join('');}
function toast(message){$('toast').textContent=message;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),4500);}
function errorHTML(message,retry){return `<div class="empty"><p class="error-text">${esc(message)}</p>${retry?`<button class="btn-retry" data-action="${retry}">Try again</button>`:''}</div>`;}
async function json(url,{signal}={}){
  const response=await fetch(url,{signal:signal?AbortSignal.any([signal,AbortSignal.timeout(12000)]):AbortSignal.timeout(12000)});
  const data=await response.json();if(!response.ok)throw new Error(data.error||'Request failed. Please retry.');return data;
}
async function api(path,options={}){
  const [name,query='']=path.split('?'),params=new URLSearchParams(query);params.set('path',name);
  params.sort();const url='/api/tmdb?'+params.toString();
  const ttl=/^\/watch\/providers\/(movie|tv)$/.test(name)?3600000:/^\/(movie|tv)\/\d+$/.test(name)?1800000:300000;
  return applyDynamicEpisodeDates(await cachedRequest(url,()=>json(url,options),{ttl,signal:options.signal}),name);
}
async function mapLimit(values,limit,fn){let index=0;const out=[];await Promise.all(Array.from({length:Math.min(limit,values.length)},async()=>{while(index<values.length){const i=index++;try{out[i]=await fn(values[i],i);}catch(e){out[i]={_error:e.message};}}}));return out;}

function readJSON(key,fallback){try{return JSON.parse(localStorage.getItem(key)||'null')??fallback;}catch{return fallback;}}
function validLibrary(data){
  if(!data||data.version!==2||!Array.isArray(data.watchlist)||!Array.isArray(data.seen)||!Array.isArray(data.recs)||!data.ratings||typeof data.ratings!=='object')throw new Error('This is not a StreamRadar backup.');
  const out=migrateLegacy(data.watchlist,data.seen,data.ratings);
  out.progress={};for(const [key,p] of Object.entries(data.progress||{})){const item=p?.item&&normalize(p.item);if(!/^tv:[1-9]\d*$/.test(key)||!item||item.type!=='tv'||keyOf(item)!==key)continue;out.progress[key]={item,tracking:p.tracking===true,episodes:Object.fromEntries(Object.entries(p.episodes||{}).filter(([k,v])=>/^[1-9]\d*:[1-9]\d*$/.test(k)&&typeof v==='boolean'))};}
  for(const [key,value] of Object.entries(data.ratings))if(/^(movie|tv):[1-9]\d*$/.test(key)&&validRating(value))out.ratings[key]=value;
  out.dismissed=Array.isArray(data.dismissed)?[...new Set(data.dismissed.filter(k=>/^(movie|tv):[1-9]\d*$/.test(k)))]:[];
  out.recs=data.recs.map(x=>normalize(x)).filter(Boolean).filter(x=>!out.dismissed.includes(keyOf(x)));out.legacyImported=!!data.legacyImported;out.recommendationSeed=data.recommendationSeed?normalize(data.recommendationSeed):null;return out;
}
function save(next){try{if(accountState.user){library=accountState.cloud.save(next);}else library=commitGuestLibrary(localStorage,library,next);}catch(error){throw new Error(error.message||'Could not save on this browser. Free some storage or export your library.');}}
function loadLibrary(){
  const saved=readJSON('sr_library_v2',null);
  try{library=readGuestLibrary(localStorage,saved?validLibrary(saved):migrateLegacy(readJSON('sr_wl',[]),readJSON('sr_seen',[]),readJSON('sr_ratings',{})));}catch{library=emptyLibrary();toast('Could not read your library. Your original data has not been deleted.');}
  [...library.watchlist,...library.seen,...library.recs].forEach(remember);
  // No paid API key is required by this version; remove the obsolete exposed copy.
  try{localStorage.removeItem('sr_ak');}catch{}
}

function mutate(action,key,stars){const item=items.get(key);save(updateLibrary(library,action,item,stars));calendarLoaded=false;toast(action==='dismiss'?'Not interested saved.':action==='watch'?'Watchlist updated.':action==='remove-seen'?'Removed from Seen It.':'Saved to Seen It.');if(route.view==='watchlist')renderWatchlist();if(route.view==='detail')renderDetailActions();if(route.view==='foryou')renderForYou();const next=[...$('v-'+route.view).querySelectorAll('button[data-action]')].find(b=>b.dataset.key===key&&b.dataset.action===action&&(action!=='rate'||Number(b.dataset.stars)===stars));(next||$('v-'+route.view).querySelector('h1'))?.focus({preventScroll:true});}


const browseIcons={"now":"<svg class=\"filter-icon green\" viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m9 6 10 6-10 6z\"/></svg>","soon":"<svg class=\"filter-icon blue\" viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"3\" y=\"5\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M7 3v4m10-4v4M3 10h18\"/></svg>","trend-day":"<svg class=\"filter-icon gold\" viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m3 17 6-6 4 4 8-9m-6 0h6v6\"/></svg>","trend-week":"<svg class=\"filter-icon gold\" viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m3 17 6-6 4 4 8-9m-6 0h6v6\"/></svg>","filter":"<svg class=\"filter-icon blue\" viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M4 7h16M4 17h16M9 4v6m6 4v6\"/></svg>"};
function renderBrowseQuick(feature=featuredSeason()){
 const times=[['now',service==='theaters'?'Now showing':'Now'],['soon','Soon']];
 if(service!=='theaters'){times.push([when==='trend-week'?'trend-week':'trend-day','Trending']);if(feature)times.push([feature,seasonalCollections[feature].label]);}
 const holiday=id=>id==='season-christmas'?'🎄':id==='season-halloween'?'🎃':'♥';
 $('browse-when-pills').innerHTML=times.map(([id,label])=>'<button type="button" class="quick-pill" data-quick-when="'+id+'" aria-pressed="'+(when===id)+'">'+(browseIcons[id]||'<span aria-hidden="true">'+holiday(id)+'</span>')+esc(label)+'</button>').join('');
 $('browse-kind-pills').hidden=service==='theaters'||Object.hasOwn(seasonalCollections,when);
 $('browse-kind-pills').innerHTML=[['all','All'],['movie','Movies'],['tv','Series']].map(([id,label])=>'<button type="button" data-quick-kind="'+id+'" aria-pressed="'+(kind===id)+'">'+label+'</button>').join('');
 const count=Number(genre!=='all')+Number(scope!=='originals'&&service!=='theaters')+Number(hideKids)+Number(hideWatched)+Number(!['all','movie','tv'].includes(kind)&&service!=='theaters')+Number(when.startsWith('season-')&&when!==feature)+Number(service==='theaters'&&$('theater-release').value!=='popular')+Number(service==='theaters'&&$('theater-order').value!=='popular')+Number(network!=='all');
 $('browse-filter-count').textContent=count;$('browse-filter-count').hidden=!count;
}
function setBrowseAdvanced(open){const sheet=$('browse-advanced');if(open){sheet.hidden=false;if(!sheet.open)sheet.showModal();}else{if(sheet.open)sheet.close();sheet.hidden=true;}$('browse-filter-toggle').setAttribute('aria-expanded',String(open));}
$('browse-advanced').addEventListener('close',()=>{$('browse-advanced').hidden=true;$('browse-filter-toggle').setAttribute('aria-expanded','false');});
$('browse-advanced').addEventListener('click',e=>{if(e.target!==$('browse-advanced'))return;const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)setBrowseAdvanced(false);});
document.addEventListener('click',e=>{
 const time=e.target.closest('[data-quick-when]'),kindButton=e.target.closest('[data-quick-kind]');
 if(time){$('when').value=time.dataset.quickWhen;$('when').dispatchEvent(new Event('change'));return;}
 if(kindButton){$('kind').value=kindButton.dataset.quickKind;$('kind').dispatchEvent(new Event('change'));return;}
 if(e.target.closest('#browse-filter-toggle'))setBrowseAdvanced($('browse-advanced').hidden);
 if(e.target.closest('#browse-apply,#browse-close'))setBrowseAdvanced(false);
 if(e.target.closest('#browse-reset')){
  genre='all';scope='originals';kind=service==='theaters'?'movie':'all';when='now';network='all';hideWatched=true;hideKids=false;
  $('hide-watched').checked=true;$('hide-kids').checked=false;$('theater-release').value='popular';$('theater-order').value='popular';
  try{persistPreferences();}catch{toast('Could not save preferences.');}renderServices();loadCatalog();
 }
});

let browseProviderLogos=null,browseLogoRequest=null;
function loadBrowseProviderLogos(){
 if(browseProviderLogos)return Promise.resolve(browseProviderLogos);
 if(browseLogoRequest)return browseLogoRequest;
 browseLogoRequest=api('/watch/providers/movie?watch_region=US').then(data=>{browseProviderLogos={};for(const s of serviceDefinitions.filter(s=>!['all','theaters'].includes(s.id))){const p=(data.results||[]).find(p=>s.match(p.provider_name)&&/^\/[\w-]+\.(png|jpe?g|webp)$/i.test(p.logo_path||''));if(p)browseProviderLogos[s.id]=IMG+'w92'+p.logo_path;}updateBrowseLogos();}).then(()=>browseProviderLogos).catch(()=>null).finally(()=>{browseLogoRequest=null;});
 return browseLogoRequest;
}
function updateBrowseLogos(){
 if(!browseProviderLogos)return;
 for(const b of $('svcs').querySelectorAll('[data-service]')){const src=browseProviderLogos[b.dataset.service],dot=b.querySelector('.service-accent-dot');if(src&&dot){const img=document.createElement('img');img.className='service-pill-logo';img.alt='';img.src=src;dot.replaceWith(img);}}
}
function renderServices(){
  if(service==='theaters'&&(when.startsWith('trend-')||when.startsWith('season-')))when='now';
  const seasonal=Object.hasOwn(seasonalCollections,when),feature=featuredSeason();
  $('theater-release-filter').hidden=service!=='theaters';$('theater-order-filter').hidden=service!=='theaters'||when==='soon';
  $('kind').closest('label').hidden=service==='theaters';$('catalog-scope').closest('label').hidden=service==='theaters';
  renderBrowseQuick(feature);
  $('kind').disabled=seasonal;$('genre').disabled=seasonal;
  $('network-filter').hidden=service!=='max'||when==='soon';
  $('network').value=network;
  $('theater-info').hidden=service!=='theaters';$('theater-scope-note').hidden=service!=='theaters';renderTheaterPanels();
  $('home-tabs').hidden=true;
  $('kind').querySelector('[value="tv"]').disabled=service==='theaters';
  $('kind').querySelector('[value="reality"]').disabled=service==='theaters';
  reality=kind==='reality'?'only':'exclude';
  $('kind').value=kind;
  $('genre').value=genre;
  $('catalog-scope').value=scope;$('catalog-scope').disabled=service==='theaters'||seasonal;
  $('when').options[0].textContent=service==='theaters'?'Now in theaters':'Watch now';
  for(const option of $('when').options)if(option.value.startsWith('trend-')||option.value.startsWith('season-'))option.disabled=service==='theaters';
  if(service==='theaters'&&(when.startsWith('trend-')||when.startsWith('season-')))when='now';$('when').value=when;
  $('svcs').innerHTML=(catalogPersonal().length?[...serviceDefinitions.slice(0,1),{id:'mine',label:'My services'},...serviceDefinitions.slice(1)]:serviceDefinitions).map(s=>`<button class="svc ${service===s.id?'on':''}" data-action="service" data-service="${s.id}" aria-pressed="${service===s.id}">${!['all','mine'].includes(s.id)?'<span class="service-accent-dot" aria-hidden="true"></span>':''}${esc(s.label)}</button>`).join('');
  updateBrowseLogos();
  const selected=$('svcs').querySelector('.on');if(selected)$('svcs').parentElement.scrollLeft=Math.max(0,selected.offsetLeft-20);
  document.querySelectorAll('[data-action="type"]').forEach(b=>{const on=b.dataset.type===type;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);b.disabled=(service==='theaters'&&b.dataset.type==='tv')||(service==='max'&&network!=='all'&&when==='now'&&b.dataset.type==='movie');});
}
function finaleLabel(item){
  if(item?.type!=='tv'||!episodeLabelsAllowed(item))return null;
  if(releaseMilestone(item))return null;
  const ep=item.last_episode_to_air;
  if(!ep?.air_date||!Number.isInteger(ep.episode_number)||ep.episode_number<1||!Number.isInteger(ep.season_number)||ep.season_number<1)return null;
  if(ep.air_date<shiftedDate(today(),-30)||ep.air_date>today())return null;
  const season=(item.seasons||[]).find(s=>s.season_number===ep.season_number);
  if(!season||!Number.isInteger(season.episode_count)||season.episode_count<1||ep.episode_number!==season.episode_count)return null;
  const ended=item.status==='Ended'&&!item.next_episode_to_air;
  return {text:ended?'SERIES FINALE':'SEASON FINALE',date:ep.air_date};
}
function posterTags(item){const finale=releaseMilestone(item)||finaleLabel(item);return (finale?`<span class="content-tag tag-season" title="Aired ${esc(formatDate(finale.date))}">${finale.text}</span>`:'')+tags(item,'poster')+(when==='soon'&&item.upcomingSeason>1?`<span class="content-tag tag-season">SEASON ${Number(item.upcomingSeason)} SOON</span>`:'');}
function trailerLink(item){return '/api/trailer?'+new URLSearchParams({type:item.type,id:String(item.id),title:item.title.slice(0,200),year:/^\d{4}/.test(item.date||'')?item.date.slice(0,4):''});}
// Shared, bounded daily/weekly index; no per-title ranking requests.
let posterTrendIndex=new Map(),posterTrendAt=0,posterTrendDay='',posterTrendPending=null;
function trendIcons(item){
 const indexed=posterTrendIndex.get(keyOf(item));
 const candidate=indexed?.trendDate===today()?indexed:item;
 const indicator=trendingIndicators(candidate)[0];if(!indicator)return '';
 const {kind,label,rank}=indicator;
 return '<span class="trend-corner trend-'+kind+'" title="'+esc(label+' · TMDB #'+rank)+'" aria-label="'+esc(label+' · TMDB rank '+rank)+'" role="img"><span aria-hidden="true">'+(kind==='day'?'🔥':'📈')+'</span></span>';
}
function searchPoster(item){return '<span class="search-poster trend-poster">'+poster(item)+trendIcons(item)+'</span>';}
function refreshPosterTrendIcons(){
 for(const node of document.querySelectorAll('main.view:not([hidden]) [data-key]')){
  const art=node.querySelector(':scope > .card-img, :scope > .trend-poster');
  if(!art)continue;
  const item=items.get(node.dataset.key);if(!item)continue;
  art.querySelector(':scope > .trend-corner')?.remove();art.insertAdjacentHTML('beforeend',trendIcons(item));
 }
}
function loadPosterTrendIndex(){
 const date=today();if(posterTrendDay===date&&Date.now()-posterTrendAt<300000)return Promise.resolve();
 if(posterTrendPending)return posterTrendPending;
 posterTrendPending=Promise.allSettled(['movie','tv'].flatMap(type=>['day','week'].map(async period=>({type,period,results:(await api('/trending/'+type+'/'+period+'?page=1')).results||[]})))).then(settled=>{
  const good=settled.filter(x=>x.status==='fulfilled').map(x=>x.value);
  if(good.length){posterTrendIndex=new Map(mergeTrendingFeeds(good,date).map(item=>[keyOf(item),item]));posterTrendDay=date;posterTrendAt=Date.now();refreshPosterTrendIcons();}
 }).finally(()=>{posterTrendPending=null;});
 return posterTrendPending;
}
function card(raw){const item=remember(raw);if(!item)return '';return `<button class="card" data-action="detail" data-key="${keyOf(item)}"><div class="card-img">${poster(item)}${trendIcons(item)}<div class="poster-tags">${posterTags(item)}</div>${library.watchlist.some(w=>keyOf(w)===keyOf(item))?'<span class="badge-wl" aria-label="Saved">▣</span>':''}${item.vote_average>0?`<span class="card-rating">★ ${Number(item.vote_average).toFixed(1)}</span>`:''}</div><div class="card-body"><div class="card-tags">${tags(item,'body')}</div><div class="card-title">${esc(item.title)}</div><div class="card-date">${item.type==='tv'?'Series · ':'Movie · '}${route.view==='browse'&&when==='soon'&&item.upcomingDate?'Expected':item.streamingDate?'Streaming since':item.theaterDate?'US theatrical':route.view==='browse'&&service==='theaters'?'Original release':item.date>today()?'Expected':item.type==='tv'&&activityDate(item)!==item.date?'Latest airing':item.type==='tv'?'First aired':'Released'} ${esc(formatDate((route.view==='browse'&&when==='soon'&&item.upcomingDate)||item.streamingDate||item.theaterDate||(item.type==='tv'&&item.date<=today()?activityDate(item):item.date)))}</div></div></button>`;}
let deferredBrowse=null;
let releaseRefreshAt=0,releaseRefreshPending;
async function refreshVerifiedReleases(){
 if(Date.now()-releaseRefreshAt<300000)return;
 if(!releaseRefreshPending)releaseRefreshPending=(async()=>{
  try{const {data,error}=await accountClient.from('verified_release_events').select('tmdb_id,media_type,service,season,episode,release_date,source_url,confidence,review_until').eq('confidence','verified').gte('review_until',today()).limit(1000);
   if(!error&&Array.isArray(data)){setDynamicVerifiedOffers(data);releaseRefreshAt=Date.now();}
  }catch{}finally{releaseRefreshPending=null;}
 })();
 return releaseRefreshPending;
}
async function loadCatalog(more=false){
  if(when==='soon')await refreshVerifiedReleases();
  if(when.startsWith('season-'))return loadSeasonal(more);
  if(when==='trend-day'||when==='trend-week')return loadTrending(more);
  const request=sequence.next(),wanted={type,service,region,kind,genre,when,network,scope,reality,personalServices:service==='mine'?catalogPersonal():[],theaterFilter:service==='theaters'?$('theater-release').value||'popular':'all',theaterOrder:service==='theaters'?$('theater-order').value||'popular':'popular',page:more?(deferredBrowse?.page??page+1):1};loading=true;const serviceScope=wanted.service==='mine'?wanted.personalServices:wanted.service;
  catalogController?.abort();const controller=new AbortController();catalogController=controller;
  const catalogApi=path=>{if(!sequence.current(request)||controller.signal.aborted)throw new DOMException('Catalog changed','AbortError');return api(path,{signal:controller.signal});};
  searchController?.abort();if(!more){deferredBrowse=null;page=1;results=[];$('grid').innerHTML='<div class="loading" role="status">Loading titles…</div>';}
  $('load-more').hidden=true;$('count-lbl').textContent='Loading…';
  try{
    const types=wanted.service==='theaters'?['movie']:wanted.service==='max'&&wanted.network!=='all'?['tv']:wanted.kind==='movie'?['movie']:wanted.kind==='tv'||wanted.reality==='only'&&wanted.service!=='theaters'?['tv']:['movie','tv'];
    const originalMode=wanted.service!=='theaters'&&wanted.scope==='originals';
    const deferDetails=originalMode&&wanted.when==='now'&&types.length>1;
    const added=new Map(),priorKeys=new Set(results.map(keyOf));let scannedPage=wanted.page,incomplete=false,lastTotalPages=1;
    for(let scan=0;scan<catalogScanLimit;scan++){
      if(!sequence.current(request))return;
      $('count-lbl').textContent=`Finding matching titles… ${added.size} found`;
      let incoming;
      if(deferredBrowse){
        ({items:incoming,total:lastTotalPages}=deferredBrowse);
        incomplete ||= deferredBrowse.incomplete;
        deferredBrowse=null;
      }else{
        const settled=await Promise.allSettled(types.map(async media=>{
          const providerData=wanted.service==='theaters'?{results:[]}:await catalogApi(`/watch/providers/${media}?watch_region=US`);
          const ids=providerIds(providerData.results||[],serviceScope);
          if(wanted.service!=='theaters'&&!ids.length)throw new Error('This service is not currently listed in the US provider catalog.');
          const params=catalogQuery({...wanted,type:media,ids});
          if(wanted.service==='theaters'&&wanted.theaterOrder==='newest'&&wanted.when==='now')params.set('sort_by','primary_release_date.desc');
          if(wanted.service==='theaters'&&wanted.theaterFilter==='limited')params.set('with_release_type','2');
          const requests=[`/discover/${media}?${params}`];
          if(wanted.service==='theaters'){
            if(wanted.theaterFilter==='all'){const limited=new URLSearchParams(params);limited.set('with_release_type','2');requests.push('/discover/movie?'+limited);}
          }else if(media==='movie'){
            requests.push('/discover/movie?'+(wanted.when==='soon'?futureMovieQuery(wanted,today()):streamingArrivalQuery({...wanted,ids},today())));
          }else if(media==='tv'&&wanted.when==='now'){
            const recent=new URLSearchParams(params);recent.set('air_date.gte',shiftedDate(today(),-30));recent.set('air_date.lte',today());recent.set('sort_by','popularity.desc');requests.push('/discover/tv?'+recent);
          }else if(media==='tv'&&wanted.when==='soon')requests.push('/discover/tv?'+upcomingSeasonQuery({...wanted,ids}));
          const batches=await Promise.all(requests.map(catalogApi));
          const data={...batches[0],results:batches.slice().reverse().flatMap(x=>x.results||[]),total_pages:Math.max(...batches.map(x=>x.total_pages||1))};
          return {...data,results:(data.results||[]).map(x=>normalize(x,media)).filter(isEnglish)};
        }));
        if(!sequence.current(request))return;
        const batches=settled.filter(x=>x.status==='fulfilled').map(x=>x.value);
        incomplete ||= settled.some(x=>x.status==='rejected');
        if(!batches.length){if(added.size)break;throw settled.find(x=>x.status==='rejected').reason;}
        const data={total_pages:Math.max(...batches.map(d=>d.total_pages||1)),results:batches.flatMap(d=>d.results||[])};
        lastTotalPages=Math.min(data.total_pages||1,500);
        incoming=[...new Map((data.results||[]).filter(Boolean).map(x=>[keyOf(x),x])).values()].filter(x=>!priorKeys.has(keyOf(x))&&!added.has(keyOf(x)));
        incoming=incoming.filter(item=>matchesReality(item,wanted.service==='theaters'?'include':wanted.reality));
        if(wanted.page===1&&wanted.service!=='theaters'){
          const corrections=(wanted.when==='now'?activeVerifiedOffers():scheduledVerifiedReleases()).filter(x=>types.includes(x.type)&&(wanted.service==='all'||(wanted.service==='mine'?wanted.personalServices.includes(x.service):x.service===wanted.service))&&!incoming.some(i=>keyOf(i)===keyOf(x)));
          for(const entry of corrections){const item=normalize(await catalogApi('/'+entry.type+'/'+entry.id+'?append_to_response=credits,keywords'),entry.type);if(item&&isEnglish(item)&&matchesBrowseGenre(item,wanted.genre)&&(wanted.kind!=='doc'||contentLabels(item).some(l=>l.kind==='doc'))&&(wanted.kind!=='standup'||contentLabels(item).some(l=>l.kind==='standup')))incoming.push({...item,...(wanted.when==='soon'?{upcomingDate:entry.start}:{})});}
          if(!sequence.current(request))return;
        }
        if(deferDetails){
          const movies=incoming.filter(item=>item.type==='movie'),series=incoming.filter(item=>item.type==='tv');
          incoming=Array.from({length:Math.max(movies.length,series.length)},(_,i)=>[movies[i],series[i]]).flat().filter(Boolean);
        }
      }
      if(deferDetails&&incoming.length>catalogBatchTarget){
        deferredBrowse={page:wanted.page,total:lastTotalPages,incomplete,items:incoming.slice(catalogBatchTarget)};
        incoming=incoming.slice(0,catalogBatchTarget);
      }
      if(wanted.service==='theaters'){
        incoming=await mapLimit(incoming,4,async item=>{
          try{
            const dates=await catalogApi(`/movie/${item.id}/release_dates`);
            const verified=classifyTheatricalRelease(item,dates,wanted.when,today());
            return matchesTheaterFilter(verified,wanted.theaterFilter)?verified:null;
          }catch{return {_error:'Could not verify US theatrical release date'};}
        });
        if(!sequence.current(request))return;
        incomplete ||= incoming.some(x=>x?._error);incoming=incoming.filter(x=>x&&!x._error);
      }
      if(originalMode||wanted.kind==='movie'||types.includes('tv')||(wanted.service==='netflix'&&wanted.when==='soon')){
        $('count-lbl').textContent=wanted.kind==='movie'?'Checking movie categories…':'Checking episode dates…';
        incoming=await mapLimit(incoming,4,async item=>{
          if(!sequence.current(request)||(item.type!=='tv'&&wanted.kind!=='movie'&&!originalMode&&!(wanted.service==='netflix'&&wanted.when==='soon')))return item;
          try{return {...item,...normalize(await catalogApi(`/${item.type}/${item.id}?append_to_response=${item.type==='movie'&&wanted.service!=='theaters'?'keywords,release_dates':'keywords'}`),item.type)};}catch{if(wanted.when==='soon')throw new Error('Could not check upcoming dates. Please retry.');if(originalMode)throw new Error('Could not verify originals. Please retry.');return item;}
        });
        if(!sequence.current(request))return;
      }
      if(incoming.some(item=>item?._error)){
        incomplete=true;incoming=incoming.filter(item=>!item?._error);
        if(!incoming.length&&scan===0&&!added.size)throw new Error('Could not verify title dates. Please retry.');
      }
      if(wanted.service!=='theaters'){
        incoming=await mapLimit(incoming,4,async item=>{
          if(item.type==='tv'){if(!originalMode)return item;const collection=wanted.service==='max'&&wanted.network!=='all';return (collection?(item.networks||[]).some(n=>n.id===(wanted.network==='food'?143:64)):matchesOriginalSeries(item,serviceScope))?item:null;}
          const releases=item.release_dates?.results?item.release_dates:await catalogApi('/movie/'+item.id+'/release_dates');
          const dated={...item,release_dates:releases};
          if(wanted.when==='soon'){const event=movieStreamingEvents(dated,serviceScope,today())[0];if(event)return {...item,upcomingDate:event.date,calendarEvent:event};if(matchesOriginalMovie(dated,serviceScope,'soon'))return dated;}
          const arrival=wanted.when==='now'?streamingArrival(dated,serviceScope,today()):null;
          return arrival?{...item,streamingDate:arrival}:(!originalMode||matchesOriginalMovie(dated,serviceScope))?item:null;
        });
        if(!sequence.current(request))return;
        if(incoming.some(item=>item?._error))incomplete=true;
        incoming=incoming.filter(item=>item&&!item._error);
      }
      if(wanted.when==='soon'){
        incoming=incoming.map(item=>{if(item.type!=='tv')return item;const premiere=upcomingPremiere(item,shiftedDate(start,-1));return premiere?{...item,upcomingDate:premiere.date,upcomingSeason:premiere.season}:null;}).filter(Boolean);
      }
      if(wanted.kind==='standup')incoming=incoming.map(x=>({...x,keywords:{keywords:[{id:9716,name:'stand-up comedy'}]}}));
      if(wanted.kind==='movie')incoming=incoming.filter(isNarrativeMovie);
      if(wanted.kind==='doc')incoming=incoming.filter(item=>contentLabels(item).some(l=>l.kind==='doc'));
      if(wanted.genre!=='all')incoming=incoming.filter(item=>matchesBrowseGenre(item,wanted.genre));
      incoming=incoming.filter(item=>matchesReality(item,wanted.service==='theaters'?'include':wanted.reality));
      for(const item of visibleTitles(incoming))added.set(keyOf(item),{...item,catalogService:wanted.service==='mine'?'all':wanted.service});
      scannedPage=wanted.page;
      // Display verified matches immediately instead of waiting for every scan pass.
      if(!more&&added.size&&sequence.current(request)){
        const preview=[...added.values()].sort(wanted.service==='theaters'?(a,b)=>theaterBrowseCompare(a,b,wanted.theaterOrder,wanted.when):wanted.when==='soon'
          ?(a,b)=>(a.upcomingDate||a.date||'').localeCompare(b.upcomingDate||b.date||'')
          :recentActivityFirst);
        $('grid').innerHTML=wanted.service==='theaters'?renderTheaterGrid(preview):preview.map(card).join('');
        $('count-lbl').textContent=`${preview.length} titles · loading more…`;
      }
      if(deferredBrowse){if(added.size||incomplete)break;continue;}
      if(added.size>=catalogBatchTarget||wanted.page>=lastTotalPages||incomplete)break;
      wanted.page++;
    }
    homeLoaded=true;page=scannedPage;totalPages=lastTotalPages;results=[...new Map([...results,...added.values()].map(x=>[keyOf(x),x])).values()];
    if(wanted.service==='theaters')results.sort((a,b)=>theaterBrowseCompare(a,b,wanted.theaterOrder,wanted.when));
    else if(wanted.when==='soon')results.sort((a,b)=>(a.upcomingDate||a.date||'').localeCompare(b.upcomingDate||b.date||''));
    else results.sort(recentActivityFirst);
    $('grid').innerHTML=(wanted.service==='theaters'?renderTheaterGrid(visibleTitles(results)):visibleTitles(results).map(card).join(''))||(wanted.service==='theaters'?'<div class="empty">No matching US releases. Try All releases or change the genre.</div>':'<div class="empty">No verified titles match these filters. Choose Reality & talk in Show, or Full catalog for licensed titles.</div>');
    $('count-lbl').textContent=`${visibleTitles(results).length} ${wanted.service==='theaters'?'US theatrical releases':'titles'}`;
    if(incomplete)$('count-lbl').textContent+=' · Some results unavailable';
    $('load-more').hidden=!deferredBrowse&&page>=totalPages;
    enrichLabels([...added.values()],request);
  }catch(e){if(sequence.current(request)){$('grid').innerHTML=errorHTML(e.message,'retry-catalog');$('count-lbl').textContent='Catalog unavailable';}}
  finally{if(sequence.current(request))loading=false;}
}
async function loadTrending(more=false){
 const request=sequence.next(),controller=new AbortController(),wanted={kind,genre,scope,reality,service,network,period:when==='trend-day'?'day':'week',page:more?page+1:1},services=service==='mine'?catalogPersonal():service==='all'?[]:[service];
 catalogController?.abort();catalogController=controller;searchController?.abort();loading=true;
 const current=()=>sequence.current(request)&&!controller.signal.aborted;
 const get=path=>{if(!current())throw new DOMException('Catalog changed','AbortError');return api(path,{signal:controller.signal});};
 if(!more){page=1;results=[];$('grid').innerHTML='<div class="loading">Finding trending titles…</div>';}
 $('load-more').hidden=true;$('count-lbl').textContent='Finding trending titles…';
 try{
  const types=wanted.kind==='movie'||wanted.kind==='standup'?['movie']:wanted.kind==='tv'||wanted.kind==='reality'||wanted.network!=='all'?['tv']:['movie','tv'];
  const added=new Map(),prior=new Set(results.map(keyOf));let scanned=wanted.page,lastTotal=1,incomplete=false;
  for(let scan=0;scan<3;scan++){
   if(!current())return;
   const batches=await Promise.allSettled(types.flatMap(media=>['day','week'].map(async period=>{const d=await get('/trending/'+media+'/'+period+'?page='+wanted.page);return {type:media,period,page:wanted.page,total:d.total_pages||1,results:d.results||[]};})));
   if(!current())return;
   const good=batches.filter(b=>b.status==='fulfilled').map(b=>b.value);if(!good.length)throw Error('Trending feed unavailable. Please retry.');
   incomplete ||= good.length!==batches.length;
   lastTotal=Math.min(Math.max(...good.map(b=>b.total)),500);scanned=wanted.page;
   const incoming=visibleTitles(mergeTrendingFeeds(good,today()).filter(isEnglish)).filter(x=>!prior.has(keyOf(x))&&!added.has(keyOf(x))&&matchesReality(x,wanted.reality));
   const checked=await mapLimit(incoming,4,async item=>{
    if(!current())return null;
    const append=item.type==='movie'&&wanted.scope==='originals'?'keywords,release_dates':'keywords';
    const raw=await get('/'+item.type+'/'+item.id+'?append_to_response='+append),full={...item,...normalize(raw,item.type),trendRank:item.trendRank,trendRanks:item.trendRanks,trendDate:item.trendDate};
    if(!matchesReality(full,wanted.reality)||!matchesBrowseGenre(full,wanted.genre))return null;
    if(wanted.kind==='movie'&&!isNarrativeMovie(full)||wanted.kind==='doc'&&!contentLabels(full).some(l=>l.kind==='doc')||wanted.kind==='standup'&&!contentLabels(full).some(l=>l.kind==='standup'))return null;
    if(wanted.network!=='all'&&!(full.networks||[]).some(n=>n.id===(wanted.network==='food'?143:64)))return null;
    const offers=withVerifiedUSOffers(full,(await get('/'+full.type+'/'+full.id+'/watch/providers')).results?.US||{});
    if(!current())return null;
    const matching=pickSubscriptionOffers(offers,services);
    if(!matching.length)return null;
    if(wanted.scope==='originals'){
     const candidates=services.length?services:serviceDefinitions.filter(s=>!['all','theaters'].includes(s.id)).map(s=>s.id);
     if(!candidates.some(s=>pickSubscriptionOffers(offers,[s]).length&&(full.type==='tv'?matchesOriginalSeries(full,s):matchesOriginalMovie(full,s)||streamingArrival(full,s,today()))))return null;
    }
    return full;
   });
   if(!current())return;
   incomplete ||= checked.some(x=>x?._error);
   for(const item of checked.filter(x=>x&&!x._error))added.set(keyOf(item),item);
   if(added.size>=catalogBatchTarget||wanted.page>=lastTotal||incomplete)break;
   wanted.page++;
  }
  if(!current())return;
  homeLoaded=true;page=scanned;totalPages=lastTotal;
  results=[...new Map([...results,...added.values()].map(x=>[keyOf(x),x])).values()].sort((a,b)=>a.trendRank-b.trendRank||Number(b.popularity||0)-Number(a.popularity||0));
  $('grid').innerHTML=visibleTitles(results).map(card).join('')||'<div class="empty">No trending titles match these filters. Try Full catalog or another service.</div>';
  $('count-lbl').textContent=visibleTitles(results).length+' trending titles · '+(wanted.period==='day'?'Today':'This week')+(incomplete?' · Some results unavailable':'');
  $('load-more').hidden=page>=totalPages;
 }catch(e){if(current()){$('grid').innerHTML=errorHTML(e.message,'retry-catalog');$('count-lbl').textContent='Trending unavailable';}}
 finally{if(current())loading=false;}
}

async function loadSeasonal(more=false){
 const request=sequence.next(),controller=new AbortController(),collection=when,services=service==='mine'?catalogPersonal():service==='all'?[]:[service];
 catalogController?.abort();catalogController=controller;searchController?.abort();loading=true;
 const current=()=>sequence.current(request)&&!controller.signal.aborted;
 const get=path=>{if(!current())throw new DOMException('Catalog changed','AbortError');return api(path,{signal:controller.signal});};
 if(!more){page=1;results=[];$('grid').innerHTML='<div class="loading">Finding seasonal movies…</div>';}
 $('load-more').hidden=true;$('count-lbl').textContent='Finding seasonal movies…';
 try{
  const providers=await get('/watch/providers/movie?watch_region=US');
  const ids=providerIds(providers.results||[],services.length?services:'all');
  if(!ids.length)throw Error('No matching US subscription providers.');
  const prior=new Set(results.map(keyOf)),added=new Map();let scanned=more?page+1:1,total=1,partial=false;
  for(let scan=0;scan<2;scan++){
   const batches=await Promise.allSettled(seasonalQueries(collection,ids,scanned).map(q=>get('/discover/movie?'+q)));
   if(!current())return;
   const good=batches.filter(b=>b.status==='fulfilled').map(b=>b.value);if(!good.length)throw Error('Seasonal catalog unavailable.');
   partial ||= good.length!==batches.length;total=Math.min(500,Math.max(...good.map(b=>b.total_pages||1)));
   const incoming=visibleTitles([...new Map(good.flatMap(b=>b.results||[]).map(x=>normalize(x,'movie')).filter(x=>x&&isEnglish(x)&&x.date&&x.date<=today()&&isNarrativeMovie(x)).map(x=>[keyOf(x),x])).values()]).filter(x=>!prior.has(keyOf(x))&&!added.has(keyOf(x)));
   const checked=await mapLimit(incoming,4,async item=>{
    const offers=withVerifiedUSOffers(item,(await get('/movie/'+item.id+'/watch/providers')).results?.US||{});
    if(!pickSubscriptionOffers(offers,services).length)return null;
    return item;
   });
   if(!current())return;
   partial ||= checked.some(x=>x?._error);
   for(const item of checked.filter(x=>x&&!x._error))added.set(keyOf(item),item);
   if(added.size>=24||scanned>=total||partial||scan===1)break;
   scanned++;
  }
  if(!current())return;
  page=scanned;totalPages=total;homeLoaded=true;
  results=[...results,...added.values()].sort(newestFirst);
  $('grid').innerHTML=visibleTitles(results).map(card).join('')||'<div class="empty">No matching seasonal subscription movies. Try another service or show watched titles.</div>';
  $('count-lbl').textContent=visibleTitles(results).length+' movies · '+seasonalCollections[collection].label+(partial?' · Some results unavailable':'');
  $('load-more').hidden=page>=totalPages;
 }catch(e){if(current()){$('grid').innerHTML=errorHTML(e.message,'retry-catalog');$('count-lbl').textContent='Seasonal catalog unavailable';}}
 finally{if(current())loading=false;}
}

function renderTheaterGrid(titles){
 if(when==='soon'){let date='';return titles.map(item=>{const heading=item.theaterDate!==date?calendarDateHeading(item.theaterDate):'';date=item.theaterDate;return heading+card(item);}).join('');}
 const regular=titles.filter(x=>x.theaterRelease!=='limited'),limited=titles.filter(x=>x.theaterRelease==='limited');
 const heading=label=>'<h2 class="theater-group-heading">'+label+'</h2>';
 return (regular.length?heading('Theatrical releases')+regular.map(card).join(''):'')+(limited.length?heading('Limited & special releases')+limited.map(card).join(''):'');
}
async function enrichLabels(titles,request){
  await mapLimit(titles,4,async item=>{
    if(!sequence.current(request))return;
    const stored=items.get(keyOf(item));
    const detail=(stored?.keywords&&(item.type==='movie'||stored?.seasons))?stored:item.keywords&&(item.type==='movie'||item.seasons)?item:await api(`/${item.type}/${item.id}?append_to_response=keywords`);
    if(!sequence.current(request))return;
    let releaseSeasonEpisodes=stored?.releaseSeasonEpisodes;
    const ep=detail.last_episode_to_air;
    const currentSeason=(detail.seasons||[]).find(s=>s.season_number===ep?.season_number);
    if(item.type==='tv'&&currentSeason?.episode_count>1&&currentSeason.episode_count<=40&&ep?.air_date>=shiftedDate(today(),-90)&&ep.air_date<=today()&&!releaseSeasonEpisodes){
      try{const seasonData=await api(`/tv/${item.id}/season/${ep.season_number}`);releaseSeasonEpisodes=seasonData.episodes;}catch{}
    }
    if(!sequence.current(request))return;
    const enriched=remember({...item,keywords:detail.keywords,seasons:detail.seasons,genres:detail.genres,last_episode_to_air:detail.last_episode_to_air,next_episode_to_air:detail.next_episode_to_air,releaseSeasonEpisodes});
    const node=$('grid').querySelector(`[data-key="${keyOf(item)}"] .card-tags`);
    if(node)node.innerHTML=tags(enriched,'body');
    const overlay=$('grid').querySelector(`[data-key="${keyOf(item)}"] .poster-tags`);if(overlay)overlay.innerHTML=posterTags(enriched);
  });
}
function clearSearch(){clearTimeout(searchTimer);searchController?.abort();sequence.next();$('home-search-input').value='';$('home-search-clear').hidden=true;$('browse-controls').hidden=false;$('home-tabs').hidden=false;renderServices();loadCatalog();$('home-search-input').focus();}
function onSearch(){
  clearTimeout(searchTimer);searchController?.abort();catalogController?.abort();sequence.next();const q=$('home-search-input').value.trim();
  $('home-search-clear').hidden=!q;$('browse-controls').hidden=!!q;renderHomeDashboard();$('home-tabs').hidden=true;$('load-more').hidden=true;
  if(!q){loadCatalog();return;}
  $('count-lbl').textContent='Searching…';$('grid').innerHTML='<div class="loading">Searching titles…</div>';searchTimer=setTimeout(()=>search(q),300);
}
async function search(q){
  if(route.view!=='browse'||q!==$('home-search-input').value.trim()||!q)return;
  clearTimeout(searchTimer);catalogController?.abort();searchController?.abort();
  const request=sequence.next();searchController=new AbortController();const signal=searchController.signal;
  try{
    const parts=await Promise.all(['movie','tv'].map(async t=>{const d=await api(`/search/${t}?query=${encodeURIComponent(q)}&page=1`,{signal});return (d.results||[]).map(x=>normalize(x,t)).filter(isEnglish);}));
    if(!sequence.current(request))return;
    const found=visibleTitles(parts.flat()).sort((a,b)=>(b.popularity||0)-(a.popularity||0)).slice(0,30);
    searchResults=parts.flat();homeLoaded=true;
    $('count-lbl').textContent=`${found.length} matches`;
    $('grid').innerHTML=found.map(item=>{remember(item);return `<button class="search-result" data-action="detail" data-key="${keyOf(item)}">${searchPoster(item)}<span class="info"><strong>${esc(item.title)}</strong><span class="data-note">${esc(item.date.slice(0,4)||'Year unknown')} · ${item.type==='tv'?'Series':'Movie'}</span><span class="card-tags">${tags(item)}</span><p id="offers-${keyOf(item).replace(':','-')}">Checking offers…</p></span></button>`;}).join('')||'<div class="empty">No matching titles. Try another title or spelling.</div>';
    await mapLimit(found,4,async item=>{
      let text;try{const d=await api(`/${item.type}/${item.id}/watch/providers`,{signal}),offer=withVerifiedUSOffers(item,d.results?.[region]||{});
        const grouped=displayOfferGroups(offer);const subscriptions=grouped.find(g=>g.kind==='flatrate')?.services.map(s=>s.name)||[];const free=grouped.filter(g=>['free','ads'].includes(g.kind)).flatMap(g=>g.services.map(s=>s.name));
        text=subscriptions.length?'Subscription: '+subscriptions.join(', '):free.length?'Free / with ads: '+[...new Set(free)].join(', '):offer?.rent?.length?'Rental offers available':'No US offers listed';
      }catch{text='Availability could not be checked';}
      searchOfferText.set(keyOf(item),text);
      if(sequence.current(request)){const el=$('offers-'+keyOf(item).replace(':','-'));if(el)el.textContent=text;}
    });
  }catch(e){if(sequence.current(request)){$('count-lbl').textContent='Search unavailable';$('grid').innerHTML=errorHTML(e.message,'retry-search');}}
}

// Preferences are local for guests and owner-scoped for signed-in accounts.
function openPersonalSettings(){
 const dialog=$('personal-settings'),form=$('personal-form');
 const originalZip=normalizeZip(readJSON('sr_sports_zip',null)??readJSON('sr_theater_zip',''));$('settings-zip').value=originalZip||'';
 const sections=[...dialog.querySelectorAll('[data-settings-section]')];let lastSection='streaming';try{lastSection=localStorage.getItem('sr_settings_section')||lastSection;}catch{}if(route.view==='sports')lastSection='sports';sections.forEach(d=>{d.open=d.dataset.settingsSection===lastSection;d.ontoggle=()=>{if(d.open){try{localStorage.setItem('sr_settings_section',d.dataset.settingsSection);}catch{}}};});
 let draft=structuredClone(personal);const draftEpoch=accountState.epoch;
 $('dashboard-options').innerHTML=homeSections.map(s=>'<label><input type="checkbox" data-dashboard-section="'+s.id+'" '+(dashboardSections.includes(s.id)?'checked':'')+'> '+esc(s.label)+'</label>').join('');
 $('personal-sync-status').textContent=accountState.user?preferenceStatus:'Preferences are saved on this device.';
 const renderTeams=()=>{const league=$('favorite-league').value,q=$('favorite-search').value.trim().toLowerCase();
  $('favorite-options').innerHTML=teamChoices.filter(t=>t.league===league&&t.name.toLowerCase().includes(q)).map(t=>`<label><input type="checkbox" data-team="${esc(t.id)}" ${draft.favorites.includes(t.id)?'checked':''}> ${esc(t.name)}</label>`).join('')||'<p>No matching teams.</p>';
  $('favorite-count').textContent=draft.favorites.length+' favorite teams';
 };
 const entertainment=new Set(serviceDefinitions.filter(s=>!['all','theaters'].includes(s.id)).map(s=>s.id));
 const serviceTile=([id,label])=>`<label class="settings-service-tile"><input type="checkbox" data-personal-service="${id}" ${draft.services.includes(id)?'checked':''}><span class="settings-provider-logo">${browseProviderLogos?.[id]?'<img alt="" src="'+browseProviderLogos[id]+'">':esc(label.slice(0,2).toUpperCase())}</span><span>${esc(label)}</span></label>`;
 $('personal-services').innerHTML=Object.entries(serviceChoices).filter(([id])=>entertainment.has(id)).map(serviceTile).join('');
 $('personal-sports-services').innerHTML=Object.entries(serviceChoices).filter(([id])=>!entertainment.has(id)).map(serviceTile).join('');
 $('personal-only').checked=draft.only;$('favorite-league').value='NFL';$('favorite-search').value='';renderTeams();
 $('favorite-league').onchange=renderTeams;$('favorite-search').oninput=renderTeams;
 form.onchange=e=>{const t=e.target,id=t.dataset.personalService,team=t.dataset.team;if(id)draft.services=t.checked?[...new Set([...draft.services,id])]:draft.services.filter(x=>x!==id);if(team){draft.favorites=t.checked?[...new Set([...draft.favorites,team])]:draft.favorites.filter(x=>x!==team);$('favorite-count').textContent=draft.favorites.length+' favorite teams';}};
 form.onsubmit=e=>{e.preventDefault();try{if(draftEpoch!==accountState.epoch)throw Error('Account changed. Reopen Settings.');const zipText=$('settings-zip').value.trim(),zip=normalizeZip(zipText);if(zipText&&!zip)throw Error('Enter a valid five-digit US ZIP code.');if(zipText!==originalZip){localStorage.setItem('sr_theater_zip',JSON.stringify(zip||''));localStorage.setItem('sr_sports_zip',JSON.stringify(zip||''));theaterZip=zip||'';renderTheaterPanels();}draft.only=$('personal-only').checked;const nextPersonal=normalizePersonal(draft);dashboardSections=normalizeDashboard([...$('dashboard-options').querySelectorAll('input:checked')].map(x=>x.dataset.dashboardSection));personal=accountState.user?nextPersonal:savePersonal(nextPersonal);setActivePersonal(accountState.user?personal:null);service=defaultService();network='all';pickServices=catalogPersonal();persistPreferences();calendarFilters.service='all';$('calendar-service').value=calendarFilters.service;personalGames=null;personalGamesRun++;personalGamesPending=false;homeLoaded=false;dialog.close();renderServices();if(route.view==='home'||route.view==='browse')refreshHome();else if(route.view==='sports')void renderSports($('sports-list'),route.provider||'all',null,captureView().sports,showHistoryDialog);else if(route.view==='calendar')renderCalendar();else if(route.view==='foryou')renderForYou();toast('Preferences saved.');}catch(err){toast(err.message||'Could not save preferences.');}};
 showHistoryDialog(dialog,()=>dialog.showModal());
 void loadBrowseProviderLogos().then(logos=>{if(!logos||!dialog.open)return;for(const input of dialog.querySelectorAll('[data-personal-service]')){const src=logos[input.dataset.personalService],node=input.parentElement.querySelector('.settings-provider-logo');if(src&&node&&!node.querySelector('img')){const img=document.createElement('img');img.alt='';img.src=src;node.replaceChildren(img);}}});
}

const scrollSelectors={
 home:'#dashboard-scroll',browse:'#home-scroll',detail:'#det-inner',actor:'#actor-inner',
 watchlist:'#v-watchlist',foryou:'#fy-inner',calendar:'#v-calendar > .grid-wrap',
 sports:'#sports-list',about:'#v-about .about-content'
};
const watchControls={'wl-search':'query','wl-type':'type','wl-service':'service','wl-status-filter':'status','wl-sort':'sort'};
const calendarControls={'calendar-month':'month','calendar-service':'service','calendar-type':'type','calendar-stage':'stage'};
const navigationSnapshots=new Map(),dialogOpeners=new Map(),managedDialogs=new WeakSet();
let navigationEntry=null;
history.scrollRestoration='manual';

function routeHash(next){
 return '#'+next.view+(next.similarKey?'/similar/'+next.similarKey:next.key?'/'+next.key:next.id?'/'+next.id:'');
}
function newNavigationEntry(next,depth){
 return {...next,depth,navigationId:crypto.randomUUID()};
}
function captureView(){
 const state={scroll:document.querySelector(scrollSelectors[route.view])?.scrollTop||0};
 if(route.view==='browse')state.browse={service,kind,genre,when,network,scope,
  query:$('home-search-input').value,controlsHidden:$('browse-controls').hidden,theaterRelease:$('theater-release').value,theaterOrder:$('theater-order').value};
 if(route.view==='foryou')state.foryou={media:pickMedia,genre:pickGenre,year:pickYear,services:[...pickServices]};
 if(route.view==='watchlist')state.watchlist={tab:wlTab,filters:{...watchFilters}};
 if(route.view==='calendar')state.calendar={mode:calendarMode,display:calendarDisplay,filters:{...calendarFilters}};
 if(route.view==='actor'&&$('actor-media'))state.actor={media:$('actor-media').value,sort:$('actor-sort').value,
  search:$('actor-search').value,appearances:$('actor-appearances')?.checked||false,limit:Number($('actor-more').dataset.limit)};
 if(route.view==='detail'&&$('episode-season'))state.episodeSeason=$('episode-season').value;
 if(route.view==='sports'&&document.querySelector('[data-sport-league]')){
  const get=selector=>$('sports-list').querySelector(selector);
  state.sports={league:get('[data-sport-league]').value,service:get('[data-sport-provider]').value,
   localOnly:get('[data-local-only]').checked,showAll:get('[data-show-all-games]')?.getAttribute('aria-pressed')==='true',favoritesOnly:get('[data-favorites]').getAttribute('aria-pressed')==='true'};
 }
 return state;
}
function saveNavigation(persist=false){
 if(!navigationEntry)return;
 const snapshot=captureView();
 navigationSnapshots.set(navigationEntry.navigationId,snapshot);
 if(persist&&history.state?.navigationId===navigationEntry.navigationId){
  history.replaceState({...navigationEntry,snapshot},'');
 }
}
function restoreFilters(state){
 if(state.browse){
  const b=state.browse,search=$('home-search-input');
  if(service!==b.service||kind!==b.kind||genre!==b.genre||when!==b.when||network!==b.network||scope!==b.scope||search.value!==b.query||$('theater-release').value!==b.theaterRelease||$('theater-order').value!==b.theaterOrder)homeLoaded=false;
  ({service,kind,genre,when,network,scope}=b);
  if(b.theaterRelease)$('theater-release').value=b.theaterRelease;
  if(b.theaterOrder)$('theater-order').value=b.theaterOrder;
  search.value=b.query;$('home-search-clear').hidden=!b.query;$('browse-controls').hidden=b.controlsHidden;
 }
 if(state.foryou){({media:pickMedia,genre:pickGenre,year:pickYear,services:pickServices}=state.foryou);pickServices=[...pickServices];}
 if(state.watchlist){
  wlTab=state.watchlist.tab;watchFilters={...state.watchlist.filters};
  for(const [id,field] of Object.entries(watchControls))$(id).value=watchFilters[field];
 }
 if(state.calendar){
  ({mode:calendarMode,display:calendarDisplay,filters:calendarFilters}=state.calendar);
  calendarFilters={...calendarFilters};
  for(const [id,field] of Object.entries(calendarControls))if(id!=='calendar-month')$(id).value=calendarFilters[field];
  $('calendar-saved').checked=calendarFilters.saved;
 }
}
function showHistoryDialog(dialog,open){
 if(!managedDialogs.has(dialog)){
  managedDialogs.add(dialog);
  dialog.addEventListener('close',()=>{
   if(!dialog.open&&navigationEntry?.dialog&&dialogOpeners.get(navigationEntry.navigationId)?.dialog===dialog)history.back();
  });
 }
 const current=dialogOpeners.get(navigationEntry.navigationId);
 if(current?.dialog!==dialog){
  saveNavigation(true);
  navigationEntry={...newNavigationEntry(route,navigationEntry.depth+1),dialog:true};
  dialogOpeners.set(navigationEntry.navigationId,{dialog,open});
  history.pushState(navigationEntry,'',routeHash(route));
 }
 open();
}
function showRoute(next,push=true,destination=null){
 const previous=navigationEntry;
 if(push){
  if(navigationEntry&&!navigationEntry.dialog&&Object.keys(next).every(key=>route[key]===next[key])&&Object.keys(route).length===Object.keys(next).length)return;
  saveNavigation(true);
  navigationEntry=newNavigationEntry(next,(previous?.depth||0)+1);
  history.pushState(navigationEntry,'',routeHash(next));
 }else navigationEntry=destination||newNavigationEntry(next,0);
 const restoreDialog=dialogOpeners.get(navigationEntry.navigationId);
 const reopen=restoreDialog?.dialog.isConnected?restoreDialog:null;
 const priorDialog=previous&&dialogOpeners.get(previous.navigationId)?.dialog;
 if(priorDialog?.open&&priorDialog!==reopen?.dialog)priorDialog.close();
 if(route.view==='sports'&&next.view!=='sports')$('sports-list').querySelector('dialog[open]')?.close();
 const state=navigationSnapshots.get(navigationEntry.navigationId)||navigationEntry.snapshot||{};
 const samePage=previous&&(previous.dialog||navigationEntry.dialog)&&routeHash(route)===routeHash(next)&&route.gameId===next.gameId;
 if(samePage){
  if(reopen&&!reopen.dialog.open)reopen.open();
  return;
 }
 restoreFilters(state);
 route=next;detailSequence.next();actorSequence.next();
 document.querySelectorAll('main.view').forEach(el=>{const active=el.id==='v-'+next.view;el.hidden=!active;el.inert=!active;});
 document.querySelectorAll('.page-back').forEach(button=>{button.hidden=navigationEntry.depth===0;});
 document.querySelectorAll('.bnav-btn').forEach(b=>{const active=b.dataset.action===(next.view==='calendar'?'upcoming':next.view);b.classList.toggle('on',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
 let rendered;
 if(next.view==='home'){
  renderHomeDashboard();
  if(!state.scroll)document.querySelector(scrollSelectors.home).scrollTop=0;
 }else if(next.view==='browse'){
  void loadBrowseProviderLogos();
  if(next.mode==='trending'&&!state.browse){
   service=catalogPersonal().length?'mine':'all';when='trend-day';network='all';kind='all';genre='all';reality='exclude';scope='catalog';
   $('home-search-input').value='';$('home-search-clear').hidden=true;$('browse-controls').hidden=false;homeLoaded=false;
  }
  renderServices();
  if(!homeLoaded)rendered=refreshHome();else renderActiveHome();
 }else if(next.view==='detail')rendered=loadDetail(next.key,state.episodeSeason);
 else if(next.view==='actor')rendered=loadActor(next.id,state.actor);
 else if(next.view==='watchlist'){if(next.tab&&!state.watchlist)wlTab=next.tab;renderWatchlist();}
 else if(next.view==='foryou')rendered=openForYou(next,state.foryou);
 else if(next.view==='calendar'){
  if(next.mode&&!state.calendar){calendarMode=next.mode;calendarDisplay='agenda';}
  renderCalendar();
 }else if(next.view==='sports'&&!reopen)rendered=renderSports($('sports-list'),next.provider||'all',next.gameId||null,state.sports,showHistoryDialog);
 void Promise.resolve(rendered).then(()=>{
  if(route!==next)return;
  if(['home','browse','watchlist','foryou'].includes(next.view))void loadPosterTrendIndex();
  const scroller=document.querySelector(scrollSelectors[next.view]);
  if(scroller)scroller.scrollTop=state.scroll||0;
  if(reopen&&!reopen.dialog.open)reopen.open();
  const heading=$('v-'+next.view).querySelector('h1, .back-control');
  if(heading&&!reopen?.dialog.open&&!(next.view==='browse'&&($('home-search-input').value.trim()||document.activeElement===$('home-search-input')))){heading.tabIndex=-1;heading.focus({preventScroll:true});}
 });
}
function goBack(){
 if(navigationEntry?.depth>0)history.back();
 else if(route.view!=='home'){
  const home={view:'home'};
  const entry=newNavigationEntry(home,0);
  history.replaceState(entry,'',routeHash(home));
  showRoute(home,false,entry);
 }
}
function entryRoute(entry){
 const {depth,navigationId,dialog,snapshot,...next}=entry;
 return next;
}
window.addEventListener('popstate',event=>{
 saveNavigation();
 const entry=event.state?.navigationId?event.state:null;
 const next=entry?.view?entryRoute(entry):parseRoute(location.hash);
 showRoute(next,false,entry);
});
window.addEventListener('pagehide',()=>saveNavigation(true));
const startupEntry=history.state?.navigationId&&routeHash(history.state)===location.hash?history.state:newNavigationEntry(initialRoute,Number(history.state?.depth)||0);
history.replaceState(startupEntry,'',routeHash(initialRoute));

function theaterPanelHTML(scope,editing=false){
  const form=!theaterZip||editing;
  if(scope==='home')return (form?
    '<form class="zip-form" data-zip-form="home"><label for="home-zip">ZIP code</label><div class="zip-controls"><input id="home-zip" name="zip" type="text" inputmode="numeric" autocomplete="postal-code" pattern="[0-9]{5}" maxlength="5" required placeholder="12345" value="'+theaterZip+'"><button class="btn-ico" type="submit">Save</button></div></form>':
    '<div class="zip-saved"><span>ZIP <strong>'+theaterZip+'</strong></span><button class="text-button" data-action="change-zip">Change</button><a class="showtime-link" href="'+theaterURL(theaterZip)+'" target="_blank" rel="noopener noreferrer">Showtimes ↗</a></div>');
  return '<h2>Find theaters near you</h2>'+ (form?
    '<form class="zip-form" data-zip-form="'+scope+'"><label for="'+scope+'-zip">US ZIP code</label><div class="zip-controls"><input id="'+scope+'-zip" name="zip" type="text" inputmode="numeric" autocomplete="postal-code" pattern="[0-9]{5}" maxlength="5" required placeholder="Enter ZIP code" value="'+theaterZip+'"><button class="btn-ico" type="submit">Save ZIP</button></div></form>':
    '<p>Theaters near <strong>'+theaterZip+'</strong> <button class="text-button" data-action="change-zip">Change ZIP</button></p><a class="showtime-link" href="'+theaterURL(theaterZip)+'" target="_blank" rel="noopener noreferrer">Find nearby theaters & showtimes ↗</a>');
}
function renderTheaterPanels(){theaterZip=normalizeZip(readJSON('sr_theater_zip',''));document.querySelectorAll('[data-theater-scope]').forEach(panel=>{panel.innerHTML=theaterPanelHTML(panel.dataset.theaterScope);});}
document.addEventListener('submit',event=>{
  const form=event.target.closest('[data-zip-form]');if(!form)return;event.preventDefault();
  const input=form.elements.zip,zip=normalizeZip(input.value);
  if(!zip){input.setCustomValidity('Enter a valid five-digit US ZIP code.');input.reportValidity();return;}
  try{localStorage.setItem('sr_theater_zip',JSON.stringify(zip));localStorage.setItem('sr_sports_zip',JSON.stringify(zip));theaterZip=zip;renderTheaterPanels();
    document.querySelector('[data-theater-scope="'+form.dataset.zipForm+'"] .showtime-link')?.focus();toast('ZIP code saved.');
  }catch{toast('Could not save your ZIP code. Please check browser storage and try again.');}
});
document.addEventListener('input',event=>{if(event.target.matches('[data-zip-form] input'))event.target.setCustomValidity('');});
function ratingControl(item){
 const value=library.ratings[keyOf(item)]||0,key=keyOf(item);
 const half=rating=>`<button type="button" class="rating-half ${rating%1?'left':'right'}" data-action="rate" data-key="${key}" data-stars="${rating}" aria-label="Rate ${esc(item.title)} ${rating} of 5 stars" aria-pressed="${value===rating}" title="${rating} stars"></button>`;
 return `<fieldset class="rating-control rating-inline"><legend class="sr-only">${value?'Your rating: '+value+' of 5':'Rate and mark as seen'}</legend><div class="rating-inline-row"><span class="rating-inline-label">Your rating</span><div class="rating-stars">${[1,2,3,4,5].map(n=>`<span class="rating-star"><span class="rating-star-empty" aria-hidden="true">★</span><span class="rating-star-fill" aria-hidden="true" style="width:${Math.max(0,Math.min(1,value-n+1))*100}%"><span>★</span></span>${half(n-.5)}${half(n)}</span>`).join('')}</div><strong class="rating-inline-value">${value?value+'/5':'—'}</strong></div></fieldset>`;
}
function openRatingDialog(key){
 const item=items.get(key);if(!item)return;
 const dialog=$('rating-dialog');$('rating-dialog-title').textContent=item.title;$('rating-dialog-content').innerHTML=ratingControl(item);
 if(!dialog.open)showHistoryDialog(dialog,()=>dialog.showModal());
}
function rateTitle(key,stars){
 const item=items.get(key),wasSaved=library.watchlist.some(x=>keyOf(x)===key);
 save(updateLibrary(library,'rate',item,stars));calendarLoaded=false;
 const dialog=$('rating-dialog');
 if(dialog.open){$('rating-dialog-content').innerHTML=ratingControl(item);$('rating-dialog-status').textContent='Saved '+stars+'/5 · In Seen It';}
 toast('★ '+stars+'/5 saved · '+item.title+(wasSaved?' moved to Seen It':' marked as seen'));
 if(route.view==='watchlist')renderWatchlist();
 if(route.view==='detail')renderDetailActions();
 if(route.view==='foryou')renderForYou();
 const scope=dialog.open?dialog:$('v-'+route.view);
 scope.querySelectorAll('[data-action="rate"]').forEach(b=>{if(b.dataset.key===key&&Number(b.dataset.stars)===stars)b.focus({preventScroll:true});});
}

function renderDetailActions(){if(!detailItem)return;const target=$('detail-actions');if(!target)return;const key=keyOf(detailItem),saved=library.watchlist.some(x=>keyOf(x)===key),event=resolvedEvent(detailItem,today()),date=event?.date;
  target.innerHTML=`<div class="det-actions">${detailItem.type==='tv'?`<button class="btn-main detail-follow" data-action="detail-follow" data-key="${key}" aria-pressed="${!!library.progress?.[key]?.tracking}">${library.progress?.[key]?.tracking?"<svg class=\"filter-icon green\" viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m5 12 4 4 10-10\"/></svg>":"<svg class=\"filter-icon purple\" viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"2\"/><path d=\"M12 8v8m-4-4h8\"/></svg>"}${library.progress?.[key]?.tracking?'Following':'Follow series'}</button>`:''}<button class="${detailItem.type==='tv'?'btn-ico':'btn-main'}" data-action="watch" data-key="${key}" aria-pressed="${saved}"><svg class="filter-icon blue" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg>${saved?'Remove from watchlist':'Add to watchlist'}</button><button class="btn-ico" data-action="seen" data-key="${key}"><svg class="filter-icon green" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4 10-10"/></svg>Seen It</button><button class="btn-ico" data-action="similar" data-key="${key}"${recommending?' disabled':''}><svg class="filter-icon purple" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 2 6 6 3-6 2-2 6-2-6-6-2 6-3z"/></svg>Find similar titles</button><div class="trailer-calendar-actions">${showMovieJourney(detailItem)?`<button class="btn-ico journey-primary-button" data-action="toggle-movie-journey" aria-controls="movie-journey-dialog" aria-haspopup="dialog">Release timeline</button>`:''}<a class="btn-ico trailer-button" href="${esc(trailerLink(detailItem))}" target="_blank" rel="noopener noreferrer" aria-label="Watch trailer for ${esc(detailItem.title)}">▶ Trailer ↗</a></div></div>${ratingControl(detailItem)}${event?`<p class="data-note">${esc(event.kind==='digital'?'Digital release':event.label)} · ${formatDate(date)}</p>`:''}`;
}
// Keep summaries readable without losing access to the full source text.
function compactSummary(value,limit,label){
 const full=String(value||'').trim();if(!full)return '';
 const text=full.replace(/\s+/g,' ');
 if(text.length<=limit)return '<p class="summary-copy">'+esc(text)+'</p>';
 const window=text.slice(0,limit+1),sentence=Math.max(window.lastIndexOf('. '),window.lastIndexOf('! '),window.lastIndexOf('? '));
 const cut=sentence>=limit*.55?sentence+1:Math.max(window.lastIndexOf(' '),1);
 const lead=text.slice(0,cut).trim(),rest=text.slice(cut).trim();
 return '<div class="compact-summary"><p class="summary-copy">'+esc(lead)+(sentence>=limit*.55?'':'…')+'</p><details class="summary-more"><summary>'+esc(label)+'</summary><div class="summary-expanded">'+rest.split(/(?<=[.!?])\s+(?=[A-Z])/).reduce((a,s,i)=>{if(i%3===0)a.push(s);else a[a.length-1]+=' '+s;return a;},[]).map(p=>'<p>'+esc(p)+'</p>').join('')+'</div></details></div>';
}

async function loadDetail(key,episodeSeason){
  const journey=$('movie-journey');if(journey){journey.innerHTML='';delete journey.dataset.loaded;}
  const request=detailSequence.next();const [media,id]=String(key).split(':');if(!['movie','tv'].includes(media)||!/^\d+$/.test(id))return;
  $('det-inner').innerHTML='<button class="back-control" data-action="back">‹ Back</button><div class="loading">Loading title…</div>';$('det-inner').scrollTop=0;
  try{
    const raw=await api(`/${media}/${id}?language=en-US&append_to_response=credits,keywords,external_ids`);
    if(!detailSequence.current(request))return;detailItem=remember({...items.get(key),...normalize(raw,media)});const item=detailItem;
    const year=item.date?.slice(0,4)||'',duration=media==='movie'&&Number(raw.runtime)>0?Math.floor(raw.runtime/60)+'h '+raw.runtime%60+'m':media==='tv'&&Number(raw.number_of_seasons)>0?raw.number_of_seasons+' season'+(raw.number_of_seasons===1?'':'s'):'';
    const backdrop=image(raw.backdrop_path,'w780');
    $('det-inner').innerHTML=`<div class="title-top">${backdrop?`<img class="title-backdrop" src="${backdrop}" alt="" decoding="async">`:''}<div class="title-top-content"><button class="back-control" data-action="back">‹ Back</button><div class="title-identity"><div class="title-poster">${poster(item)}</div><div class="title-heading"><h1 class="det-title" tabindex="-1">${esc(item.title)}</h1><p class="det-meta">${[year,media==='tv'?'Series':'Movie',duration].filter(Boolean).map(esc).join(' · ')}</p><div class="card-tags">${tags(item)}</div><div class="genres">${(raw.genres||[]).map(g=>`<span class="gtag">${esc(g.name)}</span>`).join('')}</div></div></div></div></div><div class="det-body compact-detail">${compactSummary(raw.overview,350,'Full synopsis')}${raw.next_episode_to_air?.air_date?`<p class="title-next">Next episode · ${esc(formatDate(raw.next_episode_to_air.air_date))} · S${Number(raw.next_episode_to_air.season_number)} E${Number(raw.next_episode_to_air.episode_number)}</p>`:''}<div id="critic-scores" aria-live="polite"><p class="data-note">Loading critic scores…</p></div><h2 class="sec-lbl">Where to watch</h2><div id="detail-offers" aria-live="polite"><p class="data-note">Checking availability…</p></div><div id="detail-actions"></div>${(raw.credits?.cast||[]).length?`<h2 class="sec-lbl">Cast</h2><div class="cast-row">${raw.credits.cast.slice(0,20).map(a=>`<button class="cast-card" data-action="actor" data-id="${Number(a.id)}"><div class="cast-photo">${image(a.profile_path,'w185')?`<img src="${image(a.profile_path,'w185')}" alt="" loading="lazy">`:'🎭'}</div><div class="cast-name">${esc(a.name)}</div><div class="cast-char">${esc(a.character)}</div></button>`).join('')}</div>`:''}</div>`;

    renderDetailActions();if(media==='tv'){document.getElementById('detail-actions').insertAdjacentHTML('afterend','<section id="episode-tracker" class="episode-tracker" aria-label="Episode progress"></section>');renderEpisodeTracker(item,request,episodeSeason);}$('det-inner').querySelector('h1').focus({preventScroll:true});
    // Optional services must never block the primary title or each other.
    loadOffers(item,request);loadScores(item,request);
  }catch(e){if(detailSequence.current(request)){
    const saved=items.get(key);$('det-inner').innerHTML='<button class="back-control" data-action="back">‹ Back</button>'+errorHTML(e.message,'retry-detail');
    if(saved){detailItem=saved;$('det-inner').insertAdjacentHTML('beforeend',`<div class="det-body"><h1 class="det-title">${esc(saved.title)}</h1><p class="data-note">Saved title. Online details are unavailable.</p><div id="detail-actions"></div></div>`);renderDetailActions();}
  }}
}
async function loadOffers(item,request){
 try{
  const d=await api(`/${item.type}/${item.id}/watch/providers`);if(!detailSequence.current(request))return;
  const offers=withVerifiedUSOffers(item,d.results?.[region]||{}),groups=displayOfferGroups(offers);
  const verified=activeVerifiedOffers().filter(x=>keyOf(x)===keyOf(item));
  const logoPath=p=>typeof p?.logo_path==='string'&&/^\/[\w-]+\.(png|jpe?g|webp)$/i.test(p.logo_path)?p.logo_path:'';
  let logos=new Map();
  const safeWatch=p=>{const offer=verified.find(x=>Number(x.provider_id)===Number(p.provider_id));try{const u=new URL(offer?.url);return u.protocol==='https:'?u.href:'';}catch{return '';}};
  const render=()=>{
   if(!detailSequence.current(request))return;
   const target=$('detail-offers');
   target.innerHTML=groups.map(({kind:key,label,services})=>`<section class="offer-group"><h3>${label}</h3><div class="provs provider-tiles">${services.map(g=>{const p=g.primary;
    const src=image(logoPath(p)||logos.get(Number(p.provider_id)),'w92'),url=key==='flatrate'?g.providers.map(safeWatch).find(Boolean)||'':'';
    const contents=(src?`<img class="provider-art" src="${src}" alt="" width="40" height="40" loading="lazy" decoding="async">`:'')+`<span class="provider-tile-copy"><strong>${esc(g.name)}</strong>${g.detail?`<small>${esc(g.detail)}</small>`:''}</span>`+(url?'<span class="provider-arrow" aria-hidden="true">↗</span>':'');
    return url?`<a class="provider-tile" href="${esc(url)}" target="_blank" rel="noopener noreferrer" aria-label="Watch on ${esc(g.name)}">${contents}</a>`:`<span class="provider-tile">${contents}</span>`;
   }).join('')}</div></section>`).join('')||'<p class="data-note">No US streaming offers listed.</p>';
   target.querySelectorAll('.provider-art').forEach(img=>{const fallback=()=>img.remove();img.addEventListener('error',fallback,{once:true});if(img.complete&&!img.naturalWidth)fallback();});
  };
  render();
  // Verified availability overrides may lack image metadata. Reuse the public provider catalog only when needed.
  if(groups.some(g=>g.services.some(s=>!logoPath(s.primary)&&s.primary.provider_id))){
   try{const catalog=await api(`/watch/providers/${item.type}?watch_region=US`);logos=new Map((catalog.results||[]).filter(p=>logoPath(p)).map(p=>[Number(p.provider_id),logoPath(p)]));render();}catch{}
  }
 }catch(e){if(detailSequence.current(request))$('detail-offers').innerHTML='<p class="data-note error-text">Availability could not be checked. Please retry.</p><button class="text-button" data-action="retry-offers">Retry availability</button>';}
}

function scoreLinks(item,ratings){
  const title=encodeURIComponent(item.title);
  const imdbId=item.external_ids?.imdb_id||item.imdb_id;
  const tomatoesPath=ratings.find(r=>r.source==='tomatoes'&&/^\/(m|tv)\/[\w-]+\/?$/.test(r.url))?.url;
  const metacriticPath=ratings.find(r=>r.source==='metacritic'&&/^\/(movie|tv)\/[\w-]+\/?$/.test(r.url))?.url;
  const tomatoes='https://www.rottentomatoes.com'+(tomatoesPath||'/search?search='+title);
  return {
    imdb:'https://www.imdb.com'+(/^tt\d+$/.test(imdbId)?`/title/${imdbId}/`:'/find/?q='+title),
    tomatoes,
    tomatoesaudience:tomatoes,
    metacritic:'https://www.metacritic.com'+(metacriticPath||`/search/${title}/`)
  };
}
async function loadScores(item,request){
  try{const d=await json(`/api/ratings?id=${item.id}&type=${item.type}`);if(!detailSequence.current(request))return;
    const icons={imdb:'⭐',tomatoes:'🍅',tomatoesaudience:'🍿',metacritic:'Ⓜ'};
    const names={imdb:['IMDb','/10',10],tomatoes:['Rotten Tomatoes','%',100],tomatoesaudience:['RT Audience','%',100],metacritic:['Metacritic','/100',100]};
    const ratings=d.ratings||[];
    const scores=ratings.filter(r=>names[r.source]&&r.value!==null&&r.value!==''&&Number.isFinite(Number(r.value))&&Number(r.value)>=0&&Number(r.value)<=names[r.source][2]);
    const links=scoreLinks(item,ratings);
    $('critic-scores').innerHTML=scores.length?`<div class="scores-row">${scores.map(r=>`<a class="score-pill score-${r.source}" href="${esc(links[r.source])}" target="_blank" rel="noopener noreferrer"><span class="score-icon" aria-hidden="true">${icons[r.source]}</span><span><span class="sp-lbl">${names[r.source][0]} <span aria-hidden="true">↗</span></span><span class="sp-val">${esc(r.value)}<small>${names[r.source][1]}</small></span></span></a>`).join('')}</div>`:'';
  }catch{if(detailSequence.current(request))$('critic-scores').innerHTML='<p class="data-note">Critic scores are temporarily unavailable.</p><button class="text-button" data-action="retry-scores">Retry scores</button>';}
}
async function loadActor(id,state){
 const request=actorSequence.next();$('actor-inner').innerHTML='<button class="back-control" data-action="back">‹ Back</button><div class="loading">Loading actor…</div>';$('actor-inner').scrollTop=0;
 try{
  const [person,credits]=await Promise.all([api(`/person/${Number(id)}`),api(`/person/${Number(id)}/combined_credits`)]);if(!actorSequence.current(request))return;
  const byTitle=new Map();
  for(const raw of (credits.cast||[]).filter(isEnglish)){const item=normalize(raw,raw.media_type);if(!item)continue;const key=keyOf(item),prior=byTitle.get(key);if(!prior)byTitle.set(key,{...item,roles:item.character?[item.character]:[]});else if(item.character&&!prior.roles.includes(item.character))prior.roles.push(item.character);}
  const films=[...byTitle.values()];let limit=state?.limit||24;
  const appearance=x=>/\b(world premiere|red carpet|making of|behind the scenes)\b/i.test(x.title)||x.roles.length>0&&x.roles.every(r=>/^(?:self|himself|herself|themselves)(?:\b|\s|$)/i.test(r.trim()));
  const known=films.filter(x=>!appearance(x)&&x.poster&&x.date&&x.date<=today()).sort((a,b)=>(Number(b.popularity)||0)-(Number(a.popularity)||0)).slice(0,8);
  const age=person.birthday&&/^\d{4}-\d{2}-\d{2}$/.test(person.birthday)?Math.max(0,Number((person.deathday||today()).slice(0,4))-Number(person.birthday.slice(0,4))-Number((person.deathday||today()).slice(5)<person.birthday.slice(5))):null;
  const knownCards=known.map(raw=>{const item=remember(raw);return '<button class="actor-known-card" data-action="detail" data-key="'+keyOf(item)+'"><img src="'+image(item.poster,'w342')+'" alt="" loading="lazy" decoding="async"><strong>'+esc(item.title)+'</strong><small>'+esc(item.date.slice(0,4))+'</small></button>';}).join('');
  $('actor-inner').innerHTML=`<button class="back-control" data-action="back">‹ Back</button><section class="person-header compact-person"><div class="person-portrait">${image(person.profile_path,'w185')?`<img src="${image(person.profile_path,'w185')}" alt="" decoding="async">`:'<span aria-hidden="true">🎭</span>'}</div><div class="person-identity"><p class="person-eyebrow">${esc(person.known_for_department||'Film & television')}</p><h1 tabindex="-1">${esc(person.name)}</h1>${person.birthday?`<p class="person-fact">Born ${esc(formatDate(person.birthday))}${age!==null?' · '+(person.deathday?'Age at death ':'Age ')+age:''}</p>`:''}${person.place_of_birth?`<p class="person-fact">${esc(person.place_of_birth)}</p>`:''}<p class="person-fact">${films.length} English-language screen credits</p></div></section>${person.biography?`<section class="actor-bio" aria-label="Biography">${compactSummary(person.biography,300,'Read more')}</section>`:''}${knownCards?'<section class="actor-known"><h2>Known for</h2><div class="actor-known-row">'+knownCards+'</div></section>':''}<div class="filmography-header"><h2>Filmography</h2><span id="actor-credit-count" aria-live="polite"></span></div><div class="actor-quick" role="group" aria-label="Filmography type">${[['all','All'],['movie','Movies'],['tv','Series'],['upcoming','Upcoming']].map(([value,label])=>`<button type="button" data-actor-media="${value}" aria-pressed="${value==='all'}">${label}</button>`).join('')}</div><div class="actor-filters"><label><span class="sr-only">Credit type</span><select id="actor-media"><option value="all">All credits</option><option value="movie">Movies</option><option value="tv">Series</option><option value="upcoming">Upcoming</option></select></label><label><span class="sr-only">Sort credits</span><select id="actor-sort"><option value="newest">Newest</option><option value="popular">Popular</option><option value="oldest">Oldest</option></select></label><label class="actor-search"><span class="sr-only">Find a title</span><input id="actor-search" type="search" placeholder="Find a title…" maxlength="100"></label></div><label class="actor-appearance"><input id="actor-appearances" type="checkbox"> Include self appearances &amp; specials</label><div class="actor-credits" id="actor-credits"></div><button type="button" class="text-button actor-more" id="actor-more" hidden>Load more</button>`;
  if(state){$('actor-media').value=state.media;$('actor-sort').value=state.sort;$('actor-search').value=state.search;$('actor-appearances').checked=!!state.appearances;}
  const render=()=>{
   if(!actorSequence.current(request))return;
   $('actor-more').dataset.limit=String(limit);
   const media=$('actor-media').value,sort=$('actor-sort').value,q=$('actor-search').value.trim().toLowerCase();
   $('actor-inner').querySelectorAll('[data-actor-media]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.actorMedia===media)));
   const rows=films.filter(x=>($('actor-appearances').checked||!appearance(x))&&(media==='all'||x.type===media||media==='upcoming'&&x.date>today())&&(!q||x.title.toLowerCase().includes(q)||x.roles.some(r=>r.toLowerCase().includes(q)))).sort((a,b)=>sort==='popular'?(Number(b.popularity)||0)-(Number(a.popularity)||0)||b.date.localeCompare(a.date):sort==='oldest'?(a.date||'9999').localeCompare(b.date||'9999'):b.date.localeCompare(a.date));
   $('actor-credit-count').textContent=rows.length+' credits';$('actor-more').hidden=rows.length<=limit;
   $('actor-credits').innerHTML=rows.slice(0,limit).map(raw=>{const item=remember(raw),src=image(item.poster,'w154'),meta=[item.date.slice(0,4),item.type==='tv'?'Series':'Movie',library.seen.some(x=>keyOf(x)===keyOf(item))?'Seen':''].filter(Boolean).join(' · ');return `<button class="actor-credit" data-action="detail" data-key="${keyOf(item)}">${src?`<img src="${src}" alt="" width="58" height="87" loading="lazy" decoding="async">`:'<span class="actor-credit-placeholder" aria-hidden="true">▦</span>'}<span class="actor-credit-text"><strong>${esc(item.title)}</strong><small>${esc(meta)}</small>${item.date>today()?'<span class="actor-upcoming">Upcoming · '+esc(formatDate(item.date))+'</span>':''}${raw.roles.length?`<span class="actor-role">${esc(raw.roles.join(' / '))}</span>`:''}</span><span class="actor-credit-arrow" aria-hidden="true">›</span></button>`;}).join('')||'<p class="empty">No matching credits.</p>';
  };
  for(const id of ['actor-media','actor-sort','actor-search','actor-appearances'])$(id).addEventListener(id==='actor-search'?'input':'change',()=>{limit=24;render();});
  $('actor-inner').querySelectorAll('[data-actor-media]').forEach(b=>b.addEventListener('click',()=>{$('actor-media').value=b.dataset.actorMedia;limit=24;render();}));
  const bio=$('actor-inner').querySelector('.actor-bio .summary-more');if(bio)bio.addEventListener('toggle',()=>{bio.querySelector('summary').textContent=bio.open?'Read less':'Read more';});
  $('actor-more').addEventListener('click',()=>{limit+=24;render();});render();$('actor-inner').querySelector('h1').focus({preventScroll:true});
 }catch(e){if(actorSequence.current(request))$('actor-inner').innerHTML='<button class="back-control" data-action="back">‹ Back</button>'+errorHTML(e.message,'retry-actor');}
}

let metadataEpoch=accountState.epoch;
let watchFilters={query:'',type:'all',service:'all',status:'all',sort:'added'},watchMetadata=new Map(),watchPageLimit=36,watchViewSignature='',watchMetadataRun=null;
function watchlistTitles(){return wlTab==='tracking'?Object.values(library.progress||{}).filter(p=>p.tracking).map(p=>p.item):library[wlTab]||[];}
function renderWatchlist(){
 document.querySelectorAll('[data-action="wl-tab"]').forEach(b=>{b.classList.toggle('on',b.dataset.tab===wlTab);b.setAttribute('aria-pressed',b.dataset.tab===wlTab);});
 const titles=watchlistTitles().map(x=>{const meta=watchMetadata.get(keyOf(x));return {...x,...(meta?._checkedAt&&Date.now()-meta._checkedAt<300000?meta:{})};});
 const filtered=filterWatchlist(titles,library,watchFilters);
 const signature=JSON.stringify([accountState.epoch,wlTab,watchFilters]);if(signature!==watchViewSignature){watchViewSignature=signature;watchPageLimit=36;}
 const displayed=filtered.slice(0,watchPageLimit);$('wl-more').hidden=filtered.length<=displayed.length;
 $('wl-count').textContent=`${filtered.length} of ${titles.length} titles`;
 $('wl-grid').innerHTML=displayed.map(item=>{
  const progress=library.progress?.[keyOf(item)];
  const rating=library.ratings[keyOf(item)]||0,watched=Object.values(progress?.episodes||{}).filter(Boolean).length,next=item.next_episode_to_air;
  const providers=(item.subscriptionServices||[]).map(id=>serviceDefinitions.find(s=>s.id===id)?.label).filter(Boolean);
  const stars=[1,2,3,4,5].map(n=>'<span class="wl-star"><span>★</span><span class="wl-star-fill" style="width:'+Math.max(0,Math.min(1,rating-n+1))*100+'%">★</span></span>').join('');
  return `<div class="wl-card-wrap">${card(item)}<div class="wl-card-extra">${providers.length?'<div class="wl-provider">'+providers.map(name=>esc(name)).join(' · ')+'</div>':''}${progress?.tracking?'<p class="wl-progress">'+watched+' episodes watched</p>':''}${next?.air_date>=today()?'<p class="wl-next">Next: '+esc(formatDate(next.air_date))+'</p>':hasNewEpisodes(item,library)?'<p class="wl-next">New episodes</p>':''}<button class="wl-rating-button" data-action="open-rating" data-key="${keyOf(item)}" aria-label="Rate ${esc(item.title)}"><span class="wl-stars" aria-hidden="true">${stars}</span><span>${rating?rating+'/5':'Rate'}</span></button><button class="wl-seen-button" data-action="${wlTab==='seen'?'remove-seen':'seen'}" data-key="${keyOf(item)}"><svg class="filter-icon green" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4 10-10"/></svg>${wlTab==='seen'?'Remove':'Seen It'}</button></div></div>`;
 }).join('')||'<div class="empty">No titles match. Try another filter or search for a title to save.</div>';
 const requiresMetadata=watchFilters.service!=='all'||['available','new'].includes(watchFilters.status)||watchFilters.sort==='release';
 const candidates=requiresMetadata?titles.filter(x=>(!watchFilters.query||x.title.toLowerCase().includes(watchFilters.query.toLowerCase()))&&(watchFilters.type==='all'||x.type===watchFilters.type)):displayed;
 void refreshWatchMetadata(candidates);
}
async function refreshWatchMetadata(titles){
 const epoch=accountState.epoch;
 if(watchMetadataRun?.epoch===epoch)return;
 const missing=titles.filter(x=>{const meta=watchMetadata.get(keyOf(x));return !meta||Date.now()-(meta._checkedAt||0)>300000;});
 if(!missing.length)return;
 const run={epoch};watchMetadataRun=run;$('wl-status').textContent='Checking availability…';
 try{
  await mapLimit(missing,4,async item=>{
   if(accountState.epoch!==epoch||route.view!=='watchlist')return;
   const key=keyOf(item);
   try{const [d,offers]=await Promise.all([api(`/${item.type}/${item.id}?append_to_response=keywords`),api(`/${item.type}/${item.id}/watch/providers`)]);if(accountState.epoch!==epoch)return;
    const us=withVerifiedUSOffers(item,offers.results?.US||{}),subscriptionServices=serviceDefinitions.filter(s=>!['all','theaters'].includes(s.id)&&pickSubscriptionOffers(us,[s.id]).length).map(s=>s.id);
    watchMetadata.set(key,{...normalize(d,item.type),subscriptionServices,_checkedAt:Date.now()});
   }catch{if(accountState.epoch===epoch)watchMetadata.set(key,{availabilityUnknown:true,_checkedAt:Date.now()});}
  });
 }finally{if(watchMetadataRun===run){watchMetadataRun=null;if(accountState.epoch===epoch){$('wl-status').textContent='';if(route.view==='watchlist')renderWatchlist();}}}
}

function renderActiveHome(){
 renderHomeDashboard();
 if($('home-search-input').value.trim()){
  const found=visibleTitles(searchResults).sort((a,b)=>(b.popularity||0)-(a.popularity||0)).slice(0,30);$('count-lbl').textContent=`${found.length} matches`;
  $('grid').innerHTML=found.map(item=>{remember(item);return `<button class="search-result" data-action="detail" data-key="${keyOf(item)}">${searchPoster(item)}<span class="info"><strong>${esc(item.title)}</strong><span class="data-note">${esc(item.date.slice(0,4)||'Year unknown')} · ${item.type==='tv'?'Series':'Movie'}</span><p id="offers-${keyOf(item).replace(':','-')}">${esc(searchOfferText.get(keyOf(item))||'Checking offers…')}</p></span></button>`;}).join('')||'<div class="empty">No matching titles.</div>';
 }else if(homeLoaded){$('grid').innerHTML=service==='theaters'?renderTheaterGrid(visibleTitles(results)):visibleTitles(results).map(card).join('');$('count-lbl').textContent=$('count-lbl').textContent.replace(/^\d+ titles/,visibleTitles(results).length+' titles');}
}
let episodeSequence=0,episodeItems=[];
function renderEpisodeTracker(item,request,episodeSeason){
 const target=$('episode-tracker');if(!target)return;
 const seasons=(item.seasons||[]).filter(s=>s.season_number>0),selected=seasons.some(s=>String(s.season_number)===episodeSeason)?Number(episodeSeason):item.last_episode_to_air?.season_number||seasons.find(s=>s.air_date<=today())?.season_number||1;
 target.innerHTML=`<h2>Episode progress</h2><label class="follow-series"><input type="checkbox" data-follow-series="${keyOf(item)}" ${library.progress?.[keyOf(item)]?.tracking?'checked':''}> Follow this series</label>${seasons.length?`<label for="episode-season">Season<select id="episode-season">${seasons.map(s=>`<option value="${s.season_number}" ${s.season_number===selected?'selected':''}>Season ${s.season_number}</option>`).join('')}</select></label><button class="text-button" data-action="episodes-caught-up" data-key="${keyOf(item)}">Mark aired episodes watched</button><p id="episode-summary" role="status"></p><progress id="episode-progress" max="1" value="0" aria-label="Season progress"></progress><div id="episode-list"></div>`:'<p>No season details are available yet.</p>'}`;
 if(seasons.length){$('episode-season').addEventListener('change',()=>loadEpisodeSeason(item,Number($('episode-season').value),request));void loadEpisodeSeason(item,selected,request);}
}
async function loadEpisodeSeason(item,season,request){
 const run=++episodeSequence,epoch=accountState.epoch;$('episode-list').innerHTML='<p>Loading episodes…</p>';episodeItems=[];document.querySelector('[data-action="episodes-caught-up"]').disabled=true;
 try{const data=await api(`/tv/${item.id}/season/${season}`);if(run!==episodeSequence||!detailSequence.current(request)||epoch!==accountState.epoch)return;
  episodeItems=(data.episodes||[]).filter(e=>e.episode_number>0).map(e=>({...e,season_number:season}));renderEpisodes(item);
 }catch{if(run===episodeSequence&&detailSequence.current(request))$('episode-list').innerHTML='<p>Could not load episodes. Choose the season again to retry.</p>';}
}
function renderEpisodes(item){
 if(!$('episode-list'))return;const bulk=document.querySelector('[data-action="episodes-caught-up"]');if(bulk)bulk.disabled=!episodeItems.some(e=>e.air_date&&e.air_date<=today());const watched=library.progress?.[keyOf(item)]?.episodes||{};
 const count=episodeItems.filter(e=>watched[e.season_number+':'+e.episode_number]).length;
 $('episode-summary').textContent=`${count} of ${episodeItems.length} episodes watched`;
 const bar=$('episode-progress');if(bar){bar.max=Math.max(1,episodeItems.length);bar.value=count;}
 $('episode-list').innerHTML=episodeItems.map(e=>{const aired=e.air_date&&e.air_date<=today(),ep=e.season_number+':'+e.episode_number;return `<label class="episode-row"><input type="checkbox" data-episode="${ep}" data-key="${keyOf(item)}" ${watched[ep]?'checked':''} ${!aired?'disabled':''}><span class="episode-number" aria-hidden="true">${String(e.episode_number).padStart(2,'0')}</span><span class="episode-copy"><strong>E${e.episode_number} · ${esc(e.name||'Episode '+e.episode_number)}</strong><small>${e.air_date?formatDate(e.air_date):'Date unannounced'}</small></span></label>`;}).join('');
}
let calendarPlans=new Map(),digitalQuotes=new Map();
let calendarEntries=[],calendarPage=0,calendarTotalPages=1,calendarBusy=false,calendarLoaded=false,calendarRun=0,calendarCheckedAt=0,calendarCheckedDay='';
let calendarFilters={month:today().slice(0,7),service:'all',type:'all',stage:'all',saved:false};
let calendarMode='all',calendarDisplay='agenda',journeyItem=null,journeyRun=0,personalGames=null,personalGamesPending=false,personalGamesRun=0,personalGamesError=false,personalGamesTime=0;
function getPersonalCalendarEntries(){
 const saved=new Set([...library.watchlist,...Object.values(library.progress||{}).filter(p=>p.tracking).map(p=>p.item)].filter(Boolean).map(keyOf));
 const todayDate=today(),week=calendarMode==='week',tonight=calendarMode==='tonight',until=tonight?todayDate:week?shiftedDate(todayDate,6):null;
 const entries=personalEntries(calendarEntries,saved,personal,calendarMode,todayDate,until).filter(e=>week||tonight||e.date.slice(0,7)===calendarFilters.month);
 const games=(personalGames||[]).map(e=>({...e,date:localDay(e.start)})).filter(e=>e.date>=todayDate&&(week||tonight?e.date<=until:e.date.slice(0,7)===calendarFilters.month));
 return [...entries.map(e=>({...e,category:'title'})),...games.map(e=>({...e,category:'sport'}))].sort((a,b)=>a.date.localeCompare(b.date)||(a.start||'').localeCompare(b.start||'')||(a.item?.title||a.title).localeCompare(b.item?.title||b.title));
}
async function loadPersonalGames(){
 if(personalGamesPending||!personal.favorites.length)return;
 personalGamesPending=true;personalGamesError=false;const run=++personalGamesRun;
 try{const games=await personalSports(personal);if(run===personalGamesRun){personalGames=games;personalGamesTime=Date.now();}}
 catch{if(run===personalGamesRun){personalGames=[];personalGamesError=true;personalGamesTime=Date.now();}}
 finally{if(run===personalGamesRun){personalGamesPending=false;if(route.view==='calendar')renderCalendar();}}
}

const journeyIcons={
 theater:'<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 5v14m8-14v14M3 9h5m8 0h5M3 15h5m8 0h5"/></svg>',
 digital:'<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><rect x="3" y="4" width="18" height="14" rx="2"/><path d="M8 22h8m-4-4v4m-2-14 5 3-5 3z"/></svg>',
 streaming:'<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3z"/></svg>'
};
const shortReleaseDate=date=>date?new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'}):'TBA';
function calendarDateHeading(date){
 const d=new Date(date+'T12:00:00Z');return '<h2 class="calendar-day"><span class="calendar-date-number">'+d.getUTCDate()+'</span><span>'+esc(d.toLocaleDateString('en-US',{weekday:'long',month:'long',timeZone:'UTC'}))+'</span>'+(date===today()?'<span class="calendar-today">Today</span>':'')+'</h2>';
}
function timelinePreview(item,plan){
 if(!hasReleaseJourney(item,plan))return '';
 return '<button type="button" class="timeline-preview" data-action="movie-journey" data-key="'+keyOf(item)+'" aria-haspopup="dialog" aria-label="Release timeline for '+esc(item.title)+'"><span class="timeline-preview-stages">'+releaseTimelineStages(plan).map(s=>'<span class="timeline-preview-stage stage-'+s.id+'"><span class="timeline-stage-icon">'+journeyIcons[s.id]+'</span><span class="timeline-stage-label">'+esc(s.label)+'</span><strong>'+esc(s.date?shortReleaseDate(s.date):s.status==='Expected'?'Expected':'TBA')+'</strong>'+(s.service?'<small>'+esc(s.service)+'</small>':'')+'</span>').join('')+'</span></button>';
}
function calendarPoster(item){const art=image(item.poster,'w154');return art?'<img class="calendar-poster" src="'+art+'" alt="" loading="lazy" decoding="async">':'<span class="calendar-poster calendar-poster-fallback" aria-hidden="true">'+journeyIcons.theater+'</span>';}

function calendarTrackingButton(item){
 const key=keyOf(item),series=item.type==='tv',active=series?!!library.progress?.[key]?.tracking:library.watchlist.some(x=>keyOf(x)===key);
 const label=series?(active?'Unfollow series':'Follow series'):(active?'Remove from watchlist':'Add to watchlist');
 const icon=active?"<svg class=\"filter-icon green\" viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m5 12 4 4 10-10\"/></svg>":series?"<svg class=\"filter-icon purple\" viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"2\"/><path d=\"M12 8v8m-4-4h8\"/></svg>":"<svg class=\"filter-icon blue\" viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M6 3h12v18l-6-4-6 4z\"/></svg>";
 return '<button type="button" class="calendar-add-button calendar-track-button" data-action="calendar-track" data-key="'+esc(key)+'" aria-pressed="'+active+'" aria-label="'+label+'" title="'+label+'">'+icon+'</button>';
}
function trackCalendarTitle(key){
 const item=calendarEntries.find(e=>keyOf(e.item)===key)?.item||calendarPlans.get(Number(key.split(':')[1]))?.item;
 if(!item)return;
 if(item.type==='tv'){const next=setEpisodeProgress(library,item,[]);next.progress[key].tracking=!library.progress?.[key]?.tracking;save(next);toast(next.progress[key].tracking?'Following series.':'Series unfollowed.');}
 else{save(updateLibrary(library,'watch',item));toast('Watchlist updated.');}
 renderCalendar();
 const button=[...document.querySelectorAll('[data-action="calendar-track"]')].find(b=>b.dataset.key===key&&!b.closest('[hidden]'));button?.focus({preventScroll:true});
}

function calendarTitleCard(e){
 const plan=e.item.type==='movie'?calendarPlans.get(e.item.id)?.plan:null,serviceName=['digital','theaters'].includes(e.service)?'':serviceDefinitions.find(s=>s.id===e.service)?.label;
 const label=e.kind==='digital'?'Digital release':e.label;
 const preview=timelinePreview(e.item,plan);
 const stages={theater:'Theaters',digital:'Digital',streaming:'Streaming',episode:'Episode',season:'Season'};
 return '<article class="calendar-entry'+(preview?' has-timeline':'')+'"><div class="calendar-card-main">'+calendarPoster(e.item)+'<div class="calendar-card-copy"><div class="calendar-card-meta"><span class="calendar-stage-chip stage-'+esc(e.kind)+'">'+esc(stages[e.kind]||'Release')+'</span>'+(serviceName?'<span class="calendar-service-name">'+esc(serviceName)+'</span>':'')+'</div><button class="calendar-title text-button" data-action="calendar-detail" data-key="'+esc(e.key)+'" aria-label="'+esc(e.item.title)+'">'+esc(e.item.title)+'</button><p>'+esc(label)+'</p></div>'+calendarTrackingButton(e.item)+'</div>'+preview+'</article>';
}
function timelineMovieCard({item,plan}){
 return '<article class="timeline-movie-card"><div class="timeline-movie-main">'+calendarPoster(item)+'<div><button class="calendar-title text-button" data-action="journey-movie-detail" data-key="'+keyOf(item)+'">'+esc(item.title)+'</button><p>'+esc(plan.theaterDate&&calendarFilters.stage==='theater'?'US theatrical · '+formatDate(plan.theaterDate):plan.streaming.length||plan.expected?journeyDestination(plan):'')+'</p></div>'+calendarTrackingButton(item)+'</div>'+timelinePreview(item,plan)+'</article>';
}
function renderTimelineCalendar(){
 const saved=new Set([...library.watchlist,...Object.values(library.progress||{}).filter(p=>p.tracking).map(p=>p.item)].filter(Boolean).map(keyOf)),now=today();
 const inRange=d=>!!d&&(calendarMode==='tonight'?d===now:calendarMode==='week'?d>=now&&d<=shiftedDate(now,6):d.slice(0,7)===calendarFilters.month);
 const rows=[...calendarPlans.values()].filter(({item,plan})=>{
  if(!hasReleaseJourney(item,plan))return false;
  if(calendarFilters.stage==='theater'&&!upcomingTheaterInRange(plan,inRange,now))return false;
  if(calendarFilters.stage==='digital'&&!plan.digitalDates.some(d=>d>=now&&inRange(d)))return false;
  if(calendarFilters.stage==='streaming'&&!plan.streaming.some(e=>e.date>=now&&inRange(e.date)&&(calendarFilters.service==='all'||(calendarFilters.service==='mine'?personal.services.includes(e.service):calendarFilters.service===e.service))))return false;
  const dates=[plan.theaterDate,...plan.digitalDates,...plan.streaming.map(e=>e.date)];
  const pending=!plan.streaming.length&&plan.theaterDate>=shiftedDate(now,-42)&&plan.theaterDate<=now&&calendarMode!=='week'&&calendarMode!=='tonight'&&calendarFilters.month===now.slice(0,7);
  if(!dates.some(inRange)&&!pending)return false;
  const services=[...plan.streaming.map(e=>e.service),plan.expected?.service,plan.theaterDate?'theaters':null,plan.digitalDates.length?'digital':null].filter(Boolean);
  if(calendarMode!=='all')return saved.has(keyOf(item))||services.some(s=>personal.services.includes(s));
  return (!calendarFilters.saved||saved.has(keyOf(item)))&&(calendarFilters.service==='all'||(calendarFilters.service==='mine'?services.some(s=>personal.services.includes(s)):services.includes(calendarFilters.service)));
 }).sort((a,b)=>calendarFilters.stage==='theater'?a.plan.theaterDate.localeCompare(b.plan.theaterDate)||a.item.title.localeCompare(b.item.title):([a.plan.theaterDate,...a.plan.digitalDates,...a.plan.streaming.map(e=>e.date)].filter(inRange).sort()[0]||'9999').localeCompare([b.plan.theaterDate,...b.plan.digitalDates,...b.plan.streaming.map(e=>e.date)].filter(inRange).sort()[0]||'9999')||a.item.title.localeCompare(b.item.title));
 $('calendar-timelines').innerHTML=rows.length?'<div class="timeline-movie-grid">'+rows.map(timelineMovieCard).join('')+'</div>':calendarBusy?'<p class="loading">Checking movie releases…</p>':'<p class="empty">No movie timelines match these filters.</p>';
 $('calendar-count').hidden=false;$('calendar-count').textContent=rows.length+' movie timelines';
}

function calendarReleaseType(){return calendarFilters.stage==='episode'?'streaming':calendarFilters.stage;}
function syncCalendarReleaseControls(){
 const stage=calendarReleaseType(),onlyMovies=['theater','digital'].includes(stage),timelines=calendarDisplay==='timelines';
 document.querySelectorAll('[data-calendar-release]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.calendarRelease===stage)));
 $('calendar-stage').closest('label').hidden=true;
 $('calendar-service').closest('label').hidden=onlyMovies;
 $('calendar-type').closest('label').hidden=onlyMovies||timelines;
}
function setCalendarRelease(stage){
 calendarFilters.stage=stage;
 if(['theater','digital'].includes(stage)){calendarFilters.service='all';calendarFilters.type='all';}
 $('calendar-stage').value=stage;$('calendar-service').value=calendarFilters.service;$('calendar-type').value=calendarFilters.type;
 renderCalendar();
}
document.querySelectorAll('[data-calendar-release]').forEach(b=>b.addEventListener('click',()=>setCalendarRelease(b.dataset.calendarRelease)));
$('calendar-reset').addEventListener('click',()=>{calendarFilters.service='all';calendarFilters.type='all';calendarFilters.saved=false;$('calendar-saved').checked=false;setCalendarRelease('all');});
function renderPersonalCalendar(){
 const active=calendarMode!=='all',timelines=calendarDisplay==='timelines';$('calendar-standard').hidden=active||timelines;$('calendar-personal').hidden=!active||timelines;$('calendar-export').hidden=active||timelines;$('personal-calendar-export').hidden=!active||timelines;$('calendar-count').hidden=active&&!timelines;$('calendar-timelines').hidden=!timelines;
 document.querySelectorAll('[data-action="calendar-display"]').forEach(b=>{const on=b.dataset.mode===calendarDisplay;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));});
 $('calendar-standard-controls').hidden=active;$('calendar-month').closest('label').hidden=calendarMode==='week'||calendarMode==='tonight';syncCalendarReleaseControls();
 document.querySelectorAll('[data-action="calendar-mode"]').forEach(b=>{const on=b.dataset.mode===calendarMode;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));});
 if(timelines){renderTimelineCalendar();return;}
 if(!active)return;
 if(personal.favorites.length&&(!personalGames||Date.now()-personalGamesTime>300000)&&!personalGamesPending)void loadPersonalGames();
 const entries=getPersonalCalendarEntries();let last='';
 $('personal-calendar-count').textContent=entries.length+' events'+(calendarMode==='tonight'?' · today':calendarMode==='week'?' · next 7 days':'');
 $('personal-calendar-export').disabled=!entries.length;
 const status=personalGamesPending?'Loading favorite games…':personalGamesError?'Favorite games unavailable. Refresh to retry.':'';
 $('personal-calendar-status').textContent=status;
 $('personal-calendar-list').innerHTML=entries.map(e=>{
  const heading=e.date!==last?calendarDateHeading(e.date):'';last=e.date;
  if(e.category==='sport'){const teams=e.title.split(/\s+vs\.?\s+/i);const title=teams.length===2?teams[1]+' @ '+teams[0]:e.title;const time=new Date(e.start).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});return heading+`<article class="personal-calendar-row"><span class="personal-calendar-icon">★</span><div><button class="text-button calendar-title" data-action="personal-game" data-game-id="${esc(e.id)}">${esc(title)}</button><p>${esc(e.league)} · ${esc(time)}${e.services.length?' · '+esc(e.services.join(' / ')):''}</p></div></article>`;}
  return heading+calendarTitleCard(e);
 }).join('')||((calendarBusy||personalGamesPending)?'<p class="loading">Checking upcoming dates…</p>':'<p class="empty">No matching upcoming events. Save titles, follow series or select favorite teams and services in Settings.</p>');
}
function exportPersonalCalendar(){
 const escapeIcs=x=>String(x||'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
 const stamp=x=>new Date(x).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
 const events=getPersonalCalendarEntries().map(e=>{
 if(e.category==='title')return 'BEGIN:VEVENT'+calendarEvent(e.item,e.date,e).split('BEGIN:VEVENT')[1].split('END:VEVENT')[0]+'END:VEVENT';
 return ['BEGIN:VEVENT','UID:'+e.id+'@streamradar','DTSTAMP:'+stamp(Date.now()),'DTSTART:'+stamp(e.start),'SUMMARY:'+escapeIcs(e.title),'DESCRIPTION:'+escapeIcs([e.league,...e.services].join(' · ')),'END:VEVENT'].join('\r\n');
 });
 download(['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//StreamRadar//Personal Calendar//EN',...events,'END:VCALENDAR',''].join('\r\n'),'streamradar-'+(calendarMode==='tonight'?'tonight':calendarMode==='week'?'week':calendarFilters.month)+'.ics','text/calendar');
}

function filteredCalendarEntries(){
 const saved=new Set([...library.watchlist,...library.seen,...Object.values(library.progress||{}).filter(p=>p.tracking).map(p=>p.item)].map(keyOf));
 const now=today();
 return calendarEntries.filter(e=>
  e.date.slice(0,7)===calendarFilters.month&&
  (calendarFilters.stage==='all'||e.kind===calendarFilters.stage||calendarFilters.stage==='episode'&&e.kind==='season'||calendarFilters.stage==='streaming'&&['episode','season'].includes(e.kind))&&
  (calendarFilters.service==='all'||(calendarFilters.service==='mine'?personal.services.includes(e.service):e.service===calendarFilters.service))&&
  (calendarFilters.type==='all'||(calendarFilters.type==='new-series'?
   e.item.type==='tv'&&e.season===1&&e.date>now&&e.date===e.item.first_air_date:
   e.item.type===calendarFilters.type))&&
  (!calendarFilters.saved||saved.has(keyOf(e.item)))
 ).sort((a,b)=>a.date.localeCompare(b.date)||a.item.title.localeCompare(b.item.title));
}
function renderCalendar(){
 const month=$('calendar-month');if(!month.options.length){month.innerHTML=Array.from({length:4},(_,i)=>{const d=new Date(today()+'T12:00:00Z');d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+i);const value=d.toISOString().slice(0,7);return `<option value="${value}">${d.toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'})}</option>`;}).join('');}
 month.value=calendarFilters.month;
 const entries=filteredCalendarEntries();
 let date='';
 $('calendar-list').innerHTML=entries.map(e=>{const header=e.date!==date?calendarDateHeading(e.date):'';date=e.date;return header+calendarTitleCard(e);}).join('')||(calendarBusy||!calendarLoaded?'':'<p class="empty">No releases match these filters.</p>');
 renderUndatedPlans();
 $('calendar-count').textContent=`${entries.length} events this month`;
 $('calendar-more').hidden=calendarPage>=calendarTotalPages||calendarBusy||(calendarDisplay!=='timelines'&&(calendarMode!=='all'||calendarFilters.type==='new-series'));$('calendar-refresh').disabled=calendarBusy;$('calendar-export').disabled=!entries.length;
 renderPersonalCalendar();
 if((!calendarLoaded||calendarCheckedDay!==today()||Date.now()-calendarCheckedAt>300000)&&!calendarBusy)void loadStreamingCalendar(true);
}
function addCalendarEntry(item,event){
 if(!event?.date||!(event.date.slice(0,7)===calendarFilters.month||(event.date>=today()&&event.date<=shiftedDate(today(),6))))return;
 const key=[keyOf(item),event.date,event.service||'',event.kind,event.season||'',event.episode||''].join('|');
 if(!calendarEntries.some(x=>x.key===key))calendarEntries.push({...event,key,item});
}
async function loadStreamingCalendar(reset=true){
 if(calendarBusy&&!reset)return;calendarBusy=true;const run=++calendarRun,epoch=accountState.epoch;calendarLoaded=true;calendarCheckedAt=Date.now();calendarCheckedDay=today();
 if(reset){calendarEntries=[];calendarPlans.clear();calendarPage=0;personalGames=null;personalGamesRun++;personalGamesPending=false;}const nextPage=calendarPage+1;
 $('calendar-status').textContent='Checking release dates…';renderCalendar();
 try{
  await refreshVerifiedReleases();
  const month=calendarFilters.month,start=month+'-01',end=new Date(Date.UTC(+month.slice(0,4),+month.slice(5,7),0)).toISOString().slice(0,10);
  const range=(query,kind)=>{const q=new URLSearchParams(query);for(const k of ['primary_release_date','release_date','first_air_date','air_date']){if(q.has(k+'.gte'))q.set(k+'.gte',start);if(q.has(k+'.lte')&&!(k==='first_air_date'&&!q.has(k+'.gte')))q.set(k+'.lte',end);}return q;};
  const movieQuery=range(futureMovieQuery({page:nextPage}),'movie');
  let failed=0;
  const movieQueries=[movieQuery,range(catalogQuery({service:'theaters',when:'now',kind:'movie',page:1})),range(catalogQuery({service:'theaters',when:'soon',kind:'movie',page:1}))];
  const allPages=async(path,query)=>{
   const first=await api(path+'?'+query),total=Math.min(Number(first.total_pages)||1,500);
   if(Number(first.total_pages)>500)failed++;
   const rest=await mapLimit(Array.from({length:total-1},(_,i)=>i+2),3,async page=>{if(run!==calendarRun||epoch!==accountState.epoch)return null;const q=new URLSearchParams(query);q.set('page',String(page));try{return await api(path+'?'+q);}catch{failed++;return null;}});
   return {results:[...(first.results||[]),...rest.flatMap(x=>x?.results||[])],total_pages:1};
  };
  const [movieData,theaterData,soonTheaterData]=await Promise.all(movieQueries.map(q=>allPages('/discover/movie',q)));
  if(run!==calendarRun||epoch!==accountState.epoch)return;calendarTotalPages=Math.min(Math.max(movieData.total_pages||1,theaterData.total_pages||1,soonTheaterData.total_pages||1),500);
  const corrections=[...scheduledVerifiedReleases(),...activeVerifiedOffers().filter(x=>x.season||x.start===today())],savedMovies=reset?[...library.watchlist,...library.seen].filter(x=>x.type==='movie'):[];
  const candidates=[...new Map([...[...(movieData.results||[]),...(theaterData.results||[]),...(soonTheaterData.results||[])].map(x=>normalize(x,'movie')),...savedMovies,...corrections.filter(x=>x.type==='movie')].map(x=>[keyOf(x),x])).values()];let lastCalendarPaint=0;
  const moviesTask=mapLimit(candidates,4,async candidate=>{
   if(run!==calendarRun||epoch!==accountState.epoch)return;
   try{const data=await api('/movie/'+candidate.id+'?append_to_response=release_dates'),item=normalize(data,'movie');if(run!==calendarRun||epoch!==accountState.epoch||!isEnglish(item))return;
    calendarPlans.set(item.id,{item,plan:buildReleasePlan(item)});
    for(const event of [...movieStreamingEvents(item,'all',start,31),...movieWindowEvents(item)])addCalendarEntry(item,event);
    if(route.view==='calendar'&&Date.now()-lastCalendarPaint>=120){lastCalendarPaint=Date.now();renderCalendar();}
   }catch{failed++;}
  });
  const seriesTask=(async()=>{if(reset){
   const tracked=[...new Map([...library.watchlist,...library.seen,...Object.values(library.progress||{}).filter(p=>p.tracking).map(p=>p.item)].filter(x=>x.type==='tv').map(x=>[keyOf(x),x])).values()];
   let discovered=[];const todayQuery=upcomingSeasonQuery({service:'all',scope:'originals',kind:'tv',page:1});todayQuery.delete('first_air_date.lte');todayQuery.set('air_date.gte',today());todayQuery.set('air_date.lte',today());
   const seriesQueries=[
    upcomingSeasonQuery({service:'all',scope:'originals',kind:'tv',page:1}),
    todayQuery,
    catalogQuery({type:'tv',service:'all',scope:'originals',when:'soon',kind:'tv',page:1})
   ];
   const loadSeriesPage=async query=>{
    if(run!==calendarRun||epoch!==accountState.epoch)return null;
    try{
     const data=await api('/discover/tv?'+query);
     discovered.push(...(data.results||[]).map(x=>normalize(x,'tv')).filter(Boolean));
     return data;
    }catch{failed++;return null;}
   };
   const firstPages=await Promise.all(seriesQueries.map((q,index)=>loadSeriesPage(index===1?q:range(q))));
   // Bound the scan and flag an incomplete calendar if the source exceeds it.
   const remainingPages=firstPages.flatMap((data,index)=>{
    const total=Number(data?.total_pages)||1,limit=Math.min(total,500);
    if(total>limit)failed++;
    return Array.from({length:limit-1},(_,offset)=>{
     const query=index===1?new URLSearchParams(seriesQueries[index]):range(seriesQueries[index]);query.set('page',String(offset+2));return query;
    });
   });
   await mapLimit(remainingPages,3,loadSeriesPage);
   if(run!==calendarRun||epoch!==accountState.epoch)return;
   const series=[...new Map([...tracked,...discovered,...corrections.filter(x=>x.type==='tv')].map(x=>[keyOf(x),x])).values()];
   await mapLimit(series,3,async candidate=>{
    if(run!==calendarRun||epoch!==accountState.epoch)return;
    try{const item=normalize(await api('/tv/'+candidate.id),'tv');if(run!==calendarRun||epoch!==accountState.epoch||!isEnglish(item)||!eligibleCalendarSeries(item,tracked.some(x=>keyOf(x)===keyOf(item))))return;
     const affiliation=serviceDefinitions.find(s=>!['all','theaters'].includes(s.id)&&matchesOriginalSeries(item,s.id))?.id;
     const source='TMDB episode air date; streaming availability may vary';
     if(item.usSeasonPremiere)addCalendarEntry(item,{...item.usSeasonPremiere,kind:'season',label:'Season '+item.usSeasonPremiere.season+' premiere'});
     const last=item.last_episode_to_air;if(last?.air_date===today()&&last.episode_number>0)addCalendarEntry(item,{date:last.air_date,kind:'episode',season:last.season_number,episode:last.episode_number,label:`S${last.season_number} E${last.episode_number} · ${last.name||'Episode'}`,service:affiliation,source});
     const next=item.next_episode_to_air;if(next?.air_date)addCalendarEntry(item,{date:next.air_date,kind:'episode',season:next.season_number,episode:next.episode_number,label:`S${next.season_number} E${next.episode_number} · ${next.name||'Episode'}`,service:affiliation,source});
     const premiere=upcomingPremiere(item);if(premiere)addCalendarEntry(item,{date:premiere.date,kind:'season',season:premiere.season,label:premiere.season===1?'Series premiere':'Season '+premiere.season+' premiere',service:premiere.service||affiliation,source:premiere.source||'TMDB season air date; streaming availability may vary'});
     const official=item.usSeasonPremiere;
     const airingToday=(item.seasons||[]).filter(s=>s.air_date===today()).map(s=>s.season_number);
     const seasons=[...new Set([next?.season_number,premiere?.season,official?.date>=today()?official.season:null,...airingToday,...(item.seasons||[]).filter(s=>s.air_date>=start&&s.air_date<=end).map(s=>s.season_number),last?.season_number])].filter(n=>n>0);
     for(const season of seasons){
      const data=await api(`/tv/${item.id}/season/${season}`);
      if(run!==calendarRun||epoch!==accountState.epoch)return;
      const episodes=data.episodes||[];
      const count=item.seasons?.find(s=>s.season_number===season)?.episode_count;
      for(const event of calendarSeasonEpisodes(season,count,episodes,next,item.status==='Ended')){
       const sameDay=e=>keyOf(e.item)===keyOf(item)&&e.season===season&&e.date===event.date;
       const officialRelease=official?.season===season&&official.date===event.date?official:null;
       calendarEntries=calendarEntries.filter(e=>!sameDay(e));
       addCalendarEntry(item,{...event,service:officialRelease?.service||affiliation,
        source:[officialRelease?.source,event.source||source].filter(Boolean).join('; ')});
      }
     }
    }catch{failed++;}
   });
  }})();
  await Promise.all([moviesTask,seriesTask]);
  if(run!==calendarRun||epoch!==accountState.epoch)return;
  // Prefer a concrete episode over an equivalent broad season-premiere entry.
  calendarEntries=reconcileCalendarPremieres(calendarEntries);
  calendarPage=nextPage;$('calendar-status').textContent=failed?'Some dates could not be loaded. Refresh to retry.':'';
 }catch{if(run===calendarRun)$('calendar-status').textContent='Could not load release dates. Refresh to retry.';}
 finally{if(run===calendarRun){calendarBusy=false;if(route.view==='calendar')renderCalendar();}}
}
function exportCalendar(){
 const entries=filteredCalendarEntries();
 const events=entries.map(e=>calendarEvent(e.item,e.date,e).split('BEGIN:VEVENT')[1].split('END:VEVENT')[0]);
 download(['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//StreamRadar//Calendar//EN',...events.map(e=>'BEGIN:VEVENT'+e+'END:VEVENT'),'END:VCALENDAR',''].join('\r\n'),'streamradar-'+calendarFilters.month+'.ics','text/calendar');
}

function journeyDestination(plan){
 const next=plan?.streaming.find(e=>e.date>=today())||plan?.streaming.at(-1);
 if(next)return `${next.serviceName} · ${formatDate(next.date)}`;
 if(plan?.expected)return `Likely ${plan.expected.serviceName} · date unannounced`;
 return 'Streaming date unannounced';
}
function renderUndatedPlans(){
 const target=$('calendar-undated');if(!target)return;
 if(calendarFilters.stage==='theater'||calendarFilters.stage!=='all'||['tv','new-series'].includes(calendarFilters.type)){target.innerHTML='';return;}
 const saved=new Set([...library.watchlist,...library.seen,...Object.values(library.progress||{}).filter(p=>p.tracking).map(p=>p.item)].map(keyOf));
 const pending=[...calendarPlans.values()].filter(({item,plan})=>!plan.streaming.length&&plan.theaterDate&&plan.theaterDate>=shiftedDate(today(),-42)&&plan.theaterDate<=shiftedDate(today(),90)&&(!calendarFilters.saved||saved.has(keyOf(item)))&&(calendarFilters.service==='all'||calendarFilters.stage==='theater'||(calendarFilters.service==='mine'?personal.services.includes(plan.expected?.service):plan.expected?.service===calendarFilters.service))).sort((a,b)=>a.plan.theaterDate.localeCompare(b.plan.theaterDate));
 target.innerHTML=pending.length?'<h2 class="timeline-section-heading">Awaiting streaming dates</h2><div class="timeline-movie-grid">'+pending.map(timelineMovieCard).join('')+'</div>':'';
}
let priceRequests=new Map();
async function checkDigitalPrice(id,force=false){
 const hit=digitalQuotes.get(id);if(!force&&hit&&Date.now()-hit.cachedAt<3600000)return hit;
 if(priceRequests.has(id))return priceRequests.get(id);
 const task=json('/api/digital-prices?'+new URLSearchParams({id:String(id)})).catch(()=>({matched:false,status:'unavailable'})).then(quote=>{const saved={...quote,cachedAt:Date.now()};digitalQuotes.set(id,saved);return saved;}).finally(()=>priceRequests.delete(id));priceRequests.set(id,task);return task;
}
function renderMovieJourney(item){
 if(!$('movie-journey-dialog').open||journeyItem?.id!==item.id)return;
 const target=$('movie-journey'),entry=calendarPlans.get(item.id);if(!entry)return;
 const plan=entry.plan,quote=digitalQuotes.get(item.id);
 const stages=releaseTimelineStages(plan);
 const safeUrl=value=>{try{const u=new URL(value);return u.protocol==='https:'?u.href:'';}catch{return '';}};
 target.innerHTML='<ol class="release-timeline enhanced-timeline">'+stages.map(s=>{
  let detail='';
  if(s.id==='digital'){
   detail=(plan.digitalDates.length>1?'<p>'+esc(plan.digitalDates.map(formatDate).join(' · '))+'</p>':'')+'<div class="journey-rental"><strong>'+esc(quote?formatDigitalQuote(quote):'Checking rental price…')+'</strong><div class="journey-rental-actions">'+(quote?.matched&&safeUrl(quote.url)?'<a class="text-button" href="'+esc(safeUrl(quote.url))+'" target="_blank" rel="noopener noreferrer">Apple TV Store ↗</a>':'')+'<button class="text-button" data-action="check-price" data-key="'+keyOf(item)+'">Refresh price</button></div></div>';
  }else if(s.id==='streaming'){
   detail=plan.streaming.length?plan.streaming.map(e=>'<p class="journey-stream-row"><strong>'+esc(e.serviceName)+'</strong><span>'+esc(formatDate(e.date))+'</span></p>').join(''):plan.expected?'<p>'+esc(plan.expected.serviceName)+' · based on studio deal, not confirmed for this film.</p>'+(safeUrl(plan.expected.source)?'<a class="text-button" href="'+esc(safeUrl(plan.expected.source))+'" target="_blank" rel="noopener noreferrer">Source ↗</a>':''):'';
  }
  return '<li class="journey-step stage-'+s.id+'"><span class="journey-step-icon">'+journeyIcons[s.id]+'</span><div class="journey-step-copy"><div class="journey-step-head"><strong>'+esc(s.label)+'</strong><span class="journey-status">'+esc(s.status)+'</span></div><div class="journey-step-date">'+esc(s.date?formatDate(s.date):'Date unannounced')+'</div>'+detail+'</div></li>';
 }).join('')+'</ol>';
}
async function openMovieJourney(item,restoring=false){
 if(!item||!showMovieJourney(item))return;
 if(!restoring&&!$('movie-journey-dialog').open){showHistoryDialog($('movie-journey-dialog'),()=>void openMovieJourney(item,true));return;}
 journeyItem=item;const run=++journeyRun,epoch=accountState.epoch,dialog=$('movie-journey-dialog'),target=$('movie-journey');
 const current=()=>journeyRun===run&&accountState.epoch===epoch&&dialog.open&&journeyItem?.id===item.id;
 $('movie-journey-title').textContent=item.title;$('journey-meta').textContent=[item.date?.slice(0,4),'Movie'].filter(Boolean).join(' · ');
 $('journey-poster').innerHTML=calendarPoster(item);$('journey-details').hidden=route.view==='detail'&&detailItem?.id===item.id;
 target.innerHTML='<p class="loading">Checking release windows…</p>';if(!dialog.open)dialog.showModal();dialog.scrollTop=0;
 try{
  if(!calendarPlans.has(item.id)){const dates=await api('/movie/'+item.id+'/release_dates');if(!current())return;const full={...item,release_dates:dates};calendarPlans.set(item.id,{item:full,plan:buildReleasePlan(full)});}
  if(!current())return;renderMovieJourney(item);
  await checkDigitalPrice(item.id);if(current())renderMovieJourney(item);
 }catch{if(current())target.innerHTML='<p class="empty">Could not load release dates. <button class="text-button" data-action="retry-journey">Retry</button></p>';}
}

const chatCardsPageSize=8;
let chatTurns=[],chatProgress='',chatError='',chatEpoch=-1;

function resetMovieChat(){
 chatTurns=[];chatProgress='';chatError='';$('movie-chat-request').value='';
}
function renderMovieChat(scrollToLatest=false){
 if(chatEpoch!==accountState.epoch){chatEpoch=accountState.epoch;resetMovieChat();}
 const signedIn=Boolean(accountState.user),log=$('movie-chat-log');
 $('movie-chat').hidden=Boolean(route.view==='foryou'&&route.similarKey);
 $('movie-chat-sign-in').hidden=signedIn;
 $('movie-chat-form').hidden=!signedIn;
 $('movie-chat-privacy').hidden=!signedIn;
 $('movie-chat-reset').hidden=!signedIn||!chatTurns.length;
 $('movie-chat-reset').disabled=Boolean(chatProgress);
 $('movie-chat-send').disabled=Boolean(chatProgress);
 $('movie-chat-status').textContent=chatProgress||chatError;
 log.hidden=!signedIn||!chatTurns.length;
 log.innerHTML=chatTurns.map(turn=>`<div class="movie-chat-turn">
  <p class="movie-chat-request">${esc(turn.request)}</p>
  ${turn.reply?`<p class="movie-chat-reply">${esc(turn.reply)}</p>`:''}
 </div>`).join('');
 if(scrollToLatest)log.scrollTop=log.lastElementChild?.offsetTop||0;
 const latest=chatTurns.findLast(turn=>turn.reply);
 const picks=signedIn&&!similarSeed?visibleRecommendationCards(latest?.picks||[]):[];
 const visible=latest?.showAll?picks:picks.slice(0,chatCardsPageSize);
 $('movie-chat-results').hidden=!visible.length;
 $('movie-chat-cards').innerHTML=visible.map(pick=>recommendationCard(pick,pick.availability||'US streaming availability unconfirmed')).join('');
 $('movie-chat-more').hidden=visible.length>=picks.length;
 $('movie-chat-next').hidden=!picks.length||visible.length<picks.length;
 $('movie-chat-next').disabled=Boolean(chatProgress);
}
$('movie-chat-more').addEventListener('click',()=>{
 const latest=chatTurns.findLast(turn=>turn.reply);
 if(!latest)return;
 latest.showAll=true;
 renderMovieChat();
 $('movie-chat-cards').querySelectorAll('button[data-action="detail"]')[chatCardsPageSize]?.focus();
});
$('movie-chat-next').addEventListener('click',()=>{
 const input=$('movie-chat-request');
 if(!input.value.trim())input.value='Find more titles like these.';
 $('movie-chat-form').requestSubmit();
});
$('movie-chat-reset').addEventListener('click',()=>{resetMovieChat();renderMovieChat();$('movie-chat-request').focus();});
$('movie-chat-form').addEventListener('submit',async event=>{
 event.preventDefault();
 const input=$('movie-chat-request'),request=input.value.trim(),epoch=accountState.epoch;
 if(!request||chatProgress||!accountState.user)return;
 const turn={request};
 chatTurns.push(turn);
 chatProgress='Finding titles…';chatError='';input.value='';input.focus();renderMovieChat(true);
 try{
  const turns=chatTurns.slice(-5).map(t=>({request:t.request,suggested:(t.picks||[]).map(p=>p.title.slice(0,100))}));
  const body=()=>JSON.stringify({mode:'chat',turns});
  while(turns.length>1&&new TextEncoder().encode(body()).length>4096)turns.shift();
  const payload=body();
  for(let attempt=0;attempt<2;attempt++){
   const {data:{session}}=await accountClient.auth.getSession();
   if(epoch!==accountState.epoch)return;
   if(!session)throw new Error('Please sign in again.');
   const response=await fetch('/api/ai-picks',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:payload,signal:AbortSignal.timeout(65000)});
   if(epoch!==accountState.epoch)return;
   const retryAfter=Number(response.headers.get('Retry-After'));
   if(response.status===429&&attempt===0&&Number.isInteger(retryAfter)&&retryAfter>0&&retryAfter<=60){
    chatProgress='Message queued. Retrying in '+retryAfter+' '+(retryAfter===1?'second.':'seconds.');
    renderMovieChat();
    await new Promise(resolve=>setTimeout(resolve,retryAfter*1000));
    if(epoch!==accountState.epoch)return;
    chatProgress='Finding titles…';renderMovieChat();
    continue;
   }
   const result=await response.json();
   if(epoch!==accountState.epoch)return;
   if(response.status===429&&result.code!=='monthly_limit')throw new Error('The shared AI limit is still active. Your message is ready to send again.');
   if(!response.ok)throw new Error(result.error||'Movie chat is unavailable right now.');
   turn.picks=result.picks;
   turn.reply=result.picks?.length&&!visibleRecommendationCards(result.picks).length
    ?'These matches are already marked as seen or not interested. Ask for more matches or try a different request.':result.reply;chatTurns=chatTurns.slice(-5);
   break;
  }
 }catch(error){
  if(epoch!==accountState.epoch)return;
  chatTurns.pop();
  if(!input.value)input.value=request;
  chatError=error.name==='TimeoutError'?'Movie chat took too long. Try sending again.':error.message;
 }finally{
  if(epoch===accountState.epoch){chatProgress='';renderMovieChat(true);}
 }
});

function visibleRecommendationCards(titles){
 return unseenTitles(titles,library,true).filter(isEnglish).filter(item=>!(library.dismissed||[]).includes(keyOf(item)));
}
function recommendationCard(item,availability=''){
 const saved=library.watchlist.some(x=>keyOf(x)===keyOf(item));
 return `<article class="rec-card">${card(item)}${item.reason?`<p class="rec-why">${esc(item.reason)}</p>`:''}${availability?`<p class="data-note">${esc(availability)}</p>`:''}<div class="rec-actions"><button class="text-button" data-action="watch" data-key="${keyOf(item)}" aria-pressed="${saved}">${saved?'Remove from watchlist':'Add to watchlist'}</button><button class="text-button" data-action="dismiss" data-key="${keyOf(item)}">Not interested</button><button class="text-button" data-action="seen" data-key="${keyOf(item)}">Seen It</button></div>${ratingControl(item)}</article>`;
}
async function openForYou(next,restored){
 const key=next.similarKey,wasSimilar=Boolean(similarSeed);
 if(key&&!wasSimilar&&!restored)personalPickState={media:pickMedia,genre:pickGenre,year:pickYear,services:[...pickServices]};
 if(!key&&wasSimilar&&!restored&&personalPickState)restoreFilters({foryou:personalPickState});
 similarSeed=key?items.get(key)||null:null;
 if(key&&!similarSeed){
  const [type,id]=key.split(':');
  try{const item=await api('/'+type+'/'+id);if(route!==next)return;similarSeed=remember(normalize(item,type));}
  catch{if(route===next){renderForYou();toast('Could not load the title for similar picks.');}return;}
 }
 if(similarSeed&&!restored){pickMedia=similarSeed.type;pickGenre='all';pickYear='all';}
 renderForYou();
 if(similarSeed&&!similarResults.has(key))await recommend();
}
function renderForYou(){
  renderMovieChat();
  $('fy-picks').innerHTML=`<div class="filter-row pick-filters"><label for="pick-media"><span class="filter-label"><svg class="filter-icon purple" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 4v16m8-16v16M3 9h5m8 0h5M3 15h5m8 0h5"/></svg>Type</span><select id="pick-media"><option value="all">Movies & series</option><option value="movie">Movies</option><option value="tv">Series</option></select></label><label for="pick-genre"><span class="filter-label"><svg class="filter-icon gold" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3h8l10 10-8 8L3 11z"/><circle cx="7.5" cy="7.5" r="1"/></svg>Genre</span><select id="pick-genre">${pickGenres.map(g=>`<option value="${g.id}">${g.label}</option>`).join('')}</select></label><label for="pick-year"><span class="filter-label"><svg class="filter-icon blue" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/></svg>Year</span><select id="pick-year"><option value="all">Any year</option>${pickYears.map(y=>`<option value="${y}">${y}</option>`).join('')}</select></label></div>${similarSeed?`<p class="similar-context">Similar to <strong>${esc(similarSeed.title)}</strong> <button class="text-button" data-action="clear-similar"${recommending?' disabled':''}>Back to personal picks</button></p>`:''}<details class="pick-service-panel"><summary>Services · ${pickServices.length?pickServices.length+' selected':'All'}</summary><fieldset class="pick-services"><legend class="sr-only">Services</legend>${serviceDefinitions.filter(s=>!['all','theaters'].includes(s.id)).map(s=>`<label><input type="checkbox" value="${s.id}" ${pickServices.includes(s.id)?'checked':''} ${recommending?'disabled':''}>${esc(s.label)}</label>`).join('')}</fieldset></details><div class="pick-actions"><button class="gen-btn" data-action="recommend"${recommending?' disabled':''}>${recommending?'Finding picks…':'Refresh picks'}</button> ${accountState.user?`<button class="gen-btn ai-picks-button" data-action="ai-recommend"${recommending?' disabled':''}>Get AI picks</button>`:'<button class="gen-btn ai-picks-button" data-account-open="Sign in for AI picks">Sign in for AI picks</button>'}</div>${accountState.user?'<details class="ai-picks-info"><summary>About AI picks</summary><p>AI picks share some saved titles and ratings with an AI provider. The AI provider does not receive your email.</p></details>':''}<p id="ai-picks-status" class="data-note" role="status">${esc(aiNotice)}</p>`+visibleRecommendationCards(similarSeed?similarResults.get(keyOf(similarSeed))||[]:library.recs).map(item=>recommendationCard(item)).join('');
  $('pick-year').value=pickYear;$('pick-year').disabled=recommending;$('pick-year').addEventListener('change',e=>{pickYear=e.target.value;if(!similarSeed){try{persistPreferences();}catch{toast('Could not save filter preferences.');}}});
  document.querySelectorAll('.pick-services input').forEach(el=>el.addEventListener('change',()=>{pickServices=[...document.querySelectorAll('.pick-services input:checked')].map(x=>x.value);if(!similarSeed){try{persistPreferences();}catch{toast('Could not save filter preferences.');}}}));
  $('pick-media').value=pickMedia;$('pick-genre').value=pickGenre;
  $('pick-media').disabled=recommending||!!similarSeed;$('pick-genre').disabled=recommending;
  $('pick-media').addEventListener('change',e=>{pickMedia=e.target.value;if(pickMedia==='tv'&&pickGenre==='indie'){pickGenre='all';$('pick-genre').value='all';}if(!similarSeed){try{persistPreferences();}catch{toast('Could not save filter preferences.');}}});
  $('pick-genre').addEventListener('change',e=>{pickGenre=e.target.value;if(pickGenre==='indie'){pickMedia='movie';$('pick-media').value='movie';}if(!similarSeed){try{persistPreferences();}catch{toast('Could not save filter preferences.');}}});
}
let recommending=false,aiNotice='';
async function recommend(useAI=false){
  if(recommending)return;
  if(useAI&&!accountState.user){toast('Sign in to use AI picks.');return;}
  recommending=true;aiNotice=useAI?'Finding titles for AI to compare…':'';
  const chosenMedia=pickMedia,chosenGenre=pickGenre,chosenYear=pickYear,chosenServices=[...pickServices],selectedSeed=similarSeed,accountEpoch=accountState.epoch,sourceLibrary=structuredClone(library);
  if(!selectedSeed){try{persistPreferences();}catch{toast('Preferences could not be saved; using them for these picks.');}}renderForYou();
  try{
    const seeds=selectedSeed?[selectedSeed]:recommendationSeeds(sourceLibrary,chosenMedia);
    const excluded=new Set([...library.watchlist,...library.seen,...seeds].map(keyOf).concat(library.dismissed||[]));
    const requests=seeds.flatMap(seed=>['recommendations','similar'].map(endpoint=>({seed,endpoint})));
    const batches=await mapLimit(requests,3,async({seed,endpoint})=>{
      const d=await api('/'+seed.type+'/'+seed.id+'/'+endpoint);
      return (d.results||[]).map(x=>normalize(x,seed.type)).filter(isEnglish).map(x=>({...x,relatedTo:keyOf(seed),affinity:(endpoint==='recommendations'?4:2)*(seed.seedWeight||3)/3,reason:selectedSeed?'Similar to '+seed.title:seed.seedReason==='watchlist'?'Because '+seed.title+' is on your watchlist':'Because you rated '+seed.title+' '+sourceLibrary.ratings[keyOf(seed)]+'/5'}));
    });
    const related=batches.filter(Array.isArray).flat();
    if(accountState.epoch!==accountEpoch)return;
    // Explicit similarity never falls back to unrelated popular discoveries.
    const types=selectedSeed?[]:chosenMedia==='all'?['movie','tv']:[chosenMedia];
    const discoveries=await mapLimit(types,2,async media=>{
      const p=new URLSearchParams({language:'en-US',watch_region:'US',with_watch_monetization_types:'flatrate',sort_by:'popularity.desc',page:'1'});
      const dateField=media==='tv'?'first_air_date':'primary_release_date';
      p.set(dateField+'.lte',chosenYear==='all'?today():[chosenYear+'-12-31',today()].sort()[0]);
      if(chosenYear!=='all')p.set(dateField+'.gte',chosenYear+'-01-01');
      const providers=await api('/watch/providers/'+media+'?watch_region=US');
      p.set('with_watch_providers',[...new Set((chosenServices.length?chosenServices:['all']).flatMap(s=>providerIds(providers.results||[],s)))].join('|'));
      const keyword=pickKeyword(chosenGenre,media);
      if(keyword)p.set('with_keywords',keyword);else if(chosenGenre!=='all')p.set('with_genres',pickGenreIds(chosenGenre,media));
      const d=await api('/discover/'+media+'?'+p);
      return (d.results||[]).map(x=>normalize(x,media)).filter(isEnglish).map(x=>({...x,...(keyword?{keywords:{keywords:[{id:keyword}]}}:{}),affinity:0,reason:'A US streaming discovery matching your filters'}));
    });
    if([...batches,...discoveries].length&&[...batches,...discoveries].every(x=>x._error))throw new Error('Picks are temporarily unavailable. Please retry.');
    const prior=new Set((selectedSeed?similarResults.get(keyOf(selectedSeed))||[]:library.recs).map(keyOf));
    let candidates=rankRecommendations([...related,...discoveries.filter(Array.isArray).flat()],seeds,prior,selectedSeed?{}:tasteProfile(sourceLibrary)).filter(x=>!excluded.has(keyOf(x))&&isEnglish(x)&&matchesPickYear(x,chosenYear)&&(chosenMedia==='all'||x.type===chosenMedia)&&x.date&&x.date<=today());
    const checked=await mapLimit(candidates.slice(0,70),4,async item=>{
      if(accountState.epoch!==accountEpoch)return null;
      // Recommendation responses omit keywords: hydrate before checking TV horror/thriller or indie.
      const full=pickKeyword(chosenGenre,item.type)?{...item,...normalize(await api('/'+item.type+'/'+item.id+'?append_to_response=keywords'),item.type)}:item;
      if(!matchesPick(full,chosenMedia,chosenGenre))return null;
      const data=await api('/'+item.type+'/'+item.id+'/watch/providers');
      const offers=pickSubscriptionOffers(withVerifiedUSOffers(item,data.results?.US||{}),chosenServices);if(!offers.length)return null;
      return {...full,reason:item.reason+'. Included with '+[...new Set(offers.map(p=>p.provider_name))].join(', ')+'.'};
    });
    if(checked.length&&checked.every(x=>x?._error))throw new Error('Could not check streaming availability. Please retry.');
    let picks=checked.filter(x=>x&&!x._error&&!(library.dismissed||[]).includes(keyOf(x))&&!library.seen.some(s=>keyOf(s)===keyOf(x))&&!library.watchlist.some(s=>keyOf(s)===keyOf(x))).slice(0,12);
    if(accountState.epoch!==accountEpoch)return;
    if(useAI&&picks.length){
      try{
        const cloud=accountState.cloud;
        await cloud?.sync();
        if(accountState.epoch!==accountEpoch)return;
        if(!cloud?.ready||Object.keys(cloud.pending).length)throw new Error('Sync your saved titles first, then try AI picks again.');
        const {data:{session}}=await accountClient.auth.getSession();
        if(!session)throw new Error('Sign in to use AI picks.');
        const pool=checked.filter(x=>x&&!x._error&&!library.seen.some(s=>keyOf(s)===keyOf(x))&&!library.watchlist.some(s=>keyOf(s)===keyOf(x))&&!(library.dismissed||[]).includes(keyOf(x))).slice(0,24);
        aiNotice='AI is comparing titles with your ratings and watchlist…';if(route.view==='foryou')renderForYou();
        const response=await fetch('/api/ai-picks',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify({candidates:pool.map(keyOf)}),signal:AbortSignal.timeout(85000)});
        const result=await response.json();
        if(accountState.epoch!==accountEpoch)return;
        if(!response.ok)throw new Error(result.error||'AI picks are unavailable.');
        const allowed=new Map(pool.map(x=>[keyOf(x),x])),used=new Set();
        if(!Array.isArray(result.picks)||!result.picks.length||result.picks.length>12)throw new Error('AI returned an invalid selection.');
        const aiPicks=result.picks.map(p=>{
          if(!allowed.has(p.key)||used.has(p.key)||typeof p.reason!=='string'||p.reason.length>240)throw new Error('AI returned an invalid selection.');
          used.add(p.key);const item=allowed.get(p.key);
          const availability=item.reason.match(/Included with .*$/)?.[0]||'';
          return {...item,reason:'AI pick: '+p.reason+' '+availability};
        });
        picks=aiPicks;aiNotice='';
      }catch(e){if(accountState.epoch!==accountEpoch)return;aiNotice=(e.name==='TimeoutError'?'AI took too long.':e.message)+' Showing regular picks.';}
    }
    if(accountState.epoch!==accountEpoch)return;
    picks=picks.filter(x=>!library.seen.some(s=>keyOf(s)===keyOf(x))&&!library.watchlist.some(s=>keyOf(s)===keyOf(x))&&!(library.dismissed||[]).includes(keyOf(x)));
    if(selectedSeed){
     similarResults.set(keyOf(selectedSeed),picks);
     if(similarResults.size>8)similarResults.delete(similarResults.keys().next().value);
    }else save({...library,recs:picks,recommendationSeed:null});
    picks.forEach(remember);if(!picks.length)toast('No unseen streaming matches. Try Any year, another genre, or more services.');
  }catch(e){toast(e.message);}finally{recommending=false;if(route.view==='foryou')renderForYou();}
}
function download(content,name,mime){const url=URL.createObjectURL(new Blob([content],{type:mime})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}

document.addEventListener('click',async event=>{
  const b=event.target.closest('[data-action]');if(!b||b.disabled)return;
  const a=b.dataset.action,key=b.dataset.key;
  try{
    if(a==='calendar-detail'){const entry=calendarEntries.find(x=>x.key===key);if(entry){remember({...entry.item,calendarEvent:{date:entry.date,kind:entry.kind,label:entry.label,service:entry.service,source:entry.source,season:entry.season,episode:entry.episode}});showRoute({view:'detail',key:keyOf(entry.item)});}}else if(a==='movie-journey'){const entry=calendarPlans.get(Number(key.split(':')[1]));if(entry)await openMovieJourney(entry.item);}else if(a==='journey-movie-detail'||a==='journey-details'){const item=a==='journey-details'?journeyItem:calendarPlans.get(Number(key.split(':')[1]))?.item;if(item){remember(item);showRoute({view:'detail',key:keyOf(item)});}}else if(a==='retry-journey'){await openMovieJourney(journeyItem);}else if(a==='check-price'){const id=Number(key.split(':')[1]);b.disabled=true;await checkDigitalPrice(id,true);if(journeyItem?.id===id&&$('movie-journey-dialog').open)renderMovieJourney(journeyItem);else if(route.view==='calendar')renderCalendar();b.disabled=false;}else if(a==='calendar-refresh'){await loadStreamingCalendar(true);}else if(a==='calendar-more'){await loadStreamingCalendar(false);}else if(a==='calendar-export'){exportCalendar();}else if(a==='calendar-track'){trackCalendarTitle(key);}
    else if(a==='toggle-movie-journey'){await openMovieJourney(detailItem);}
    else if(a==='close-movie-journey')$('movie-journey-dialog').close();
    else if(a==='detail-follow'){const item=items.get(key);if(item?.type==='tv'){const next=setEpisodeProgress(library,item,[]);next.progress[key].tracking=!library.progress?.[key]?.tracking;save(next);renderDetailActions();const checkbox=document.querySelector('[data-follow-series]');if(checkbox)checkbox.checked=next.progress[key].tracking;toast(next.progress[key].tracking?'Following series.':'Series unfollowed.');}}
    else if(a==='episodes-caught-up'){const item=items.get(key);save(setEpisodeProgress(library,item,episodeItems.filter(e=>e.air_date&&e.air_date<=today()),true));renderEpisodes(item);renderDetailActions();toast('Episode progress saved.');}
    else if(a==='change-zip'){const panel=b.closest('[data-theater-scope]');panel.innerHTML=theaterPanelHTML(panel.dataset.theaterScope,true);panel.querySelector('input').focus();}
    else if(a==='detail')showRoute({view:'detail',key});else if(a==='actor')showRoute({view:'actor',id:Number(b.dataset.id)});
    else if(a==='settings')openPersonalSettings();else if(a==='settings-account'){document.querySelector('[data-account-open]')?.click();}else if(a==='settings-about'){showRoute({view:'about'});}else if(a==='close-settings')$('personal-settings').close();else if(a==='personal-game')showRoute({view:'sports',gameId:b.dataset.gameId});else if(a==='dashboard-retry'){const node=b.closest('details');if(node)scheduleDashboard(node,true);}else if(a==='dashboard-all'){const id=b.dataset.section;if(id==='tonight'){showRoute({view:'calendar',mode:'tonight'});}else if(id==='continue'){showRoute({view:'watchlist',tab:'tracking'});}else if(id==='soon'){showRoute({view:'calendar',mode:'week'});}else if(id==='trending'){showRoute({view:'browse',mode:'trending'});}}else if(a==='personal-export')exportPersonalCalendar();else if(a==='calendar-display'){calendarDisplay=b.dataset.mode;renderCalendar();}else if(a==='calendar-mode'){calendarMode=b.dataset.mode;if(['week','tonight'].includes(calendarMode)){calendarFilters.month=today().slice(0,7);void loadStreamingCalendar(true);}else renderCalendar();}else if(a==='tonight'){showRoute({view:'calendar',mode:'tonight'});}else if(a==='upcoming')showRoute({view:'calendar'});else if(a==='browse-search'){showRoute({view:'browse'});$('home-search-input').focus();}else if(a==='seasonal'){when=b.dataset.season;network='all';renderServices();loadCatalog();}else if(['home','browse','watchlist','foryou','about','sports'].includes(a))showRoute({view:a});else if(a==='back')goBack();
else if(a==='open-rating'){ $('rating-dialog-status').textContent='Choose a rating in half-star steps. Rating also marks this title as seen.';openRatingDialog(key);}
    else if(a==='close-rating')$('rating-dialog').close();
    else if(a==='rate')rateTitle(key,Number(b.dataset.stars));
    else if(['watch','seen','remove-seen','dismiss'].includes(a))mutate(a,key);
    else if(a==='service'){service=b.dataset.service;network='all';if(service==='theaters'){type='movie';kind='movie';}renderServices();loadCatalog();}
    else if(a==='type'){type=b.dataset.type;renderServices();loadCatalog();}
    else if(a==='clear-search')clearSearch();else if(a==='retry-search')search($('home-search-input').value.trim());
    else if(a==='retry-catalog')loadCatalog();else if(a==='more'&&!loading)loadCatalog(true);
    else if(a==='retry-detail')loadDetail(route.key);else if(a==='retry-actor')loadActor(route.id);
    else if(a==='retry-offers')loadOffers(detailItem,detailSequence.value());else if(a==='retry-scores')loadScores(detailItem,detailSequence.value());
    else if(a==='wl-tab'){wlTab=b.dataset.tab;renderWatchlist();}else if(a==='recommend')await recommend();else if(a==='ai-recommend')await recommend(true);
    else if(a==='similar'){if(!recommending&&items.has(key))showRoute({view:'foryou',similarKey:key});}
    else if(a==='clear-similar'){if(!recommending)showRoute({view:'foryou'});}
    else if(a==='export')download(JSON.stringify(library,null,2),'streamradar-backup.json','application/json');
    else if(a==='install'){if(installPrompt){await installPrompt.prompt();installPrompt=null;}else toast('Use your browser’s Install app or Add to Home Screen option.');}
  }catch(e){toast(e.message||'That action could not be completed.');}
});
$('calendar-service').innerHTML='<option value="all">All services</option><option value="mine">My services</option>'+serviceDefinitions.filter(s=>!['all','theaters'].includes(s.id)).map(s=>`<option value="${s.id}">${esc(s.label)}</option>`).join('');
$('calendar-service').value=calendarFilters.service;
for(const [id,field] of Object.entries(calendarControls))$(id).addEventListener('change',event=>{if(field==='stage'){setCalendarRelease(event.target.value);return;}calendarFilters[field]=event.target.value;if(field==='month'){void loadStreamingCalendar(true);return;}renderCalendar();});
$('calendar-saved').addEventListener('change',event=>{calendarFilters.saved=event.target.checked;renderCalendar();});
$('wl-more').addEventListener('click',()=>{watchPageLimit+=36;renderWatchlist();});
for(const [id,field] of Object.entries(watchControls))$(id).addEventListener(field==='query'?'input':'change',event=>{watchFilters[field]=event.target.value;renderWatchlist();});
$('wl-service').innerHTML='<option value="all">All services</option>'+serviceDefinitions.filter(s=>!['all','theaters'].includes(s.id)).map(s=>`<option value="${s.id}">${esc(s.label)}</option>`).join('');
document.addEventListener('change',event=>{
 const checkbox=event.target;if(checkbox.dataset.followSeries){const item=items.get(checkbox.dataset.followSeries);try{const next=setEpisodeProgress(library,item,[]);next.progress[keyOf(item)].tracking=checkbox.checked;save(next);renderDetailActions();toast(checkbox.checked?'Following series.':'Series unfollowed.');}catch(e){checkbox.checked=!checkbox.checked;toast(e.message);}}
 if(checkbox.dataset.episode){const item=items.get(checkbox.dataset.key),ep=episodeItems.find(e=>e.season_number+':'+e.episode_number===checkbox.dataset.episode);try{save(setEpisodeProgress(library,item,[ep],checkbox.checked));const follow=document.querySelector('[data-follow-series]');if(follow)follow.checked=true;renderEpisodes(item);renderDetailActions(); }catch(e){checkbox.checked=!checkbox.checked;toast(e.message);}}
});
window.addEventListener('storage',event=>{
 if(!event.key?.startsWith('sr_'))return;
 try{if(accountState.user){accountState.cloud.reconcile();}else{loadLibrary();if(route.view==='home')renderHomeDashboard();else if(route.view==='browse')renderActiveHome();else if(route.view==='watchlist')renderWatchlist();else if(route.view==='calendar')renderCalendar();else if(route.view==='detail'){renderDetailActions();if(detailItem?.type==='tv')renderEpisodes(detailItem);}}}catch{toast('Could not refresh changes from another tab. Your saved operations remain on this device.');}
});
$('hide-watched').checked=hideWatched;$('hide-kids').checked=hideKids;
$('hide-watched').addEventListener('change',()=>{const prior=hideWatched;hideWatched=$('hide-watched').checked;try{persistPreferences();renderBrowseQuick();refreshHome();}catch{hideWatched=prior;$('hide-watched').checked=prior;toast('Could not save your preference.');}});
$('hide-kids').addEventListener('change',()=>{const prior=hideKids;hideKids=$('hide-kids').checked;try{persistPreferences();renderBrowseQuick();refreshHome();}catch{hideKids=prior;$('hide-kids').checked=prior;toast('Could not save your preference.');}});
$('home-search-input').addEventListener('input',onSearch);
$('home-search-input').addEventListener('keydown',e=>{if(e.key==='Escape'){clearSearch();}if(e.key==='Enter'){clearTimeout(searchTimer);search($('home-search-input').value.trim());}});

$('catalog-scope').addEventListener('change',()=>{scope=$('catalog-scope').value;try{persistPreferences();}catch{toast('Could not save catalog preference.');}renderServices();loadCatalog();});
$('when').addEventListener('change',()=>{when=$('when').value;network='all';renderServices();loadCatalog();});
$('theater-release').addEventListener('change',()=>{if(service==='theaters'){renderBrowseQuick();loadCatalog();}});
$('theater-order').addEventListener('change',()=>{if(service==='theaters'){renderBrowseQuick();loadCatalog();}});
$('network').addEventListener('change',()=>{network=$('network').value;if(network!=='all'){type='tv';kind='tv';}renderServices();loadCatalog();});
$('genre').innerHTML=browseGenres.map(g=>`<option value="${g.id}">${esc(g.label)}</option>`).join('');
$('genre').addEventListener('change',()=>{genre=$('genre').value;if(genre==='doc'&&kind==='movie')kind='doc';try{persistPreferences();}catch{toast('Could not save genre preference.');}renderServices();loadCatalog();});
$('kind').addEventListener('change',()=>{if($('kind').value==='sports'){$('kind').value=kind;showRoute({view:'sports',provider:service});return;}kind=$('kind').value;if(kind==='movie'&&genre==='doc')genre='all';if(kind==='movie'&&network!=='all')network='all';renderServices();loadCatalog();});
$('import-backup').addEventListener('change',async e=>{
  try{const accountEpoch=accountState.epoch;const file=e.target.files[0];if(!file)return;if(file.size>5_000_000)throw new Error('Backup is too large.');const imported=validLibrary(JSON.parse(await file.text()));if(accountState.epoch!==accountEpoch)throw new Error('Account changed. Select the backup again for the intended account.');const merge=(a,b)=>[...new Map([...a,...b].map(x=>[keyOf(x),x])).values()];save({...mergeGuestLibrary(library,imported),recs:library.recs.filter(x=>!imported.dismissed.includes(keyOf(x)))});[...library.watchlist,...library.seen].forEach(remember);calendarLoaded=false;if(route.view==='watchlist')renderWatchlist();toast('Backup merged with your library.');}catch(e){toast(e.message);}finally{e.target.value='';}
});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;});
const updateNetworkStatus=()=>{$('offline').hidden=navigator.onLine;};window.addEventListener('online',updateNetworkStatus);window.addEventListener('offline',updateNetworkStatus);updateNetworkStatus();

let dashboardSignature='',dashboardGeneration=0,preferenceStatus='Checking preferences…';
const dashboardState=new Map();
const dashboardQueue=new Map();let dashboardActive=0;
function scheduleDashboard(node,retry=false){
 if(route.view!=='home'||!node.open||node.dataset.generation!==String(dashboardGeneration))return;
 const key=node.dataset.generation+':'+node.dataset.section;if(dashboardQueue.has(key))return;
 dashboardQueue.set(key,{node,retry});drainDashboardQueue();
}
function drainDashboardQueue(){
 if(route.view!=='home'){dashboardQueue.clear();return;}
 while(dashboardActive<2&&dashboardQueue.size){
  const [key,task]=dashboardQueue.entries().next().value;dashboardQueue.delete(key);
  if(!task.node.isConnected||!task.node.open||task.node.dataset.generation!==String(dashboardGeneration))continue;
  dashboardActive++;void populateDashboard(task.node,task.retry).finally(()=>{dashboardActive--;drainDashboardQueue();});
 }
}
function dashboardCard(row,section){
 if(row.game){const g=row.game;return '<button class="dashboard-item" data-action="personal-game" data-game-id="'+esc(g.id)+'"><span class="dashboard-thumb">★</span><span><strong>'+esc(g.title)+'</strong><small>'+esc(row.label)+'</small></span><span aria-hidden="true">›</span></button>';}
 const item=remember(row.item);if(!item)return '';
 const art=image(item.poster,section==='tonight'?'w342':'w185'),label=(section==='soon'&&row.date?formatDate(row.date)+' · ':'')+row.label;
 return '<button class="dashboard-item" data-action="detail" data-key="'+keyOf(item)+'"><span class="dashboard-poster trend-poster">'+(art?'<img class="dashboard-thumb" src="'+art+'" alt="" loading="lazy" decoding="async">':'<span class="dashboard-thumb">▦</span>')+trendIcons(item)+'</span><span><strong>'+esc(item.title)+'</strong><small>'+esc(label)+'</small></span><span aria-hidden="true">›</span></button>';
}
async function populateDashboard(node,retry=false){
 if(!node.open||node.dataset.generation!==String(dashboardGeneration))return;
 const id=node.dataset.section,generation=dashboardGeneration,body=node.querySelector('.dashboard-body'),existing=dashboardState.get(id);
 if(existing?.pending||(!retry&&existing?.at&&Date.now()-existing.at<300000))return;
 dashboardState.set(id,{pending:true});body.innerHTML='<p class="dashboard-note" role="status">Checking…</p>';
 const current=()=>generation===dashboardGeneration&&node.isConnected;
 try{
  const result=await loadDashboardSection({section:id,prefs:structuredClone(personal),library:structuredClone(library),date:today(),api,sports:personalSports,hideWatched,hideKids});
  if(!current())return;
  const empty=id==='continue'?'No unwatched episodes in your followed series.':id==='trending'&&!catalogPersonal().length?'Select your streaming services in Settings.':id==='trending'?'No matching trending subscriptions found.':'No matching scheduled releases found.';
  body.innerHTML=(result.rows.length?'<div class="dashboard-rail" aria-label="'+esc(homeSections.find(s=>s.id===id)?.label||id)+' titles">'+result.rows.slice(0,6).map(row=>dashboardCard(row,id)).join('')+'</div>':'<p class="dashboard-note">'+empty+'</p>')+(result.partial?'<p class="dashboard-note">Some sources unavailable. <button class="text-button" data-action="dashboard-retry">Retry</button></p>':'')+'<button class="text-button dashboard-see-all" data-action="dashboard-all" data-section="'+id+'">See all '+(id==='continue'?'followed series':id==='soon'?'upcoming':id)+'</button>';
  dashboardState.set(id,{at:Date.now()});
 }catch{if(current()){body.innerHTML='<p class="dashboard-note">Could not load this section. <button class="text-button" data-action="dashboard-retry">Try again</button></p>';dashboardState.delete(id);}}
}
function renderHomeDashboard(){
 const root=$('home-dashboard');if(!root)return;
 if(route.view!=='home')return;
 root.hidden=false;
 const signature=JSON.stringify([accountState.epoch,today(),dashboardSections,personal,hideWatched,hideKids,library.watchlist.map(keyOf),library.seen.map(keyOf),library.progress]);
 if(signature!==dashboardSignature){
  const existing=new Map([...root.querySelectorAll('details')].map(x=>[x.dataset.section,x.open]));
  dashboardSignature=signature;dashboardGeneration++;dashboardState.clear();dashboardQueue.clear();
  root.innerHTML='<div class="dashboard-heading"><div><span class="dashboard-kicker">'+esc(new Date().toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'}))+'</span><h2>What to watch</h2></div><button class="text-button" data-action="settings">Customize</button></div>'+(!dashboardSections.length?'<p class="dashboard-note">Enable sections in Settings to personalize your Home.</p>':'')+homeSections.filter(s=>dashboardSections.includes(s.id)).map(s=>'<details class="dashboard-section" data-section="'+s.id+'" data-generation="'+dashboardGeneration+'"><summary><span><i class="dashboard-section-icon" aria-hidden="true">'+({tonight:'◉',continue:'▶',trending:'↗',soon:'◷'}[s.id]||'')+'</i><strong>'+esc(s.label)+'</strong><small>'+esc(s.hint)+'</small></span><span class="dashboard-chevron" aria-hidden="true">›</span></summary><div class="dashboard-body"></div></details>').join('');
  root.querySelectorAll('details').forEach(node=>{node.addEventListener('toggle',()=>{if(node.open&&!root.hidden)scheduleDashboard(node);});node.open=existing.get(node.dataset.section)!==false;});
 }
 root.querySelectorAll('details[open]').forEach(node=>scheduleDashboard(node));
}
function applySyncedPreferences(value,signedIn){
 const next=normalizePreferences(value),before=JSON.stringify(currentPreferences());
 setActivePersonal(signedIn?next.personal:null);
 if(before===JSON.stringify(next))return;
 const personalChanged=JSON.stringify(personal)!==JSON.stringify(next.personal);
 personal=next.personal;dashboardSections=next.dashboard;
 hideWatched=next.browse.hideWatched;hideKids=next.browse.hideKids;scope=next.browse.catalogScope;pickMedia=next.browse.media;pickGenre=next.browse.genre;pickYear=next.browse.year;pickServices=next.browse.services;
 $('hide-watched').checked=hideWatched;$('hide-kids').checked=hideKids;
 if(personalChanged){service=defaultService();network='all';calendarFilters.service='all';$('calendar-service').value=calendarFilters.service;personalGames=null;personalGamesRun++;personalGamesPending=false;}
 homeLoaded=false;renderServices();
 if(route.view==='home'||route.view==='browse')refreshHome();else if(route.view==='sports')void renderSports($('sports-list'),route.provider||'all',null,captureView().sports,showHistoryDialog);else if(route.view==='calendar')renderCalendar();else if(route.view==='foryou')renderForYou();
}
const preferenceSync=new PreferenceSync({client:accountClient,storage:localStorage,onChange:applySyncedPreferences,onStatus:text=>{preferenceStatus=text;const node=$('personal-sync-status');if(node)node.textContent=text;}});


const setupKey='sr_setup_v1';
function shouldOfferSetup(){
 try{
  if(localStorage.getItem(setupKey))return false;
  const existing=initialSession||recoveryRequested||callbackError||['sr_personalization_v1','sr_preferences_v1','sr_dashboard_v1','sr_theater_zip','sr_sports_zip','sr_library_v2','sr_wl','sr_seen','sr_ratings','sr_device_id','sr_auth_v1'].some(k=>localStorage.getItem(k)!==null)||Object.keys(localStorage).some(k=>k.startsWith('sr_account_')||k.startsWith('sr_library_'));
  if(existing||initialRoute.view!=='home'){localStorage.setItem(setupKey,'1');return false;}
  return true;
 }catch{return false;}
}
const offerSetup=shouldOfferSetup();
function openFirstSetup(){
 const dialog=$('first-setup'),body=$('setup-content');
 let step=0,selected=new Set(personal.services),zip=theaterZip||'',google=false,logos={},busy=false;
 const choices=serviceDefinitions.filter(s=>!['all','theaters'].includes(s.id));
 const finish=()=>{localStorage.setItem(setupKey,'1');dialog.close();};
 function saveChoices(){
  const next=normalizePersonal({...personal,services:[...selected],only:selected.size>0});
  personal=savePersonal(next);setActivePersonal(null);service=defaultService();network='all';pickServices=catalogPersonal();persistPreferences();
  if(zip){localStorage.setItem('sr_theater_zip',JSON.stringify(zip));localStorage.setItem('sr_sports_zip',JSON.stringify(zip));theaterZip=zip;renderTheaterPanels();}
  calendarFilters.service='all';$('calendar-service').value=calendarFilters.service;homeLoaded=false;renderServices();refreshHome();
 }
 function render(){
  $('setup-error').textContent='';
  $('setup-step').textContent='STEP '+(step+1)+' OF 3';
  $('setup-progress').innerHTML=[0,1,2].map(n=>'<span class="'+(n<=step?'active':'')+'"></span>').join('');
  $('setup-title').textContent=['Choose your streaming services','Where are you located?','Make StreamRadar yours'][step];
  if(step===0)body.innerHTML='<p>See what is available on the services you subscribe to.</p><div class="setup-services">'+choices.map(s=>'<button type="button" class="setup-service" data-setup-service="'+s.id+'" aria-pressed="'+selected.has(s.id)+'">'+(logos[s.id]?'<img alt="" src="'+logos[s.id]+'">':'<span class="setup-monogram" aria-hidden="true">'+esc(s.label.slice(0,2).toUpperCase())+'</span>')+'<span>'+esc(s.label)+'</span><span class="setup-check" aria-hidden="true">✓</span></button>').join('')+'</div>';
  if(step===1)body.innerHTML='<p>Find nearby movie theaters and local sports broadcasts. No exact location required.</p><label class="setup-zip-label" for="setup-zip">US ZIP code</label><input id="setup-zip" aria-describedby="setup-error" inputmode="numeric" autocomplete="postal-code" maxlength="5" pattern="[0-9]{5}" placeholder="Enter ZIP code" value="'+esc(zip)+'">';
  if(step===2)body.innerHTML='<p>Save your watchlist, ratings and preferences with an optional account.</p><button type="button" class="account-google" data-setup-action="google" '+(google?'':'hidden')+'><svg aria-hidden="true" width="22" height="22" viewBox="0 0 48 48"><path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.1v5.1h6.6c3.9-3.6 6.1-8.8 6.1-14.9Z"/><path fill="#34A853" d="M24 44c5.5 0 10.2-1.8 13.6-4.9l-6.6-5.1c-1.8 1.2-4.2 2-7 2-5.3 0-9.9-3.6-11.5-8.5H5.7v5.3A20 20 0 0 0 24 44Z"/><path fill="#FBBC05" d="M12.5 27.5a12 12 0 0 1 0-7V15.2H5.7a20 20 0 0 0 0 17.6Z"/><path fill="#EA4335" d="M24 12c3 0 5.7 1 7.8 3.1l5.8-5.7A19.3 19.3 0 0 0 24 4 20 20 0 0 0 5.7 15.2l6.8 5.3C14.1 15.6 18.7 12 24 12Z"/></svg>Continue with Google</button><button type="button" class="setup-email" data-setup-action="email">Continue with email</button><button type="button" class="btn-main" data-setup-action="guest">Continue as guest</button>';
  $('setup-back').hidden=step===0;$('setup-next').hidden=step===2;$('setup-skip-step').hidden=step===2;
 }
 dialog.addEventListener('click',async e=>{
  if(busy)return;
  const team=e.target.closest('[data-setup-service]');if(team){const id=team.dataset.setupService;selected.has(id)?selected.delete(id):selected.add(id);team.setAttribute('aria-pressed',String(selected.has(id)));return;}
  const action=e.target.closest('[data-setup-action]')?.dataset.setupAction;if(!action)return;
  try{
   if(action==='skip-all'){finish();return;}
   if(action==='back'){step--;render();return;}
   if(action==='next'||action==='skip-step'){
    if(step===1){const input=$('setup-zip');$('setup-error').textContent='';input.removeAttribute('aria-invalid');if(action==='next'&&input.value.trim()&&!normalizeZip(input.value)){input.setAttribute('aria-invalid','true');$('setup-error').textContent='Enter a five-digit US ZIP code.';input.focus();return;}zip=action==='next'?normalizeZip(input.value)||'':'';}
    if(action==='skip-step'&&step===0)selected.clear();step++;render();return;
   }
   if(['google','email','guest'].includes(action)){
    saveChoices();
    if(action==='google'){busy=true;const {error}=await accountClient.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+'/',scopes:'openid email profile'}});if(error)throw error;finish();}
    else{finish();if(action==='email'){document.querySelector('[data-account-open]')?.click();document.querySelector('[data-account-action="signup"]')?.click();}}
   }
  }catch(error){$('setup-error').textContent=error.message||'Could not save setup. Please try again.';}finally{busy=false;}
 });
 dialog.addEventListener('input',e=>{if(e.target.id==='setup-zip'){zip=e.target.value;e.target.removeAttribute('aria-invalid');$('setup-error').textContent='';}});
 dialog.addEventListener('cancel',e=>{e.preventDefault();try{finish();}catch{dialog.close();}});
 render();dialog.showModal();
 void googleAvailable.then(enabled=>{google=enabled;const btn=body.querySelector('[data-setup-action="google"]');if(btn)btn.hidden=!enabled;});
 void api('/watch/providers/movie?watch_region=US').then(data=>{for(const s of choices){const p=(data.results||[]).find(p=>s.match(p.provider_name)&&/^\/[\w-]+\.(png|jpe?g|webp)$/i.test(p.logo_path||''));if(p)logos[s.id]=IMG+'w92'+p.logo_path;}if(dialog.open&&step===0)render();}).catch(()=>{});
}

loadLibrary();renderServices();showRoute(entryRoute(startupEntry),false,startupEntry);
mountAccounts({openDialog:showHistoryDialog,onIdentityChange:user=>preferenceSync.select(user),onPreferencesRefresh:()=>preferenceSync.refresh(),readGuest:()=>{const saved=readJSON('sr_library_v2',null);return readGuestLibrary(localStorage,saved?validLibrary(saved):migrateLegacy(readJSON('sr_wl',[]),readJSON('sr_seen',[]),readJSON('sr_ratings',{})));},validateLibrary:validLibrary,toast,setLibrary:next=>{
  library=next;if(metadataEpoch!==accountState.epoch){similarResults.clear();personalPickState=null;renderMovieChat();metadataEpoch=accountState.epoch;watchMetadata.clear();$('wl-status').textContent='';calendarPlans.clear();calendarEntries=[];calendarLoaded=false;calendarRun++;calendarBusy=false;}[...library.watchlist,...library.seen,...library.recs].forEach(remember);
  if(route.view==='watchlist')renderWatchlist();else if(route.view==='foryou')renderForYou();else if(route.view==='detail'){renderDetailActions();if(detailItem?.type==='tv')renderEpisodes(detailItem);}else if(route.view==='home')renderHomeDashboard();else if(route.view==='browse')renderActiveHome();else if(route.view==='calendar')renderCalendar();
}});
if(offerSetup&&!accountState.user)openFirstSetup();
// Update the active shell as a unit, preserving local library and queued account writes.
const runningVersion=document.querySelector('meta[name="streamradar-version"]')?.content||'development';
$('app-version').textContent='Version: '+runningVersion.slice(0,12);
let updateRegistration=null,updateAccepted=false,updateChecking=false,updateDismissed=false,updateReady=false;
function showAppUpdate(){updateReady=true;if(!updateDismissed)$('app-update-banner').hidden=false;$('app-update-status').textContent='Update available';}
async function checkAppUpdate(manual=false){
 if(updateChecking)return;
 if(manual){updateDismissed=false;$('app-update-status').textContent='Checking for updates…';}
 updateChecking=true;
 try{
  if(updateRegistration){await updateRegistration.update();if(updateRegistration.waiting&&navigator.serviceWorker.controller){showAppUpdate();return;}}
  const response=await fetch('/version.json',{cache:'no-store',signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw Error('Version unavailable');
  const latest=await response.json();
  if(/^[a-f0-9]{40}$/.test(latest.commit)&&runningVersion!=='development'&&latest.commit!==runningVersion){showAppUpdate();return;}
  if(manual)$('app-update-status').textContent=updateReady?'Update available':'You are up to date';
 }catch{if(manual)$('app-update-status').textContent='Could not check for updates. Try again online.';}finally{updateChecking=false;}
}
$('check-app-update').addEventListener('click',()=>void checkAppUpdate(true));
$('dismiss-app-update').addEventListener('click',()=>{updateDismissed=true;$('app-update-banner').hidden=true;});
$('apply-app-update').addEventListener('click',async()=>{
 if(updateAccepted)return;
 updateAccepted=true;$('apply-app-update').disabled=true;
 try{
  if(updateRegistration){await updateRegistration.update();const worker=updateRegistration.waiting;if(worker){worker.postMessage({type:'ACTIVATE_UPDATE'});setTimeout(()=>{if(updateAccepted){updateAccepted=false;$('apply-app-update').disabled=false;$('app-update-status').textContent='Update is still pending. Try again.';}},12000);return;}
   if(navigator.serviceWorker.controller){updateAccepted=false;$('apply-app-update').disabled=false;$('app-update-status').textContent='Update downloading. Try again shortly.';return;}}
  location.reload();
 }catch{updateAccepted=false;$('apply-app-update').disabled=false;$('app-update-status').textContent='Could not update. Try again online.';}
});
if('serviceWorker' in navigator){
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(updateAccepted){updateAccepted=false;location.reload();}else showAppUpdate();});
 navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).then(reg=>{
  updateRegistration=reg;if(reg.waiting&&navigator.serviceWorker.controller)showAppUpdate();
  reg.addEventListener('updatefound',()=>{const worker=reg.installing;worker?.addEventListener('statechange',()=>{if(worker.state==='installed'&&navigator.serviceWorker.controller)showAppUpdate();});});
  void checkAppUpdate();
 }).catch(()=>{void checkAppUpdate();});
}else void checkAppUpdate();
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void checkAppUpdate();});
window.addEventListener('online',()=>void checkAppUpdate());
setInterval(()=>{if(document.visibilityState==='visible')void checkAppUpdate();},15*60*1000);

$('movie-journey-dialog').addEventListener('click',event=>{
 const dialog=event.currentTarget;if(event.target!==dialog)return;
 const rect=dialog.getBoundingClientRect();
 if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)dialog.close();
});
