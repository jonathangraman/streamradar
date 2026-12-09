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
