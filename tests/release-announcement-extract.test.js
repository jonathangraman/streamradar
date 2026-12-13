import test from 'node:test';
import assert from 'node:assert/strict';
import {extractReleaseCandidates} from '../lib/release-announcement-extract.js';
const wrap=x=>'<script type="application/ld+json">'+JSON.stringify(x)+'</script>';
test('publication dates never become streaming dates',()=>{assert.deepEqual(extractReleaseCandidates(wrap({'@type':'Movie',name:'Example',datePublished:'2027-04-01'}),'apple','https://www.apple.com/tv-pr/'),[]);});
test('explicit release events remain pending without subscription evidence',()=>{const rows=extractReleaseCandidates(wrap({'@type':'Movie',name:'Example',releasedEvent:{startDate:'2027-04-01',location:{addressCountry:'US'}}}),'netflix','https://www.netflix.com/tudum/');assert.equal(rows.length,1);assert.equal(rows[0].region,'US');assert.equal(rows[0].status,'review');assert.equal(rows[0].access,null);});
