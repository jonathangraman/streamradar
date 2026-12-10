import {protectApi} from '../lib/api-guard.js';
async function handler(req,res){
 if(req.method!=='GET')return res.status(405).end();
 const {league,team}=req.query;
 if(!['nfl','nba','nhl','mlb'].includes(league)||typeof team!=='string'||! /^[a-z0-9]{2,4}$/.test(team))return res.status(400).end();
 try{
 const upstream=await fetch('https://a.espncdn.com/i/teamlogos/'+league+'/500/'+team+'.png',{signal:AbortSignal.timeout(5000),redirect:'error'});
 if(!upstream.ok||!/^image\/png/i.test(upstream.headers.get('content-type')||''))return res.status(404).end();
 const bytes=Buffer.from(await upstream.arrayBuffer());if(bytes.length>1000000)return res.status(502).end();
 res.setHeader('Content-Type','image/png');res.setHeader('Cache-Control','public, max-age=86400, s-maxage=604800');return res.status(200).send(bytes);
 }catch{return res.status(502).end();}
}

export default protectApi('team-logo',handler);
