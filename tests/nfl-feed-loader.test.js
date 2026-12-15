import test from 'node:test';
import assert from 'node:assert/strict';
import {refreshNflFeeds,validateNflFeed} from '../lib/nfl-feed-loader.js';
const now=Date.parse('2026-12-10T12:00:00Z');
const feed={checkedAt:'2026-12-10T10:00:00Z',records:[{espnEventId:'123',date:'2026-12-13',network:'CBS',playByPlay:'A',analyst:'B'}]};
const config={insider:{authorized:true,url:'https://example.com/feed.json'}};
const storage=()=>{const m=new Map();return {get:async k=>m.get(k),set:async(k,v)=>m.set(k,v)};};
test('disabled provider never makes outbound requests',async()=>{const r=await refreshNflFeeds({config:{},cache:storage(),now,fetcher:()=>{throw Error('unexpected request');}});assert.equal(r.health.insider.status,'disabled');assert.deepEqual(r.feeds,{});});
test('licensed structured feed is cached and reused',async()=>{const cache=storage();let calls=0;const fetcher=async()=>{calls++;return Response.json(feed);};const first=await refreshNflFeeds({config,cache,now,fetcher});assert.equal(first.health.insider.status,'fresh');const second=await refreshNflFeeds({config,cache,now:now+1000,fetcher});assert.equal(second.health.insider.status,'cached');assert.equal(calls,1);});
test('valid cached records survive temporary provider failure',async()=>{const cache=storage();await refreshNflFeeds({config,cache,now,fetcher:async()=>Response.json(feed)});const r=await refreshNflFeeds({config,cache,now:now+1000,force:true,fetcher:async()=>{throw Error('offline');}});assert.equal(r.health.insider.status,'fallback');assert.equal(r.feeds.insider.records[0].network,'CBS');});
test('invalid or stale snapshots are rejected',()=>{assert.throws(()=>validateNflFeed({...feed,checkedAt:'2026-11-01T00:00:00Z'},now));assert.throws(()=>validateNflFeed({...feed,records:[{date:'2026-12-13'}]},now));});


test('unpublished next Sunday is polled after 30 minutes rather than six hours',async()=>{
 const cache=storage(),config={coverage:{authorized:true,url:'https://example.com/feed.json'}};
 let calls=0;const fetcher=async()=>{calls++;return Response.json({...feed,records:[],coverageWeeks:[]})};
 await refreshNflFeeds({config,cache,now,fetcher});
 await refreshNflFeeds({config,cache,now:now+29*60000,fetcher});assert.equal(calls,1);
 await refreshNflFeeds({config,cache,now:now+30*60000,fetcher});assert.equal(calls,2);
});

test('authorized feed retries transient failures once but does not retry rate limiting',async()=>{
 let calls=0;
 const retry=await refreshNflFeeds({config,cache:storage(),now,fetcher:async()=>++calls===1?new Response(null,{status:503}):Response.json(feed)});
 assert.equal(retry.health.insider.status,'fresh');assert.equal(calls,2);
 calls=0;
 const limited=await refreshNflFeeds({config,cache:storage(),now,fetcher:async()=>{calls++;return new Response(null,{status:429})}});
 assert.equal(limited.health.insider.status,'unavailable');assert.equal(calls,1);
});
