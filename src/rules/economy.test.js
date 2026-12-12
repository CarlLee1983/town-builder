import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankState, put, near } from './fixtures.js';
import { deriveStats, demandFor, happinessOf } from './economy.js';
import { KIND } from './kinds.js';

const counts = (over = {}) => ({ pop: 0, educatedPop: 0, comJobs: 0, indJobs: 0, offJobs: 0, stations: 0, ...over });

// 設施都放在遠處，不影響分區的地價
const city = () => put(blankState(), [
  [1, 1, KIND.RES, 1], [2, 1, KIND.RES, 2], [3, 1, KIND.RES, 3],
  [1, 3, KIND.COM, 2], [2, 3, KIND.COM, 3],
  [1, 5, KIND.IND, 1], [2, 5, KIND.IND, 3],
  [1, 7, KIND.OFFICE, 1], [2, 7, KIND.OFFICE, 2], [3, 7, KIND.OFFICE, 3],
  ...Array.from({ length: 10 }, (_, i) => [i, 12, KIND.ROAD]),
  [20, 20, KIND.PARK], [21, 20, KIND.PARK], [22, 20, KIND.POWER], [23, 20, KIND.WATER],
  [24, 20, KIND.FIRE], [25, 20, KIND.STATION],
]);

test('人口與職缺是各級容量的總和，辦公區也算職缺', () => {
  const s = deriveStats(city());
  assert.equal(s.population, 6 + 12 + 24);
  assert.equal(s.comJobs, 8 + 18);
  assert.equal(s.indJobs, 4 + 22);
  assert.equal(s.offJobs, 4 + 12 + 30);
  assert.equal(s.jobs, 26 + 26 + 46);
  assert.equal(s.buildings, 3 + 2 + 2 + 3);
  assert.equal(s.stations, 1);
});

test('educatedPop 只算學校或圖書館涵蓋內的住宅建築人口，兩者都涵蓋也只算一次', () => {
  const s = put(blankState(), [
    [10, 20, KIND.SCHOOL], [30, 5, KIND.LIBRARY],
    [10, 14, KIND.RES, 2], // 離學校 6 格：涵蓋
    [10, 13, KIND.RES, 3], // 7 格：不算
    [30, 10, KIND.RES, 3], // 離圖書館 5 格：涵蓋
    [30, 11, KIND.RES, 3], // 6 格：不算
    [20, 2, KIND.RES, 3], [20, 5, KIND.SCHOOL], [24, 2, KIND.LIBRARY], // 兩者都涵蓋
    [10, 17, KIND.RES, 0], // 涵蓋內的空地沒有人口
  ]);
  const st = deriveStats(s);
  assert.equal(st.population, 12 + 24 + 24 + 24 + 24);
  assert.equal(st.educatedPop, 12 + 24 + 24);
});

test('每日收入 = 人口×0.07 + 商業職缺×0.11 + 工業職缺×0.095 + 辦公職缺×0.16，維護依設施計', () => {
  const s = deriveStats(city());
  near(s.income, 42 * 0.07 + 26 * 0.11 + 26 * 0.095 + 46 * 0.16);
  near(s.upkeep, 10 * 0.05 + 2 * 0.4 + 1 + 0.5 + 8 + 12);
  near(s.net, s.income - s.upkeep);
});

test('有市政廳時總收入 ×1.1，市政廳自己的維護費 24', () => {
  const base = deriveStats(city());
  const withHall = deriveStats(put(city(), [[26, 20, KIND.CITYHALL]]));
  near(withHall.income, base.income * 1.1);
  near(withHall.upkeep, base.upkeep + 24);
});

test('商業需求以人口×0.35 為目標職缺，工業×0.40，辦公以受教育人口×0.30', () => {
  const none = demandFor(counts({ pop: 100, educatedPop: 100 }), 50);
  near(none.C, 1);
  near(none.I, 1);
  near(none.O, 1);
  const some = demandFor(counts({ pop: 100, educatedPop: 50, comJobs: 18, indJobs: 24, offJobs: 5 }), 50);
  near(some.C, (35 - 18) / 35);
  near(some.I, (40 - 24) / 40);
  near(some.O, (15 - 5) / 15);
  near(demandFor(counts({ pop: 100, comJobs: 70 }), 50).C, -1);
  near(demandFor(counts({ pop: 100, educatedPop: 0 }), 50).O, 0);
  near(demandFor(counts({ pop: 100, educatedPop: 10, offJobs: 30 }), 50).O, -1);
});

