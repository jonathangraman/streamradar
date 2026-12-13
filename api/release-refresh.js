import {timingSafeEqual} from 'node:crypto';
import {discoverReleaseCandidates} from '../lib/release-discovery.js';
export default async function handler(req,res){
 const secret=process.env.CRON_SECRET;
 const expected=Buffer.from('Bearer '+(secret||'')),actual=Buffer.from(String(req.headers.authorization||''));
 if(!secret||actual.length!==expected.length||!timingSafeEqual(actual,expected))return res.status(401).json({error:'Unauthorized'});
 if(req.method!=='GET')return res.status(405).json({error:'Method not allowed'});
 const base=process.env.SPORTS_SUPABASE_URL,key=process.env.SPORTS_SUPABASE_SECRET_KEY;
 if(!base||!key||!process.env.TMDB_READ_TOKEN)return res.status(503).json({error:'Missing server configuration'});
 try{
  const url=new URL('/rest/v1/release_discovery_runs',base);
  if(url.origin!=='https://gdfuisnznbzwhskhxlcp.supabase.co')throw Error('Unexpected database');
  const rows=await discoverReleaseCandidates();
  const headers={apikey:key,'Content-Type':'application/json'};if(key.startsWith('eyJ'))headers.Authorization='Bearer '+key;
  const result=await fetch(url,{method:'POST',headers,body:JSON.stringify(rows.map(x=>({service:x.service,status:x.status,candidates:x.candidates}))),redirect:'error',signal:AbortSignal.timeout(5000)});
  if(!result.ok)throw Error('Database write failed');
  return res.status(200).json({providers:rows.map(x=>({service:x.service,status:x.status,count:x.candidates.length}))});
 }catch{return res.status(502).json({error:'Release discovery failed'});}
}
