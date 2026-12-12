import {mergeTrendingFeeds} from './core.js';
import {isKidsTitle,filterKidsTitles,normalize,keyOf,isEnglish,matchesReality,pickSubscriptionOffers,withVerifiedUSOffers,upcomingSeasonQuery,futureMovieQuery,movieStreamingEvents,matchesOriginalSeries,shiftedDate,serviceDefinitions,unseenTitles,activeVerifiedOffers,scheduledVerifiedReleases} from './core.js';
import {localDay,serviceChoices} from './personalization.js';
export const homeSections=[
 {id:'tonight',label:'Tonight',hint:'Today’s releases & favorite teams'},
 {id:'continue',label:'Continue watching',hint:'Next unwatched episodes'},
 {id:'trending',label:'Trending',hint:'Popular on your services'},
 {id:'soon',label:'Coming soon',hint:'The next seven days'}
];
export function normalizeDashboard(value){return Array.isArray(value)?homeSections.filter(s=>value.includes(s.id)).map(s=>s.id):homeSections.map(s=>s.id);}
const unique=items=>[...new Map(items.filter(Boolean).map(x=>[keyOf(x),x])).values()];
const playable=items=>items.filter(x=>x&&isEnglish(x)&&matchesReality(x,'exclude'));
const dateOK=(date,start,end)=>typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&date>=start&&date<=end;
export function firstUnwatchedSeason(item,progress,date){
 const watched=progress?.episodes||{};
 return (item.seasons||[]).filter(s=>Number.isInteger(s.season_number)&&s.season_number>0&&s.air_date&&s.air_date<=date).sort((a,b)=>a.season_number-b.season_number).find(s=>!Number.isInteger(s.episode_count)||s.episode_count<1||Object.keys(watched).filter(k=>watched[k]===true&&k.startsWith(s.season_number+':')&&Number(k.split(':')[1])>=1&&Number(k.split(':')[1])<=s.episode_count).length<s.episode_count);
}
export function nextUnwatchedEpisode(episodes,season,progress,date){
 return (episodes||[]).filter(e=>Number.isInteger(e.episode_number)&&e.episode_number>0&&dateOK(e.air_date,'0001-01-01',date)&&progress?.episodes?.[season+':'+e.episode_number]!==true).sort((a,b)=>a.episode_number-b.episode_number)[0]||null;
}
export async function loadDashboardSection({section,prefs,library,date,api,sports,hideWatched=true,hideKids=false}){
 let partial=false;
 const safe=async fn=>{try{return await fn();}catch{partial=true;return null;}};
 const map=async(items,fn)=>{let index=0,out=[];await Promise.all(Array.from({length:Math.min(3,items.length)},async()=>{while(index<items.length){const i=index++;out[i]=await safe(()=>fn(items[i]));}}));return out.filter(Boolean);};
 const get=async(path,type)=>{const d=await api(path);return filterKidsTitles(playable((d.results||[]).map(x=>normalize(x,type))),hideKids);};
 const selected=prefs.services.filter(id=>serviceDefinitions.some(s=>s.id===id&&!['all','theaters'].includes(id)));
 if(section==='continue'){
  const tracked=Object.values(library.progress||{}).filter(p=>p.tracking&&p.item?.type==='tv').slice(0,8);
  const rows=await map(tracked,async p=>{
   const item=normalize(await api('/tv/'+p.item.id),'tv');if(!item)return null;
   const season=firstUnwatchedSeason(item,p,date);if(!season)return null;
   const data=await api('/tv/'+item.id+'/season/'+season.season_number);
   const ep=nextUnwatchedEpisode(data.episodes,season.season_number,p,date);if(!ep)return null;
   return {item,label:'S'+season.season_number+' E'+ep.episode_number+(ep.name?' · '+ep.name:''),date:ep.air_date};
  });return {rows,partial};
 }
 if(section==='trending'){
  if(!selected.length)return {rows:[],partial:false};
  const feeds=await Promise.all(['movie','tv'].flatMap(type=>['day','week'].map(period=>safe(async()=>({type,period,results:(await api('/trending/'+type+'/'+period+'?page=1')).results||[]})))));
  const candidates=unseenTitles(filterKidsTitles(playable(mergeTrendingFeeds(feeds.filter(Boolean),date)),hideKids),library,hideWatched).slice(0,28);
  const rows=await map(candidates,async item=>{
   if(!item.date||item.date>date)return null;
   const data=await api('/'+item.type+'/'+item.id+'/watch/providers');
   const matches=pickSubscriptionOffers(withVerifiedUSOffers(item,data.results?.US||{},date),selected);
   if(!matches.length)return null;
   return {item,label:matches.slice(0,2).map(p=>p.provider_name).join(' / ')};
  });return {rows:rows.slice(0,6),partial};
 }
 if(!['tonight','soon'].includes(section))return {rows:[],partial:false};
 const start=section==='tonight'?date:shiftedDate(date,1),end=section==='tonight'?date:shiftedDate(date,7);
 const saved=unique([...library.watchlist,...Object.values(library.progress||{}).filter(p=>p.tracking).map(p=>p.item)]),savedKeys=new Set(saved.map(keyOf));
 const tvQuery=upcomingSeasonQuery({service:'mine',personalServices:selected,scope:'originals',kind:'tv',page:1},date);
 for(const k of ['first_air_date.lte','with_watch_providers','watch_region','with_watch_monetization_types'])tvQuery.delete(k);
 tvQuery.set('air_date.gte',start);tvQuery.set('air_date.lte',end);
 const movieQuery=futureMovieQuery({page:1},date);movieQuery.set('release_date.gte',start);movieQuery.set('release_date.lte',end);
 const corrections=[...activeVerifiedOffers(date),...scheduledVerifiedReleases(date)].filter(x=>dateOK(x.start,start,end)&&(selected.includes(x.service)||savedKeys.has(keyOf(x))));
 const [shows,movies,games]=await Promise.all([
  selected.length?safe(()=>get('/discover/tv?'+tvQuery,'tv')):[],
  selected.length?safe(()=>get('/discover/movie?'+movieQuery,'movie')):[],
  section==='tonight'&&prefs.favorites.length?safe(()=>sports(prefs)):[]
 ]);
 const candidates=unique([...saved.slice(0,8),...corrections,...(shows||[]).slice(0,8),...(movies||[]).slice(0,8)]).slice(0,26);
 const rows=await map(candidates,async candidate=>{
  const item=normalize(await api('/'+candidate.type+'/'+candidate.id+(candidate.type==='movie'?'?append_to_response=release_dates':'')),candidate.type);
  if(!item||!isEnglish(item)||(!savedKeys.has(keyOf(item))&&(!matchesReality(item,'exclude')||hideKids&&isKidsTitle(item))))return null;
  if(item.type==='movie'){
   const event=movieStreamingEvents(item,savedKeys.has(keyOf(item))?'all':selected,date,7).find(e=>dateOK(e.date,start,end));
   return event?{item:{...item,calendarEvent:event},date:event.date,label:(serviceChoices[event.service]||event.service)+' · Streaming release'}:null;
  }
  const affiliation=selected.find(s=>matchesOriginalSeries(item,s));
  if(!affiliation&&!savedKeys.has(keyOf(item)))return null;
  const ep=[item.last_episode_to_air,item.next_episode_to_air].filter(e=>e?.season_number>0&&e.episode_number>0&&dateOK(e.air_date,start,end)).sort((a,b)=>a.air_date.localeCompare(b.air_date)||a.episode_number-b.episode_number)[0];
  const season=(item.seasons||[]).filter(s=>s.season_number>0&&dateOK(s.air_date,start,end)).sort((a,b)=>a.air_date.localeCompare(b.air_date))[0];
  const event=ep?{date:ep.air_date,kind:'episode',season:ep.season_number,episode:ep.episode_number,label:'S'+ep.season_number+' E'+ep.episode_number,source:'TMDB scheduled air date'}:season?{date:season.air_date,kind:'season',season:season.season_number,label:'Season '+season.season_number+' premiere',source:'TMDB scheduled air date'}:null;
  return event?{item:{...item,calendarEvent:{...event,service:affiliation}},date:event.date,label:event.label+' · Scheduled'+(affiliation?' · '+serviceChoices[affiliation]:'')}:null;
 });
 const gameRows=(games||[]).filter(g=>localDay(g.start)===date).map(g=>({game:g,date,label:new Date(g.start).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})+(g.services?.length?' · '+g.services.join(' / '):' · Broadcast TBD')}));
 return {rows:[...gameRows,...rows.sort((a,b)=>a.date.localeCompare(b.date))].slice(0,6),partial};
}
