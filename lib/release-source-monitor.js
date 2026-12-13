import {createHash} from 'node:crypto';
export const RELEASE_SOURCES={
 netflix:'https://www.netflix.com/tudum/',
 apple:'https://www.apple.com/tv-pr/',
 prime:'https://www.aboutamazon.com/news/entertainment',
 max:'https://press.wbd.com/us/brands/hbo-max/media-releases',
 hulu:'https://press.hulu.com/schedule/',
 disney:'https://press.disneyplus.com/',
 peacock:'https://www.peacocktv.com/blog/what-to-watch-new-on-peacock',
 paramount:'https://www.paramountpressexpress.com/paramount-plus/pages/streaming-soon-on-paramount'
};
export async function collectReleaseSources({fetcher=fetch,now=()=>new Date()}={}){
 return Promise.all(Object.entries(RELEASE_SOURCES).map(async ([service,url])=>{
  const checkedAt=now().toISOString();
  try{
   const response=await fetcher(url,{redirect:'error',signal:AbortSignal.timeout(12000),headers:{Accept:'text/html,application/xhtml+xml'}});
   if(!response.ok)return {service,url,checkedAt,status:'unavailable',httpStatus:response.status};
   const reader=response.body?.getReader();if(!reader)throw Error('Missing body');
   const hash=createHash('sha256');let bytes=0;
   try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>4000000)throw Error('Source too large');hash.update(value);}}finally{await reader.cancel().catch(()=>{});}
   return {service,url,checkedAt,status:bytes?'reachable':'empty',bytes,digest:hash.digest('hex')};
  }catch{return {service,url,checkedAt,status:'unavailable'};}
 }));
}
