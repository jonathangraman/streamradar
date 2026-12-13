// Parse explicit structured metadata only; generic publication dates are not premieres.
export function extractReleaseCandidates(html,service,sourceUrl){
 const candidates=[];
 for(const match of String(html).matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
  let parsed;try{parsed=JSON.parse(match[1]);}catch{continue;}
  const queue=Array.isArray(parsed)?[...parsed]:[parsed];
  for(let i=0;i<queue.length&&i<1000;i++){
   const x=queue[i];if(!x||typeof x!=='object')continue;
   if(Array.isArray(x['@graph']))queue.push(...x['@graph']);
   if(Array.isArray(x.itemListElement))queue.push(...x.itemListElement.map(y=>y.item||y));
   if(!['Movie','TVSeries','TVSeason','TVEpisode'].includes(x['@type'])||typeof x.name!=='string')continue;
   const events=Array.isArray(x.releasedEvent)?x.releasedEvent:[x.releasedEvent];
   for(const e of events){
    if(!e||typeof e.startDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(e.startDate))continue;
    const region=e.location?.address?.addressCountry||e.location?.addressCountry;
    candidates.push({title:x.name,media_type:x['@type']==='Movie'?'movie':'tv',release_date:e.startDate,region:region==='US'?'US':null,service,source_url:sourceUrl,access:null,status:'review',reason:'subscription availability and title identity require confirmation'});
   }
  }
 }
 return candidates;
}
