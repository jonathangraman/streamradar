import {protectApi} from '../lib/api-guard.js';
import {teamNames} from '../lib/nhl-mlb.js';
export function normalizePostal(data){
 // NHL postal response contains localized team names; walk only teamName fields.
 const names=new Set();
 function visit(x,depth=0){if(!x||typeof x!=='object'||depth>6)return;
  if(Array.isArray(x)){for(const v of x)visit(v,depth+1);return;}
  for(const [k,v] of Object.entries(x)){if(/^(teamName|team_name)$/i.test(k)){const n=typeof v==='string'?v:v?.default;if(typeof n==='string')names.add(n);}else if(typeof v==='object')visit(v,depth+1);}
 }
 visit(data);
 const teams=Object.entries(teamNames).filter(([abbr,name])=>[...names].some(n=>n.toLowerCase()===name.toLowerCase()||n.toLowerCase()===name.split(' ').pop().toLowerCase())).map(([abbr,name])=>({abbr,name}));
 return teams;
}
async function handler(req,res){
 if(req.method!=='GET')return res.status(405).json({error:'Method not allowed'});
 const zip=req.query.zip;if(typeof zip!=='string'||!/^\d{5}$/.test(zip))return res.status(400).json({error:'Invalid ZIP'});
 try{const r=await fetch('https://api-web.nhle.com/v1/postal-lookup/'+zip,{signal:AbortSignal.timeout(6000)});if(!r.ok)throw Error('Upstream '+r.status);const data=await r.json();const teams=normalizePostal(data);res.setHeader('Cache-Control','private, max-age=3600');return res.status(200).json({zip,teams,status:teams.length?'available':'unknown'});}catch(e){return res.status(502).json({error:'NHL market unavailable',reason:String(e.message).slice(0,100)});}
}

export default protectApi('nhl-blackouts',handler);
