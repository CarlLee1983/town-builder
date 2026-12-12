import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankState, put, setTerrain, near } from './fixtures.js';
import { computeLandValue, serviceMask, stationMask } from './landvalue.js';
import { KIND, TERRAIN } from './kinds.js';
import { idx } from './grid.js';
import { LEVEL_MIN_LAND_VALUE, MAP_W } from './tuning.js';
import { applyTool } from './build.js';

const at = (s, x, y) => computeLandValue(s)[idx(x, y)];

test('空地基礎地價 0.3', () => {
  near(at(blankState(), 10, 10), 0.3);
});

// [種類, 涵蓋半徑, 地價加成]
const SERVICES = [
  [KIND.PARK, 3, 0.15], [KIND.MARKET, 5, 0.10], [KIND.SCHOOL, 6, 0.12], [KIND.LIBRARY, 5, 0.08],
  [KIND.CLINIC, 5, 0.08], [KIND.HOSPITAL, 10, 0.12], [KIND.FIRE, 8, 0.06], [KIND.POLICE, 8, 0.06],
  [KIND.STATION, 7, 0.10], [KIND.CITYHALL, 10, 0.15], [KIND.PLAZA, 5, 0.15],
];

test('每種設施在曼哈頓半徑內加成，半徑外沒有', () => {
  for (const [kind, radius, bonus] of SERVICES) {
    near(at(put(blankState(), [[10 + radius, 10, kind]]), 10, 10), 0.3 + bonus);
    near(at(put(blankState(), [[10 + radius + 1, 10, kind]]), 10, 10), 0.3);
    // 用的是曼哈頓距離：多偏一格就超出半徑
    near(at(put(blankState(), [[10 + radius, 11, kind]]), 10, 10), 0.3);
  }
});

test('公園單獨提供的地價剛好達到升 2 級的門檻 0.45（浮點誤差不能讓它差一點點）', () => {
  assert.equal(at(put(blankState(), [[13, 10, KIND.PARK]]), 10, 10) >= LEVEL_MIN_LAND_VALUE[2], true);
});

test('同種多座不疊加，不同種相加', () => {
  near(at(put(blankState(), [[13, 10, KIND.PARK], [10, 7, KIND.PARK]]), 10, 10), 0.45);
  near(at(put(blankState(), [[13, 10, KIND.PARK], [10, 15, KIND.MARKET]]), 10, 10), 0.55);
});

test('2 格內有水 +0.1，旁邊有樹 +0.05', () => {
  near(at(setTerrain(blankState(), [[12, 10, TERRAIN.WATER]]), 10, 10), 0.4);
  near(at(setTerrain(blankState(), [[13, 10, TERRAIN.WATER]]), 10, 10), 0.3);
  near(at(setTerrain(blankState(), [[11, 10, TERRAIN.TREE]]), 10, 10), 0.35);
  near(at(setTerrain(blankState(), [[12, 10, TERRAIN.TREE]]), 10, 10), 0.3);
});

test('同一段水岸在河畔與湖區的 A–F 地價，架橋或拆橋後都相同', () => {
  const water = [];
  for (let y = 7; y < 35; y++) {
    for (let x = 3; x < 16; x++) water.push([x, y, TERRAIN.WATER]);
  }
  for (const [x, y] of [[16, 9], [17, 9], [18, 9], [18, 10], [16, 11], [17, 11]]) {
    water.push([x, y, TERRAIN.WATER]);
  }
  const river = [...water];
  for (let x = 0; x < MAP_W; x++) river.push([x, 20, TERRAIN.WATER]);
  const cells = [[19, 9], [20, 9], [17, 10], [18, 11], [19, 11], [21, 9]];
  for (const [terrain, prices] of [
    [water, [0.45, 0.4, 0.45, 0.45, 0.4, 0.3]],
    [river, [0.4, 0.4, 0.4, 0.4, 0.4, 0.3]],
  ]) {
    const base = setTerrain(blankState(), terrain);
    const bridge = applyTool(base, 'road', 18, 9);
    assert.equal(bridge.ok, true);
    assert.equal(bridge.cost, 40);
    const removed = applyTool(bridge.state, 'bulldoze', 18, 9);
    assert.equal(removed.ok, true);
    for (const state of [base, bridge.state, removed.state]) {
      const value = computeLandValue(state);
      assert.deepEqual(cells.map(([x, y]) => value[idx(x, y)]), prices);
      assert.equal(value[idx(18, 9)], 0.3);
    }
  }
});

test('住宅 3 格內有已蓋好的工業 −0.25，其他分區不受影響，空的工業區不算', () => {
  const withInd = (kind, level = 1) => put(blankState(), [[10, 10, kind], [13, 10, KIND.IND, level]]);
  near(at(withInd(KIND.RES), 10, 10), 0.05);
  near(at(withInd(KIND.COM), 10, 10), 0.3);
  near(at(withInd(KIND.OFFICE), 10, 10), 0.3);
  near(at(withInd(KIND.RES, 0), 10, 10), 0.3);
  near(at(put(blankState(), [[10, 10, KIND.RES], [14, 10, KIND.IND, 3]]), 10, 10), 0.3);
});

test('住宅 4 格內有發電廠 −0.20，5 格外沒有，商業區不受影響', () => {
  near(at(put(blankState(), [[10, 10, KIND.RES], [14, 10, KIND.POWER]]), 10, 10), 0.1);
  near(at(put(blankState(), [[10, 10, KIND.RES], [15, 10, KIND.POWER]]), 10, 10), 0.3);
  near(at(put(blankState(), [[10, 10, KIND.COM], [14, 10, KIND.POWER]]), 10, 10), 0.3);
});

test('地價夾在 0 到 1 之間', () => {
  const poor = put(blankState(), [[10, 10, KIND.RES], [13, 10, KIND.IND, 1], [10, 13, KIND.POWER]]);
  near(at(poor, 10, 10), 0);
  const rich = put(setTerrain(blankState(), [[12, 10, TERRAIN.WATER], [11, 10, TERRAIN.TREE]]), [
    [13, 10, KIND.PARK], [10, 15, KIND.MARKET], [10, 5, KIND.SCHOOL], [15, 10, KIND.PLAZA], [5, 10, KIND.CITYHALL],
  ]);
  near(at(rich, 10, 10), 1);
});

test('serviceMask：回傳該種設施的涵蓋遮罩；消防局的 stationMask 是同一份', () => {
  const s = put(blankState(), [[10, 10, KIND.SCHOOL], [30, 10, KIND.FIRE]]);
  const school = serviceMask(s, KIND.SCHOOL);
  assert.equal(school[idx(16, 10)], 1);
  assert.equal(school[idx(17, 10)], 0);
  assert.equal(school[idx(30, 10)], 0);
  assert.equal(stationMask(s)[idx(22, 10)], 1);
  assert.equal(stationMask(s)[idx(21, 10)], 0);
  assert.deepEqual(stationMask(s), serviceMask(s, KIND.FIRE));
  assert.throws(() => serviceMask(s, KIND.ROAD), /沒有涵蓋範圍/);
});
