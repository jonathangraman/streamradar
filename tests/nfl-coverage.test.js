import test from 'node:test';
import assert from 'node:assert/strict';
import {lookupCoverage} from '../api/nfl-coverage.js';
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
