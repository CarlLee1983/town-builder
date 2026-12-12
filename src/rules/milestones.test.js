import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankState, put } from './fixtures.js';
import { checkMilestones, isToolUnlocked } from './milestones.js';
import { TOOLS } from './tools.js';
import { KIND } from './kinds.js';

const unlockedTools = (state) => TOOLS.filter((t) => isToolUnlocked(state, t)).map((t) => t.id);
const homes = (n) => Array.from({ length: n }, (_, i) => [i % 40, Math.floor(i / 40), KIND.RES, 3]);
const reached = (n) => checkMilestones(put(blankState(), homes(n)));

test('開局可用道路、住宅、商業、工業、公園、發電廠、水塔、拆除', () => {
  assert.deepEqual(unlockedTools(blankState()), ['road', 'res', 'com', 'ind', 'park', 'power', 'water', 'bulldoze']);
});

test('人口 30 達成「聚落」：獎金 500、解鎖市場與診所，只領一次', () => {
  const r = reached(2);
  assert.equal(r.state.money, 2500);
  assert.deepEqual(r.state.milestones, ['settlement']);
  assert.equal(r.events[0].type, 'milestone');
  assert.equal(r.events[0].name, '聚落');
  assert.deepEqual(r.events[0].unlocks, ['market', 'clinic']);
  const again = checkMilestones(r.state);
  assert.equal(again.state.money, 2500);
  assert.deepEqual(again.events, []);
});

test('各里程碑解鎖的工具', () => {
  const unlocksAt = (n) => Object.fromEntries(reached(n).events.map((e) => [e.id, e.unlocks]));
  assert.deepEqual(unlocksAt(2).settlement, ['market', 'clinic']);
  assert.deepEqual(unlocksAt(5).village, ['school', 'police']);
  assert.deepEqual(unlocksAt(13).town, ['office', 'library', 'fire', 'cityhall']);
  assert.deepEqual(unlocksAt(26).borough, ['hospital', 'station']);
  assert.deepEqual(unlocksAt(42).city, ['plaza']);
  assert.deepEqual(unlocksAt(105).metropolis, []);
});

test('人口門檻 30 / 100 / 300 / 600 / 1000 / 2500，各給獎金 500', () => {
  assert.deepEqual(reached(1).state.milestones, []);
  assert.deepEqual(reached(5).state.milestones, ['settlement', 'village']);
  assert.equal(reached(5).state.money, 3000);
  assert.deepEqual(reached(12).state.milestones, ['settlement', 'village']);
  assert.equal(reached(13).state.milestones.length, 3);
  assert.equal(reached(25).state.milestones.length, 4); // 25 × 24 = 600
  assert.equal(reached(24).state.milestones.length, 3);
  const city = reached(42);
  assert.equal(city.state.milestones.length, 5);
  assert.equal(city.state.money, 2000 + 5 * 500);
  const metro = reached(105);
  assert.equal(metro.state.milestones.length, 6);
  assert.equal(metro.state.money, 2000 + 6 * 500);
});

test('人口 1000 達成「城市」，事件標示可顯示達成畫面；2500 是「大都會」', () => {
  const city = reached(42).events.find((e) => e.id === 'city');
  assert.equal(city.name, '城市');
  assert.equal(reached(105).events.find((e) => e.id === 'metropolis').name, '大都會');
  assert.ok(unlockedTools(reached(42).state).includes('plaza'));
});
