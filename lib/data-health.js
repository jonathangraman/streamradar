// Public synthetic production probes only. This is an operational report, not
// provider billing/usage telemetry or independent catalog completeness proof.
import {verifiedUSOffers,pickSubscriptionOffers,shiftedDate} from '../core.js';
const MINUTE=60000,HOUR=60*MINUTE;
export function freshness(timestamp,now,maxAge){
 const time=Date.parse(timestamp);
 if(!Number.isFinite(time)||time>now+5*MINUTE)return 'unknown';
 return now-time>maxAge?'stale':'fresh';
}
export function assessSports(data,now=Date.now()){
 const rows=[];
 if(!Array.isArray(data?.events))return [{name:'Sports feed',status:'fail',detail:'Invalid events payload'}];
 const fresh=freshness(data.fetchedAt,now,20*MINUTE);
 rows.push({name:'Sports feed',status:fresh==='stale'||(data.schedulePartial??data.partial)?'fail':data.partial||fresh==='unknown'?'warn':'pass',detail:'Retrieved '+(data.fetchedAt||'unknown')+(data.partial?' · partial feed':'')});
 for(const league of ['NFL','NBA','NHL','MLB']){
  const games=new Map();
  for(const e of data.events.filter(e=>e.league===league&&Date.parse(e.start)>=now)){if(!games.has(e.id))games.set(e.id,[]);games.get(e.id).push(e);}
  const missingGames=[...games.values()].filter(events=>events.every(e=>e.provider==='unknown'||!String(e.network||'').trim()&&!e.expected));
  const missing=missingGames.length;
  const expected=[...games.values()].filter(events=>events.every(e=>e.expected||e.provider==='unknown'||!String(e.network||'').trim())).length;
  const status=data.leagueStatus?.[league]?.status;
  rows.push({name:league+' schedule',status:status==='unavailable'?'fail':status==='partial'||missing||expected?'warn':'pass',detail:games.size+' upcoming games; '+missing+' missing broadcast; '+expected+' only expected/unknown'+(!games.size?' (no games in window; may be offseason)':'')+(status?' · '+status:' · legacy feed status unavailable')});
  for(const [game] of missingGames)rows.push({name:league+' missing broadcast '+game.id,status:'warn',detail:(game.title||game.id)+' · '+game.start+' · '+(game.source||'source not supplied')});
 }
 if(data.nbaOfficialStatus&&data.nbaOfficialStatus!=='available')rows.push({name:'Official NBA feed',status:'warn',detail:'Official source unavailable/empty; inspect ESPN fallback'});
 return rows;
}
export function assessNflCoverage(coverage,sports,now=Date.now()){
 const nextRegional=(sports?.events||[]).some(e=>e.league==='NFL'&&['fox','paramount'].includes(e.provider)&&Date.parse(e.start)>=now&&Date.parse(e.start)<=now+7*24*HOUR);
 const valid=coverage?.status==='available'&&!coverage.preview&&Date.parse(coverage.expiresAt)>now;
 if(!valid)return {name:'NFL regional sample',status:nextRegional?'fail':'warn',detail:'No current reviewed ZIP coverage; national feeds unaffected'};
 const soon=Date.parse(coverage.expiresAt)-now<=48*HOUR;
 return {name:'NFL regional sample',status:soon?'warn':'pass',detail:(coverage.market||'Sample market')+' · '+(coverage.assignments?.length||0)+' assignments · expires '+coverage.expiresAt+(soon?' · review due soon':'')};
}
export function assessCorrection(entry,offers,date){
 const matched=pickSubscriptionOffers(offers,[entry.service]).length>0;
 const expired=entry.reviewUntil<date,soon=entry.reviewUntil<=shiftedDate(date,7);
 return {name:'Correction '+entry.type+':'+entry.id+' / '+entry.service,status:expired&&!matched?'warn':!expired&&soon?'warn':'pass',detail:matched?'Upstream subscription listed'+(expired?' · expired override no longer needed':''):expired?'Expired override; upstream has no matching offer; investigate, do not renew blindly':'Temporary correction; upstream has no matching offer'+(soon?' · review due within 7 days':'')};
}
export async function collectHealth({get,now=Date.now(),expectedCommit=null,corrections=verifiedUSOffers}){
 const report=[],date=new Date(now).toISOString().slice(0,10);
 const probe=async(name,path,check)=>{try{const data=await get(path);const result=check(data);report.push(...(Array.isArray(result)?result:[{name,...result}]));return data;}catch(e){report.push({name,status:'fail',detail:String(e.message||'Probe failed').slice(0,120)});return null;}};
 const paths=[
  probe('Production version','/version.json',d=>({status:/^[a-f0-9]{40}$/.test(d.commit||'')&&(!expectedCommit||expectedCommit===d.commit)?'pass':'fail',detail:'Commit '+(d.commit||'unknown')+' · built '+(d.builtAt||'unknown')})),
  ...['movie','tv'].map(type=>probe('TMDB '+type+' provider catalog','/api/tmdb?path='+encodeURIComponent('/watch/providers/'+type)+'&watch_region=US',d=>({status:Array.isArray(d.results)&&d.results.length&&freshness(d._fetchedAt,now,30*MINUTE)==='fresh'?'pass':'fail',detail:(d.results?.length||0)+' providers · fetched '+(d._fetchedAt||'unknown')}))),
  ...['movie','tv'].flatMap(type=>['day','week'].map(period=>probe('Trending '+type+' '+period,'/api/tmdb?path='+encodeURIComponent('/trending/'+type+'/'+period)+'&page=1',d=>({status:Array.isArray(d.results)&&d.results.length&&freshness(d._fetchedAt,now,30*MINUTE)==='fresh'?'pass':'fail',detail:(d.results?.length||0)+' titles · fetched '+(d._fetchedAt||'unknown')})))),
  probe('Critic scores','/api/ratings?type=movie&id=550',d=>({status:Array.isArray(d.ratings)&&d.ratings.length&&freshness(d.fetchedAt,now,2*HOUR)==='fresh'?'pass':'fail',detail:(d.ratings?.length||0)+' ratings · fetched '+(d.fetchedAt||'unknown')})),
  probe('NBA ZIP sample','/api/nba-blackouts?zip=75025',d=>({status:Array.isArray(d.teams)&&d.teams.length?'pass':'warn',detail:(d.teams?.length||0)+' team territories returned'})),
  probe('NHL ZIP sample','/api/nhl-blackouts?zip=75025',d=>({status:d.status==='available'&&d.teams?.length?'pass':'warn',detail:(d.teams?.length||0)+' team territories returned'}))
 ];
 const [sports,nfl]=await Promise.all([probe('Sports feed','/api/sports',d=>assessSports(d,now)),get('/api/nfl-coverage?zip=75025').catch(()=>null),...paths]);
 report.push(assessNflCoverage(nfl,sports,now));
 for(const entry of corrections){
  if(entry.start>date)continue;
  await probe('Correction '+entry.type+':'+entry.id,'/api/tmdb?path='+encodeURIComponent('/'+entry.type+'/'+entry.id+'/watch/providers'),d=>assessCorrection(entry,d.results?.US||{},date));
 }
 report.push({name:'MLB regional automation',status:'warn',detail:'Official ZIP lookup requires user verification; no automatic territory feed configured'});
 return report.sort((a,b)=>({fail:0,warn:1,pass:2})[a.status]-({fail:0,warn:1,pass:2})[b.status]||a.name.localeCompare(b.name));
}
export function markdownReport(rows,now=Date.now()){
 const counts=Object.fromEntries(['pass','warn','fail'].map(s=>[s,rows.filter(r=>r.status===s).length]));
 const clean=v=>String(v??'').replace(/[|\r\n]/g,' ').replace(/[<>]/g,'');
 return '# StreamRadar data health\n\nChecked '+new Date(now).toISOString()+' · '+counts.pass+' passed · '+counts.warn+' warnings · '+counts.fail+' failures\n\n| Check | Status | Result |\n|---|---|---|\n'+rows.map(r=>'| '+clean(r.name)+' | '+r.status.toUpperCase()+' | '+clean(r.detail)+' |').join('\n')+'\n\nPublic synthetic checks only. ZIP samples are fixed test values, not user locations. Upstream retrieval timestamps are not guarantees of content accuracy. An empty offseason schedule is not a feed failure. No account data, keys, request logs or billing information is included.\n';
}
