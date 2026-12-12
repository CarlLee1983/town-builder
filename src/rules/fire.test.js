import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankState, put } from './fixtures.js';
import { startFire, stepFire } from './fire.js';
import { cloneState } from './state.js';
import { KIND } from './kinds.js';
import { idx } from './grid.js';

const never = () => 0.99;
const always = () => 0;

test('8 格內有消防局：1 天撲滅、建築無損', () => {
  const s = put(blankState(), [[5, 5, KIND.RES, 2], [13, 5, KIND.FIRE]]);
  const r = startFire(s, 5, 5);
  assert.equal(r.state.burn[idx(5, 5)], 0);
  assert.equal(r.state.level[idx(5, 5)], 2);
  assert.deepEqual(r.events, [{ type: 'fire_out', x: 5, y: 5 }]);
});

test('9 格外的消防局幫不上忙：燒 4 天後建築全毀', () => {
  let s = put(blankState(), [[5, 5, KIND.RES, 3], [14, 5, KIND.FIRE]]);
  s = { ...cloneState(s), day: 20 };
  const r = startFire(s, 5, 5);
  assert.equal(r.state.burn[idx(5, 5)], 4);
  assert.equal(r.state.lastDisasterDay, 20);
  assert.equal(r.events[0].type, 'fire_start');
  let cur = r.state;
  for (let d = 1; d <= 3; d++) {
    cur = stepFire(cur, never).state;
    assert.equal(cur.burn[idx(5, 5)], 4 - d);
    assert.equal(cur.level[idx(5, 5)], 3);
  }
  const last = stepFire(cur, never);
  assert.equal(last.state.burn[idx(5, 5)], 0);
  assert.equal(last.state.level[idx(5, 5)], 0);
  assert.equal(last.state.kind[idx(5, 5)], KIND.RES);
  assert.deepEqual(last.events, [{ type: 'fire_destroyed', count: 1 }]);
});

test('燃燒期間每天 25% 機率延燒到相鄰建築，沒有消防局涵蓋', () => {
  const s = put(blankState(), [[5, 5, KIND.RES, 1], [6, 5, KIND.COM, 2], [5, 6, KIND.ROAD]]);
  const burning = startFire(s, 5, 5).state;
  const spread = stepFire(burning, always).state;
  assert.equal(spread.burn[idx(6, 5)], 4);
  assert.equal(spread.burn[idx(5, 5)], 3);
  const held = stepFire(burning, () => 0.25).state;
  assert.equal(held.burn[idx(6, 5)], 0);
});

test('消防局涵蓋的相鄰建築不會被延燒', () => {
  const s = put(blankState(), [[5, 5, KIND.RES, 1], [6, 5, KIND.COM, 2], [14, 5, KIND.FIRE]]);
  const burning = cloneState(s);
  burning.burn[idx(5, 5)] = 4;
  const r = stepFire(burning, always).state;
  assert.equal(r.burn[idx(6, 5)], 0);
  assert.equal(r.burn[idx(5, 5)], 3);
});

test('人口達 350 後依建築數量有小機率起火；之前與悠閒模式不會', () => {
  const homes = (n) => Array.from({ length: n }, (_, i) => [i, 3, KIND.RES, 3]);
  const big = put(blankState(), homes(15));
  const r = stepFire(big, always);
  assert.equal(r.state.burn.filter((b) => b > 0).length, 1);
  assert.equal(r.events[0].type, 'fire_start');
  assert.equal(stepFire(big, never).state.burn.filter((b) => b > 0).length, 0);
  assert.equal(stepFire(put(blankState(), homes(14)), always).state.burn.filter((b) => b > 0).length, 0);
  assert.equal(stepFire(put(blankState({ relaxed: true }), homes(15)), always).state.burn.filter((b) => b > 0).length, 0);
});

test('同一輪已燒毀的建築不會被後處理的火延燒回來', () => {
  const s = put(blankState(), [[5, 5, KIND.RES, 2], [6, 5, KIND.RES, 2]]);
  const burning = cloneState(s);
  burning.burn[idx(5, 5)] = 1;
  burning.burn[idx(6, 5)] = 3;
  const rolls = [0, 0];
  const r = stepFire(burning, () => rolls.shift() ?? 0.99).state;
  assert.equal(r.level[idx(5, 5)], 0);
  assert.equal(r.burn[idx(5, 5)], 0);
  assert.equal(r.burn[idx(6, 5)], 2);
});

test('辦公區也是建築：會延燒，燒完 4 天後歸零', () => {
  const s = put(blankState(), [[5, 5, KIND.RES, 1], [6, 5, KIND.OFFICE, 2]]);
  const burning = startFire(s, 5, 5).state;
  const spread = stepFire(burning, always).state;
  assert.equal(spread.burn[idx(6, 5)], 4);
  let cur = spread;
  for (let d = 0; d < 4; d++) cur = stepFire(cur, never).state;
  assert.equal(cur.level[idx(6, 5)], 0);
  assert.equal(cur.kind[idx(6, 5)], KIND.OFFICE);
});

test('隨機起火若在消防局涵蓋內，當天撲滅', () => {
  const s = put(blankState(), [...Array.from({ length: 15 }, (_, i) => [i, 3, KIND.RES, 3]), [5, 5, KIND.FIRE]]);
  const r = stepFire(s, always);
  assert.equal(r.state.burn.filter((b) => b > 0).length, 0);
  assert.equal(r.events[0].type, 'fire_out');
});
