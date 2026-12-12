import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcileCalendarPremieres} from '../core.js';
const base={item:{type:'tv',id:1},date:'2026-12-13',season:1,service:'apple'};
test('prefer concrete episode to broad premiere for same provider and day',()=>{const a={...base,kind:'season',label:'Series premiere'},b={...base,kind:'episode',episode:1};assert.deepEqual(reconcileCalendarPremieres([a,b]),[b]);});
test('preserve confirmed full season drop and different providers',()=>{const a={...base,kind:'season',label:'Season 1 · All 8 episodes'},b={...base,kind:'episode',episode:1},c={...b,service:'netflix'};assert.deepEqual(reconcileCalendarPremieres([a,b,c]),[a,c]);});
