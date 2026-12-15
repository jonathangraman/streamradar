import {isNflScheduleVisible,nflViewingWeek} from '../core.js';
import {applyOfficialNflCorrections} from '../lib/nfl-official-corrections.js';
import {loadNflFeeds} from '../lib/nfl-feed-store.js';
import {reconcileNflBroadcasts} from '../lib/nfl-broadcast-reconcile.js';
import {protectApi} from '../lib/api-guard.js';
import {loadNhl,loadMlb} from '../lib/nhl-mlb.js';
import {nflBroadcastCrew} from '../lib/nfl-broadcast-crew.js';
// NBA 2026-27 local viewing guide supplied by user, dated 2026-11-24. Season reference, not game-level confirmation.
const nbaLocal2026={"hawks":"Prime Video","celtics":"NBC Sports Boston add-on to Peacock","nets":"YES Network on DAZN","hornets":"DAZN","bulls":"Chicago Sports Network App","cavaliers":"DAZN","pistons":"DAZN","pacers":"DAZN","heat":"Local10+ Platinum","bucks":"Bucks+","knicks":"MSG Network on DAZN","magic":"DAZN","76ers":"NBC Sports Philadelphia add-on to Peacock","raptors":"Sportsnet+ / TSN+ (Canada)","wizards":"Monumental+","mavericks":"MavsTV+","nuggets":"Altitude+","warriors":"NBC Sports Bay Area add-on to Peacock","rockets":"SCHN+","clippers":"ClipperVision","lakers":"Spectrum SportsNet+","grizzlies":"DAZN","timberwolves":"DAZN","pelicans":"Pelicans+","thunder":"Thunder+","suns":"Suns+","blazers":"BlazerVision","kings":"Kings+ / NBC Sports California on Peacock","spurs":"DAZN","jazz":"Jazz+ / SEG+"};
// Development-only TheSportsDB adapter. Enable only on authorized preview environments.
const channels={netflix:/^netflix$/i,prime:/^(amazon )?prime video$/i,peacock:/^peacock( premium)?$/i,paramount:/^paramount\s*(\+|plus)$/i,apple:/^apple tv(\+| plus)?$/i,max:/^(hbo max|max)$/i,disney:/^(disney\+|hulu)$/i,espn:/^espn(\+| plus)$/i,youtube:/^youtube( tv)?$/i,sundayticket:/^(nfl )?sunday ticket$/i,nflplus:/^nfl(\+| plus)$/i,fox:/^fox one$/i};
export function normalizeBroadcast(row,now=Date.now()){
 const country=String(row.strCountry||'').trim();
 if(!/^(united states( of america)?|usa|us)$/i.test(country))return null;
 const network=String(row.strChannel||'').trim().replace(/\s+(US|USA)$/i,'');
 const nfl=row.strLeague==='NFL';
 const mapping=nfl?({CBS:['paramount','Regional · local CBS'],FOX:['fox','Regional · local FOX'],NBC:['peacock','National · NBC'],ESPN:['espn','Eligible ESPN plan'],ABC:['espn','Check ESPN plan'], 'NFL NETWORK':['nflplus','Phones/tablets · eligible plan']}[network.toUpperCase()]):null;
 const provider=Object.keys(channels).find(k=>channels[k].test(network))||mapping?.[0];
 const league=String(row.strLeague||''),sport=String(row.strSport||'');
 const label=/^(NFL|NBA|WNBA|MLB|NHL|UFC|WWE|NASCAR)$/i.test(league)?league.toUpperCase():/formula 1/i.test(league)?'Formula 1':/college.*football|ncaa.*football/i.test(league)?'College football':/college.*basketball|ncaa.*basketball/i.test(league)?'College basketball':/soccer/i.test(sport)?'Soccer':/golf/i.test(sport)?'Golf':/tennis/i.test(sport)?'Tennis':null;
 const stamp=String(row.strTimestamp||row.strTimeStamp||'').replace(' ','T').replace(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})$/,'$1Z'); // SportsDB UTC date/time convention observed in sample.
 const start=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/i.test(stamp)?Date.parse(stamp):NaN;
 const id=String(row.idEvent||'');
 if(!provider||!label||!/^\d+$/.test(id)||!row.strEvent||!Number.isFinite(start)||(start<now&&label!=='NFL')||(/cancel|postpon/i.test(row.strStatus||'')||row.strPostponed==='yes'))return null;
 return {id,title:String(row.strEvent),league:label,provider,network,availability:mapping?.[1]||'',expected:!!mapping,region:'US',start:new Date(start).toISOString(),source:'https://www.thesportsdb.com/event/'+id};
}

