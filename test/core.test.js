import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {contentLabels,newestFirst,discoveryOrder} from '../core.js';
import {catalogQuery,shiftedDate,normalizeZip,theaterURL,activityDate,recentActivityFirst} from '../core.js';
import {matchesPick,pickKeyword} from '../core.js';
import {isEnglish} from '../core.js';
import {isNarrativeMovie} from '../core.js';
import {keyOf,parseRoute,normalize,escapeHTML,formatDate,isStandup,calendarEvent,emptyLibrary,migrateLegacy,updateLibrary,commitLibrary,createSequence,providerIds} from '../core.js';
const movie={id:161,type:'movie',title:"Ocean's Eleven",date:'2001-12-07'};
test('Movies excludes docs and stand-up while retaining ordinary comedy films',()=>{
 assert(isNarrativeMovie({...movie,genre_ids:[35]}));
 for(const item of [{...movie,genre_ids:[99]},{...movie,genre_ids:[],genres:[{id:99}]},{...movie,keywords:{keywords:[{id:9716}]}},{...movie,keywords:{keywords:[{name:'stand-up special'}]}},{...movie,title:'A Comedy Special'},{...movie,type:'tv'}])assert.equal(isNarrativeMovie(item),false);
 for(const service of ['all','netflix','theaters'])for(const when of ['now','soon']){
  const q=catalogQuery({service,when,kind:'movie'});assert.equal(q.get('without_genres'),'99');assert.equal(q.get('without_keywords'),'9716');
 }
 assert.equal(catalogQuery({kind:'all'}).has('without_genres'),false);assert.equal(catalogQuery({kind:'doc'}).get('with_genres'),'99');assert.equal(catalogQuery({kind:'standup'}).get('with_keywords'),'9716');
});
test('season badge includes day six but excludes day seven and future season premieres',()=>{
 const now='2026-09-28',label=air_date=>contentLabels({seasons:[{season_number:2,air_date}]},now).some(x=>x.kind==='season');
 assert(label(shiftedDate(now,-6)));assert(!label(shiftedDate(now,-7)));assert(label(now));assert(!label(shiftedDate(now,1)));
});
test('weekly episodes produce a single dated pill, including scheduled episodes today',()=>{
 const item={last_episode_to_air:{season_number:2,episode_number:1,air_date:'2026-09-23'},next_episode_to_air:{season_number:2,episode_number:2,air_date:'2026-09-30'}};
 assert.deepEqual(contentLabels(item,'2026-09-28').map(x=>x.text),['NEXT EP · WED 9/30']);
 assert.deepEqual(contentLabels(item,'2026-09-30').map(x=>x.text),['NEXT EP · WED 9/30']);
 assert.deepEqual(contentLabels({...item,next_episode_to_air:null},'2026-09-28').map(x=>x.text),['NEW EP · AIRED WED 9/23']);
});
test('English-only uses original language, never translated title or country',()=>{
 assert(isEnglish({original_language:'en',origin_country:['GB']}));
 assert(!isEnglish({title:'An English title',original_language:'ko'}));assert(!isEnglish({title:'Unknown language'}));
 for(const service of ['all','apple','theaters'])for(const type of ['movie','tv'])for(const when of ['now','soon'])assert.equal(catalogQuery({service,type,when}).get('with_original_language'),'en');
});
test('not interested persists canonical identity without affecting a different media type',()=>{
 const initial={...emptyLibrary(),recs:[movie,{...movie,type:'tv'}]};
 const next=updateLibrary(initial,'dismiss',movie);assert.deepEqual(next.dismissed,['movie:161']);assert.equal(next.recs.length,1);assert.equal(next.recs[0].type,'tv');assert.deepEqual(JSON.parse(JSON.stringify(next)).dismissed,['movie:161']);
 assert.equal(updateLibrary(next,'dismiss',movie).dismissed.length,1);assert.equal(initial.recs.length,2);
});
test('pick filters distinguish media, genres and verified independent/TV keywords',()=>{
 assert(matchesPick({...movie,genre_ids:[53]},'movie','53'));assert(!matchesPick({...movie,genre_ids:[53]},'tv','53'));
 assert(matchesPick({...movie,type:'tv',genre_ids:[10759]},'tv','28'));
 assert(!matchesPick(movie,'movie','indie'));assert(matchesPick({...movie,keywords:{keywords:[{id:281237}]}},'movie','indie'));
 assert.equal(pickKeyword('27','tv'),315058);assert(matchesPick({...movie,type:'tv',keywords:{results:[{id:315058}]}},'tv','27'));
});
test('a returning series ranks by its new episode or season rather than its original premiere',()=>{
 const returning={id:1,type:'tv',date:'2001-01-01',last_episode_to_air:{season_number:4,episode_number:3,air_date:'2026-09-27'},next_episode_to_air:{season_number:4,episode_number:4,air_date:'2026-10-01'}};
 const film={id:2,type:'movie',date:'2026-09-26'};
 assert.equal(activityDate(returning,'2026-09-28'),'2026-09-27');assert.equal([film,returning].sort(recentActivityFirst)[0].id,1);
 assert.equal(activityDate({...returning,last_episode_to_air:null,seasons:[{season_number:2,air_date:'2026-09-28'},{season_number:3,air_date:'2027-01-01'}]},'2026-09-28'),'2026-09-28');
 const labels=contentLabels(returning,'2026-09-28');assert.equal(labels.filter(x=>['episode','next'].includes(x.kind)).length,1);assert(labels.some(x=>x.text==='NEXT EP · THU 10/1'));
});
test('theatrical browsing separates current wide releases from upcoming US releases',()=>{
 const now=catalogQuery({service:'theaters'},'2026-09-28'),soon=catalogQuery({service:'theaters',when:'soon'},'2026-09-28');
 assert.equal(now.get('region'),'US');assert.equal(now.get('with_release_type'),'3');assert.equal(soon.get('with_release_type'),'3');assert.equal(now.get('release_date.lte'),'2026-09-28');assert.equal(now.has('watch_region'),false);assert.equal(now.get('sort_by'),'popularity.desc');
 assert.equal(soon.get('release_date.gte'),'2026-09-29');assert.equal(soon.get('release_date.lte'),'2026-12-27');assert.equal(soon.get('sort_by'),'popularity.desc');assert.equal(soon.get('primary_release_date.gte'),'2026-04-01');assert.equal(soon.get('with_original_language'),'en');
});
test('network filters require both HBO availability and the requested original network',()=>{
 const q=catalogQuery({type:'tv',service:'max',network:'food',ids:[1899]},'2026-09-28');
 assert.equal(q.get('with_networks'),'143');assert.equal(q.get('watch_region'),'US');assert.equal(q.get('with_watch_providers'),'1899');assert.equal(q.get('with_watch_monetization_types'),'flatrate');
 assert.equal(catalogQuery({type:'tv',service:'max',network:'discovery',ids:[1899]}).get('with_networks'),'64');
 assert.equal(catalogQuery({type:'tv',service:'netflix',network:'food',ids:[8]}).get('with_networks'),'213');
});
test('upcoming Apple originals include movie and series metadata without requiring current availability',()=>{
 const film=catalogQuery({service:'apple',type:'movie',when:'soon',ids:[350]},'2026-09-28');
 const tv=catalogQuery({service:'apple',type:'tv',when:'soon',ids:[350]},'2026-09-28');
 assert.equal(film.get('with_companies'),'194232');assert.equal(tv.get('with_networks'),'2552');assert.equal(tv.has('with_watch_providers'),false);assert.equal(film.get('primary_release_date.gte'),'2026-09-29');
 assert.equal(catalogQuery({service:'starz',type:'movie',when:'soon',ids:[43],scope:'catalog'}).get('with_watch_providers'),'43');
 assert.equal(shiftedDate('2026-12-31',1),'2027-01-01');
});
test('new episode pills exclude future, stale, special and missing episodes',()=>{
 const label=episode=>contentLabels({last_episode_to_air:episode},'2026-09-28').some(x=>x.kind==='episode');
 assert(label({season_number:2,episode_number:3,air_date:'2026-09-27'}));
 for(const episode of [{season_number:2,episode_number:3,air_date:'2026-09-29'},{season_number:2,episode_number:3,air_date:'2026-09-01'},{season_number:0,episode_number:3,air_date:'2026-09-27'},{}])assert.equal(label(episode),false);
});
test('newest discovery excludes future titles and keeps pagination ordered by release date',()=>{
 assert.deepEqual(discoveryOrder('movie','2026-09-28'),{sort_by:'primary_release_date.desc','primary_release_date.lte':'2026-09-28'});
 assert.deepEqual(discoveryOrder('tv','2026-09-28'),{sort_by:'first_air_date.desc','first_air_date.lte':'2026-09-28'});
 assert.deepEqual([{...movie,id:1,date:''},{...movie,id:2,date:'2025-01-01'},{...movie,id:3,date:'2026-01-01'}].sort(newestFirst).map(x=>x.id),[3,2,1]);
});
test('content badges cover both API genre formats and only recently premiered returning seasons',()=>{
 assert.equal(contentLabels({genres:[{id:99}]}).some(x=>x.kind==='doc'),true);
 assert.equal(contentLabels({genre_ids:[99]}).some(x=>x.kind==='doc'),true);
 const seasons=[{season_number:0,air_date:'2026-09-27'},{season_number:1,air_date:'2026-09-27'},{season_number:2,air_date:'2026-06-01'},{season_number:3,air_date:'2026-10-01'}];
 assert.equal(contentLabels({seasons},'2026-09-28').length,0);
 assert.equal(contentLabels({seasons:[...seasons,{season_number:4,air_date:'2026-09-25'}]},'2026-09-28')[0].text,'SEASON PREMIERE');
});
test('MGM+, Starz and Showtime use direct subscriptions without channel add-ons',()=>{
 const catalog=['MGM Plus','Starz','Showtime','MGM+ Amazon Channel','Starz Apple TV channel'].map((provider_name,provider_id)=>({provider_id,provider_name}));
 assert.deepEqual(providerIds(catalog,'mgm'),[0]);assert.deepEqual(providerIds(catalog,'starz'),[1]);assert.deepEqual(providerIds(catalog,'paramount'),[2]);
});
test('reloadable routes preserve title and actor identity and reject malformed paths',()=>{assert.deepEqual(parseRoute('#detail/movie:161'),{view:'detail',key:'movie:161'});assert.deepEqual(parseRoute('#actor/1461'),{view:'actor',id:1461});assert.deepEqual(parseRoute('#detail/movie:0'),{view:'home'});});
test('movies and series sharing an ID remain independent through add/rate/remove',()=>{
  let state=updateLibrary(emptyLibrary(),'watch',movie);const tv={...movie,type:'tv',title:'A series'};
  state=updateLibrary(state,'watch',tv);assert.equal(state.watchlist.length,2);
  state=updateLibrary(state,'rate',movie,5);assert.equal(state.watchlist.length,1);assert.equal(state.watchlist[0].type,'tv');assert.equal(state.ratings['movie:161'],5);assert.equal(state.ratings['tv:161'],undefined);
});
test('quote-containing titles remain data and markup is escaped',()=>{const x=normalize({...movie,title:'A "quote" & <img onerror=bad>’s'});assert.equal(x.title,'A "quote" & <img onerror=bad>’s');assert.equal(escapeHTML("Ocean's <Eleven>"),'Ocean&#39;s &lt;Eleven&gt;');assert(!readFileSync(new URL('../app.js',import.meta.url),'utf8').includes('onclick='));});
test('zero and recommendation-index IDs are rejected',()=>{assert.equal(normalize({...movie,id:0}),null);assert.equal(normalize({...movie,id:'rec_0'}),null);assert.throws(()=>updateLibrary(emptyLibrary(),'seen',{...movie,id:0}));});
test('recommendation ratings remain attached to canonical identity after list removal',()=>{
 const a={...movie,id:1},b={...movie,id:2};let state={...emptyLibrary(),recs:[a,b]};state=updateLibrary(state,'rate',a,4);assert.equal(state.recs[0].id,2);assert.equal(state.ratings[keyOf(b)],undefined);state=updateLibrary(state,'seen',b);assert.equal(state.seen.length,2);
});
test('storage failure never commits a pretend success',()=>{const current=emptyLibrary();const next=updateLibrary(current,'watch',movie);assert.throws(()=>commitLibrary({setItem(){throw new Error('Quota exceeded');}},next));assert.equal(current.watchlist.length,0);});
test('local save survives serialization and reload',()=>{let raw;const next=commitLibrary({setItem(k,v){assert.equal(k,'sr_library_v2');raw=v;}},updateLibrary(emptyLibrary(),'rate',movie,5));assert.deepEqual(JSON.parse(raw),next);});
test('legacy migration preserves valid titles, rejects broken recommendations and avoids ambiguous ratings',()=>{const result=migrateLegacy([movie,{...movie,type:'tv'},{...movie,id:'rec_0'}],[],{'161':5});assert.equal(result.watchlist.length,2);assert.deepEqual(result.ratings,{});assert.equal(migrateLegacy([movie],[],{'161':5}).ratings['movie:161'],5);});
test('date-only formatting is stable in Chicago and across year boundaries',()=>{const old=process.env.TZ;process.env.TZ='America/Chicago';assert.equal(formatDate('2026-09-28'),'Sep 28, 2026');assert.equal(formatDate('2026-01-01'),'Jan 1, 2026');process.env.TZ=old;});
test('stand-up uses keywords or explicit titles, not comedy plus TV movie genres',()=>{assert.equal(isStandup({title:'A romantic comedy',genre_ids:[35,10770]}),false);assert.equal(isStandup({title:'An ordinary title',keywords:{keywords:[{name:'stand-up comedy'}]}}),true);assert.equal(isStandup({title:'My Stand-Up Special'}),true);assert.equal(isStandup({title:'Stand Up to Cancer'}),false);});
test('provider IDs follow current catalog and exclude third-party channels',()=>{const catalog=[{provider_id:2303,provider_name:'Paramount Plus Premium'},{provider_id:2616,provider_name:'Paramount Plus Essential'},{provider_id:582,provider_name:'Paramount+ Amazon Channel'}];assert.deepEqual(providerIds(catalog,'paramount'),[2303,2616]);});
test('stale async response cannot pass the current request guard',async()=>{const sequence=createSequence();let visible;const old=sequence.next();const latest=sequence.next();if(sequence.current(latest))visible='new';await Promise.resolve();if(sequence.current(old))visible='old';assert.equal(visible,'new');});
test('calendar export supports distant dates and escapes untrusted text',()=>{const event=calendarEvent({...movie,title:'Hello,\nBEGIN:bad'},'2027-12-31');assert(event.includes('DTSTART;VALUE=DATE:20271231'));assert(event.includes('DTEND;VALUE=DATE:20280101'));assert(event.includes('TRIGGER:-P1D'));assert(event.includes('Hello\\,\\nBEGIN:bad'));});
test('service worker falls back on 404 and never caches API/personal responses',async()=>{
 const events={},stored=new Map([['/',new Response('cached shell')]]);let result;
 const context={URL,Response,self:{location:{origin:'https://example.test'},addEventListener:(n,fn)=>events[n]=fn},caches:{open:async()=>({match:async k=>stored.get(k),put:async()=>{}})},fetch:async()=>new Response('missing',{status:404})};
 vm.runInNewContext(readFileSync(new URL('../sw.js',import.meta.url),'utf8'),context);
 events.fetch({request:{url:'https://example.test/',method:'GET',mode:'navigate'},respondWith:p=>result=p});assert.equal(await (await result).text(),'cached shell');
 for(const mode of ['cors','navigate'])for(const path of ['/api/tmdb?path=/search/movie','/api/trailer?type=movie&id=161&title=Ocean']){
  let intercepted=false;events.fetch({request:{url:'https://example.test'+path,method:'GET',mode},respondWith:()=>intercepted=true});assert.equal(intercepted,false,mode+' '+path+' must bypass the shell fallback');
 }
});

