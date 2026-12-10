// User-confirmed territory, based on the official MLB ZIP lookup. Never infer a
// territory from the state, nearest team, or missing lookup response.
export const MLB_LOOKUP='https://www.mlb.com/live-stream-games/subscribe#zipcode';
export const MLB_TEAMS=Object.freeze({108:'Los Angeles Angels',109:'Arizona Diamondbacks',110:'Baltimore Orioles',111:'Boston Red Sox',112:'Chicago Cubs',113:'Cincinnati Reds',114:'Cleveland Guardians',115:'Colorado Rockies',116:'Detroit Tigers',117:'Houston Astros',118:'Kansas City Royals',119:'Los Angeles Dodgers',120:'Washington Nationals',121:'New York Mets',133:'Athletics',134:'Pittsburgh Pirates',135:'San Diego Padres',136:'Seattle Mariners',137:'San Francisco Giants',138:'St. Louis Cardinals',139:'Tampa Bay Rays',140:'Texas Rangers',141:'Toronto Blue Jays',142:'Minnesota Twins',143:'Philadelphia Phillies',144:'Atlanta Braves',145:'Chicago White Sox',146:'Miami Marlins',147:'New York Yankees',158:'Milwaukee Brewers'});
const key='sr_mlb_market_v1';
const ttl=30*86400000;
export function normalizeMlbMarket(value,zip,now=Date.now()){
 if(!/^\d{5}$/.test(zip||'')||zip==='00000'||value?.zip!==zip||!Array.isArray(value.teams)||!Number.isFinite(value.checkedAt)||value.checkedAt>now||now-value.checkedAt>=ttl||value.teams.some(id=>!Object.hasOwn(MLB_TEAMS,String(id))))return null;
 return {zip,teams:[...new Set(value.teams.map(String))],checkedAt:value.checkedAt,expiresAt:value.checkedAt+ttl};
}
export function readMlbMarket(zip,storage=localStorage,now=Date.now()){try{return normalizeMlbMarket(JSON.parse(storage.getItem(key)||'null'),zip,now);}catch{return null;}}
export function saveMlbMarket(zip,teams,storage=localStorage,now=Date.now()){
 const market=normalizeMlbMarket({zip,teams,checkedAt:now},zip,now);
 if(!market)throw Error('Enter a valid ZIP and select only listed MLB teams.');
 storage.setItem(key,JSON.stringify(market));return market;
}
export function clearMlbMarket(storage=localStorage){storage.removeItem(key);}
export function applyMlbMarket(events,market){
 if(!market||!Array.isArray(market.teams))return events;
 const ids=new Set(market.teams.map(String)),groups=new Map(),out=[];
 for(const row of events){if(row.league!=='MLB'||!(ids.has(String(row.homeMarketTeam))||ids.has(String(row.awayMarketTeam)))){out.push(row);continue;}if(!groups.has(row.id))groups.set(row.id,[]);groups.get(row.id).push(row);}
 for(const rows of groups.values()){
  // MLB.TV out-of-market streams are not eligible in the user's verified local territory.
  // National broadcasters are preserved; their own exclusivity rules still apply.
  const eligible=rows.filter(r=>r.provider!=='mlbtv'&&!r.outOfMarket&&!(r.provider==='regional'&&r.broadcastTeam&&!ids.has(String(r.broadcastTeam))));
  out.push(...(eligible.length?eligible:[{...rows[0],provider:'unknown',network:'',expected:false,national:false,outOfMarket:false,watchUrl:'',availability:'MLB.TV local blackout · local broadcast not confirmed'}]).map(r=>({...r,mlbLocal:true,mlbTerritoryVerified:true})));
 }
 return out;
}
