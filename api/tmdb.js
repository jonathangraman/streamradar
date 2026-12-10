import {protectApi} from '../lib/api-guard.js';
import {isEnglish,correctUSSeriesRelease,correctAppleEpisodes} from '../core.js';
const allowed = /^\/(?:discover\/(?:movie|tv)|trending\/(?:movie|tv)\/(?:day|week)|search\/(?:movie|tv)|watch\/providers\/(?:movie|tv)|movie\/\d+\/release_dates|tv\/\d+\/season\/\d+|(?:movie|tv)\/\d+(?:\/(?:watch\/providers|recommendations|similar))?|person\/\d+(?:\/combined_credits)?)$/;
const params = new Set(['vote_average.gte','vote_count.gte','with_runtime.lte','language','query','page','watch_region','region','with_watch_providers','with_watch_monetization_types','with_keywords','with_genres','without_genres','without_keywords','with_networks','with_companies','air_date.gte','air_date.lte','sort_by','primary_release_date.gte','primary_release_date.lte','first_air_date.gte','first_air_date.lte','with_release_type','release_date.gte','release_date.lte','append_to_response','include_adult']);
async function handler(req,res) {
  if(req.method!=='GET')return res.status(405).json({error:'Method not allowed'});
  const url=new URL(req.url,'http://localhost'), path=url.searchParams.get('path');
  if(!path||!allowed.test(path))return res.status(400).json({error:'Unsupported request'});
  if(!process.env.TMDB_READ_TOKEN)return res.status(503).json({error:'Catalog is not configured. Please try again later.'});
  const target=new URL('https://api.themoviedb.org/3'+path);
  for(const [key,value] of url.searchParams)if(params.has(key))target.searchParams.set(key,value);
  if((target.searchParams.get('query')||'').length>200)return res.status(400).json({error:'Search is too long'});
  const page=Number(target.searchParams.get('page')||1);if(!Number.isInteger(page)||page<1||page>500)return res.status(400).json({error:'Invalid page'});
  if(target.searchParams.has('append_to_response'))target.searchParams.set('append_to_response',(target.searchParams.get('append_to_response')||'').split(',').filter(x=>['credits','keywords','release_dates','external_ids'].includes(x)).join(',')||'credits,keywords');
  target.searchParams.set('include_adult','false');
  if(path.startsWith('/discover/'))target.searchParams.set('with_original_language','en');
  try {
    const upstream=await fetch(target,{headers:{Authorization:'Bearer '+process.env.TMDB_READ_TOKEN},signal:AbortSignal.timeout(10000)});
    if(!upstream.ok)return res.status(upstream.status===429?429:502).json({error:upstream.status===429?'Catalog is busy. Please retry shortly.':'Catalog is temporarily unavailable.'});
    const raw=await upstream.json();
    // The season payload lacks the parent network/title. Verify the parent for
    // candidate season-one dates rather than matching an ambiguous season name.
    const seasonMatch=/^\/tv\/(\d+)\/season\/1$/.exec(path);
    const officialToday=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    let data=correctUSSeriesRelease(raw,path,officialToday);
    if(seasonMatch&&['2026-11-12','2026-11-13'].includes(raw.air_date)){
      try{
        const parent=await fetch('https://api.themoviedb.org/3/tv/'+seasonMatch[1],{headers:{Authorization:'Bearer '+process.env.TMDB_READ_TOKEN},signal:AbortSignal.timeout(3000)});
        if(parent.ok)data=correctAppleEpisodes(data,path,officialToday,await parent.json());
      }catch{}
    }
    if(path.startsWith('/trending/')||path.startsWith('/search/')||path.endsWith('/recommendations')||path.endsWith('/similar')||path.startsWith('/discover/'))data.results=(data.results||[]).filter(item=>isEnglish({...item,media_type:path.includes('/movie')?'movie':'tv'}));
    if(path.endsWith('/combined_credits'))data.cast=(data.cast||[]).filter(isEnglish);
    res.setHeader('Cache-Control',path.startsWith('/search/')?'private, max-age=60':'public, s-maxage=900, stale-while-revalidate=300');
    return res.status(200).json({...data,_fetchedAt:new Date().toISOString()});
  }catch{return res.status(504).json({error:'Catalog request timed out. Please retry.'});}
}

export default protectApi('tmdb',handler);
