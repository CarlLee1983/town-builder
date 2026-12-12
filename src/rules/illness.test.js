import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankState, put, homes, rolls } from './fixtures.js';
import { stepIllness } from './illness.js';
import { cloneState } from './state.js';
import { KIND } from './kinds.js';
import { idx } from './grid.js';
import { ILLNESS } from './tuning.js';

const always = () => 0;
const never = () => 0.99;
const sickCount = (s) => s.sick.filter((d) => d > 0).length;

// 小人口的場景：低於疫病門檻 200，只測逐格的計時、蔓延與痊癒
const sickAt = (s, cells) => {
  const next = cloneState(s);
  for (const [x, y, days] of cells) next.sick[idx(x, y)] = days;
  return next;
};

test('疫病數值：人口 200 起、每個目標每天 0.03%、病 6 天、蔓延 30%', () => {
  assert.deepEqual(ILLNESS, { minPop: 200, chancePerTarget: 0.0003, sickDays: 6, spreadChance: 0.3 });
});

test('新發：人口 216、9 個目標，命中時挑一棟生病 6 天並記錄災害日', () => {
  const s = { ...put(blankState(), homes(9)), day: 12 };
  const r = stepIllness(s, always);
  assert.equal(r.state.sick[idx(0, 3)], 6);
  assert.equal(sickCount(r.state), 1);
  assert.equal(r.state.lastDisasterDay, 12);
  assert.deepEqual(r.events, [{ type: 'illness_start', x: 0, y: 3 }]);
  const pick = stepIllness(s, rolls(0.0026, 0.5));
  assert.equal(pick.state.sick[idx(4, 3)], 6);
});

test('新發機率 = 0.0003 × 目標數：9 個目標時門檻約 0.0027', () => {
  const s = put(blankState(), homes(9));
  assert.equal(sickCount(stepIllness(s, rolls(0.0026, 0)).state), 1);
  assert.equal(sickCount(stepIllness(s, rolls(0.0028, 0)).state), 0);
  assert.equal(sickCount(stepIllness(s, never).state), 0);
});

test('新病例不會落在今天剛結束或剛被傳染的格子', () => {
  const s = sickAt(put(blankState(), homes(9)), [[0, 3, 1]]);
  const r = stepIllness(s, always);
  assert.equal(r.state.sick[idx(0, 3)], 0);
  assert.equal(r.state.sick[idx(1, 3)], 6); // 被 (0,3) 傳染
  assert.equal(r.state.sick[idx(2, 3)], 6); // 新病例跳過前兩格
  assert.deepEqual(r.events, [{ type: 'illness_end', count: 1 }, { type: 'illness_start', x: 2, y: 3 }]);
});

test('人口 192（< 200）與悠閒模式不會新發', () => {
  assert.equal(sickCount(stepIllness(put(blankState(), homes(8)), always).state), 0);
  assert.equal(sickCount(stepIllness(put(blankState({ relaxed: true }), homes(9)), always).state), 0);
});

test('診所或醫院涵蓋內的住宅不是目標：診所 5 格內、醫院 10 格內', () => {
  // 診所在 (4,8)：只涵蓋 (4,3)（距離 5），第 5 個（索引 4）候選因此是 (5,3)
  const clinic = put(blankState(), [...homes(9), [4, 8, KIND.CLINIC]]);
  assert.deepEqual(stepIllness(clinic, rolls(0.001, 0.5)).events, [{ type: 'illness_start', x: 5, y: 3 }]);
  const hospital = put(blankState(), [...homes(9), [4, 8, KIND.HOSPITAL]]);
  assert.deepEqual(stepIllness(hospital, always).events, []);
});

test('生病中每天 −1，歸 0 時降一級並發 illness_end，種類不變', () => {
  let cur = sickAt(put(blankState(), [[5, 5, KIND.RES, 3]]), [[5, 5, 3]]);
  for (let d = 1; d <= 2; d++) {
    const r = stepIllness(cur, never);
    cur = r.state;
    assert.equal(cur.sick[idx(5, 5)], 3 - d);
    assert.equal(cur.level[idx(5, 5)], 3);
    assert.deepEqual(r.events, []);
  }
  const last = stepIllness(cur, never);
  assert.equal(last.state.sick[idx(5, 5)], 0);
  assert.equal(last.state.level[idx(5, 5)], 2);
  assert.equal(last.state.kind[idx(5, 5)], KIND.RES);
  assert.deepEqual(last.events, [{ type: 'illness_end', count: 1 }]);
});

test('同一天結束的多棟只發一個 illness_end，帶總數', () => {
  const s = sickAt(put(blankState(), [[5, 5, KIND.RES, 1], [15, 5, KIND.RES, 2]]), [[5, 5, 1], [15, 5, 1]]);
  const r = stepIllness(s, never);
  assert.deepEqual(r.events, [{ type: 'illness_end', count: 2 }]);
  assert.equal(r.state.level[idx(5, 5)], 0);
  assert.equal(r.state.level[idx(15, 5)], 1);
});

test('涵蓋內的生病格立即痊癒：不降級、發 illness_cured', () => {
  const s = sickAt(put(blankState(), [[5, 5, KIND.RES, 2], [8, 5, KIND.CLINIC]]), [[5, 5, 4]]);
  const r = stepIllness(s, always);
  assert.equal(r.state.sick[idx(5, 5)], 0);
  assert.equal(r.state.level[idx(5, 5)], 2);
  assert.deepEqual(r.events, [{ type: 'illness_cured', x: 5, y: 5 }]);
});

test('生病時每天 30% 機率傳給四鄰的住宅建築', () => {
  const s = sickAt(put(blankState(), [[5, 5, KIND.RES, 1], [6, 5, KIND.RES, 2]]), [[5, 5, 4]]);
  const spread = stepIllness(s, always).state;
  assert.equal(spread.sick[idx(6, 5)], 6);
  assert.equal(spread.sick[idx(5, 5)], 3);
  const held = stepIllness(s, rolls(0.3)).state;
  assert.equal(held.sick[idx(6, 5)], 0);
});

test('不會傳給非住宅、空地、涵蓋內的鄰居，也不會傳給斜角', () => {
  const s = sickAt(put(blankState(), [
    [5, 5, KIND.RES, 1], [6, 5, KIND.COM, 2], [5, 6, KIND.RES, 0], [4, 5, KIND.RES, 2], [0, 4, KIND.CLINIC], [6, 6, KIND.RES, 2],
  ]), [[5, 5, 4]]);
  const r = stepIllness(s, always).state;
  assert.equal(sickCount(r), 1);
  assert.equal(r.sick[idx(5, 5)], 3);
});

test('同一輪剛痊癒或剛結束的格子，不會被後面的病人再傳染回來', () => {
  const s = sickAt(put(blankState(), [[5, 5, KIND.RES, 2], [6, 5, KIND.RES, 2]]), [[5, 5, 1], [6, 5, 3]]);
  const r = stepIllness(s, always).state;
  assert.equal(r.sick[idx(5, 5)], 0);
  assert.equal(r.level[idx(5, 5)], 1);
  assert.equal(r.sick[idx(6, 5)], 2);
});

test('不改動傳入的狀態', () => {
  const s = sickAt(put(blankState(), [[5, 5, KIND.RES, 2], [6, 5, KIND.RES, 2]]), [[5, 5, 2]]);
  const before = JSON.stringify(s);
  stepIllness(s, always);
  assert.equal(JSON.stringify(s), before);
});
