import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import tmdb from '../api/tmdb.js';
import ratings from '../api/ratings.js';
import trailer from '../api/trailer.js';
import digitalPrices from '../api/digital-prices.js';
import aiPicks from '../api/ai-picks.js';
import sports from '../api/sports.js';
import nflCoverage from '../api/nfl-coverage.js';
import sportsAdmin from '../api/sports-admin.js';
import sportsRefresh from '../api/sports-refresh.js';
const sportsRoutes = {'/api/sports': sports, '/api/nfl-coverage': nflCoverage,
  '/api/sports-admin': sportsAdmin, '/api/sports-refresh': sportsRefresh};
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
try{process.loadEnvFile(path.join(root,'.env.local'));}catch{}
const files=new Set(['index.html','styles.css','app.js','sports.js','mlb-market.js','personalization.js','home-dashboard.js','preference-sync.js','core.js','accounts.js','auth-client.js','library-sync.js','library-store.js','release-plan.js','vendor/supabase.js','legacy-config.js','manifest.json','sw.js','icon-192.png','icon-512.png']);
http.createServer(async(req,res)=>{
  res.status=n=>{res.statusCode=n;return res;};res.json=d=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(d));};
  const url=new URL(req.url,'http://localhost');
  const name=url.pathname;
  if(Object.hasOwn(sportsRoutes,name)){
    req.query=Object.fromEntries(url.searchParams);
    return sportsRoutes[name](req,res);
  }
  if(name==='/api/digital-prices')return digitalPrices(req,res);
  if(name==='/api/tmdb')return tmdb(req,res);if(name==='/api/ratings')return ratings(req,res);if(name==='/api/trailer')return trailer(req,res);
  if(name==='/api/ai-picks'){
    let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>4096)return res.status(413).json({error:'Request too large'});}
    req.body=body;return aiPicks(req,res);
  }
  const file=name==='/'?'index.html':name.slice(1);
  if(!files.has(file)){res.writeHead(404).end();return;}
  res.setHeader('Content-Type',file.endsWith('.png')?'image/png':file.endsWith('.html')?'text/html':file.endsWith('.css')?'text/css':file.endsWith('.json')?'application/json':'application/javascript');
  res.setHeader('Cache-Control','no-cache');res.end(fs.readFileSync(path.join(root,process.env.SERVE_BUILD==='1'?'public':'',file)));
}).listen(Number(process.env.PORT||8765),'127.0.0.1',()=>console.log('StreamRadar preview on port '+(process.env.PORT||8765)));