test('versioned worker serves a consistent cached release for assets and navigation',async()=>{
 const events={},stored=new Map([['/app.js',new Response('cached script')],['/',new Response('cached page')]]);let result,fetches=0;
 const context={URL,Response,self:{location:{origin:'https://example.test'},addEventListener:(n,fn)=>events[n]=fn},caches:{open:async()=>({match:async k=>stored.get(k),put:async()=>{}})},fetch:async()=>{fetches++;return new Response('fresh');}};
 const worker=readFileSync(new URL('../sw.js',import.meta.url),'utf8').replace("const CACHE='streamradar-shell-build-dev'","const CACHE='streamradar-shell-release-test'");
 vm.runInNewContext(worker,context);
 events.fetch({request:{url:'https://example.test/app.js',method:'GET',mode:'cors'},respondWith:p=>result=p});assert.equal(await (await result).text(),'cached script');assert.equal(fetches,0);
 events.fetch({request:{url:'https://example.test/',method:'GET',mode:'navigate'},respondWith:p=>result=p});assert.equal(await (await result).text(),'cached page');assert.equal(fetches,0);
});
import {isOriginalSeries,isOriginalMovie,originalsOnlyServices,originalNetworks} from '../core.js';
test('original series filter keeps service networks and excludes broadcast catalogs on every page',()=>{
 for(const service of originalsOnlyServices){
  for(const when of ['now','soon'])for(const page of [1,2]){
   const q=catalogQuery({service,type:'tv',when,page,ids:[9]});
   assert.equal(q.get('with_networks'),originalNetworks[service]);
   if(when==='now'){assert.equal(q.get('watch_region'),'US');assert.equal(q.get('with_watch_monetization_types'),'flatrate');}
  }
  assert(!isOriginalSeries({networks:[{id:2},{id:16}]},service)); // ABC/CBS
  assert(!isOriginalSeries({networks:[{id:16},{id:6}]},service)); // CBS/NBC
  assert(isOriginalSeries({networks:[{id:Number(originalNetworks[service].split('|')[0])}]},service));
  assert(!isOriginalSeries({},service));
 }
 assert(!isOriginalSeries({networks:[{id:3353},{id:6}],first_air_date:'1965-11-08'},'peacock'));
 assert(isOriginalSeries({networks:[{id:3353},{id:6}],first_air_date:'2023-01-12'},'peacock'));
 assert(!isOriginalSeries({networks:[{id:3353},{id:6}]},'peacock'));
 assert(!isOriginalSeries({networks:[{id:4330},{id:16}]},'paramount'));
 assert(isOriginalSeries({networks:[{id:67}]},'paramount')); // Keep requested Showtime originals
 assert(!catalogQuery({service:'all',type:'tv',scope:'catalog'}).has('with_networks'));
});
test('movie originals require first-release evidence, never provider availability alone',()=>{
 const release=(type,date,note='')=>({type,release_date:date+'T00:00:00.000Z',note});
 const item=(releases,homepage='')=>({homepage,release_dates:{results:[{iso_3166_1:'US',release_dates:releases}]}});
 assert(isOriginalMovie(item([release(1,'2026-09-01'),release(4,'2026-09-12','Prime Video')]),'prime'));
 assert(isOriginalMovie(item([release(4,'2026-09-12','Hulu')]),'disney'));
 assert(isOriginalMovie(item([release(4,'2026-09-12','internet')],'https://www.disneyplus.com/movies/togo/abc'),'disney'));
 assert(!isOriginalMovie(item([release(4,'2026-09-12','internet')],'https://www.disneyplus.com.evil.test/movie'),'disney'));
 assert(!isOriginalMovie(item([release(4,'2026-09-01','Netflix'),release(4,'2026-09-12','Prime Video')]),'prime'));
 assert(!isOriginalMovie(item([release(3,'2026-09-01'),release(4,'2026-09-12','Prime Video')]),'prime'));
 assert(!isOriginalMovie(item([release(6,'2026-09-01','ABC'),release(4,'2026-09-12','Hulu')]),'disney'));
 assert(!isOriginalMovie(item([release(4,'2026-09-12','')]),'prime'));
 assert(!isOriginalMovie({},'disney'));
 assert(isOriginalMovie(item([release(2,'2026-09-01'),release(4,'2026-09-12','Prime Video')]),'prime'));
 assert(!isOriginalMovie(item([release(2,'2026-01-01'),release(4,'2026-09-12','Prime Video')]),'prime'));
});

