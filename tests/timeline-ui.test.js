import test from 'node:test';
import assert from 'node:assert/strict';
import {releaseTimelineStages} from '../release-plan.js';
test('timeline retains chronological stages and distinguishes expected from listed dates',()=>{
 const plan={theaterDate:'2026-11-20',digitalDates:['2026-12-15'],streaming:[],expected:{serviceName:'Peacock'}};
 const rows=releaseTimelineStages(plan,'2026-12-10');
 assert.deepEqual(rows.map(s=>s.id),['theater','digital','streaming']);
 assert.deepEqual(rows.map(s=>s.status),['Released','Scheduled','Expected']);
 assert.equal(rows[2].date,null);assert.equal(rows[2].service,'Peacock');
 const listed=releaseTimelineStages({...plan,streaming:[{date:'2027-01-03',serviceName:'Netflix'}]},'2026-12-10');
 assert.equal(listed[2].status,'Scheduled');assert.equal(listed[2].service,'Netflix');
 assert.equal(releaseTimelineStages({})[1].status,'Unannounced');
});
