import test from 'node:test';
import assert from 'node:assert/strict';
import {createLimiter,protectApi,apiLimits} from '../lib/api-guard.js';

test('fixed-window limiter isolates clients, limits total traffic and resets',()=>{
 let clock=0;const take=createLimiter({limit:2,globalLimit:3,windowMs:60000,now:()=>clock});
 assert.equal(take('a').allowed,true);assert.equal(take('a').allowed,true);
 assert.deepEqual(take('a'),{allowed:false,retryAfter:60});
 assert.equal(take('b').allowed,true);assert.equal(take('c').allowed,false);
 clock=59999;assert.equal(take('b').retryAfter,1);
 clock=60000;assert.equal(take('a').allowed,true);
});
test('bounded client table never evicts active clients to circumvent a limit',()=>{
 const take=createLimiter({limit:2,maxClients:1,now:()=>0});
 assert.equal(take('a').allowed,true);assert.equal(take('b').allowed,false);
 assert.equal(take('a').allowed,true);assert.equal(take('a').allowed,false);
});
test('API guard rejects before upstream call and logs only endpoint counters',async()=>{
 let now=0,calls=0;const logs=[];
 const guard=protectApi('tmdb',async(req,res)=>{calls++;return res.status(200).json({ok:true});},{enabled:()=>true,now:()=>now,log:m=>logs.push(JSON.parse(m)),limit:2});
 const request=async(ip,spoof='203.0.113.4')=>{
  const res={headers:{},setHeader(k,v){this.headers[k]=v;},status(n){this.statusCode=n;return this;},json(body){this.body=body;return this;}};
  return guard({headers:{'x-vercel-forwarded-for':ip,'x-forwarded-for':spoof},url:'/api/tmdb?query=private'},res);
 };
 await request('192.0.2.10');await request('192.0.2.10');
 const blocked=await request('192.0.2.10','198.51.100.5');assert.equal(blocked.statusCode,429);
 assert.equal(blocked.headers['Cache-Control'],'no-store');assert.equal(blocked.headers['Retry-After'],'60');
 await request('192.0.2.11');assert.equal(calls,3);
 now=60000;await request('192.0.2.10');assert.equal(calls,4);
 assert(logs.some(x=>x.event==='streamradar_api_usage'&&x.accepted===3&&x.limited===1));
 assert(!JSON.stringify(logs).includes('192.0.2.'));assert(!JSON.stringify(logs).includes('private'));
});
test('catalog budget accommodates the previous 156-request cold load',()=>assert(apiLimits.tmdb>=2*156));
