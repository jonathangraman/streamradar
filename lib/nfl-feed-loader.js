import {nextCoverageSunday,validCoverageWindow} from './nfl-regional-weeks.js';
import {NFL_SOURCES} from './nfl-broadcast-reconcile.js';
// Only explicitly licensed, operator-configured structured endpoints are contacted.
// The provider website is NOT treated as an API endpoint.
const TTL=6*3600000,UNPUBLISHED_TTL=30*60000,MAX_BYTES=2*1024*1024;
export function validateNflFeed(data,now=Date.now()){
 const checked=Date.parse(data?.checkedAt);
 if(!Number.isFinite(checked)||checked>now||now-checked>7*86400000||!Array.isArray(data.records)||data.records.length>2000)throw Error('Invalid or stale provider snapshot');
 const records=data.records.map(r=>{
  if(!r||!/^\d+$/.test(String(r.espnEventId))||!/^\d{4}-\d{2}-\d{2}$/.test(r.date||'')||!Number.isFinite(Date.parse(r.date+'T00:00:00Z')))throw Error('Invalid game identifier or date');
  const field=k=>typeof r[k]==='string'?r[k].trim().slice(0,180):'';
  return {espnEventId:String(r.espnEventId),date:r.date,network:field('network'),playByPlay:field('playByPlay'),analyst:field('analyst'),reporters:Array.isArray(r.reporters)?r.reporters.filter(v=>typeof v==='string').slice(0,8).map(v=>v.slice(0,180)):[]};
 });
 const coverageWeeks = data.coverageWeeks;
 if (coverageWeeks !== undefined && (!Array.isArray(coverageWeeks) || coverageWeeks.length > 4 ||
  coverageWeeks.some(week => !week || !/^\d{4}-\d{2}-\d{2}$/.test(week.date || '') ||
   !Number.isFinite(Date.parse(week.expiresAt)) || !week.zipToDma || !week.markets))) {
  throw Error('Invalid regional coverage snapshot');
 }
 return {authorized:true,checkedAt:new Date(checked).toISOString(),records,
  ...(coverageWeeks && {coverageWeeks})};
}
export async function refreshNflFeeds({config,cache,fetcher=fetch,now=Date.now(),force=false}){
 const feeds={},health={};
 await Promise.all(Object.keys(NFL_SOURCES).map(async id=>{
  const cfg=config?.[id];
  if(cfg?.authorized!==true){health[id]={status:'disabled'};return;}
  let old=null;
  try{old=await cache.get(id);}catch{}
  // Short polling window when the authorized regional source has not yet
  // published the upcoming Sunday. A prior week's cache must not delay rollover.
  const target=nextCoverageSunday(now);
  const currentWeek=old?.feed?.coverageWeeks?.some?.(w=>w.date===target&&validCoverageWindow(w,now));
  const ttl=id==='coverage'&&!currentWeek?UNPUBLISHED_TTL:TTL;
  if(!force&&old&&Date.parse(old.retrievedAt)<=now&&now-Date.parse(old.retrievedAt)<ttl){
   try{feeds[id]=validateNflFeed(old.feed,now);health[id]={status:'cached',checkedAt:feeds[id].checkedAt};return;}catch{}
  }
  try{
   const url=new URL(cfg.url);if(url.protocol!=='https:'||url.username||url.password)throw Error('HTTPS feed required');
   // One bounded retry for transient transport/5xx failures, within the same
   // eight-second budget. Never retry a denied or rate-limited request.
   const signal=AbortSignal.timeout(8000);
   const options={redirect:'error',signal,headers:{Accept:'application/json',...(cfg.token && {Authorization:'Bearer '+cfg.token})}};
   let res;
   for(let attempt=0;attempt<2;attempt++){
    try{res=await fetcher(url.href,options);}catch(error){if(attempt||signal.aborted)throw error;}
    if(res&&(res.status<500||attempt))break;
    if(res?.body)await res.body.cancel();
    await new Promise(resolve=>setTimeout(resolve,200));
    signal.throwIfAborted();
   }

   if(!res.ok)throw Error('Provider response '+res.status);
   if(Number(res.headers.get('content-length'))>MAX_BYTES)throw Error('Feed too large');
   const reader=res.body.getReader(),decoder=new TextDecoder();let size=0,raw='';
   try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BYTES){await reader.cancel();throw Error('Feed too large');}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();}finally{reader.releaseLock();}
   const feed=validateNflFeed(JSON.parse(raw),now);
   if (Date.parse(feed.checkedAt)<Date.parse(old?.feed?.checkedAt)) throw Error('Provider snapshot moved backwards');
   feeds[id]=feed;health[id]={status:'fresh',checkedAt:feed.checkedAt,records:feed.records.length};
   try { await cache.set(id,{retrievedAt:new Date(now).toISOString(),feed}); }
   catch { health[id].cacheWriteFailed=true; }
  }catch{
   try{feeds[id]=validateNflFeed(old?.feed,now);health[id]={status:'fallback',checkedAt:feeds[id].checkedAt};}catch{health[id]={status:'unavailable'};}
  }
 }));
 return {feeds,health};
}

