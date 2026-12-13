import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequestCache} from '../core.js';

test('identical concurrent requests share one fetch and return independent copies',async()=>{
 const request=createRequestCache();let calls=0;
 const load=async()=>{calls++;await Promise.resolve();return {results:[1]};};
 const results=await Promise.all(Array.from({length:20},()=>request('key',load)));
 assert.equal(calls,1);results[0].results.push(2);assert.deepEqual(results[1],{results:[1]});
 assert.deepEqual(await request('key',load),{results:[1]});assert.equal(calls,1);
});
test('cache expires entries, bounds memory and does not cache failures',async()=>{
 let clock=0,calls=0;const request=createRequestCache({limit:2,now:()=>clock});const load=async()=>++calls;
 await request('a',load,{ttl:10});clock=11;assert.equal(await request('a',load,{ttl:10}),2);
 await request('b',load);await request('c',load);assert.equal(await request('a',load),5);
 await assert.rejects(request('error',async()=>{throw Error('failed');}));assert.equal(await request('error',load),6);
});
test('aborted request does not poison independent callers or cache',async()=>{
 const request=createRequestCache(),controller=new AbortController();let finish;
 const first=request('same',()=>new Promise(r=>{finish=r;}),{signal:controller.signal});
 await Promise.resolve();controller.abort();finish({old:true});
 await assert.rejects(first,{name:'AbortError'});
 const valid=await request('same',async()=>({fresh:true}));assert.deepEqual(valid,{fresh:true});
});
test('separate cancellation scopes do not share a pending aborted fetch',async()=>{
 const request=createRequestCache(),a=new AbortController(),b=new AbortController();let resolveA;
 const first=request('same',()=>new Promise(r=>{resolveA=r;}),{signal:a.signal});
 const second=request('same',async()=>({ok:true}),{signal:b.signal});
 await Promise.resolve();a.abort();resolveA({bad:true});await assert.rejects(first,{name:'AbortError'});
 assert.deepEqual(await second,{ok:true});
});

test('sports league fetches start concurrently before NFL response resolves',async()=>{
 const {default:handler}=await import('../api/sports.js');
 const original=globalThis.fetch,paths=[];let release;
 const nflGate=new Promise(r=>{release=r;});
 globalThis.fetch=async input=>{
  const url=new URL(input);paths.push(url.hostname+url.pathname);
  if(url.pathname.includes('/football/nfl/')){await nflGate;return {ok:true,json:async()=>({events:[]})};}
  if(url.hostname==='api-web.nhle.com')return {ok:true,json:async()=>({gameWeek:[]})};
  if(url.hostname==='statsapi.mlb.com')return {ok:true,json:async()=>({dates:[]})};
  if(url.hostname==='cdn.nba.com')return {ok:true,json:async()=>({leagueSchedule:{gameDates:[]}})};
  return {ok:true,json:async()=>({events:[]})};
 };
 let result,status;
 const res={setHeader(){},status(code){status=code;return this;},json(data){result=data;return this;}};
 try{
  const running=handler({method:'GET'},res);
  await Promise.resolve();
  assert(paths.some(p=>p.includes('/football/nfl/')));
  assert(paths.some(p=>p.startsWith('api-web.nhle.com')));
  assert(paths.some(p=>p.startsWith('statsapi.mlb.com')));
  assert.equal(paths.filter(p=>p.includes('/basketball/nba/scoreboard')).length,15);
  assert(paths.some(p=>p.startsWith('cdn.nba.com')));
  release();await running;assert.equal(status,200);assert.deepEqual(result.events,[]);
  console.log('PERF: 18 independent league requests started before NFL completed');
 }finally{release();globalThis.fetch=original;}
});