// Official NBA public schedule schema, preview only. Do not bypass upstream access restrictions.
// Cross-source NBA identity uses canonical league team IDs, never ESPN numeric IDs.
const nbaTeamIds={"hawks":1610612737,"celtics":1610612738,"nets":1610612751,"hornets":1610612766,"bulls":1610612741,"cavaliers":1610612739,"pistons":1610612765,"pacers":1610612754,"heat":1610612748,"bucks":1610612749,"knicks":1610612752,"magic":1610612753,"76ers":1610612755,"raptors":1610612761,"wizards":1610612764,"mavericks":1610612742,"nuggets":1610612743,"warriors":1610612744,"rockets":1610612745,"clippers":1610612746,"lakers":1610612747,"grizzlies":1610612763,"timberwolves":1610612750,"pelicans":1610612740,"thunder":1610612760,"suns":1610612756,"blazers":1610612757,"kings":1610612758,"spurs":1610612759,"jazz":1610612762};
export const nbaTeamId=name=>nbaTeamIds[String(name||'').trim().toLowerCase().split(/\s+/).at(-1)]||null;
export function reconcileNbaRows(official,espn){
 const group=rows=>{const games=new Map();for(const r of rows){if(!games.has(r.id))games.set(r.id,[]);games.get(r.id).push(r);}return [...games.values()];};
 const identity=r=>{const [h,a]=String(r.title||'').split(/\s+vs\.?\s+/i);return [r.homeTeamId||nbaTeamId(h),r.awayTeamId||nbaTeamId(a)];};
 const matches=(a,b)=>{const x=identity(a),y=identity(b),t=Date.parse(a.start),u=Date.parse(b.start);return x.every(Boolean)&&x[0]===y[0]&&x[1]===y[1]&&Number.isFinite(t)&&Number.isFinite(u)&&Math.abs(t-u)<=3600000;};
 const network=r=>String(r.network||'').toUpperCase().replace(/[^A-Z0-9+]/g,'');
 const scope=r=>r.provider==='regional'?String(r.teamId||nbaTeamId(r.broadcastTeam)||''):'';
 const result=[],used=new Set(),groups=group(espn);
 for(const primary of group(official)){
  const candidates=groups.filter(g=>matches(primary[0],g[0]));
  const secondary=candidates.length===1&&!used.has(candidates[0])?candidates[0]:[];
  if(secondary.length)used.add(secondary);
  const merged=primary.filter(r=>r.provider!=='unknown'&&!r.expected);
  for(const row of secondary){
   if(row.provider==='unknown'||row.expected)continue;
   if(row.provider==='regional'&&!scope(row))continue; // Cannot confirm the local side.
   if(merged.some(r=>r.provider===row.provider&&network(r)===network(row)&&scope(r)===scope(row)))continue;
   if(merged.some(r=>r.national&&['espn','prime','peacock'].includes(r.provider))&&row.provider==='leaguepass')continue;
   merged.push({...row,id:primary[0].id,start:primary[0].start,title:primary[0].title,homeTeamId:identity(primary[0])[0],awayTeamId:identity(primary[0])[1]});
  }
  const exclusive=merged.some(r=>['espn','prime','peacock'].includes(r.provider)&&r.provider!=='regional');
  if(!exclusive&&!merged.some(r=>r.provider==='leaguepass')){
   const expected=[...primary,...secondary].find(r=>r.provider==='leaguepass'&&r.expected);
   if(expected)merged.push({...expected,id:primary[0].id,title:primary[0].title,start:primary[0].start});
  }
  result.push(...(merged.length?merged:[primary[0]]));
 }
 for(const rows of groups)if(!used.has(rows))result.push(...rows);
 return result;
}

