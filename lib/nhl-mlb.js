// Public league schedule adapters for personal use. No subscription keys.
const text=v=>typeof v==='string'?v:typeof v?.default==='string'?v.default:'';
const teamNames={ANA:'Anaheim Ducks',BOS:'Boston Bruins',BUF:'Buffalo Sabres',CAR:'Carolina Hurricanes',CBJ:'Columbus Blue Jackets',CGY:'Calgary Flames',CHI:'Chicago Blackhawks',COL:'Colorado Avalanche',DAL:'Dallas Stars',DET:'Detroit Red Wings',EDM:'Edmonton Oilers',FLA:'Florida Panthers',LAK:'Los Angeles Kings',MIN:'Minnesota Wild',MTL:'Montreal Canadiens',NJD:'New Jersey Devils',NSH:'Nashville Predators',NYI:'New York Islanders',NYR:'New York Rangers',OTT:'Ottawa Senators',PHI:'Philadelphia Flyers',PIT:'Pittsburgh Penguins',SEA:'Seattle Kraken',SJS:'San Jose Sharks',STL:'St. Louis Blues',TBL:'Tampa Bay Lightning',TOR:'Toronto Maple Leafs',UTA:'Utah Mammoth',VAN:'Vancouver Canucks',VGK:'Vegas Golden Knights',WPG:'Winnipeg Jets',WSH:'Washington Capitals'};
const nhlCodes={LAK:'la',NJD:'nj',SJS:'sj',TBL:'tb',VGK:'vgk',WSH:'wsh'};
const mlbCodes={AZ:'ari',ARI:'ari',CWS:'chw',CHW:'chw',KC:'kc',KCR:'kc',SD:'sd',SDP:'sd',SF:'sf',SFG:'sf',TB:'tb',TBR:'tb',WSH:'wsh',WSN:'wsh',OAK:'oak',ATH:'ath'};
const code=(abbr,aliases)=>aliases[abbr]||String(abbr||'').toLowerCase();
const nationalNhl={'ESPN':'espn','ESPN2':'espn','ABC':'espn','TNT':'max','TRUTV':'max','HBO MAX':'max','MAX':'max','ESPN+':'espn','HULU':'disney','DISNEY+':'disney','NHLN':'nhln','NHL NETWORK':'nhln'};
const nationalMlb={'FOX':'fox','FOX / FOX ONE':'fox','FOX ONE':'fox','FS1':'fox','FS2':'fox','NBC':'peacock','NBCSN':'peacock','PEACOCK':'peacock','ESPN':'espn','ESPN2':'espn','ABC':'espn','ESPN+':'espn','NETFLIX':'netflix','APPLE TV':'apple','APPLE TV+':'apple','APPLE TV PLUS':'apple','TBS':'max','TNT':'max','HBO MAX':'max','MLBN':'mlbnetwork','MLB NETWORK':'mlbnetwork'};
const get=async url=>{const r=await fetch(url,{signal:AbortSignal.timeout(7000)});if(!r.ok)throw Error('Upstream '+r.status);return r.json();};
const unique=rows=>[...new Map(rows.map(r=>[r.id+':'+r.provider+':'+(r.network||'')+':'+(r.broadcastTeam||''),r])).values()];
export function normalizeNhl(data,now=Date.now(),end=now+7*86400000){
 if(!Array.isArray(data?.gameWeek))throw Error('Invalid NHL schedule');
 const rows=[];
 for(const d of data.gameWeek)for(const g of d.games||[]){
 const start=Date.parse(g.startTimeUTC),h=g.homeTeam,a=g.awayTeam;
 if(!Number.isFinite(start)||start<now||start>=end||!['FUT','PRE'].includes(g.gameState)||g.gameScheduleState&&g.gameScheduleState!=='OK'||!/^\d+$/.test(String(g.id))||!h?.abbrev||!a?.abbrev)continue;
 const name=t=>teamNames[t.abbrev]||[text(t.placeName)||text(t.city),text(t.commonName)].filter(Boolean).join(' ')||t.abbrev;
 const base={id:'nhl-'+g.id,league:'NHL',region:'US',title:name(h)+' vs '+name(a),homeTeamCode:code(h.abbrev,nhlCodes),awayTeamCode:code(a.abbrev,nhlCodes),homeMarketTeam:h.abbrev,awayMarketTeam:a.abbrev,start:new Date(start).toISOString(),source:'https://www.nhl.com/gamecenter/'+g.id,broadcastSource:'NHL'};
 const validBroadcast=b=>b&&typeof b.network==='string'&&b.network.trim()&&!/^(TBD|TBA|NONE|UNKNOWN|N\/A|-)$/i.test(b.network.trim());
 const us=(g.tvBroadcasts||[]).filter(b=>validBroadcast(b)&&b.countryCode==='US');
 const national=us.filter(b=>b.market==='N');const exclusive=national.some(b=>['ESPN','ESPN2','ABC','TNT','TRUTV','HBO MAX','MAX'].includes(b.network.toUpperCase()));
 const streamingExclusive=national.some(b=>/^(HULU|DISNEY\+)$/i.test(b.network));
 const nhlNetwork=national.some(b=>/^(NHLN|NHL NETWORK)$/i.test(b.network));
 const regional=us.filter(b=>['H','A'].includes(b.market));
 const hasRegional=regional.length>0||(g.tvBroadcasts||[]).some(b=>validBroadcast(b)&&['H','A'].includes(b.market));
 const mapped=[];
 for(const b of us){
 const network=b.network.trim(),n=network.toUpperCase();
 if(b.market==='N'){
 const provider=nationalNhl[n]||'other';
 const outOfMarket=n==='ESPN+'&&!streamingExclusive&&hasRegional&&!exclusive;
 if(n==='ESPN+'&&(exclusive||nhlNetwork))continue;
 mapped.push({...base,network,provider,national:!outOfMarket&&!['nhln','other'].includes(provider),outOfMarket,availability:outOfMarket?'Out of market · blackouts apply':provider==='nhln'?'NHL Network · local restrictions apply':'National · check subscription'});
 }else if(['H','A'].includes(b.market)){
 const t=b.market==='H'?h:a;
 const provider=/^(AMAZON )?PRIME( VIDEO)?$/i.test(network)?'prime':'regional';
 mapped.push({...base,network,provider,national:false,broadcastTeam:t.abbrev,availability:'Regional · '+name(t)});
 }
 }
 // Regional US games may have a listed ESPN+ feed, but never infer national exclusivity from a missing listing.
 if(hasRegional&&!exclusive&&!nhlNetwork&&!mapped.some(r=>r.outOfMarket)&&!streamingExclusive&&!national.some(b=>!nationalNhl[b.network.toUpperCase()]))mapped.push({...base,network:'ESPN+',provider:'espn',national:false,outOfMarket:true,expected:true,availability:'Expected out of market · blackouts apply'});
 rows.push(...(mapped.length?mapped:[{...base,provider:'unknown',national:false,availability:'Broadcast not yet confirmed'}]));
 }
 return unique(rows);
}
export async function loadNhl(now=Date.now()){
 const day=new Date(now).toISOString().slice(0,10);
 const data=await get('https://api-web.nhle.com/v1/schedule/'+day);
 return normalizeNhl(data,now);
}
export function normalizeMlb(data,now=Date.now(),end=now+7*86400000){
 if(!Array.isArray(data?.dates))throw Error('Invalid MLB schedule');
 const rows=[];
 for(const d of data.dates)for(const g of d.games||[]){
 const h=g.teams?.home?.team,a=g.teams?.away?.team,start=Date.parse(g.gameDate);
 if(!h?.name||!a?.name||!/^\d+$/.test(String(g.gamePk))||!Number.isFinite(start)||start<now||start>=end||/cancel|postpon|suspend/i.test(g.status?.detailedState||'')||g.status?.abstractGameState==='Final')continue;
 const base={id:'mlb-'+g.gamePk,league:'MLB',region:'US',title:h.name+' vs '+a.name,homeTeamCode:code(h.abbreviation,mlbCodes),awayTeamCode:code(a.abbreviation,mlbCodes),homeMarketTeam:String(h.id),awayMarketTeam:String(a.id),start:new Date(start).toISOString(),source:'https://www.mlb.com/gameday/'+g.gamePk,broadcastSource:'MLB'};
 const mapped=[];
 for(const b of g.broadcasts||[]){
 if(!['TV','VIDEO','STREAMING','WEB'].includes(String(b.type||'').toUpperCase())||b.language&&b.language!=='en'||b.country&&b.country!=='US'||typeof b.name!=='string'||!b.name.trim())continue;
 const network=b.name.trim(),n=network.toUpperCase(),national=b.isNational===true;
 if(/^(TVA SPORTS|SPORTSNET|SN ONE|SN EAST|SN WEST|SN ONTARIO|SN PACIFIC)$/i.test(network)&&((b.homeAway==='home'?h:a).id===141))continue;
 const provider=national?(nationalMlb[n]||(/MLBN|MLB NETWORK/i.test(n)?'mlbnetwork':'other')):'regional';
 const t=b.homeAway==='home'?h:b.homeAway==='away'?a:null;
 mapped.push({...base,network,provider,national:national&&provider!=='mlbnetwork',broadcastTeam:!national&&t?String(t.id):'',availability:national?'Check broadcast and subscription restrictions':'Regional · '+(t?.name||'check local coverage')});
 }
 if(mapped.some(r=>r.provider==='regional')&&!mapped.some(r=>r.national||r.provider==='mlbnetwork'||r.provider==='other'))mapped.push({...base,provider:'mlbtv',network:'MLB.TV',national:false,outOfMarket:true,expected:true,availability:'Expected out of market · blackouts apply'});
 rows.push(...(mapped.length?mapped:[{...base,provider:'unknown',national:false,availability:'Broadcast not yet announced'}]));
 }
 return unique(rows);
}
export async function loadMlb(now=Date.now()){
 const first=new Date(now).toISOString().slice(0,10),last=new Date(now+7*86400000).toISOString().slice(0,10);
 const url=new URL('https://statsapi.mlb.com/api/v1/schedule');
 for(const [k,v] of Object.entries({sportId:'1',startDate:first,endDate:last,hydrate:'team,broadcasts(all)'}))url.searchParams.set(k,v);
 return normalizeMlb(await get(url),now);
}
export {teamNames};