import {calendarSeasonEpisodes,upcomingPremiere,upcomingSeasonQuery} from '../core.js';
test('calendar groups a verified season drop and groups same-day batches with partial metadata',()=>{
 const date='2026-12-18';
 const episodes=Array.from({length:8},(_,i)=>({episode_number:i+1,air_date:date}));
 assert.deepEqual(calendarSeasonEpisodes(1,8,episodes),[{date,kind:'season',season:1,label:'Season 1 · All 8 episodes'}]);
 assert.deepEqual(calendarSeasonEpisodes(1,10,episodes),[{date,kind:'episode',season:1,episode:1,label:'Season 1 · 8 episodes'}]);
 const next={season_number:1,episode_number:8,air_date:'2026-12-25',name:'Finale'};
 assert.deepEqual(calendarSeasonEpisodes(1,8,episodes,next).map(e=>[e.date,e.label]),[
  [date,'Season 1 · 7 episodes'],['2026-12-25','S1 E8 · Finale · Season finale']
 ]);
});
test('MGM+ upcoming uses MGM+/Epix networks rather than existing subscription offers',()=>{
 const q=catalogQuery({service:'mgm',type:'tv',when:'soon',ids:[34]});
 assert.equal(q.get('with_networks'),'6219|922');assert(!q.has('with_watch_providers'));
});
test('upcoming season discovery retains network and pagination without requiring a new series',()=>{
 const q=upcomingSeasonQuery({service:'starz',page:2},'2026-09-28');
 assert.equal(q.get('with_networks'),'318');assert.equal(q.get('page'),'2');assert(!q.has('first_air_date.gte'));
 assert.equal(q.get('first_air_date.lte'),'2026-09-28');assert.equal(q.get('air_date.gte'),'2026-09-29');assert.equal(q.get('air_date.lte'),'2026-12-27');
 assert(!q.has('with_watch_providers'));assert.equal(q.get('with_original_language'),'en');
});
test('upcoming titles rank by a future season premiere, excluding ordinary episodes and undated seasons',()=>{
 const now='2026-09-28',item={first_air_date:'2020-07-12',seasons:[{season_number:3,air_date:'2026-12-04'}]};
 assert.deepEqual(upcomingPremiere(item,now),{date:'2026-12-04',season:3});
 assert.deepEqual(upcomingPremiere({first_air_date:'2026-10-11',seasons:[{season_number:1,air_date:'2026-10-10'}]},now),{date:'2026-10-11',season:1});
 assert.equal(upcomingPremiere({first_air_date:'2020-01-01',next_episode_to_air:{season_number:2,episode_number:3,air_date:'2026-10-02'}},now),null);
 for(const air_date of ['',now,'2026-12-28'])assert.equal(upcomingPremiere({first_air_date:'2020-01-01',seasons:[{season_number:2,air_date}]},now),null);
 assert.deepEqual(upcomingPremiere({...item,next_episode_to_air:{season_number:3,episode_number:1,air_date:'2026-12-05'}},now),{date:'2026-12-05',season:3});
});

