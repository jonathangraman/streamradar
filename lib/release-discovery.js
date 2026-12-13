import {extractMonthlySchedule} from './monthly-release-adapters.js';
import {extractApplePremieres} from './apple-release-adapter.js';
import {extractHuluSchedule} from './hulu-release-adapter.js';
import {RELEASE_SOURCES} from './release-source-monitor.js';
import {extractReleaseCandidates} from './release-announcement-extract.js';
import {matchReleaseCandidate} from './release-candidate-match.js';
export async function discoverReleaseCandidates({fetcher=fetch,token=process.env.TMDB_READ_TOKEN,services=Object.keys(RELEASE_SOURCES)}={}){
 return Promise.all(services.map(async service=>{
  const url=RELEASE_SOURCES[service];if(!url)return {service,status:'unsupported',candidates:[]};
  try{
   const response=await fetcher(url,{redirect:'error',signal:AbortSignal.timeout(12000)});
   if(!response.ok)throw Error('Source unavailable');
   const reader=response.body.getReader();const decoder=new TextDecoder();let html='',bytes=0;
   try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>4000000)throw Error('Source too large');html+=decoder.decode(value,{stream:true});}html+=decoder.decode();}finally{await reader.cancel().catch(()=>{});}
   const candidates=(service==='hulu'?extractHuluSchedule(html,url):service==='apple'?[...extractApplePremieres(html,url),...extractReleaseCandidates(html,service,url)]:[...extractMonthlySchedule(html,service,url),...extractReleaseCandidates(html,service,url)]).filter(x=>x.release_date>=new Date().toISOString().slice(0,10)).slice(0,30);
   const reviewed=[];
   for(const candidate of candidates.slice(0,5)){
    if(!candidate.media_type){reviewed.push({...candidate,match:{status:'review',reason:'Media type requires confirmation'}});continue;}
    if(!token){reviewed.push({...candidate,match:{status:'review',reason:'TMDB token unavailable'}});continue;}
    try{
     const search=new URL('https://api.themoviedb.org/3/search/'+candidate.media_type);search.searchParams.set('query',candidate.title);search.searchParams.set('language','en-US');
     const res=await fetcher(search,{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(5000)});
     if(!res.ok)throw Error('TMDB unavailable');
     const data=await res.json();
     reviewed.push({...candidate,match:matchReleaseCandidate(candidate,data.results),possibleMatches:(data.results||[]).slice(0,5).map(x=>({id:x.id,title:x.title||x.name,date:x.release_date||x.first_air_date}))});
    }catch{reviewed.push({...candidate,match:{status:'review',reason:'TMDB search failed'}});}
   }
   return {service,status:candidates.length?'review':'no-structured-events',candidates:reviewed};
  }catch{return {service,status:'unavailable',candidates:[]};}
 }));
}
