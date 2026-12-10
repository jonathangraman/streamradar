import {createHash,randomBytes} from 'node:crypto';
import {isIP} from 'node:net';

// A bounded best-effort backstop for warm serverless instances, not a distributed WAF.
// No IP addresses, search terms, request URLs or credentials are logged.
export const apiLimits=Object.freeze({tmdb:360,ratings:90,trailer:60,'digital-prices':45,sports:60,'nfl-coverage':60,'nba-blackouts':60,'nhl-blackouts':60,'team-logo':240,'ai-picks':30});
export function createLimiter({limit,globalLimit=limit*8,windowMs=60000,maxClients=2048,now=Date.now}){
 let window=-1,total=0,counts=new Map();
 return key=>{
  const stamp=now(),current=Math.floor(stamp/windowMs);
  if(window!==current){window=current;total=0;counts=new Map();}
  const used=counts.get(key)||0,retryAfter=Math.max(1,Math.ceil(((window+1)*windowMs-stamp)/1000));
  if(total>=globalLimit||used>=limit||(!counts.has(key)&&counts.size>=maxClients))return {allowed:false,retryAfter};
  counts.set(key,used+1);total++;return {allowed:true,retryAfter};
 };
}
const salt=randomBytes(32);
const anonymousKey=req=>{
 const raw=req.headers?.['x-vercel-forwarded-for'];
 const value=typeof raw==='string'&&isIP(raw)?raw:'unknown';
 return createHash('sha256').update(salt).update(value).digest('hex');
};
export function protectApi(name,handler,{enabled=()=>process.env.VERCEL==='1',now=Date.now,log=console.info,limit=apiLimits[name]}={}){
 if(!Number.isSafeInteger(limit)||limit<1)throw Error('Invalid rate limit');
 const take=createLimiter({limit,now});
 let minute=-1,counts={accepted:0,limited:0,errors:0};
 const report=()=>{const next=Math.floor(now()/60000);if(next!==minute){if(minute>=0)log(JSON.stringify({event:'streamradar_api_usage',endpoint:name,minute,...counts}));minute=next;counts={accepted:0,limited:0,errors:0};}};
 return async function guarded(req,res){
  if(!enabled())return handler(req,res);
  report();const result=take(anonymousKey(req));
  if(!result.allowed){
   if(counts.limited++===0)log(JSON.stringify({event:'streamradar_api_rate_limit',endpoint:name,minute}));
   res.setHeader('Cache-Control','no-store');res.setHeader('Retry-After',String(result.retryAfter));
   return res.status(429).json({error:'Too many requests. Please retry shortly.'});
  }
  counts.accepted++;
  try{const result=await handler(req,res);if(res.statusCode>=500)counts.errors++;return result;}catch(e){counts.errors++;throw e;}
 };
}