import {unseenTitles,pickSubscriptionOffers,matchesPickYear,rankRecommendations} from '../core.js';
test('hide watched uses movie/series identity and can be turned off without changing the library',()=>{
 const titles=[{id:1,type:'movie'},{id:1,type:'tv'},{id:2,type:'movie'}],library={seen:[titles[0]]};
 assert.deepEqual(unseenTitles(titles,library),titles.slice(1));assert.deepEqual(unseenTitles(titles,library,false),titles);assert.equal(library.seen.length,1);
});

test('selected subscriptions exclude rental and channel add-on offers from recommendations',()=>{
 const offers={flatrate:[{provider_name:'Amazon Prime Video'},{provider_name:'Starz Amazon Channel'},{provider_name:'Starz'}],rent:[{provider_name:'Netflix'}]};
 assert.deepEqual(pickSubscriptionOffers(offers,['starz']).map(x=>x.provider_name),['Starz']);
 assert.deepEqual(pickSubscriptionOffers(offers,['prime','starz']).map(x=>x.provider_name),['Amazon Prime Video','Starz']);
 assert.equal(pickSubscriptionOffers(offers,['netflix']).length,0);assert.equal(pickSubscriptionOffers(null,['prime']).length,0);
});

import {matchesBrowseGenre,activeVerifiedOffers,withVerifiedUSOffers} from '../core.js';
test('browse genre filters map movie genres and TV keywords across current and future queries',()=>{
 for(const when of ['now','soon'])for(const page of [1,2]){
  assert.equal(catalogQuery({type:'movie',genre:'horror',when,page}).get('with_genres'),'27');
  const tv=catalogQuery({type:'tv',service:'prime',genre:'horror',when,page});assert.equal(tv.get('with_keywords'),'315058');assert.equal(tv.get('with_networks'),'1024');
 }
 assert.equal(upcomingSeasonQuery({service:'starz',genre:'comedy'}).get('with_genres'),'35');
 assert.equal(catalogQuery({type:'tv',genre:'action'}).get('with_genres'),'10759');
 assert.equal(catalogQuery({type:'movie',genre:'scifi'}).get('with_genres'),'878|14');
 assert.equal(catalogQuery({type:'tv',kind:'standup',genre:'horror'}).get('with_keywords'),'9716,315058');
 assert(matchesBrowseGenre({type:'tv',keywords:{results:[{id:315058}]}},'horror'));
 assert(!matchesBrowseGenre({type:'tv',genre_ids:[18]},'horror'));
 assert(matchesBrowseGenre({type:'movie',genre_ids:[14]},'scifi'));
});
test('verified US corrections are title-specific, dated and do not duplicate upstream offers',()=>{
 const item={type:'tv',id:288673},now='2026-10-08';
 assert.equal(activeVerifiedOffers('2026-10-06').some(x=>x.id===item.id&&x.type===item.type),false);assert.equal(activeVerifiedOffers('2026-12-26').some(x=>x.id===item.id&&x.type===item.type),false);
 assert.equal(activeVerifiedOffers('2026-12-13').some(x=>x.id===1010755),false);
 assert.equal(activeVerifiedOffers('2026-12-14').some(x=>x.id===1010755&&x.service==='prime'),true);
 assert.equal(activeVerifiedOffers('2027-01-16').some(x=>x.id===1010755),false);
 assert.equal(withVerifiedUSOffers(item,{},now).flatrate[0].provider_name,'Amazon Prime Video');
 assert.equal(withVerifiedUSOffers({type:'movie',id:288673},{},now).flatrate.length,0);
 assert.equal(withVerifiedUSOffers(item,{flatrate:[{provider_id:9,provider_name:'Amazon Prime Video'}]},now).flatrate.length,1);
});

