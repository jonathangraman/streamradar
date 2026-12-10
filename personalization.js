// Browser-local personalization. No account or paid services required.
export const preferenceKey='sr_personalization_v1';
export const serviceChoices={netflix:'Netflix',prime:'Prime Video',max:'HBO Max',disney:'Disney+ / Hulu',apple:'Apple TV',paramount:'Paramount+ / Showtime',peacock:'Peacock',mgm:'MGM+',starz:'Starz',espn:'ESPN / ESPN+',fox:'FOX One',youtube:'YouTube',nflplus:'NFL+',sundayticket:'NFL Sunday Ticket',leaguepass:'NBA League Pass',nbatv:'NBA TV',nhln:'NHL Network',mlbtv:'MLB.TV',mlbnetwork:'MLB Network',regional:'Regional TV'};
export const teams={
 NFL:'Arizona Cardinals|Atlanta Falcons|Baltimore Ravens|Buffalo Bills|Carolina Panthers|Chicago Bears|Cincinnati Bengals|Cleveland Browns|Dallas Cowboys|Denver Broncos|Detroit Lions|Green Bay Packers|Houston Texans|Indianapolis Colts|Jacksonville Jaguars|Kansas City Chiefs|Las Vegas Raiders|Los Angeles Chargers|Los Angeles Rams|Miami Dolphins|Minnesota Vikings|New England Patriots|New Orleans Saints|New York Giants|New York Jets|Philadelphia Eagles|Pittsburgh Steelers|San Francisco 49ers|Seattle Seahawks|Tampa Bay Buccaneers|Tennessee Titans|Washington Commanders',
 NBA:'Atlanta Hawks|Boston Celtics|Brooklyn Nets|Charlotte Hornets|Chicago Bulls|Cleveland Cavaliers|Dallas Mavericks|Denver Nuggets|Detroit Pistons|Golden State Warriors|Houston Rockets|Indiana Pacers|Los Angeles Clippers|Los Angeles Lakers|Memphis Grizzlies|Miami Heat|Milwaukee Bucks|Minnesota Timberwolves|New Orleans Pelicans|New York Knicks|Oklahoma City Thunder|Orlando Magic|Philadelphia 76ers|Phoenix Suns|Portland Trail Blazers|Sacramento Kings|San Antonio Spurs|Toronto Raptors|Utah Jazz|Washington Wizards',
 NHL:'Anaheim Ducks|Boston Bruins|Buffalo Sabres|Calgary Flames|Carolina Hurricanes|Chicago Blackhawks|Colorado Avalanche|Columbus Blue Jackets|Dallas Stars|Detroit Red Wings|Edmonton Oilers|Florida Panthers|Los Angeles Kings|Minnesota Wild|Montreal Canadiens|Nashville Predators|New Jersey Devils|New York Islanders|New York Rangers|Ottawa Senators|Philadelphia Flyers|Pittsburgh Penguins|San Jose Sharks|Seattle Kraken|St. Louis Blues|Tampa Bay Lightning|Toronto Maple Leafs|Utah Mammoth|Vancouver Canucks|Vegas Golden Knights|Washington Capitals|Winnipeg Jets',
 MLB:'Arizona Diamondbacks|Athletics|Atlanta Braves|Baltimore Orioles|Boston Red Sox|Chicago Cubs|Chicago White Sox|Cincinnati Reds|Cleveland Guardians|Colorado Rockies|Detroit Tigers|Houston Astros|Kansas City Royals|Los Angeles Angels|Los Angeles Dodgers|Miami Marlins|Milwaukee Brewers|Minnesota Twins|New York Mets|New York Yankees|Philadelphia Phillies|Pittsburgh Pirates|San Diego Padres|San Francisco Giants|Seattle Mariners|St. Louis Cardinals|Tampa Bay Rays|Texas Rangers|Toronto Blue Jays|Washington Nationals'
};
export const teamChoices=Object.entries(teams).flatMap(([league,list])=>list.split('|').map(name=>({league,name,id:league+':'+name})));
const validTeams=new Set(teamChoices.map(t=>t.id));
export function normalizePersonal(value={}){
 const services=Array.isArray(value?.services)?[...new Set(value.services.filter(x=>Object.hasOwn(serviceChoices,x)))]:[];
 const favorites=Array.isArray(value?.favorites)?[...new Set(value.favorites.filter(x=>validTeams.has(x)))]:[];
 return {services,favorites,only:value?.only===true&&services.length>0};
}
let activePersonal=null;
export function setActivePersonal(value){activePersonal=value?normalizePersonal(value):null;}
export function readPersonal(storage=localStorage){if(arguments.length===0&&activePersonal)return normalizePersonal(activePersonal);try{return normalizePersonal(JSON.parse(storage.getItem(preferenceKey)||'{}'));}catch{return normalizePersonal();}}
export function savePersonal(value,storage=localStorage){const next=normalizePersonal(value);storage.setItem(preferenceKey,JSON.stringify(next));return next;}
const nickname=name=>String(name).trim().toLowerCase().replace(/^.*\bwhite sox$/,'white sox').replace(/^.*\bred sox$/,'red sox').replace(/^.*\bblue jays$/,'blue jays').replace(/^.*\btrail blazers$/,'trail blazers').replace(/^.*\bmaple leafs$/,'maple leafs').replace(/^.*\bblue jackets$/,'blue jackets').replace(/^.*\bgolden knights$/,'golden knights');
function teamEqual(a,b){a=nickname(a);b=nickname(b);return a===b||a.split(' ').pop()===b.split(' ').pop()&&!/sox$/.test(a+' '+b);}
export function favoriteGame(event,prefs){const names=String(event?.title||'').split(/\s+vs\.?\s+/i);return (prefs?.favorites||[]).some(id=>{const [league,name]=id.split(':');return league===event.league&&names.some(n=>teamEqual(n,name));});}
export function groupFavoriteGames(rows,prefs,now=Date.now()){
 const games=new Map();
 for(const e of rows){if(!favoriteGame(e,prefs)||Date.parse(e.start)<now||!Number.isFinite(Date.parse(e.start)))continue;
 if(!games.has(e.id))games.set(e.id,{...e,services:[]});
 const game=games.get(e.id);if(e.provider!=='unknown'&&!game.services.includes(e.network||serviceChoices[e.provider]))game.services.push(e.network||serviceChoices[e.provider]);
 }
 return [...games.values()].sort((a,b)=>Date.parse(a.start)-Date.parse(b.start));
}
export function localDay(stamp){const d=new Date(stamp);return Number.isFinite(d.getTime())?[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'):'';}
export function personalEntries(entries,savedKeys,prefs,mode='mine',today,until){
 return entries.filter(e=>e.date>=today&&(!until||e.date<=until)&&(savedKeys.has(e.item.type+':'+e.item.id)||(e.service&&prefs.services.includes(e.service))));
}
