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
export function normalizeNbaSchedule(data,now=Date.now(),end=now+7*86400000){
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

export default async function handler(req,res){
 if(req.method!=='GET')return res.status(405).json({error:'Method not allowed'});
 if(process.env.VERCEL_ENV==='production'||process.env.SPORTSDB_DEV_ENABLED!=='1')return res.status(503).json({error:'Sports development feed disabled'});
 const key=process.env.SPORTSDB_API_KEY||'123';
 if(!/^[a-zA-Z0-9_-]+$/.test(key))return res.status(503).json({error:'Invalid sports configuration'});
 try{
 const get=async(path,params)=>{const url=new URL('https://www.thesportsdb.com/api/v1/json/'+key+'/'+path);for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);const response=await fetch(url,{signal:AbortSignal.timeout(8000)});if(!response.ok)throw Error('Upstream '+response.status);return response.json();};
 const nfl=await get('eventsnextleague.php',{id:'4391'});const next=nfl.events?.[0];const leagues=await Promise.allSettled([next?.intRound&&next?.strSeason?get('eventsround.php',{id:'4391',r:next.intRound,s:next.strSeason}):Promise.resolve(nfl),Promise.resolve({events:[]})]);
 const games=leagues.flatMap(r=>r.status==='fulfilled'&&Array.isArray(r.value.events)?r.value.events.filter(e=>e.strLeague==='NFL'||r.value.events.indexOf(e)<5):[]);
 if(leagues.every(r=>r.status==='rejected'))return res.status(502).json({error:'Sports schedules unavailable'});
 const rows=games.filter(g=>g.strLeague==='NFL').map(g=>{const stamp=String(g.strTimestamp||'').replace(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})$/,'$1Z');const start=Date.parse(stamp);return Number.isFinite(start)&&/^\d+$/.test(String(g.idEvent))?{id:String(g.idEvent),title:g.strEvent,league:'NFL',provider:'unknown',region:'US',start:new Date(start).toISOString(),source:'https://www.thesportsdb.com/event/'+g.idEvent}:null;}).filter(Boolean);let failed=leagues.filter(r=>r.status==='rejected').length;
 for(let i=0;i<games.length;i+=3){const batch=await Promise.allSettled(games.slice(i,i+3).map(async game=>{if(!/^\d+$/.test(String(game.idEvent)))return [];const data=await get('lookuptv.php',{id:game.idEvent});if(data.tvevent===null)return [];if(!Array.isArray(data.tvevent))throw Error('Unexpected broadcast response');return data.tvevent.map(tv=>normalizeBroadcast({...game,...tv,strLeague:game.strLeague,strTimestamp:game.strTimestamp,strPostponed:game.strPostponed,strStatus:game.strStatus})).filter(Boolean);}));for(const result of batch){if(result.status==='fulfilled')rows.push(...result.value);else failed++;}}
 if(failed&&rows.length===0)return res.status(502).json({error:'Broadcast lookups incomplete'});
 // ESPN is a supplemental, unofficial preview-only source.
 try {
 const nflGames=games.filter(g=>g.strLeague==='NFL');
 const dates=nflGames.map(g=>String(g.dateEventLocal||g.dateEvent||'').replace(/-/g,'')).filter(d=>/^\d{8}$/.test(d)).sort();
 if(dates.length){
 const url=new URL('https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard');url.searchParams.set('dates',String(next.strSeason));url.searchParams.set('week',String(next.intRound));url.searchParams.set('seasontype','2');
 const response=await fetch(url,{signal:AbortSignal.timeout(6000)});
 if(!response.ok)throw Error('ESPN unavailable');
 const data=await response.json();
 const norm=v=>String(v||'').toLowerCase().replace(/[^a-z0-9]/g,'');
 for(const e of rows.filter(e=>e.provider==='unknown')){
 if(rows.some(x=>x.id===e.id&&x.provider!=='unknown'))continue;
 const g=nflGames.find(x=>String(x.idEvent)===e.id);if(!g)continue;
 const matches=(data.events||[]).flatMap(x=>x.competitions||[]).filter(c=>Math.abs(Date.parse(c.date)-Date.parse(e.start))<=3600000&&['home','away'].every(side=>{const team=c.competitors?.find(t=>t.homeAway===side)?.team;return team&&[team.displayName,team.name,team.shortDisplayName].some(n=>norm(n)===norm(side==='home'?g.strHomeTeam:g.strAwayTeam));}));
 if(matches.length!==1)continue;
 const c=matches[0];const networks=[...new Set([...(c.broadcast?[c.broadcast]:[]),...(c.broadcasts||[]).filter(x=>!x.market||x.market==='national').flatMap(x=>x.names||[]),...(c.geoBroadcasts||[]).filter(x=>!x.market?.type||x.market.type==='National').map(x=>x.media?.shortName)].filter(Boolean))];
 for(const network of networks){const mapped=normalizeBroadcast({...g,strChannel:network,strCountry:'United States'});if(mapped)rows.push({...mapped,broadcastSource:'ESPN'});}
 }
 }
 }catch{failed++;}
 for(const e of rows.filter(e=>e.provider==='unknown')){
 if(rows.some(x=>x.id===e.id&&x.provider!=='unknown'))continue;
 const game=games.find(g=>String(g.idEvent)===e.id);
 if(!game||!/^\d+$/.test(String(game.intRound))||Number(game.intRound)<1||Number(game.intRound)>18||game.strCountry!=='United States'||game.strPostponed==='yes')continue;
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',weekday:'short',hour:'numeric',hourCycle:'h23',month:'numeric',day:'numeric'}).formatToParts(new Date(e.start)).map(p=>[p.type,p.value]));
 const h=Number(parts.hour);if(parts.month==='12'&&['24','25','26'].includes(parts.day)||parts.month==='11'&&parts.weekday==='Thu'&&Number(parts.day)>=22&&Number(parts.day)<=28)continue;
 const fallback=parts.weekday==='Sun'&&h===20?['peacock','NBC','Expected · national']:parts.weekday==='Mon'&&h===20?['espn','ESPN / ABC','Expected · check plan']:parts.weekday==='Thu'&&h===20?['prime','Prime Video','Expected · national']:null;
 if(fallback)rows.push({...e,provider:fallback[0],network:fallback[1],availability:fallback[2],expected:true});
 }
 // NBA: daily ESPN schedules, independent of NFL round and per-event API limits.
 const dayFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
 const nbaDays=Array.from({length:7},(_,i)=>dayFormat.format(new Date(Date.now()+i*86400000)).replace(/-/g,''));
 let officialRows=[],nbaOfficialStatus='unavailable';
 try{const response=await fetch('https://cdn.nba.com/static/json/staticData/scheduleLeagueV2_1.json',{signal:AbortSignal.timeout(6000)});if(!response.ok)throw Error('NBA upstream '+response.status);officialRows=normalizeNbaSchedule(await response.json());nbaOfficialStatus=officialRows.length?'available':'empty';}catch(e){nbaOfficialStatus=String(e.message||'unavailable').slice(0,100);}
 const nbaResults=await Promise.allSettled(nbaDays.map(async day=>{
 const url=new URL('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard');url.searchParams.set('dates',day);
 const response=await fetch(url,{signal:AbortSignal.timeout(6000)});if(!response.ok)throw Error('NBA schedule unavailable');const data=await response.json();if(!Array.isArray(data.events))throw Error('Invalid NBA schedule');
 return data.events.flatMap(event=>{
 const c=event.competitions?.[0],home=c?.competitors?.find(t=>t.homeAway==='home')?.team,away=c?.competitors?.find(t=>t.homeAway==='away')?.team;
 const start=Date.parse(c?.date||event.date);if(!home?.displayName||!away?.displayName||!Number.isFinite(start)||start<Date.now()||!/^[0-9]+$/.test(String(event.id))||/cancel|postpon/i.test(c?.status?.type?.name||''))return [];
 const base={localOptions:(start>=Date.UTC(2026,9,1)&&start<Date.UTC(2027,4,1)?[home,away].map(t=>({team:t.displayName,service:nbaLocal2026[String(t.displayName).split(' ').pop().toLowerCase()]})).filter(t=>t.service):[]),homeLogo:home.logo,awayLogo:away.logo,id:'nba-'+event.id,title:home.displayName+' vs '+away.displayName,league:'NBA',region:'US',start:new Date(start).toISOString(),source:'https://www.espn.com/nba/game/_/gameId/'+event.id,broadcastSource:'ESPN'};
 const geo=(c.geoBroadcasts||[]).filter(x=>x.region?.toLowerCase()==='us');
 const foreign=new Set((c.geoBroadcasts||[]).filter(x=>x.region&&x.region.toLowerCase()!=='us').map(x=>String(x.media?.shortName||'').toLowerCase()));
 const names=[...new Set([...geo.map(x=>x.media?.shortName),...(c.broadcasts||[]).flatMap(x=>x.names||[]),...(c.broadcast?[c.broadcast]:[])].filter(n=>typeof n==='string'&&n.trim()&&(!/^DAZN\b/i.test(n)||geo.some(x=>x.media?.shortName===n))&&(!foreign.has(n.toLowerCase())||geo.some(x=>x.media?.shortName===n))))];
 const national={'NBC':'peacock','NBC/PEACOCK':'peacock','NBC / PEACOCK':'peacock','PEACOCK':'peacock','ESPN':'espn','ABC':'espn','ESPN2':'espn','ESPN+':'espn','PRIME VIDEO':'prime','AMAZON PRIME VIDEO':'prime','NBA TV':'nbatv','NBA LEAGUE PASS':'leaguepass','LEAGUE PASS':'leaguepass'};
 const mapped=names.flatMap(network=>{const n=network.trim(),upper=n.toUpperCase();const provider=national[upper];if(provider)return [{...base,network:n,provider,availability:provider==='leaguepass'?'Out of market · blackouts apply':provider==='espn'||provider==='nbatv'?'Check plan':'',expected:false}];if(/^(TBD|TBA|NONE)$/i.test(n))return [];const local=/^DAZN\b/i.test(n)||geo.some(x=>x.media?.shortName===network&&/local|regional/i.test(x.market?.type||''))||/^(MNMT|MS(G|G SN)|YES|NESN|FDSN|FAN[Dd]UEL|NBC SPORTS|SPECTRUM SPORTSNET|SPORTSNET LA|BLAZERVISION|CLIPPERVISION|JAZZ\+|PELICANS\.COM|BUCKS APP|THUNDER APP|MAVS TV|CHSN|GOTHAM SPORTS|KFAA|KTXA)/i.test(n);return [{...base,network:n,provider:local?'regional':'other',availability:local?'Regional · check local availability':'Broadcast availability unverified',expected:false}];});
 const exclusive=mapped.some(x=>['prime','peacock','espn'].includes(x.provider));
 if(!exclusive&&!mapped.some(x=>x.provider==='leaguepass')&&mapped.some(x=>x.provider==='regional')&&!mapped.some(x=>x.provider==='other'))mapped.push({...base,provider:'leaguepass',availability:'Expected out of market · blackouts apply',expected:true});
 if(!mapped.length)return [{...base,provider:'unknown',availability:'Check NBA League Pass · eligibility unconfirmed'}];
 return mapped;
 });}));
 const espnRows=nbaResults.flatMap(r=>r.status==='fulfilled'?r.value:[]);
 for(const result of nbaResults)if(result.status==='rejected')failed++;
 const gameKey=e=>e.title.split(/\s+vs\.?\s+/i).map(t=>t.trim().split(/\s+/).pop().toLowerCase()).join(':');
 const matches=(a,b)=>gameKey(a)===gameKey(b)&&Math.abs(Date.parse(a.start)-Date.parse(b.start))<=3600000;
 const confirmed=officialRows.filter(e=>e.provider!=='unknown');
 rows.push(...confirmed);
 rows.push(...espnRows.filter(e=>!confirmed.some(o=>matches(o,e))));
 rows.push(...officialRows.filter(e=>e.provider==='unknown'&&!espnRows.some(o=>matches(o,e))));
 const events=[...new Map(rows.filter(e=>e.provider!=='unknown'||!rows.some(x=>x.id===e.id&&x.provider!=='unknown')).map(e=>[e.id+':'+e.provider+(['regional','other'].includes(e.provider)||e.broadcastSource==='NBA'?':'+(e.network||'')+':'+(e.teamId||''):''),e])).values()].sort((a,b)=>Date.parse(a.start)-Date.parse(b.start));
 res.setHeader('Cache-Control','public, s-maxage=900, stale-while-revalidate=300');
 return res.status(200).json({events,source:'TheSportsDB / ESPN / NBA',nbaOfficialStatus,development:true,partial:failed>0});
 }catch{return res.status(502).json({error:'Sports feed unavailable'});}
}
