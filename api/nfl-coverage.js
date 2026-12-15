import {loadNflFeeds} from '../lib/nfl-feed-store.js';
import {NFL_SOURCES} from '../lib/nfl-broadcast-reconcile.js';
import {nextCoverageSunday,reviewedCoverageWeeks,validCoverageWindow} from '../lib/nfl-regional-weeks.js';
import {protectApi} from '../lib/api-guard.js';
// Reviewed and authorized NFL regional coverage. No live third-party scraping.
// Authorized data can be supplied as NFL_COVERAGE_JSON (see schema below).
// Small manual Week 14 fixture: Dallas assignments independently identified by the user.
const fixture={
  date:'2026-12-13',expiresAt:'2026-12-14T05:00:00Z',preview:true,
  zipToDma:{'75025':'623','75093':'623','75034':'623','75020':'657','75090':'657'},
  markets:{'623':{name:'Dallas–Fort Worth',complete:{cbs:true,fox:true},
    cbs:[['401873113','','']],
    fox:[['401873119','',''],['401873120','','']]}}
};
// Config shape: {date,expiresAt,zipToDma,markets:{[dma]:{name,complete:{cbs,fox},
// cbs:[[espnEventId,station,channel]],fox:[[espnEventId,station,channel]]}}.
// Completeness must be explicitly confirmed per network; empty/missing data is unknown.
export function lookupCoverage(zip,data=fixture,now=Date.now(),leadDays=7){
 if(typeof zip!=='string'||!/^\d{5}$/.test(zip))return {status:'invalid'};
 const dma=Object.hasOwn(data?.zipToDma||{},zip)?String(data.zipToDma[zip]):null;
 const date=String(data?.date||'');
 if(!validCoverageWindow(data,now,leadDays))return {status:'expired',dma};
 if(!dma||!/^\d{3}$/.test(dma))return {status:'unknown'};
 const market=Object.hasOwn(data.markets||{},dma)?data.markets[dma]:null;
 if(!market)return {status:'unknown',dma};
 const assignments=[],complete={};
 for(const network of ['cbs','fox']){
  const entries=Array.isArray(market[network])?market[network]:[];
  const valid=entries.flatMap(x=>{
   if(Array.isArray(x)&&/^\d+$/.test(String(x[0]))&&typeof x[1]==='string'&&typeof x[2]==='string')return [{network,espnId:String(x[0]),station:x[1].slice(0,32),channel:x[2].slice(0,12)}];
   return [];
  });
  complete[network]=market.complete?.[network]===true&&valid.length>0&&valid.length===entries.length&&new Set(valid.map(a=>a.espnId)).size===valid.length;
  assignments.push(...valid);
 }
 if(new Set(assignments.map(a=>a.espnId)).size!==assignments.length)return {status:'unknown',dma};
 return {status:assignments.length?'available':'unknown',dma,date,expiresAt:data.expiresAt,market:String(market.name||dma),preview:data.preview===true,complete,assignments};
}
// Only explicit, dated assignments qualify; an expired or preview week is never used.
function availableWeeks(zip,data,now,leadDays=14){
 const weeks=Array.isArray(data?.weeks)?data.weeks:data?[data]:[];
 return weeks.map(w=>({...lookupCoverage(zip,w,now,leadDays),source:w?.source||'https://www.nfl.com/ways-to-watch',checkedAt:w?.checkedAt||null}))
  .filter(w=>w.status==='available'&&!w.preview).sort((a,b)=>a.date.localeCompare(b.date));
}
export function lookupCoverageWeeks(zip,data=fixture,now=Date.now()){
 if(typeof zip!=='string'||!/^\d{5}$/.test(zip))return {status:'invalid'};
 const weeks=Array.isArray(data?.weeks)?data.weeks:[data];
 const candidates=weeks.filter(w=>validCoverageWindow(w,now,7)).sort((a,b)=>a.date.localeCompare(b.date));
 const selected=candidates[0];
 return selected?{...lookupCoverage(zip,selected,now),source:selected.source||'https://www.nfl.com/ways-to-watch',checkedAt:selected.checkedAt||null}:{status:weeks.length?'expired':'unknown',source:'https://www.nfl.com/ways-to-watch'};
}
// Separate the data delivered to the viewer from the operational reason a week
// is absent. Missing data is never turned into a guessed local assignment.
export function regionalCoverageResponse(zip,{feeds={},health={}}={},manual=null,now=Date.now(),reviewed=reviewedCoverageWeeks){
 const official=feeds.coverage;
 const weeks=availableWeeks(zip,{weeks:(official?.coverageWeeks||[]).map(w=>({...w,checkedAt:official.checkedAt,source:NFL_SOURCES.coverage.url}))},now);
 for(const week of [...availableWeeks(zip,manual,now),...availableWeeks(zip,{weeks:reviewed},now)]){
  if(!weeks.some(w=>w.date===week.date))weeks.push(week);
 }
 weeks.sort((a,b)=>a.date.localeCompare(b.date));
 const targetDate=nextCoverageSunday(now),current=weeks.find(w=>w.date===targetDate);
 const providerStatus=health.coverage?.status||'disabled';
 let coverageState;
 if(current)coverageState='available';
 else if(['unavailable','fallback'].includes(providerStatus))coverageState='provider-unavailable';
 else if(providerStatus!=='disabled')coverageState='awaiting-publication';
 else if(manual||reviewed.length)coverageState='review-required';
 else coverageState='not-configured';
 const diagnostics={coverageState,targetDate,providerStatus};
 return weeks.length?{...(current||weeks[0]),weeks,...diagnostics}:{status:'unknown',...diagnostics,source:'https://www.nfl.com/ways-to-watch'};
}
async function handler(req,res){
 if(req.method!=='GET')return res.status(405).json({error:'Method not allowed'});

 try{
 const zip=req.query?.zip;
 if(typeof zip!=='string'||!/^\d{5}$/.test(zip))return res.status(400).json({status:'invalid'});
 const feeds=await loadNflFeeds();
 const data=process.env.NFL_COVERAGE_JSON?JSON.parse(process.env.NFL_COVERAGE_JSON):null;
 const result=regionalCoverageResponse(zip,feeds,data);
 res.setHeader('Cache-Control','private, no-store');
 return res.status(result.status==='invalid'?400:200).json(result);
 }catch{return res.status(503).json({status:'unavailable'});}
}

export default protectApi('nfl-coverage',handler);

