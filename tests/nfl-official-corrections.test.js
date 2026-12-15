import test from 'node:test';
import assert from 'node:assert/strict';
import {applyOfficialNflCorrections} from '../lib/nfl-official-corrections.js';
const now=Date.parse('2026-12-15T12:00:00Z');
const colts={espnEventId:'401873145',title:'Indianapolis Colts vs Cincinnati Bengals',start:'2026-12-26T21:30:00.000Z',league:'NFL',provider:'unknown'};
const vikings={espnEventId:'401873147',title:'Minnesota Vikings vs Washington Commanders',start:'2026-12-27T01:00:00.000Z',league:'NFL',provider:'unknown'};
test('official Week 16 announcement fills only the two exact missing games',()=>{
 const rows=applyOfficialNflCorrections([colts,vikings],now);
 assert.equal(rows.length,2);
 for(const r of rows){assert.equal(r.network,'NFL Network');assert.equal(r.provider,'nflplus');assert.equal(r.national,true);assert.equal(r.expected,false);assert.equal(r.broadcastSource,'NFL');}
});
test('corrections never override known broadcasts or moved games and expire',()=>{
 const known={...colts,network:'CBS',provider:'paramount'};
 const changed={...vikings,start:'2026-12-28T01:00:00.000Z'};
 assert.deepEqual(applyOfficialNflCorrections([known,changed],now),[known,changed]);
 assert.deepEqual(applyOfficialNflCorrections([colts,known],now),[colts,known]);
 assert.deepEqual(applyOfficialNflCorrections([colts],Date.parse('2026-12-28T05:00:00Z')),[colts]);
});
