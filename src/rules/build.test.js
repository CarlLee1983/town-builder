import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankState, put, setTerrain } from './fixtures.js';
import { applyTool, applyToolPath, canBuild } from './build.js';
import { cloneState } from './state.js';
import { KIND, TERRAIN } from './kinds.js';
import { idx } from './grid.js';
import { MILESTONES } from './tuning.js';

const snap = (s) => JSON.stringify(s);

test('道路 10 元，鋪在水上是橋 40 元', () => {
  const s = setTerrain(blankState(), [[4, 4, TERRAIN.WATER]]);
  const a = applyTool(s, 'road', 3, 4);
  assert.equal(a.ok, true);
  assert.equal(a.state.money, 1990);
  assert.equal(a.state.kind[idx(3, 4)], KIND.ROAD);
  const b = applyTool(a.state, 'road', 4, 4);
  assert.equal(b.state.money, 1950);
});

const unlockedAll = () => ({ ...blankState(), money: 100000, milestones: MILESTONES.map((m) => m.id) });

test('分區與設施的費用', () => {
  let s = unlockedAll();
  const cost = {
    res: 15, com: 20, office: 30, ind: 20, park: 40, market: 120, school: 200, library: 220, clinic: 150,
    hospital: 700, fire: 300, police: 220, power: 300, water: 150, station: 600, cityhall: 1500, plaza: 500,
  };
  Object.entries(cost).forEach(([tool, c], n) => {
    const before = s.money;
    const r = applyTool(s, tool, 5 + n, 5);
    assert.equal(r.ok, true, tool);
    s = r.state;
    assert.equal(before - s.money, c, tool);
  });
});

test('市政廳全圖只能一座，拆掉後可以重蓋', () => {
  assert.equal(applyTool(blankState(), 'cityhall', 5, 5).reason, 'locked');
  const a = applyTool(unlockedAll(), 'cityhall', 5, 5);
  assert.equal(a.ok, true);
  assert.deepEqual(canBuild(a.state, 'cityhall', 9, 9), { ok: false, reason: 'unique' });
  const again = applyTool(a.state, 'cityhall', 9, 9);
  assert.equal(again.ok, false);
  assert.equal(again.state, a.state);
  const razed = applyTool(a.state, 'bulldoze', 5, 5).state;
  assert.equal(applyTool(razed, 'cityhall', 9, 9).ok, true);
});

test('不改動傳入的狀態', () => {
  const s = blankState();
  const before = snap(s);
  applyTool(s, 'road', 3, 3);
  applyToolPath(s, 'road', [[1, 1], [2, 1]]);
  assert.equal(snap(s), before);
});

test('錢不夠或為負不能蓋，狀態不變', () => {
  const poor = { ...blankState(), money: 5 };
  const r = applyTool(poor, 'road', 3, 3);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'broke');
  assert.equal(r.state.kind[idx(3, 3)], KIND.NONE);
  assert.equal(r.state.money, 5);
  const owed = { ...blankState(), money: -1 };
  assert.equal(applyTool(owed, 'road', 3, 3).reason, 'broke');
});

test('未解鎖的工具不能用，解鎖後可以', () => {
  assert.equal(applyTool(blankState(), 'market', 3, 3).reason, 'locked');
  assert.equal(applyTool(blankState(), 'office', 3, 3).reason, 'locked');
  assert.equal(applyTool({ ...blankState(), milestones: ['town'] }, 'office', 3, 3).ok, true);
  assert.equal(applyTool({ ...blankState(), milestones: ['settlement'] }, 'market', 3, 3).ok, true);
  assert.equal(applyTool(blankState(), 'park', 3, 3).ok, true);
});

test('分區不能蓋在水上、已有東西的格子不能重複蓋', () => {
  const s = setTerrain(blankState(), [[4, 4, TERRAIN.WATER]]);
  assert.equal(applyTool(s, 'res', 4, 4).reason, 'water');
  const built = applyTool(s, 'res', 3, 4).state;
  assert.equal(applyTool(built, 'com', 3, 4).reason, 'occupied');
  assert.equal(applyTool(s, 'road', -1, 0).reason, 'out');
});

test('蓋在樹上會清掉樹', () => {
  const s = setTerrain(blankState(), [[4, 4, TERRAIN.TREE]]);
  assert.equal(applyTool(s, 'res', 4, 4).state.terrain[idx(4, 4)], TERRAIN.GRASS);
});

test('拆除 3 元：拆掉設施；橋拆掉後回到水；樹可砍；空地不能拆', () => {
  let s = setTerrain(blankState(), [[4, 4, TERRAIN.WATER], [6, 6, TERRAIN.TREE]]);
  s = put(s, [[3, 4, KIND.RES, 2], [4, 4, KIND.ROAD]]);
  const a = applyTool(s, 'bulldoze', 3, 4);
  assert.equal(a.state.kind[idx(3, 4)], KIND.NONE);
  assert.equal(a.state.level[idx(3, 4)], 0);
  assert.equal(a.state.money, 1997);
  const b = applyTool(a.state, 'bulldoze', 4, 4);
  assert.equal(b.state.kind[idx(4, 4)], KIND.NONE);
  assert.equal(b.state.terrain[idx(4, 4)], TERRAIN.WATER);
  assert.equal(applyTool(b.state, 'bulldoze', 6, 6).state.terrain[idx(6, 6)], TERRAIN.GRASS);
  assert.equal(applyTool(b.state, 'bulldoze', 10, 10).reason, 'nothing');
});

test('拖曳鋪設：略過已有的格子、錢不夠就在那裡停下', () => {
  let s = { ...blankState(), money: 35 };
  s = put(s, [[2, 1, KIND.ROAD]]);
  const r = applyToolPath(s, 'road', [[1, 1], [2, 1], [3, 1], [4, 1], [5, 1]]);
  assert.equal(r.built, 3);
  assert.equal(r.state.money, 5);
  assert.equal(r.reason, 'broke');
  assert.deepEqual([1, 2, 3, 4, 5].map((x) => r.state.kind[idx(x, 1)]), [1, 1, 1, 1, 0]);
});

test('canBuild 回報費用與原因', () => {
  assert.deepEqual(canBuild(blankState(), 'com', 3, 3), { ok: true, cost: 20 });
  assert.equal(canBuild(cloneState(blankState()), 'fire', 3, 3).reason, 'locked');
});

test('拆除會一併清掉火與疫病的倒數', () => {
  const s = cloneState(put(blankState(), [[3, 3, KIND.RES, 2]]));
  s.burn[idx(3, 3)] = 2;
  s.sick[idx(3, 3)] = 4;
  const r = applyTool(s, 'bulldoze', 3, 3).state;
  assert.equal(r.kind[idx(3, 3)], KIND.NONE);
  assert.equal(r.burn[idx(3, 3)], 0);
  assert.equal(r.sick[idx(3, 3)], 0);
});

test('資金為負時仍能拆除：拆掉付不起維護費的設施是唯一的脫困辦法', () => {
  const s = { ...put(blankState(), [[3, 3, KIND.PARK]]), money: -50 };
  const r = applyTool(s, 'bulldoze', 3, 3);
  assert.equal(r.ok, true);
  assert.equal(r.state.kind[idx(3, 3)], KIND.NONE);
  assert.equal(r.state.money, -53);
  assert.equal(canBuild(s, 'road', 4, 4).reason, 'broke');
});
