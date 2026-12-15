import test from 'node:test';
import assert from 'node:assert/strict';
import {freshness,assessSports,assessNflCoverage,assessCorrection,collectHealth,markdownReport} from '../lib/data-health.js';
const now=Date.parse('2026-12-10T12:00:00Z'),fresh=new Date(now-60000).toISOString();
test('freshness rejects missing, stale and implausibly future timestamps',()=>{
 assert.equal(freshness(fresh,now,120000),'fresh');
 assert.equal(freshness(fresh,now,1000),'stale');
 assert.equal(freshness('bad',now,1000),'unknown');
 assert.equal(freshness(new Date(now+3600000).toISOString(),now,120000),'unknown');
});
test('sports counts unique games, no games is not a failure, and partial feed fails',()=>{
 const event={id:'nhl-1',league:'NHL',provider:'unknown',start:'2026-12-11T12:00:00Z'};
 const data={fetchedAt:fresh,events:[event,event],leagueStatus:{MLB:{status:'available'}}};
 const rows=assessSports(data,now);
 assert.equal(rows.find(r=>r.name==='NHL schedule').status,'warn');
 assert.match(rows.find(r=>r.name==='NHL schedule').detail,/1 upcoming games; 1 missing/);
 assert.equal(rows.find(r=>r.name==='MLB schedule').status,'pass');
 assert.equal(assessSports({...data,partial:true},now)[0].status,'fail');
 assert.equal(assessSports({...data,partial:true,schedulePartial:false},now)[0].status,'warn');
});
test('NFL regional health selects the correct Sunday and distinguishes missing publication from broken feed',()=>{
 const sports={events:[{league:'NFL',provider:'fox',espnEventId:'123',start:'2026-12-13T18:00:00Z'}]};
 const reviewed={status:'available',date:'2026-12-13',expiresAt:'2026-12-14T05:00:00Z',complete:{cbs:true,fox:true},assignments:[{espnId:'123',network:'fox'}]};
 assert.equal(assessNflCoverage({status:'expired'},sports,now).status,'fail');
 assert.equal(assessNflCoverage({...reviewed,preview:true},sports,now).status,'fail');
 assert.equal(assessNflCoverage({status:'expired'},{events:[]},now).status,'warn');
 assert.equal(assessNflCoverage(reviewed,sports,now).status,'pass');
 assert.equal(assessNflCoverage({...reviewed,date:'2026-12-20',expiresAt:'2026-12-21T05:00:00Z'},sports,now).status,'fail');
 assert.equal(assessNflCoverage({...reviewed,assignments:[{espnId:'456',network:'fox'}]},sports,now).status,'fail');
 assert.equal(assessNflCoverage({status:'unknown',coverageState:'review-required'},sports,now).status,'warn');
 assert.equal(assessNflCoverage({status:'unknown',coverageState:'awaiting-publication'},sports,Date.parse('2026-12-13T10:00:00Z')).status,'fail');
 assert.equal(assessNflCoverage({status:'unknown',coverageState:'provider-unavailable'},sports,now).status,'fail');
 assert.equal(assessNflCoverage(null,sports,now).status,'fail');
 assert.equal(assessNflCoverage({...reviewed,complete:{fox:true}},sports,now).status,'warn');
 assert.equal(assessNflCoverage({status:'unknown',coverageState:'not-configured'},sports,now).status,'warn');
});
test('expired corrections with matching live subscription do not trigger false alerts',()=>{
 const e={type:'movie',id:123,service:'netflix',reviewUntil:'2026-12-01'};
 assert.equal(assessCorrection(e,{flatrate:[{provider_name:'Netflix'}]},'2026-12-10').status,'pass');
 assert.equal(assessCorrection(e,{},'2026-12-10').status,'warn');
});
test('health probe records errors and creates a complete operator summary',async()=>{
 const get=async path=>{
  if(path==='/version.json')return {commit:'a'.repeat(40),builtAt:fresh};
  if(path==='/api/sports')return {events:[],fetchedAt:fresh};
  if(path.includes('nfl-coverage'))return {status:'expired'};
  if(path.includes('blackouts'))return {teams:[{}],status:'available'};
  if(path.includes('ratings'))throw Error('HTTP 503');
  return {results:[{}],_fetchedAt:fresh};
 };
 const rows=await collectHealth({get,now,corrections:[],expectedCommit:'a'.repeat(40)});
 assert.equal(rows.find(r=>r.name==='Critic scores').status,'fail');
 assert.equal(rows.find(r=>r.name==='Production version').status,'pass');
 assert.match(markdownReport(rows,now),/Data health|data health/);
});

test('missing broadcast diagnostics identify exact games and expected-only coverage is not a pass',()=>{
 const base={league:'NBA',start:'2026-12-11T12:00:00Z',title:'Example game',source:'https://example.test/game'};
 const rows=assessSports({fetchedAt:fresh,events:[{...base,id:'nba-1',provider:'unknown'},{...base,id:'nba-2',provider:'leaguepass',expected:true}],leagueStatus:{NBA:{status:'available'}}},now);
 assert.equal(rows.find(r=>r.name==='NBA schedule').status,'warn');assert.match(rows.find(r=>r.name==='NBA missing broadcast nba-1').detail,/Example game/);
 assert.equal(rows.some(r=>r.name==='NBA missing broadcast nba-2'),false);
});


test('NFL rollover health detects old games instead of silently counting only upcoming games',()=>{
 const t=Date.parse('2026-12-15T14:00:00Z');
 const last={id:'old-week',league:'NFL',provider:'fox',network:'FOX',start:'2026-12-15T01:15:00Z',nflGameState:'post'};
 const next={...last,id:'next-week',start:'2026-12-18T01:15:00Z',nflGameState:'pre'};
 const result=events=>assessSports({events,fetchedAt:new Date(t).toISOString()},t).find(r=>r.name==='NFL week rollover');
 assert.equal(result([last,next]).status,'fail');
 assert.match(result([last,next]).detail,/1 previous-week games remain/);
 assert.equal(result([next]).status,'pass');
 assert.equal(result([{...last,nflGameState:'in'},next]).status,'pass');
});
