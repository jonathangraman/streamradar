import test from 'node:test';
import assert from 'node:assert/strict';
import {monthlyProviders,extractMonthlySchedule} from '../lib/monthly-release-adapters.js';
for(const service of monthlyProviders)test(service+' monthly candidates remain unapproved',()=>{const rows=extractMonthlySchedule('<h1>New in December 2026</h1><h2>Dec. 18</h2><h3>Movies</h3><li>Example (2026)</li><li>Rent Example</li><h2>Leaving</h2><li>Other</li>',service,'https://example.com');assert.equal(rows.length,1);assert.equal(rows[0].release_date,'2026-12-18');assert.equal(rows[0].access,null);assert.equal(rows[0].status,'review');});
