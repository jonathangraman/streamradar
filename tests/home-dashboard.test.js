import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeDashboard,firstUnwatchedSeason,nextUnwatchedEpisode,loadDashboardSection} from '../home-dashboard.js';
import {PreferenceSync,normalizePreferences} from '../preference-sync.js';

const date='2026-12-09',prefs={services:['paramount'],favorites:[],only:true};
const progress={tracking:true,item:{id:42,type:'tv',title:'Test Series'},episodes:{'1:1':true}};
const library={watchlist:[],seen:[],progress:{'tv:42':progress},ratings:{},dismissed:[]};
const show={id:42,name:'Test Series',original_language:'en',first_air_date:'2020-01-01',networks:[{id:4330}],seasons:[{season_number:0,air_date:'2020-01-01',episode_count:1},{season_number:1,air_date:'2020-01-01',episode_count:3}],last_episode_to_air:{season_number:1,episode_number:2,air_date:date},next_episode_to_air:{season_number:1,episode_number:3,air_date:'2026-12-10'}};
test('dashboard configuration is validated and can be entirely disabled',()=>{
 assert.deepEqual(normalizeDashboard(['soon','bad','soon','tonight']),['tonight','soon']);
 assert.deepEqual(normalizeDashboard([]),[]);
 assert.equal(normalizeDashboard(undefined).length,4);
});
test('continue watching skips watched and future episodes and specials',async()=>{
 assert.equal(firstUnwatchedSeason(show,progress,date).season_number,1);
 const episodes=[{episode_number:1,air_date:'2020-01-01'},{episode_number:2,air_date:date,name:'Second'},{episode_number:3,air_date:'2026-12-10'}];
 assert.equal(nextUnwatchedEpisode(episodes,1,progress,date).episode_number,2);
 const result=await loadDashboardSection({section:'continue',prefs,library,date,api:async path=>path.includes('/season/')?{episodes}:show});
 assert.equal(result.rows.length,1);assert.match(result.rows[0].label,/S1 E2/);
});
test('trending verifies subscription and excludes future and unmatched titles',async()=>{
 const items=[{...show,id:42,popularity:10},{...show,id:43,popularity:9},{...show,id:44,first_air_date:'2026-12-10',popularity:20}];
 const result=await loadDashboardSection({section:'trending',prefs,library:{...library,progress:{}},date,api:async path=>{
  if(path.startsWith('/trending/'))return {results:path.includes('/tv/')?items:[]};
  return {results:{US:{flatrate:[{provider_name:path.includes('/42/')?'Paramount Plus Essential':'Netflix'}]}}};
 }});
 assert.deepEqual(result.rows.map(r=>r.item.id),[42]);
});
test('Tonight and coming soon use distinct dates, not guessed release dates',async()=>{
 const api=async path=>path.startsWith('/discover/')?{results:path.includes('/tv?')?[show]:[]}:show;
 const today=await loadDashboardSection({section:'tonight',prefs,library,date,api,sports:async()=>[]});
 const soon=await loadDashboardSection({section:'soon',prefs,library,date,api,sports:async()=>[]});
 assert.equal(today.rows[0].date,date);assert.match(today.rows[0].label,/Scheduled/);
 assert.equal(soon.rows[0].date,'2026-12-10');
});
test('failed dashboard source is marked partial without blocking other rows',async()=>{
 const result=await loadDashboardSection({section:'trending',prefs,library,date,api:async path=>{if(path.includes('/movie/'))throw Error('offline');if(path.startsWith('/trending/'))return {results:[show]};return {results:{US:{flatrate:[{provider_name:'Paramount Plus Essential'}]}}};}});
 assert.equal(result.partial,true);assert.equal(result.rows.length,1);
});
test('account preferences are normalized and remain distinct from guest settings',async()=>{
 const data=new Map(),storage={getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)};
 storage.setItem('sr_personalization_v1',JSON.stringify({services:['prime'],favorites:[],only:true}));
 const rows=new Map(),client={from:()=>({select:()=>({eq:(_,id)=>({maybeSingle:async()=>({data:rows.get(id)||null})})}),upsert:async row=>{rows.set(row.user_id,row);return {error:null};}})};
 const remote=normalizePreferences({personal:{services:['paramount'],favorites:['NHL:Dallas Stars'],only:true},dashboard:['tonight']});
 rows.set('a',{personalization:remote});
 let active;const sync=new PreferenceSync({client,storage,onChange:v=>{active=v;}});
 await sync.select({id:'a'});assert.deepEqual(active,remote);
 sync.save({...remote,dashboard:['soon']});await sync.refresh();assert.deepEqual(rows.get('a').personalization.dashboard,['soon']);
 await sync.select({id:'b'});assert.deepEqual(active.personal.services,['prime']);assert.equal(rows.has('b'),false);
 await sync.select(null);assert.deepEqual(active.personal.services,['prime']);
 assert.deepEqual(JSON.parse(storage.getItem('sr_personalization_v1')).services,['prime']);
});
test('offline account preferences remain queued and retry only for their owner',async()=>{
 const data=new Map(),storage={getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)};
 let fail=true,writes=[];
 const client={from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:null})})}),upsert:async row=>{if(fail)return {error:Error('offline')};writes.push(row);return {error:null};}})};
 const sync=new PreferenceSync({client,storage,onChange:()=>{}});
 await sync.select({id:'a'});sync.save({personal:{services:['prime']},dashboard:['continue']});await sync.refresh();
 assert.equal(JSON.parse(storage.getItem('sr_account_preferences_v1_a')).pending,true);
 await sync.select(null);fail=false;await sync.select({id:'b'});assert.equal(writes.length,0);
 await sync.select({id:'a'});assert.equal(writes[0].user_id,'a');assert.equal(JSON.parse(storage.getItem('sr_account_preferences_v1_a')).pending,false);
});

test('daily and weekly trending ranks are merged without duplicate titles',async()=>{
 const {mergeTrendingFeeds,trendingIndicators}=await import('../core.js');
 const rows=mergeTrendingFeeds([{type:'tv',period:'day',results:[show]},{type:'tv',period:'week',results:[{...show,id:43},show]}],date);
 assert.equal(rows.length,2);assert.deepEqual(rows.find(x=>x.id===42).trendRanks,{day:1,week:2});assert.equal(trendingIndicators(rows[0],date).length,2);assert.equal(trendingIndicators(rows[0],'2026-12-10').length,0);
});