test('住宅需求隨職缺（含辦公）多於人口與幸福度上升，並夾在 -1 到 1', () => {
  near(demandFor(counts(), 50).R, 0.65);
  near(demandFor(counts({ pop: 40 }), 50).R, 0.25);
  // 人口 30、職缺 40：職缺缺口 10 / 30
  near(demandFor(counts({ pop: 30, comJobs: 20, indJobs: 20 }), 50).R, 0.65 + 0.4 * (10 / 30));
  near(demandFor(counts({ pop: 30, comJobs: 10, indJobs: 10, offJobs: 20 }), 50).R, 0.65 + 0.4 * (10 / 30));
  near(demandFor(counts(), 70).R, 0.85);
  near(demandFor(counts({ pop: 20, comJobs: 20, indJobs: 20 }), 100).R, 1);
  near(demandFor(counts({ pop: 100, comJobs: 35 }), 50).R, 0.65 - 0.4 * 0.65);
});

test('車站讓住宅需求 +0.1，最多算 2 座', () => {
  near(demandFor(counts({ stations: 1 }), 50).R, 0.75);
  near(demandFor(counts({ stations: 2 }), 50).R, 0.85);
  near(demandFor(counts({ stations: 5 }), 50).R, 0.85);
  near(demandFor(counts({ pop: 40, stations: 2 }), 50).R, 0.45);
});

test('幸福度：無災害時由地價與失業率決定，災害影響隨時間消退', () => {
  near(happinessOf(0.4, 0, 100, -1000, 0), 62);
  near(happinessOf(0.4, 1, 100, -1000, 0), 32);
  near(happinessOf(0.4, 0, 100, 100, 0), 37);
  near(happinessOf(0.4, 0, 100, 90, 0), 49.5);
  near(happinessOf(0.4, 0, 100, 80, 0), 62);
  near(happinessOf(1, 0, 100, -1000, 0), 100);
});

test('水電不足時幸福度各扣 15 分（最低 0）', () => {
  near(happinessOf(0.4, 0, 100, -1000, 1), 47);
  near(happinessOf(0.4, 0, 100, -1000, 2), 32);
  near(happinessOf(0, 1, 100, -1000, 2), 0);
});

test('水電統計：電廠供 200、水塔供 150，用量依建築等級', () => {
  const s = deriveStats(put(city(), [[27, 20, KIND.POWER], [28, 20, KIND.WATER], [29, 20, KIND.WATER]]));
  assert.equal(s.powerSupply, 400);
  assert.equal(s.waterSupply, 450);
  // 住宅 1/2/3 級、商業 2/3、工業 1/3、辦公 1/2/3：用電 [0,0,2,5]、用水 [0,0,2,4]，1 級不耗
  assert.equal(s.powerDemand, (0 + 2 + 5) + (2 + 5) + (0 + 5) + (0 + 2 + 5));
  assert.equal(s.waterDemand, (0 + 2 + 4) + (2 + 4) + (0 + 4) + (0 + 2 + 4));
});

test('用量超過供給時，幸福度扣掉對應的分數', () => {
  const homes = [[1, 1, KIND.RES, 2], [1, 3, KIND.IND, 2]]; // 人口 10、職缺 10：失業率 0；2 級才耗水電
  const bare = deriveStats(put(blankState(), homes));
  const supplied = deriveStats(put(blankState(), [...homes, [30, 20, KIND.POWER], [32, 20, KIND.WATER]]));
  assert.equal(bare.powerDemand > bare.powerSupply && bare.waterDemand > bare.waterSupply, true);
  assert.equal(supplied.powerDemand <= supplied.powerSupply && supplied.waterDemand <= supplied.waterSupply, true);
  near(supplied.happiness - bare.happiness, 30);
  const powerOnly = deriveStats(put(blankState(), [...homes, [30, 20, KIND.POWER]]));
  near(powerOnly.happiness - bare.happiness, 15);
});

test('1 級建築不耗水電，沒有電廠水塔也不缺電缺水、不扣幸福度', () => {
  const s = deriveStats(put(blankState(), [[1, 1, KIND.RES, 1], [1, 3, KIND.COM, 1], [1, 5, KIND.IND, 1]]));
  assert.equal(s.powerDemand, 0);
  assert.equal(s.waterDemand, 0);
  assert.equal(s.powerSupply, 0);
  const shortage = deriveStats(put(blankState(), [[1, 1, KIND.RES, 2]]));
  assert.equal(shortage.powerDemand, 2);
  assert.equal(shortage.waterDemand, 2);
  near(s.happiness, 54); // 地價 0.3×0.8 + 就業 0.3，沒有任何扣分
});

test('deriveStats 同一份狀態只算一次', () => {
  const s = city();
  assert.equal(deriveStats(s), deriveStats(s));
});
