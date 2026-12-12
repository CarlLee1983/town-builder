import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankState, put, setTerrain } from './fixtures.js';
import { growZones } from './growth.js';
import { createRng } from './random.js';
import { KIND, TERRAIN } from './kinds.js';
import { idx } from './grid.js';
import { cloneState } from './state.js';
import { deriveStats } from './economy.js';

const always = () => 0;
const road = (x0, x1, y) => Array.from({ length: x1 - x0 + 1 }, (_, i) => [x0 + i, y, KIND.ROAD]);
const lvl = (s, x, y) => s.level[idx(x, y)];
// 遠處的職缺讓住宅需求維持為正，才測得到地價門檻
const jobs = [30, 10, KIND.IND, 3];
// 水電放在遠處：發電廠的地價扣分只在 4 格內
const utilities = [[35, 20, KIND.POWER], [36, 20, KIND.WATER]];

test('道路 2 格內的住宅區會發展，3 格外永遠不會', () => {
  let s = put(blankState(), [...road(10, 14, 10), [12, 12, KIND.RES], [12, 13, KIND.RES]]);
  assert.equal(lvl(growZones(s, always), 12, 12), 1);
  assert.equal(lvl(growZones(s, always), 12, 13), 0);
  const rng = createRng(1);
  for (let i = 0; i < 200; i++) s = growZones(s, rng);
  assert.ok(lvl(s, 12, 12) >= 1);
  assert.equal(lvl(s, 12, 13), 0);
});

test('升 2 級需地價 ≥0.45、升 3 級需地價 ≥0.7', () => {
  const base = [...road(10, 14, 10), [12, 12, KIND.RES, 1], jobs, ...utilities];
  // 基礎地價 0.3 不夠升 2 級
  assert.equal(lvl(growZones(put(blankState(), base), always), 12, 12), 1);
  // 公園 +0.15、市場 +0.10 → 0.55
  const mid = put(blankState(), [...base, [15, 12, KIND.PARK], [12, 17, KIND.MARKET]]);
  assert.equal(lvl(growZones(mid, always), 12, 12), 2);
  const l2 = [...road(10, 14, 10), [12, 12, KIND.RES, 2], jobs, ...utilities];
  assert.equal(lvl(growZones(put(blankState(), [...l2, [15, 12, KIND.PARK], [12, 17, KIND.MARKET]]), always), 12, 12), 2);
  // 公園 .15 + 市場 .10 + 學校 .12 + 圖書館 .08 + 水 .1 = 0.85
  const rich = setTerrain(
    put(blankState(), [...l2, [15, 12, KIND.PARK], [12, 17, KIND.MARKET], [12, 6, KIND.SCHOOL], [12, 16, KIND.LIBRARY]]),
    [[12, 14, TERRAIN.WATER]],
  );
  assert.equal(lvl(growZones(rich, always), 12, 12), 3);
});

test('只有一座公園（地價剛好 0.45）就能升到 2 級', () => {
  const s = put(blankState(), [...road(10, 14, 10), [12, 12, KIND.RES, 1], jobs, ...utilities, [15, 12, KIND.PARK]]);
  assert.equal(lvl(growZones(s, always), 12, 12), 2);
});

test('湖岸住宅靠 0.45 地價升到 2 級，隔一格或缺水電仍無法升級', () => {
  const lake = blankState();
  for (let y = 8; y < 34; y++) {
    for (let x = 10; x < 24; x++) lake.terrain[idx(x, y)] = TERRAIN.WATER;
  }
  const cells = [[15, 6, KIND.ROAD], [16, 7, KIND.RES, 1], [16, 6, KIND.RES, 1], jobs];
  for (const supplies of [[], [utilities[0]], [utilities[1]]]) {
    const grown = growZones(put(lake, [...cells, ...supplies]), always);
    assert.equal(lvl(grown, 16, 7), 1);
  }
  const grown = growZones(put(lake, [...cells, ...utilities]), always);
  assert.equal(lvl(grown, 16, 7), 2);
  assert.equal(lvl(grown, 16, 6), 1);
});

test('工業區不受地價門檻限制：地價 0.3 也能升到 2 級', () => {
  const s = put(blankState(), [...road(10, 14, 10), [12, 12, KIND.IND, 1], [20, 20, KIND.RES, 3], ...utilities]);
  assert.equal(deriveStats(s).landValue[idx(12, 12)] < 0.45, true);
  assert.equal(lvl(growZones(s, always), 12, 12), 2);
});

test('升到 2 級以上需要電與水；升到 1 級不需要', () => {
  const cells = [...road(10, 14, 10), [12, 12, KIND.RES, 1], [12, 8, KIND.RES, 0], jobs, [15, 12, KIND.PARK], [12, 17, KIND.MARKET]];
  const dark = growZones(put(blankState(), cells), always);
  assert.equal(lvl(dark, 12, 12), 1);
  assert.equal(lvl(dark, 12, 8), 1);
  const noWater = growZones(put(blankState(), [...cells, utilities[0]]), always);
  assert.equal(lvl(noWater, 12, 12), 1);
  const noPower = growZones(put(blankState(), [...cells, utilities[1]]), always);
  assert.equal(lvl(noPower, 12, 12), 1);
  assert.equal(lvl(growZones(put(blankState(), [...cells, ...utilities]), always), 12, 12), 2);
});

