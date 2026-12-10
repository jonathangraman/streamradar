import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeMlbMarket,readMlbMarket,saveMlbMarket,applyMlbMarket} from '../mlb-market.js';
import {markUnconfirmedNflCoverage} from '../sports.js';
import {lookupCoverageWeeks} from '../api/nfl-coverage.js';
const now=Date.parse('2027-03-25T00:00:00Z');
const base={id:'mlb-1',league:'MLB',homeMarketTeam:'117',awayMarketTeam:'140',title:'Houston Astros vs Texas Rangers'};
test('MLB territory is explicit, ZIP-bound, and expires after 30 days',()=>{
 const m=new Map(),storage={getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)};
 saveMlbMarket('75025',['140','140'],storage,now);
 assert.deepEqual(readMlbMarket('75025',storage,now).teams,['140']);
 assert.equal(readMlbMarket('75026',storage,now),null);assert.equal(readMlbMarket('75025',storage,now+30*86400000),null);
 assert.equal(normalizeMlbMarket({zip:'75025',teams:['99'],checkedAt:now},'75025',now),null);
 assert.deepEqual(saveMlbMarket('75025',[],storage,now).teams,[]);
});
test('MLB removes locally blacked-out streams and opposing regional options while preserving national',()=>{
 const rows=[{...base,provider:'mlbtv',outOfMarket:true},{...base,provider:'regional',broadcastTeam:'117'},{...base,provider:'regional',broadcastTeam:'140'},{...base,provider:'fox',national:true}];
 assert.deepEqual(applyMlbMarket(rows,null),rows);
 assert.deepEqual(applyMlbMarket(rows,{teams:['140']}).map(r=>r.provider),['regional','fox']);
 assert.equal(applyMlbMarket(rows,{teams:['140']})[0].mlbLocal,true);
 assert.equal(applyMlbMarket([rows[0]],{teams:['140']})[0].provider,'unknown');
 assert.deepEqual(applyMlbMarket(rows,{teams:[]}),rows);
});
test('unverified NFL regional broadcasts are expected, not local confirmation',()=>{
 const rows=[{league:'NFL',provider:'fox'},{league:'NFL',provider:'paramount',nflLocal:true},{league:'NFL',provider:'prime'}];
 const filtered=markUnconfirmedNflCoverage(rows);assert.equal(filtered[0].expected,true);assert.equal(filtered[1],rows[1]);assert.equal(filtered[2],rows[2]);
});
test('weekly NFL imports select current coverage and reject expired weeks',()=>{
 const w=date=>({date,expiresAt:date+'T23:59:59Z',zipToDma:{'75025':'623'},markets:{'623':{name:'Dallas',complete:{cbs:true},cbs:[['1','','']]}}});
 const weeks={weeks:[w('2026-12-06'),w('2026-12-13'),w('2026-12-20')]};
 assert.equal(lookupCoverageWeeks('75025',weeks,Date.parse('2026-12-10')).date,'2026-12-13');
 assert.equal(lookupCoverageWeeks('75025',weeks,Date.parse('2026-12-22')).status,'expired');
});