export const NBA_SCHEDULE_DAYS=14;
export function normalizeNbaSchedule(data,now=Date.now(),end=now+NBA_SCHEDULE_DAYS*86400000){
 if(!Array.isArray(data?.leagueSchedule?.gameDates))throw Error('Invalid official NBA schedule');
 const out=[];
 const national={'NBA TV':'nbatv','ESPN':'espn','ESPN2':'espn','ESPN+':'espn','ABC':'espn','NBC':'peacock','NBC/PEACOCK':'peacock','PEACOCK':'peacock','NBC SPORTS NETWORK':'peacock','NBCSN':'peacock','PRIME VIDEO':'prime','AMAZON PRIME VIDEO':'prime','AMAZON PRIME':'prime','NBA LEAGUE PASS':'leaguepass','LEAGUE PASS':'leaguepass'};
 for(const day of data.leagueSchedule.gameDates)for(const g of day.games||[]){
  const start=Date.parse(g.gameDateTimeUTC),home=g.homeTeam,away=g.awayTeam;
  if(!Number.isFinite(start)||start<now||start>=end||g.gameStatus!==1||g.postponedStatus&&g.postponedStatus!=='N'||!/^\d+$/.test(String(g.gameId))||!home?.teamName||!away?.teamName||!home.teamId||!away.teamId)continue;
  const name=t=>[t.teamCity,t.teamName].filter(Boolean).join(' ');
  const base={id:'nba-official-'+g.gameId,title:name(home)+' vs '+name(away),league:'NBA',region:'US',start:new Date(start).toISOString(),source:'https://www.nba.com/game/'+g.gameId,broadcastSource:'NBA',homeTeamId:home.teamId,awayTeamId:away.teamId,localOptions:[]};
  const gameRows=[];
  for(const scope of ['national','home','away'])for(const media of ['Tv','Ott']){
   for(const b of g.broadcasters?.[scope+media+'Broadcasters']||[]){
    if(Number(b.regionId)!==1)continue;
    const network=String(b.broadcasterDisplay||b.broadcasterAbbreviation||'').trim();
    if(!network||/^(TBD|TBA|NONE)$/i.test(network))continue;
    const provider=scope==='national'?(national[network.toUpperCase()]||national[String(b.broadcasterAbbreviation||'').toUpperCase()]||'other'):'regional';
    const team=scope==='home'?home:scope==='away'?away:null;
    const teamId=team?(Number(b.broadcasterTeamId)>0?Number(b.broadcasterTeamId):team.teamId):null;
    let watchUrl='';try{const u=new URL(b.broadcasterVideoLink);if(u.protocol==='https:')watchUrl=u.href;}catch{}
    const delayed=!!String(b.tapeDelayComments||'').trim();
    gameRows.push({...base,provider,network,watchUrl,scope,teamId,broadcastTeam:team?name(team):'',national:scope==='national',delayed,expected:false,availability:delayed?'Delayed broadcast':scope!=='national'?'Regional · '+name(team)+' · market restrictions apply':provider==='leaguepass'?'Out of market · blackouts apply':'National · check subscription'});
   }
  }
  const nationalExclusive=gameRows.some(x=>x.national&&!['nbatv','leaguepass'].includes(x.provider));
  if(!nationalExclusive&&!gameRows.some(x=>x.provider==='leaguepass')&&gameRows.some(x=>x.provider==='regional'||x.provider==='nbatv')&&gameRows.some(x=>!x.delayed))gameRows.push({...base,provider:'leaguepass',availability:'Expected out of market · blackouts apply',expected:true});
  out.push(...(gameRows.length?gameRows:[{...base,provider:'unknown',availability:'Broadcast assignment not yet published'}]));
 }
 return out;
}

