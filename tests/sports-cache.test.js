import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {nflFeedStore} from '../lib/nfl-feed-store.js';
import {refreshNflFeeds} from '../lib/nfl-feed-loader.js';
import sportsAdmin from '../api/sports-admin.js';

test('Sports snapshot writes preserve history and the newest revision, with access restricted to the service role', async () => {
 const db = new PGlite();
 try {
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
  await db.exec(await readFile(new URL('../supabase/migrations/20261210150350_nfl_feed_cache.sql', import.meta.url), 'utf8'));
  await db.exec('set role service_role');
  const anchor = new Date().toISOString();
  const store = (snapshot, offset, version) => db.query(
   "select public.store_sports_nfl_snapshot('coverage', $4::timestamptz+$1::interval, $4::timestamptz+$2::interval, $3::jsonb)",
   [snapshot, offset, JSON.stringify({version}), anchor]);
  await store('-1 day', '5 minutes', 1);
  await store('-1 day', '10 minutes', 2);
  await store('-1 day', '2 minutes', 0);
  await store('0 minutes', '5 minutes', 3);
  const {rows} = await db.query('select payload from public.sports_nfl_snapshots order by snapshot_at');
  assert.deepEqual(rows.map(row => row.payload.version), [2, 3]);
  for (const role of ['anon', 'authenticated']) {
   await db.exec('reset role; set role ' + role);
   await assert.rejects(db.query('select * from public.sports_nfl_snapshots'), /permission denied/i);
   await assert.rejects(store('0 minutes', '0 minutes', 4), /permission denied/i);
  }
 } finally { await db.close(); }
});

test('a cold Sports cache reads the latest persistent snapshot and stores refresh results', async () => {
 const checkedAt = '2026-12-10T12:00:00Z';
 const feed = {checkedAt, records: []};
 const calls = [];
 const cache = nflFeedStore({SPORTS_SUPABASE_URL:'https://project.supabase.co', SPORTS_SUPABASE_SECRET_KEY:'fixture'}, async (url, options) => {
  calls.push({url, options});
  return options.method === 'POST' ? new Response(null, {status: 204}) :
   Response.json([{retrieved_at: checkedAt, payload: feed}]);
 });
 assert.deepEqual(await cache.get('coverage'), {retrievedAt: checkedAt, feed});
 await cache.set('coverage', {retrievedAt: checkedAt, feed});
 assert.equal(calls[0].url.searchParams.get('order'), 'snapshot_at.desc');
 assert.equal(calls[1].url.pathname, '/rest/v1/rpc/store_sports_nfl_snapshot');
 assert.equal(JSON.parse(calls[1].options.body).p_source, 'coverage');
});

test('a fresh feed is usable during a database write outage and the failure is observable', async () => {
 const checkedAt = '2026-12-10T12:00:00Z';
 const result = await refreshNflFeeds({now:Date.parse(checkedAt),
  cache:{get:async()=>null,set:async()=>{throw Error('database unavailable');}},
  config:{coverage:{authorized:true,url:'https://example.com/feed',token:'fixture'}},
  fetcher:async(url, options)=>{
   assert.equal(options.headers.Authorization,'Bearer fixture');
   return Response.json({checkedAt,records:[],coverageWeeks:[]});
  }});
 assert.equal(result.health.coverage.cacheWriteFailed,true);
 assert.equal(result.feeds.coverage.checkedAt,new Date(checkedAt).toISOString());
});

test('admin diagnostics reject requests with no bearer credentials', async () => {
 const res = {setHeader:(name,value)=>assert.equal(value,'private, no-store'),
  status(code){this.statusCode=code;return this;},json:()=>{}};
 await sportsAdmin({method:'GET',headers:{}},res);
 assert.equal(res.statusCode,401);
});

test('authenticated refresh persists provider data and its health report', async t => {
 const {default: refresh} = await import('../api/sports-refresh.js');
 const values={CRON_SECRET:'fixture-cron',SPORTS_SUPABASE_URL:'https://project.supabase.co',
  SPORTS_SUPABASE_SECRET_KEY:'fixture-key',NFL_COVERAGE_FEED_AUTHORIZED:'true',
  NFL_COVERAGE_FEED_URL:'https://provider.example/sports.json',NFL_INSIDER_FEED_AUTHORIZED:'false',
  NFL_AWFUL_FEED_AUTHORIZED:'false'};
 const previous=Object.fromEntries(Object.keys(values).map(key=>[key,process.env[key]]));
 Object.assign(process.env,values);
 t.after(()=>{for(const [key,value] of Object.entries(previous)){if(value===undefined)delete process.env[key];else process.env[key]=value;}});
 const saved=[];
 t.mock.method(globalThis,'fetch',async (input,options)=>{
  const url=new URL(input);
  if(url.hostname==='provider.example')return Response.json({checkedAt:new Date(Date.now()-1000).toISOString(),records:[]});
  assert.equal(url.hostname,'project.supabase.co');
  if(options.method==='POST'){
   saved.push(JSON.parse(options.body));
   return new Response(null,{status:204});
  }
  return Response.json([]);
 });
 const res={setHeader(){},status(code){this.statusCode=code;return this;},json(payload){this.payload=payload;}};
 await refresh({method:'GET',headers:{authorization:'Bearer fixture-cron'}},res);
 assert.equal(res.statusCode,200);
 assert.equal(res.payload.providers.coverage.status,'fresh');
 assert.equal(res.payload.providers.insider.status,'disabled');
 assert.deepEqual(saved.map(row=>row.p_source),['coverage','refresh']);
 assert.equal(saved[1].p_payload.providers.coverage.status,'fresh');
});
