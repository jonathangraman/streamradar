import test from 'node:test';
import assert from 'node:assert/strict';
import {extractHuluSchedule} from '../lib/hulu-release-adapter.js';
test('Hulu monthly schedule parses dated movies and excludes add-ons and removals',()=>{const row=(title,category,status)=>'<tr><td>December 26</td><td>'+title+'</td><td>'+category+'</td><td>'+status+'</td></tr>';const result=extractHuluSchedule('<h1>December 2026</h1>'+row('Forbidden Fruits (2026)','','Added')+row('Example (2026)','Crunchyroll','Added')+row('Removed (2026)','','Leaving'),'https://press.hulu.com/schedule/');assert.equal(result.length,1);assert.equal(result[0].release_date,'2026-12-26');assert.equal(result[0].year,2026);});
