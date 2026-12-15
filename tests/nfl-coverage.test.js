import test from 'node:test';
import assert from 'node:assert/strict';
import {lookupCoverage,regionalCoverageResponse} from '../api/nfl-coverage.js';
import {applyNflCoverage} from '../sports.js';
const now=Date.parse('2026-12-09T17:00:00Z');
const event=(id,provider,start='2026-12-13T18:00:00Z')=>({id,espnEventId:id,title:'Home vs Away',league:'NFL',provider,region:'US',source:'https://example.com',start});
test('Dallas preview joins exact game IDs and distinguishes neighboring markets',()=>{
 const c=lookupCoverage('75025',undefined,now);
 assert.equal(c.dma,'623');assert.equal(c.status,'available');
 assert.deepEqual(c.assignments.map(a=>a.espnId),['401873113','401873119','401873120']);
 assert.equal(lookupCoverage('75020',undefined,now).status,'unknown');
 assert.equal(lookupCoverage('abc',undefined,now).status,'invalid');
});
test('local green and expected Sunday Ticket classifications, with national unaffected',()=>{
 const c=lookupCoverage('75025',undefined,now);
 const games=[event('401873113','paramount'),event('401873119','fox'),event('401873120','fox'),event('401873110','paramount'),event('401873116','fox'),event('401873109','prime','2026-12-11T01:15:00Z')];
 assert.deepEqual(applyNflCoverage(games,c,now),games);
 const rows=applyNflCoverage(games,{...c,preview:false},now);
 assert.equal(rows.filter(e=>e.nflLocal).length,3);
 assert.equal(rows.filter(e=>e.provider==='sundayticket'&&e.expected).length,2);
 assert.equal(rows.find(e=>e.id==='401873109').provider,'prime');
});
test('unknown, incomplete, expired or unmatched coverage never creates a blackout',()=>{
 const rows=[event('401873110','paramount'),{...event('401873116','fox'),espnEventId:undefined}];
 const c=lookupCoverage('75025',undefined,now);
 assert.deepEqual(applyNflCoverage(rows,{...c,complete:{cbs:false,fox:true}},now),rows);
 assert.deepEqual(applyNflCoverage(rows,c,Date.parse('2026-12-15')),rows);
 assert.equal(lookupCoverage('75025',undefined,Date.parse('2026-12-15')).status,'expired');
 assert.deepEqual(applyNflCoverage(rows,{status:'unknown'},now),rows);
});


test('reviewed Week 15 rolls in automatically, expires and does not claim another market',()=>{
 const t=Date.parse('2026-12-15T15:00:00Z');
 const c=regionalCoverageResponse('75025',{},null,t);
 assert.equal(c.status,'available');assert.equal(c.targetDate,'2026-12-20');assert.equal(c.date,c.targetDate);
 assert.deepEqual(c.assignments.map(a=>a.espnId),['401873130','401873136','401873129']);
 assert.equal(regionalCoverageResponse('75020',{},null,t).status,'unknown');
 const expired=regionalCoverageResponse('75025',{},null,Date.parse('2026-12-21T05:00:00Z'));
 assert.equal(expired.status,'unknown');assert.equal(expired.coverageState,'review-required');assert.equal(expired.targetDate,'2026-12-27');
 assert.equal(regionalCoverageResponse('75025',{health:{coverage:{status:'unavailable'}}},null,t,[]).coverageState,'provider-unavailable');
 assert.equal(regionalCoverageResponse('75025',{health:{coverage:{status:'fresh'}}},null,t,[]).coverageState,'awaiting-publication');
 assert.equal(regionalCoverageResponse('75025',{},null,t,[]).coverageState,'not-configured');
});
test('multiweek manual coverage keeps both dates while refusing preview and expired coverage',()=>{
 const t=Date.parse('2026-12-15T15:00:00Z');
 const w=(date,expiresAt)=>({date,expiresAt,zipToDma:{'75025':'623'},markets:{'623':{cbs:[['123','','']],complete:{cbs:true}}}});
 const c=regionalCoverageResponse('75025',{}, {weeks:[w('2026-12-13','2026-12-14T05:00:00Z'),w('2026-12-20','2026-12-21T05:00:00Z'),w('2026-12-27','2026-12-28T05:00:00Z')]},t,[]);
 assert.deepEqual(c.weeks.map(w=>w.date),['2026-12-20','2026-12-27']);
 assert.equal(c.date,'2026-12-20');
});
test('missing positive assignment from partial schedule never creates a false Sunday Ticket row',()=>{
 const t=Date.parse('2026-12-15T15:00:00Z');
 const c=regionalCoverageResponse('75025',{},null,t);
 const rows=[event('401873130','paramount','2026-12-20T18:00:00Z'),event('401873132','paramount','2026-12-20T18:00:00Z')];
 const out=applyNflCoverage(rows,c,t);
 assert.equal(out[0].nflLocal,true);assert.equal(out[1].provider,'paramount');
});
