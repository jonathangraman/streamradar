import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeNhl,normalizeMlb} from '../lib/nhl-mlb.js';
import {normalizePostal} from '../api/nhl-blackouts.js';
import {applyNhlMarket} from '../sports.js';
const now=Date.parse('2026-12-09T12:00:00Z');
const fixture=broadcasts=>({gameWeek:[{games:[{id:2026020497,startTimeUTC:'2026-12-10T00:30:00Z',gameState:'FUT',gameScheduleState:'OK',homeTeam:{abbrev:'DAL'},awayTeam:{abbrev:'TOR'},tvBroadcasts:broadcasts}]}]});
const local={market:'H',countryCode:'US',network:'Prime Video'};
const national=network=>({market:'N',countryCode:'US',network});
test('NHL regional Prime Video is not national, and local ZIP removes out-of-market ESPN+',()=>{
 const rows=normalizeNhl(fixture([local,national('ESPN+'),{market:'A',countryCode:'CA',network:'TSN4'}]),now);
 assert.equal(rows.length,2);
 assert.equal(rows.find(e=>e.provider==='prime').national,false);
 assert.equal(rows.find(e=>e.provider==='espn').outOfMarket,true);
 const teams=normalizePostal([{teamName:{default:'Dallas Stars',fr:'Stars de Dallas'}}]);
 const filtered=applyNhlMarket(rows,teams);
 assert.equal(filtered.length,1);assert.equal(filtered[0].provider,'prime');assert.equal(filtered[0].nhlLocal,true);
 assert.deepEqual(applyNhlMarket(rows,null),rows);
});
test('NHL national streaming and NHL Network do not imply local ESPN+ blackout or availability respectively',()=>{
 const exclusive=normalizeNhl(fixture([local,national('ESPN+'),national('HULU')]),now);
 assert.equal(exclusive.find(e=>e.provider==='espn').national,true);
 const network=normalizeNhl(fixture([local,national('NHLN')]),now);
 assert.equal(network.some(e=>e.outOfMarket),false);
});
test('MLB returns empty offseason and maps published national and regional broadcast records',()=>{
 assert.deepEqual(normalizeMlb({dates:[]},now),[]);
 const game={gamePk:1,gameDate:'2027-03-25T20:10:00Z',teams:{home:{team:{id:117,name:'Houston Astros',abbreviation:'HOU'}},away:{team:{id:140,name:'Texas Rangers',abbreviation:'TEX'}}},broadcasts:[{type:'TV',language:'en',name:'Rangers Sports Network',isNational:false,homeAway:'away'},{type:'RADIO',name:'Radio'}]};
 const start=Date.parse('2027-03-25T00:00:00Z');
 const rows=normalizeMlb({dates:[{games:[game]}]},start);
 assert.equal(rows.find(e=>e.provider==='regional').broadcastTeam,'140');
 assert.equal(rows.find(e=>e.provider==='mlbtv').expected,true);
 const nationalRows=normalizeMlb({dates:[{games:[{...game,broadcasts:[{type:'TV',language:'en',name:'NBC',isNational:true}]}]}]},start);
 assert.equal(nationalRows[0].provider,'peacock');assert.equal(nationalRows[0].national,true);
});

test('NHL blank and placeholder listings never create a confirmed or expected broadcast',()=>{
 const rows=normalizeNhl(fixture([national('  '),national('TBD'),{...local,network:'N/A'},{market:'A',countryCode:'CA',network:'UNKNOWN'}]),now);
 assert.equal(rows.length,1);assert.equal(rows[0].provider,'unknown');assert.equal(rows[0].expected,undefined);
});
