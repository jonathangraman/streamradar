import {protectApi} from '../lib/api-guard.js';
async function handler(req,res){
 if(req.method!=='GET')return res.status(405).json({error:'Method not allowed'});
 // Public market lookup; no authentication bypass.
 const zip=req.query.zip;
 if(typeof zip!=='string'||!/^\d{5}$/.test(zip))return res.status(400).json({error:'Invalid ZIP'});
 try{
 const r=await fetch('https://content-api-prod.nba.com/public/1/leagues/nba/blackouts?zip='+zip,{signal:AbortSignal.timeout(6000)});
 if(!r.ok)throw Error('Upstream '+r.status);
 const data=await r.json();
 if(!Array.isArray(data.results)||data.results.some(t=>!Number.isInteger(t.teamId)||typeof t.abbr!=='string'))throw Error('Invalid response');
 res.setHeader('Cache-Control','private, max-age=3600');
 return res.status(200).json({zip,teams:data.results.map(({teamId,abbr,city,name})=>({teamId,abbr,city,name}))});
 }catch{return res.status(502).json({error:'NBA market lookup unavailable'});}
}

export default protectApi('nba-blackouts',handler);
