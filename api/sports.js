// Development-only TheSportsDB adapter. Enable only on authorized preview environments.
const channels={netflix:/^netflix$/i,prime:/^(amazon )?prime video$/i,peacock:/^peacock( premium)?$/i,paramount:/^paramount\s*(\+|plus)$/i,apple:/^apple tv(\+| plus)?$/i,max:/^(hbo max|max)$/i,disney:/^(disney\+|hulu)$/i,espn:/^espn(\+| plus)$/i,youtube:/^youtube( tv)?$/i,fox:/^fox one$/i};
export function normalizeBroadcast(row,now=Date.now()){
 const country=String(row.strCountry||'').trim();
 if(!/^(united states( of america)?|usa|us)$/i.test(country))return null;
 const provider=Object.keys(channels).find(k=>channels[k].test(String(row.strChannel||'').trim()));
 const league=String(row.strLeague||''),sport=String(row.strSport||'');
 const label=/^(NFL|NBA|WNBA|MLB|NHL|UFC|WWE|NASCAR)$/i.test(league)?league.toUpperCase():/formula 1/i.test(league)?'Formula 1':/college.*football|ncaa.*football/i.test(league)?'College football':/college.*basketball|ncaa.*basketball/i.test(league)?'College basketball':/soccer/i.test(sport)?'Soccer':/golf/i.test(sport)?'Golf':/tennis/i.test(sport)?'Tennis':null;
 const stamp=String(row.strTimestamp||''); // Do not infer timezone from a bare local time.
 const start=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/i.test(stamp)?Date.parse(stamp):NaN;
 const id=String(row.idEvent||'');
 if(!provider||!label||!/^\d+$/.test(id)||!row.strEvent||!Number.isFinite(start)||start<now||/cancel|postpon/i.test(row.strStatus||''))return null;
 return {id,title:String(row.strEvent),league:label,provider,region:'US',start:new Date(start).toISOString(),source:'https://www.thesportsdb.com/event/'+id};
}
export default async function handler(req,res){
 if(req.method!=='GET')return res.status(405).json({error:'Method not allowed'});
 if(process.env.VERCEL_ENV==='production'||process.env.SPORTSDB_DEV_ENABLED!=='1')return res.status(503).json({error:'Sports development feed disabled'});
 const key=process.env.SPORTSDB_API_KEY||'123';
 if(!/^[a-zA-Z0-9_-]+$/.test(key))return res.status(503).json({error:'Invalid sports configuration'});
 try{
 const url=new URL('https://www.thesportsdb.com/api/v1/json/'+key+'/eventstv.php');url.searchParams.set('c','United States');
 const upstream=await fetch(url,{signal:AbortSignal.timeout(10000)});
 if(!upstream.ok)return res.status(upstream.status===429?429:502).json({error:'Sports feed unavailable'});
 const data=await upstream.json();if(!Array.isArray(data.tvevents))return res.status(502).json({error:'Unexpected sports feed response'});
 const events=[...new Map(data.tvevents.map(row=>normalizeBroadcast(row)).filter(Boolean).map(e=>[e.id+':'+e.provider,e])).values()].sort((a,b)=>Date.parse(a.start)-Date.parse(b.start));
 res.setHeader('Cache-Control','public, s-maxage=900, stale-while-revalidate=300');
 return res.status(200).json({events,source:'TheSportsDB',development:true});
 }catch{return res.status(502).json({error:'Sports feed unavailable'});}
}