export async function collectSportsSchedule(){
 const feedsTask=loadNflFeeds();
 const rows=[];let failed=0,nflStatus='available';
 // Start independent league feeds together; only the NFL week lookup is dependent.
 const otherLeaguesTask=Promise.allSettled([loadNhl(),loadMlb()]);
 const nflTask=(async()=>{try{
 const fetchScoreboard=async params=>{const url=new URL('https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard');for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);const response=await fetch(url,{signal:AbortSignal.timeout(8000)});if(!response.ok)throw Error('NFL schedule unavailable');const data=await response.json();if(!Array.isArray(data.events))throw Error('Invalid NFL schedule');return data;};
 const current=await fetchScoreboard({});
 const now=Date.now(),end=now+14*86400000,viewingWeek=nflViewingWeek(now);
 const league=current.leagues?.[0];
 const season=league?.season?.year||current.season?.year;
 const calendar=(league?.calendar||[]).flatMap(phase=>(phase.entries||[]).map(entry=>({...entry,phase:phase.value})));
 const inWindow=calendar.filter(entry=>Date.parse(entry.endDate)>=now&&Date.parse(entry.startDate)<=end);
 const regularWeek=Number(current.week?.number);
 const seasonType=Number(current.season?.type||league?.season?.type?.type);
 const weeks=inWindow.length?inWindow:seasonType===2&&regularWeek>=1&&regularWeek<=18?
  [regularWeek,regularWeek+1,regularWeek+2].filter(week=>week<=18).map(week=>({value:week,phase:2})):[];
 const weekly=season?await Promise.allSettled(weeks.map(entry=>fetchScoreboard({
  dates:String(season),week:String(entry.value),seasontype:String(entry.phase)
 }))):[];
 if(weekly.some(result=>result.status==='rejected')){nflStatus='partial';failed++;}
 const weekEvents=weekly.flatMap(result=>result.status==='fulfilled'?result.value.events:[]);
 const nflEvents=[...new Map([...current.events,...weekEvents]
  .filter(event=>Date.parse(event.competitions?.[0]?.date||event.date)<=end)
  .map(event=>[String(event.id),event])).values()];
 for(const event of nflEvents){
 const c=event.competitions?.[0],home=c?.competitors?.find(t=>t.homeAway==='home')?.team,away=c?.competitors?.find(t=>t.homeAway==='away')?.team;
 const id=String(event.id||''),start=Date.parse(c?.date||event.date);
 if(!home?.displayName||!away?.displayName||!Number.isFinite(start)||!/^\d+$/.test(id)||/cancel|postpon/i.test(c?.status?.type?.name||''))continue;
 const gameType=c?.status?.type||event.status?.type;
 const nflGameState=gameType?.completed===true?'post':['pre','in','post'].includes(gameType?.state)?gameType.state:undefined;
 const base={id:'nfl-'+id,espnEventId:id,title:home.displayName+' vs '+away.displayName,league:'NFL',region:'US',start:new Date(start).toISOString(),...(nflGameState&&{nflGameState}),source:'https://www.espn.com/nfl/game/_/gameId/'+id,broadcastSource:'ESPN'};
 if(!isNflScheduleVisible(base,now,viewingWeek))continue;
 const geo=(c.geoBroadcasts||[]).filter(x=>!x.region||String(x.region).toLowerCase()==='us');
 const names=[...new Set([...(c.broadcast?[c.broadcast]:[]),...(c.broadcasts||[]).flatMap(x=>x.names||[]),...geo.map(x=>x.media?.shortName)].filter(n=>typeof n==='string'&&n.trim()))];
 const mapped=names.flatMap(network=>{const n=network.trim();const upper=n.toUpperCase();
 const provider=({CBS:'paramount',FOX:'fox',NBC:'peacock',ESPN:'espn',ABC:'espn','ESPN/ABC':'espn','ABC/ESPN':'espn','ESPN+':'espn','ESPN2':'espn','PRIME VIDEO':'prime','AMAZON PRIME VIDEO':'prime','AMAZON PRIME':'prime','NETFLIX':'netflix','PEACOCK':'peacock','NFL NETWORK':'nflplus','NFLN':'nflplus'})[upper];
 if(!provider)return [];
 return [{...base,provider,network:n,expected:false,...(provider==='nflplus'&&{national:true}),availability:provider==='paramount'?'Regional · local CBS':provider==='fox'?'Regional · local FOX':provider==='nflplus'?'National · check eligible plan and device':provider==='espn'?'Check eligible ESPN plan':'National · check subscription'}];});
 rows.push(...(mapped.length?mapped:[{...base,provider:'unknown',availability:'Broadcast not yet confirmed'}]));
 }
 }catch{failed++;nflStatus='unavailable';}})();
 // NBA: daily ESPN schedules, independent of NFL round and per-event API limits.
 const dayFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
 const nbaDays=Array.from({length:NBA_SCHEDULE_DAYS+1},(_,i)=>dayFormat.format(new Date(Date.now()+i*86400000)).replace(/-/g,''));
 let officialRows=[],nbaOfficialStatus='unavailable';
 const officialTask=(async()=>{try{const response=await fetch('https://cdn.nba.com/static/json/staticData/scheduleLeagueV2_1.json',{signal:AbortSignal.timeout(6000)});if(!response.ok)throw Error('NBA upstream '+response.status);officialRows=normalizeNbaSchedule(await response.json());nbaOfficialStatus=officialRows.length?'available':'empty';}catch(e){nbaOfficialStatus=String(e.message||'unavailable').slice(0,100);}})();
 const nbaResults=await Promise.allSettled(nbaDays.map(async day=>{
 const url=new URL('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard');url.searchParams.set('dates',day);
 const response=await fetch(url,{signal:AbortSignal.timeout(6000)});if(!response.ok)throw Error('NBA schedule unavailable');const data=await response.json();if(!Array.isArray(data.events))throw Error('Invalid NBA schedule');
 return data.events.flatMap(event=>{
 const c=event.competitions?.[0],home=c?.competitors?.find(t=>t.homeAway==='home')?.team,away=c?.competitors?.find(t=>t.homeAway==='away')?.team;
 const start=Date.parse(c?.date||event.date);if(!home?.displayName||!away?.displayName||!Number.isFinite(start)||start<Date.now()||!/^[0-9]+$/.test(String(event.id))||/cancel|postpon/i.test(c?.status?.type?.name||''))return [];
 const base={homeTeamId:nbaTeamId(home.displayName),awayTeamId:nbaTeamId(away.displayName),localOptions:(start>=Date.UTC(2026,9,1)&&start<Date.UTC(2027,4,1)?[home,away].map(t=>({team:t.displayName,service:nbaLocal2026[String(t.displayName).split(' ').pop().toLowerCase()]})).filter(t=>t.service):[]),homeLogo:home.logo,awayLogo:away.logo,id:'nba-'+event.id,title:home.displayName+' vs '+away.displayName,league:'NBA',region:'US',start:new Date(start).toISOString(),source:'https://www.espn.com/nba/game/_/gameId/'+event.id,broadcastSource:'ESPN'};
 const geo=(c.geoBroadcasts||[]).filter(x=>x.region?.toLowerCase()==='us');
 const foreign=new Set((c.geoBroadcasts||[]).filter(x=>x.region&&x.region.toLowerCase()!=='us').map(x=>String(x.media?.shortName||'').toLowerCase()));
 const names=[...new Set([...geo.map(x=>x.media?.shortName),...(c.broadcasts||[]).flatMap(x=>x.names||[]),...(c.broadcast?[c.broadcast]:[])].filter(n=>typeof n==='string'&&n.trim()&&(!/^DAZN\b/i.test(n)||geo.some(x=>x.media?.shortName===n))&&(!foreign.has(n.toLowerCase())||geo.some(x=>x.media?.shortName===n))))];
 const national={'NBC':'peacock','NBC/PEACOCK':'peacock','NBC / PEACOCK':'peacock','PEACOCK':'peacock','ESPN':'espn','ABC':'espn','ESPN2':'espn','ESPN+':'espn','PRIME VIDEO':'prime','AMAZON PRIME VIDEO':'prime','NBA TV':'nbatv','NBA LEAGUE PASS':'leaguepass','LEAGUE PASS':'leaguepass'};
 const mapped=names.flatMap(network=>{const n=network.trim(),upper=n.toUpperCase();const scoped=geo.find(x=>x.media?.shortName===network&&/^(home|away)$/i.test(x.market?.type||''));const provider=scoped?null:national[upper];if(provider)return [{...base,network:n,provider,availability:provider==='leaguepass'?'Out of market · blackouts apply':provider==='espn'||provider==='nbatv'?'Check plan':'',expected:false}];if(/^(TBD|TBA|NONE)$/i.test(n))return [];const local=!!scoped||/^DAZN\b/i.test(n)||geo.some(x=>x.media?.shortName===network&&/local|regional/i.test(x.market?.type||''))||/^(MNMT|MS(G|G SN)|YES|NESN|FDSN|FAN[Dd]UEL|NBC SPORTS|SPECTRUM SPORTSNET|SPORTSNET LA|BLAZERVISION|CLIPPERVISION|JAZZ\+|PELICANS\.COM|BUCKS APP|THUNDER APP|MAVS TV|CHSN|GOTHAM SPORTS|KFAA|KTXA)/i.test(n);return [{...base,network:n,provider:local?'regional':'other',broadcastTeam:scoped?(/home/i.test(scoped.market.type)?home.displayName:away.displayName):'',availability:local?'Regional · check local availability':'Broadcast availability unverified',expected:false}];});
 const exclusive=mapped.some(x=>['prime','peacock','espn'].includes(x.provider));
 if(!exclusive&&!mapped.some(x=>x.provider==='leaguepass')&&mapped.some(x=>x.provider==='regional')&&!mapped.some(x=>x.provider==='other'))mapped.push({...base,provider:'leaguepass',availability:'Expected out of market · blackouts apply',expected:true});
 if(!mapped.length)return [{...base,provider:'unknown',availability:'Check NBA League Pass · eligibility unconfirmed'}];
 return mapped;
 });}));
 await officialTask;
 const espnRows=nbaResults.flatMap(r=>r.status==='fulfilled'?r.value:[]);
 for(const result of nbaResults)if(result.status==='rejected')failed++;
 rows.push(...reconcileNbaRows(officialRows,espnRows));
 const otherLeagues=await otherLeaguesTask;await nflTask;
 const leagueStatus={NFL:{status:nflStatus},NBA:{status:nbaResults.every(r=>r.status==='fulfilled')?'available':nbaResults.some(r=>r.status==='fulfilled')||officialRows.length?'partial':'unavailable'}};
 for(const [i,r] of otherLeagues.entries()){const name=['NHL','MLB'][i];leagueStatus[name]=r.status==='fulfilled'?{status:'available',games:new Set(r.value.map(e=>e.id)).size}:{status:'unavailable',reason:String(r.reason?.message||'Upstream unavailable').slice(0,100)};if(r.status==='fulfilled')rows.push(...r.value);else failed++;}
 let weeklyCrew=null;try{if(process.env.NFL_BROADCAST_CREW_JSON)weeklyCrew=JSON.parse(process.env.NFL_BROADCAST_CREW_JSON);}catch{}
 const {feeds,health}=await feedsTask;
 const reconciled=reconcileNflBroadcasts(rows,feeds);
 const scheduledNetworks=new Map();
 for(const row of rows){
  if(row.league!=='NFL'||!row.network)continue;
  if(!scheduledNetworks.has(row.espnEventId))scheduledNetworks.set(row.espnEventId,new Set());
  scheduledNetworks.get(row.espnEventId).add(row.network.toLowerCase());
 }
 for(const [id,record] of Object.entries(reconciled.records)){
  const scheduled=scheduledNetworks.get(id);
  if(record.network&&scheduled&&!scheduled.has(record.network.toLowerCase())){
   reconciled.conflicts.push({id,field:'schedule-network',providers:['ESPN',...record.networkSources]});
  }
 }
 // Supplement missing network assignments only; do not override known schedule data on disagreement.
 const providerByNetwork={CBS:'paramount',FOX:'fox',NBC:'peacock',ABC:'espn',ESPN:'espn','ESPN+':'espn','Prime Video':'prime',Peacock:'peacock',Netflix:'netflix','NFL Network':'nflplus'};
 for(const row of [...rows]){
  const record=row.league==='NFL'?reconciled.records[row.espnEventId]:null;
  if(row.provider!=='unknown'||!record?.network||!providerByNetwork[record.network])continue;
  rows.push({...row,provider:providerByNetwork[record.network],network:record.network,expected:false,availability:['CBS','FOX'].includes(record.network)?'Regional broadcast':'Check subscription',broadcastSource:'Verified NFL feed',networkSources:record.networkSources,networkCrossVerified:record.networkCrossVerified});
 }
 const correctedRows=applyOfficialNflCorrections(rows);
 const events=[...new Map(correctedRows.filter(e=>e.provider!=='unknown'||!correctedRows.some(x=>x.id===e.id&&x.provider!=='unknown')).map(e=>[e.id+':'+e.provider+(['regional','other'].includes(e.provider)||['NBA','NHL','MLB'].includes(e.broadcastSource)?':'+(e.network||'')+':'+(e.teamId||e.broadcastTeam||''):''),e])).values()].sort((a,b)=>Date.parse(a.start)-Date.parse(b.start));
 for(const name of ['NFL','NBA'])leagueStatus[name].games=new Set(events.filter(e=>e.league===name).map(e=>e.id)).size;
 const nbaConfirmed=new Set(events.filter(e=>e.league==='NBA'&&e.network&&!e.expected&&e.provider!=='unknown').map(e=>e.id));
 leagueStatus.NBA.broadcastsMissing=leagueStatus.NBA.games-nbaConfirmed.size;
 if(leagueStatus.NBA.status==='available'&&leagueStatus.NBA.broadcastsMissing)leagueStatus.NBA.status='partial';
 const mergedCrew={...weeklyCrew};
 for(const [id,record] of Object.entries(reconciled.records)){
  if(record.playByPlay&&record.analyst)mergedCrew[id]=record;
 }
 const disputedCrew=new Set(reconciled.conflicts.filter(conflict=>conflict.field==='crew').map(conflict=>conflict.id));
 const publicEvents=events.map(e=>{
  const record=e.league==='NFL'?reconciled.records[e.espnEventId]:null;
  const broadcastCrew=disputedCrew.has(e.espnEventId)?null:nflBroadcastCrew(e,mergedCrew);
  const agrees=record?.network&&record.network.toLowerCase()===e.network?.toLowerCase();
  return {...e,...(broadcastCrew&&{broadcastCrew}),...(agrees&&{
   networkSources:record.networkSources,networkCrossVerified:record.networkCrossVerified
  })};
 });
 return {payload:{events:publicEvents,source:'ESPN / NBA / NHL / MLB',leagueStatus,nbaOfficialStatus,
  nbaScheduleDays:NBA_SCHEDULE_DAYS,personalUse:true,
  fetchedAt:new Date().toISOString(),schedulePartial:failed>0,partial:failed>0||leagueStatus.NBA.status==='partial'},diagnostics:{
  providers:health,verifiedGames:Object.keys(reconciled.records).length,conflicts:reconciled.conflicts
 }};
}

async function handler(req,res){
 if(req.method!=='GET')return res.status(405).json({error:'Method not allowed'});
 try{
 const {payload}=await collectSportsSchedule();
 res.setHeader('Cache-Control',payload.partial?'public, s-maxage=60, stale-while-revalidate=60':'public, s-maxage=300, stale-while-revalidate=120');
 return res.status(200).json(payload);
 }catch{return res.status(502).json({error:'Sports feed unavailable'});}
}

export default protectApi('sports',handler);

