// Fixed-date diagnostic; no arbitrary URLs, secrets, or production access.
export default async function handler(req,res){
 if(req.method!=='GET'||process.env.VERCEL_ENV==='production'||process.env.SPORTSDB_DEV_ENABLED!=='1'||Date.now()>Date.parse('2026-12-12T00:00:00Z'))return res.status(404).end();
 const get=async url=>{try{const r=await fetch(url,{signal:AbortSignal.timeout(7000)});return {status:r.status,body:r.ok?await r.text():''};}catch{return {status:0,body:''};}};
 const parse=r=>{try{return JSON.parse(r.body)}catch{return {}}};
 const espn='https://site.api.espn.com/apis/site/v2/sports/basketball/nba/';
 const sportsdb='https://www.thesportsdb.com/api/v1/json/123/';
 const [score,db,smw,mavs]=await Promise.all([get(espn+'scoreboard?dates=20261210'),get(sportsdb+'eventsday.php?d=2026-12-10&l=4387'),get('https://www.sportsmediawatch.com/tv-schedules/nba-tv-schedule/'),get('https://www.nba.com/mavs/tunein')]);
 const games=(parse(score).events||[]).slice(0,13);
 const networks=c=>({broadcasts:c?.broadcasts||[],geoBroadcasts:(c?.geoBroadcasts||[]).map(x=>({name:x.media?.shortName,market:x.market?.type,region:x.region}))});
 const espnResults=await Promise.all(games.map(async g=>{const r=await get(espn+'summary?event='+encodeURIComponent(g.id));const d=parse(r);return {id:g.id,name:g.name,status:r.status,scoreboard:networks(g.competitions?.[0]),summary:networks(d.header?.competitions?.[0]),otherBroadcastKeys:Object.keys(d).filter(k=>/broadcast|television|network/i.test(k))};}));
 const dbEvents=(parse(db).events||[]).slice(0,13);
 const tv=await Promise.all(dbEvents.map(async e=>{const r=await get(sportsdb+'lookuptv.php?id='+encodeURIComponent(e.idEvent));return {name:e.strEvent,status:r.status,channels:(parse(r).tvevent||[]).map(x=>({name:x.strChannel,country:x.strCountry}))};}));
 res.setHeader('Cache-Control','private, max-age=900');
 return res.json({espnStatus:score.status,espnResults,sportsdbStatus:db.status,sportsdbEvents:dbEvents.length,tv,smw:{status:smw.status,bytes:smw.body.length,mavs:smw.body.includes('MavsTV+'),blazers:smw.body.includes('BlazerVision'),dazn:smw.body.includes('DAZN'),date:smw.body.includes('December 10')||smw.body.includes('2026-12-10'),sample:smw.body.includes('MavsTV+')?smw.body.slice(Math.max(0,smw.body.indexOf('MavsTV+')-500),smw.body.indexOf('MavsTV+')+250):''},mavs:{status:mavs.status,bytes:mavs.body.length,kfaa:mavs.body.includes('KFAA'),mavstv:mavs.body.includes('MavsTV+')}});
}