test('year filters use original release or series premiere and reject unknown dates',()=>{
 assert(matchesPickYear({date:'1995-12-15'},'1995'));
 assert(!matchesPickYear({date:'1996-01-01'},'1995'));
 assert(matchesPickYear({first_air_date:'2020-01-01',last_air_date:'2026-01-01'},'2020'));
 assert(!matchesPickYear({first_air_date:'2020-01-01',last_air_date:'2026-01-01'},'2026'));
 assert(!matchesPickYear({},'2020'));assert(matchesPickYear({},'all'));
});
test('related recommendations keep their reason, aggregate support and outrank discoveries',()=>{
 const seed={id:1,type:'movie',genre_ids:[80,53]};
 const related={id:2,type:'movie',genre_ids:[80,53],relatedTo:'movie:1',affinity:4,reason:'Because you liked a cop movie'};
 const other={id:3,type:'movie',genre_ids:[35],affinity:4};
 const ranks=rankRecommendations([related,other,{...related,affinity:2},{id:2,type:'movie',affinity:0,reason:'Generic'},{id:4,type:'movie',affinity:0,vote_average:10}],[seed],new Set(['movie:2']));
 assert.deepEqual(ranks.map(x=>x.id),[2,3,4]);assert.equal(ranks[0].affinity,6);assert.equal(ranks[0].reason,related.reason);
 assert.equal(rankRecommendations([{...related,id:2},{...related,id:3}],[seed],new Set(['movie:2']))[0].id,3);
});

