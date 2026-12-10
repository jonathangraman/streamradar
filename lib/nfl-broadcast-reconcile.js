// Normalize authorized provider records; no scraping or implicit permissions.
export const NFL_SOURCES=Object.freeze({
 coverage:{name:'NFL Coverage Maps',url:'https://nflcoveragemaps.com/'},
 insider:{name:'Programming Insider',url:'https://programminginsider.com/'},
 awful:{name:'Awful Announcing',url:'https://awfulannouncing.com/'}
});
const clean=v=>typeof v==='string'?v.trim().replace(/\s+/g,' '):'';
const key=v=>clean(v).toLowerCase();
const validDay=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'));
const network=v=>({CBS:'CBS',FOX:'FOX',NBC:'NBC',ABC:'ABC',ESPN:'ESPN','ESPN+':'ESPN+', 'PRIME VIDEO':'Prime Video',PEACOCK:'Peacock',NETFLIX:'Netflix','NFL NETWORK':'NFL Network'})[clean(v).toUpperCase()]||'';
export function reconcileNflBroadcasts(games,feeds,{now=Date.now(),maxAge=7*86400000}={}){
 const records={},conflicts=[],seen=new Set();
 for(const game of games){
  if(game.league!=='NFL'||!/^\d+$/.test(String(game.espnEventId)))continue;
  const stamp=Date.parse(game.start);if(!Number.isFinite(stamp))continue;
  const date=new Date(stamp).toISOString().slice(0,10),id=String(game.espnEventId);
  if(seen.has(id))continue;
  seen.add(id);
  const candidates=[];
  for(const provider of Object.keys(NFL_SOURCES)){
   const feed=feeds?.[provider];const checked=Date.parse(feed?.checkedAt);
   if(feed?.authorized!==true||!Number.isFinite(checked)||checked>now||now-checked>maxAge||!Array.isArray(feed.records))continue;
   const matches=feed.records.filter(r=>String(r.espnEventId)===id&&validDay(r.date)&&r.date===date);
   if(matches.length!==1){if(matches.length>1)conflicts.push({id,field:'duplicate',provider});continue;}
   const r=matches[0];candidates.push({provider,network:network(r.network),playByPlay:clean(r.playByPlay),analyst:clean(r.analyst),reporters:Array.isArray(r.reporters)?r.reporters.map(clean).filter(Boolean):[],checkedAt:feed.checkedAt});
  }
  const out={date};
  const resolve=(field,order,usable,signature)=>{
   const choices=order.map(p=>candidates.find(c=>c.provider===p)).filter(c=>c&&usable(c));
   if(!choices.length)return null;
   const distinct=new Set(choices.map(signature));
   if(distinct.size>1){conflicts.push({id,field,providers:choices.map(c=>c.provider)});return null;}
   return {record:choices[0],sources:choices.map(c=>c.provider),crossVerified:choices.length>1};
  };
  const tv=resolve('network',['coverage','insider','awful'],c=>!!c.network,c=>key(c.network));
  if(tv)Object.assign(out,{network:tv.record.network,networkSources:tv.sources,networkCrossVerified:tv.crossVerified});
  const crew=resolve('crew',['insider','awful','coverage'],c=>c.playByPlay&&c.analyst,c=>key(c.playByPlay)+'|'+key(c.analyst));
  if(crew)Object.assign(out,{playByPlay:crew.record.playByPlay,analyst:crew.record.analyst,reporters:crew.record.reporters,asOf:crew.record.checkedAt,crewSources:crew.sources,crewCrossVerified:crew.crossVerified});
  if(tv||crew)records[id]=out;
 }
 return {records,conflicts};
}
