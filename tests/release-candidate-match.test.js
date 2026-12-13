import test from 'node:test';
import assert from 'node:assert/strict';
import {matchReleaseCandidate} from '../lib/release-candidate-match.js';
const c={title:'Example',year:2027,region:'US',access:'subscription',media_type:'movie',release_date:'2027-04-01'};const r={id:1,title:'Example',release_date:'2027-01-01'};
test('only unique exact US subscription title matches qualify',()=>{assert.equal(matchReleaseCandidate(c,[r]).tmdb_id,1);assert.equal(matchReleaseCandidate(c,[r,{...r,id:2}]).status,'review');assert.equal(matchReleaseCandidate({...c,region:'GB'},[r]).status,'review');assert.equal(matchReleaseCandidate({...c,access:'rental'},[r]).status,'review');assert.equal(matchReleaseCandidate(c,[{...r,release_date:'2026-01-01'}]).status,'review');});