test('theater ZIP links preserve leading zeros and reject malformed input',()=>{
 assert.equal(normalizeZip(' 02108 '),'02108');assert.equal(theaterURL('02108'),'https://www.fandango.com/02108_movietimes');
 assert.equal(theaterURL('90210'),'https://www.fandango.com/90210_movietimes');
 for(const zip of ['',null,2108,'00000','1234','123456','ABCDE','75025/evil','<script>'])assert.equal(theaterURL(zip),'');
});


test('Netflix catalog series cannot inherit broadcast season badges or activity ranking',()=>{
 const item={id:549,type:'tv',date:'1990-09-13',catalogService:'netflix',networks:[{id:6}],seasons:[{season_number:26,air_date:'2026-10-01'}],last_episode_to_air:{season_number:26,episode_number:2,air_date:'2026-10-08'}};
 assert.deepEqual(contentLabels(item,'2026-10-09'),[]);
 assert.equal(activityDate(item,'2026-10-09'),'1990-09-13');
 const original={...item,networks:[{id:213}]};
 assert.equal(activityDate(original,'2026-10-09'),'2026-10-08');
 assert.equal(contentLabels(original,'2026-10-09').some(x=>x.text==='SEASON PREMIERE'),false);
 assert.equal(contentLabels(original,'2026-10-09')[0].kind,'episode');
});
test('Below has a temporary Netflix correction with a confirmed US release date',()=>{
 const item={type:'tv',id:285322};
 assert.equal(withVerifiedUSOffers(item,{},'2026-10-07').flatrate.length,0);
 assert.equal(withVerifiedUSOffers(item,{},'2026-10-08').flatrate[0].provider_name,'Netflix');
 assert.equal(withVerifiedUSOffers(item,{},'2026-11-09').flatrate.length,0);
 assert.equal(catalogQuery({service:'netflix',type:'tv',when:'soon'},'2026-10-08').get('with_networks'),'213');
});

