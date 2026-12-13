import test from 'node:test';
import assert from 'node:assert/strict';
import {collectReleaseSources,RELEASE_SOURCES} from '../lib/release-source-monitor.js';
test('source health collection isolates failures and never publishes releases',async()=>{const rows=await collectReleaseSources({fetcher:async url=>url===RELEASE_SOURCES.apple?new Response('',{status:503}):new Response('sample')});assert.equal(rows.length,8);assert.equal(rows.find(x=>x.service==='apple').status,'unavailable');assert.equal(rows.filter(x=>x.status==='reachable').length,7);assert.ok(rows.every(x=>!x.release_date));});
