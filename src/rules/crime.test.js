import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankState, put, homes, rolls } from './fixtures.js';
import { stepCrime } from './crime.js';
import { KIND } from './kinds.js';
import { CRIME } from './tuning.js';

const always = () => 0;
const never = () => 0.99;

// 7 棟 3 級住宅 = 168 人，過了治安門檻 150；商業區放在遠處，離警察局與住宅都遠
const town = (extra = []) => put(blankState(), [...homes(7), ...extra]);

test('治安數值：人口 150 起、每個目標每天 0.06%、每級損失 20', () => {
  assert.deepEqual(CRIME, { minPop: 150, chancePerTarget: 0.0006, lossPerLevel: 20 });
});

test('命中時扣資金 20 × 等級、記錄災害日，事件帶座標與損失；不留逐格狀態', () => {
  const s = { ...town([[20, 20, KIND.COM, 2]]), day: 40 };
  const r = stepCrime(s, always);
  assert.equal(r.state.money, 2000 - 40);
  assert.equal(r.state.lastDisasterDay, 40);
  assert.deepEqual(r.events, [{ type: 'crime', x: 20, y: 20, loss: 40 }]);
  assert.deepEqual(r.state.kind, s.kind);
  assert.deepEqual(r.state.level, s.level);
});

test('辦公區 3 級損失 60；0 級的商業區與住宅都不是目標', () => {
  const office = stepCrime(town([[20, 20, KIND.OFFICE, 3]]), always);
  assert.deepEqual(office.events, [{ type: 'crime', x: 20, y: 20, loss: 60 }]);
  assert.deepEqual(stepCrime(town([[20, 20, KIND.COM, 0]]), always).events, []);
  assert.deepEqual(stepCrime(town(), always).events, []);
});

test('機率 = 0.0006 × 目標數：2 個目標時門檻約 0.0012', () => {
  const s = town([[20, 20, KIND.COM, 1], [21, 20, KIND.COM, 3]]);
  const hit = stepCrime(s, rolls(0.0011, 0.5));
  assert.deepEqual(hit.events, [{ type: 'crime', x: 21, y: 20, loss: 60 }]);
  assert.deepEqual(stepCrime(s, rolls(0.0013, 0.5)).events, []);
  assert.equal(stepCrime(s, never).state.money, 2000);
});

test('警察局半徑 8 內不會被偷，9 格外會', () => {
  const covered = stepCrime(town([[20, 20, KIND.COM, 1], [20, 12, KIND.POLICE]]), always);
  assert.deepEqual(covered.events, []);
  assert.equal(covered.state.money, 2000);
  const open = stepCrime(town([[20, 20, KIND.COM, 1], [20, 11, KIND.POLICE]]), always);
  assert.deepEqual(open.events, [{ type: 'crime', x: 20, y: 20, loss: 20 }]);
});

test('人口 150 以下與悠閒模式都不會發生', () => {
  const small = put(blankState(), [...homes(6), [20, 20, KIND.COM, 1]]);
  assert.deepEqual(stepCrime(small, always).events, []);
  const relaxed = put(blankState({ relaxed: true }), [...homes(7), [20, 20, KIND.COM, 1]]);
  assert.deepEqual(stepCrime(relaxed, always).events, []);
});

test('不改動傳入的狀態', () => {
  const s = town([[20, 20, KIND.COM, 2]]);
  const before = JSON.stringify(s);
  stepCrime(s, always);
  assert.equal(JSON.stringify(s), before);
});