import {scheduledVerifiedReleases,hasOfficialNetflixHomepage} from '../core.js';
test('Netflix upcoming movies do not require an existing offer; Animals uses its confirmed Netflix date',()=>{
 const q=catalogQuery({service:'netflix',type:'movie',when:'soon',ids:[8]},'2026-10-08');
 assert(!q.has('with_watch_providers'));assert.equal(q.get('primary_release_date.gte'),'2026-10-09');
 assert.equal(scheduledVerifiedReleases('2026-10-08').find(x=>x.id===1236045).start,'2026-10-09');
 assert(!scheduledVerifiedReleases('2026-10-09').some(x=>x.id===1236045));
 assert.equal(withVerifiedUSOffers({type:'movie',id:1236045},{},'2026-10-08').flatrate.length,0);
 assert.equal(withVerifiedUSOffers({type:'movie',id:1236045},{},'2026-10-09').flatrate[0].provider_name,'Netflix');
 assert(hasOfficialNetflixHomepage({homepage:'https://www.netflix.com/title/81757047'}));
 for(const homepage of ['https://netflix.com.evil.test/title/81757047','https://www.netflix.com/','invalid'])assert(!hasOfficialNetflixHomepage({homepage}));
});

import {matchesOriginalMovie,matchesOriginalSeries,matchesReality,isRealityTV,originalServices} from '../core.js';
test('every streaming service defaults to originals and permits opting into the full catalog',()=>{
 for(const service of originalsOnlyServices){
  const q=catalogQuery({service,type:'tv',ids:[9]});
  assert.equal(q.get('with_networks'),originalNetworks[service]);
  assert.equal(q.get('without_genres'),'10764,10767');
  assert(!catalogQuery({service,type:'tv',ids:[9],scope:'catalog'}).has('with_networks'));
  const movie=catalogQuery({service,type:'movie',when:'soon',ids:[9]});assert(!movie.has('with_watch_providers'));
 }
 assert(catalogQuery({service:'all',type:'tv'}).get('with_networks').includes('213'));
 assert.equal(originalServices('all').length,9);
 assert(!matchesOriginalSeries({type:'tv',networks:[{id:12}]},'prime'));
 assert(!matchesOriginalSeries({type:'tv',networks:[{id:1024}],first_air_date:'1996-09-16'},'prime'));
 assert(matchesOriginalSeries({type:'tv',networks:[{id:453}],first_air_date:'2022-04-14'},'disney'));
});
test('reality and talk are hidden by default while originals can be browsed separately',()=>{
 const reality={type:'tv',genre_ids:[10764],networks:[{id:453}]},talk={type:'tv',genres:[{id:10767}]};
 for(const item of [reality,talk]){assert(isRealityTV(item));assert(!matchesReality(item));assert(matchesReality(item,'include'));assert(matchesReality(item,'only'));}
 for(const item of [{type:'tv',genre_ids:[99]},{type:'tv',genre_ids:[18]},{type:'movie',genre_ids:[35]}]){assert(matchesReality(item));assert(!matchesReality(item,'only'));}
 assert(matchesOriginalSeries(reality,'disney'));
 assert.equal(catalogQuery({type:'tv',reality:'only'}).get('with_genres'),'10764|10767');
 assert(!catalogQuery({type:'tv',reality:'include'}).has('without_genres'));
});
test('original movie evidence applies across all services and rejects licensed theatrical films',()=>{
 const make=(note,homepage='')=>({type:'movie',date:'2026-10-09',homepage,release_dates:{results:[{iso_3166_1:'US',release_dates:[{type:4,release_date:'2026-10-09T00:00:00Z',note}]}]}});
 for(const [service,note] of [['netflix','Netflix'],['prime','Prime Video'],['disney','Hulu'],['peacock','Peacock'],['paramount','Paramount Plus'],['apple','Apple TV+'],['max','HBO Max'],['starz','Starz'],['mgm','MGM Plus']]){assert(matchesOriginalMovie(make(note),service));assert(matchesOriginalMovie(make(note),'all'));}
 const licensed=make('Netflix');licensed.release_dates.results[0].release_dates.push({type:3,release_date:'2026-01-01T00:00:00Z'});assert(!matchesOriginalMovie(licensed,'netflix'));
 assert(!matchesOriginalMovie(make(''),'peacock'));
 assert(matchesOriginalMovie(make('','https://www.netflix.com/title/81757047'),'netflix','soon','2026-10-08'));
 assert(!matchesOriginalMovie(make('','https://netflix.com.evil.test/title/81757047'),'netflix','soon','2026-10-08'));
});