test('電量逐格累計，同一天不能超賣：只剩 3 度電時，兩個各要 2 度的升級只成功一個', () => {
  // 用電：39 棟 3 級住宅 195 + 1 棟 2 級住宅 2 + 兩個 1 級工業 0 = 197，供給 200；每個 1→2 升級要 2 度
  const homes = Array.from({ length: 39 }, (_, i) => [i, 25, KIND.RES, 3]);
  const s = put(blankState(), [
    ...homes, [0, 26, KIND.RES, 2], ...road(10, 14, 10), [11, 12, KIND.IND, 1], [13, 12, KIND.IND, 1],
    [35, 20, KIND.POWER], [36, 20, KIND.WATER], [37, 20, KIND.WATER], [0, 20, KIND.STATION], [1, 20, KIND.STATION],
  ]);
  const before = deriveStats(s);
  assert.equal(before.powerDemand, 197);
  assert.equal(before.demand.R > 0, true);
  const g = growZones(s, always);
  assert.equal([lvl(g, 11, 12), lvl(g, 13, 12)].filter((l) => l === 2).length, 1);
  assert.equal(deriveStats(g).powerDemand, 199);
});

test('火災期間不成長', () => {
  const s = cloneState(put(blankState(), [...road(10, 14, 10), [12, 12, KIND.RES], [11, 12, KIND.RES]]));
  s.burn[idx(11, 12)] = 2;
  const g = growZones(s, always);
  assert.equal(lvl(g, 12, 12), 1);
  assert.equal(lvl(g, 11, 12), 0);
});

test('生病期間不成長：疫病與火災一樣擋住升級', () => {
  const s = cloneState(put(blankState(), [...road(10, 14, 10), [12, 12, KIND.RES], [11, 12, KIND.RES]]));
  s.sick[idx(11, 12)] = 2;
  const g = growZones(s, always);
  assert.equal(lvl(g, 12, 12), 1);
  assert.equal(lvl(g, 11, 12), 0);
});

test('辦公區要有受教育的人口才有需求：學校涵蓋的住宅人口帶動辦公區發展', () => {
  const office = [[10, 12, KIND.OFFICE]];
  const homes = [[10, 8, KIND.RES, 3]];
  const noSchool = put(blankState(), [...road(8, 14, 10), ...office, ...homes]);
  assert.equal(lvl(growZones(noSchool, always), 10, 12), 0);
  const withSchool = put(blankState(), [...road(8, 14, 10), ...office, ...homes, [10, 5, KIND.SCHOOL]]);
  assert.equal(lvl(growZones(withSchool, always), 10, 12), 1);
  const withLibrary = put(blankState(), [...road(8, 14, 10), ...office, ...homes, [10, 5, KIND.LIBRARY]]);
  assert.equal(lvl(growZones(withLibrary, always), 10, 12), 1);
});

test('需求為負時建築會降級，直到需求回到 0；最低級會變回空地', () => {
  const homes = (level, n) => Array.from({ length: n }, (_, i) => [10 + i, 12, KIND.RES, level]);
  const three = growZones(put(blankState(), [...road(10, 14, 10), ...homes(3, 3)]), always);
  assert.deepEqual([10, 11, 12].map((x) => lvl(three, x, 12)), [2, 2, 2]);
  const many = growZones(put(blankState(), [...road(8, 20, 10), ...homes(1, 10)]), always);
  const empties = Array.from({ length: 10 }, (_, i) => lvl(many, 10 + i, 12)).filter((l) => l === 0).length;
  // 需求降到 0 附近後，剩下的格子可能又被升級，所以只斷言「確實有一批被拆空」
  assert.ok(empties >= 5, `空地 ${empties} 格`);
});

test('每天的升級量受需求限制：只有一個職缺缺口時不會一次蓋滿商業區', () => {
  const cells = Array.from({ length: 12 }, (_, i) => [10 + i, 11, KIND.COM]);
  const s = put(blankState(), [...road(8, 24, 10), ...cells, [10, 9, KIND.RES, 2]]);
  const g = growZones(s, always);
  const built = cells.filter(([x, y]) => lvl(g, x, y) > 0).length;
  assert.ok(built >= 1 && built < 12, `一天蓋了 ${built} 格`);
});

test('不改動傳入的狀態', () => {
  const s = put(blankState(), [...road(10, 14, 10), [12, 12, KIND.RES]]);
  const before = JSON.stringify(s);
  growZones(s, always);
  assert.equal(JSON.stringify(s), before);
});
