import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankState, put, near } from './fixtures.js';
import { tick } from './sim.js';
import { applyTool, applyToolPath } from './build.js';
import { deriveStats } from './economy.js';
import { createState, cloneState } from './state.js';
import { KIND } from './kinds.js';
import { MAP_W, MAP_H } from './tuning.js';
import { idx } from './grid.js';

const row = (x0, x1, y) => Array.from({ length: x1 - x0 + 1 }, (_, i) => [x0 + i, y]);
const PARKS = [[6, 13], [9, 13], [12, 13], [6, 7], [9, 7], [12, 7], [17, 13], [22, 13], [17, 7], [22, 7]];

// 道路、住宅、商業、公園，再加上發電廠與水塔：沒有水電時連 1 級建築都算缺電缺水，幸福度會被壓低
function townPlan() {
  let s = blankState();
  s = applyToolPath(s, 'road', row(5, 24, 10)).state;
  s = applyToolPath(s, 'res', [...row(5, 14, 9), ...row(5, 14, 11)]).state;
  s = applyToolPath(s, 'com', [...row(15, 24, 9), ...row(15, 24, 11)]).state;
  for (const [x, y] of PARKS) s = applyTool(s, 'park', x, y).state;
  s = applyTool(s, 'power', 30, 20).state;
  s = applyTool(s, 'water', 31, 20).state;
  return s;
}

// 沒有電廠水塔：1 級建築不耗水電，所以開局不會缺電缺水。
// 版面小而緊湊，兩座公園各涵蓋六成以上的建築；40 格的長街版面失業率約 65%，幸福度只有 37–40。
function noUtilityPlan() {
  let s = blankState();
  s = applyToolPath(s, 'road', row(5, 14, 10)).state;
  s = applyToolPath(s, 'res', [...row(5, 9, 9), ...row(5, 9, 11)]).state;
  s = applyToolPath(s, 'com', [...row(10, 14, 9), ...row(10, 14, 11)]).state;
  s = applyTool(s, 'park', 7, 8).state;
  s = applyTool(s, 'park', 10, 12).state;
  return s;
}

function run(s, days) {
  for (let i = 0; i < days; i++) s = tick(s).state;
  return s;
}

test('一個 tick 是一天：日期加一、錢加上當日淨收入', () => {
  const s = put(blankState(), [[1, 1, KIND.RES, 2], [1, 3, KIND.COM, 2]]);
  const r = tick(s);
  assert.equal(r.state.day, 1);
  near(r.state.money, 2000 + deriveStats(r.state).net);
});

test('不改動傳入的狀態', () => {
  const s = townPlan();
  const before = JSON.stringify(s);
  tick(s);
  assert.equal(JSON.stringify(s), before);
});

test('同樣的種子與操作得到同樣的結果', () => {
  assert.equal(JSON.stringify(run(townPlan(), 120)), JSON.stringify(run(townPlan(), 120)));
});

test('鋪路劃區後跑 300 天：人口成長、錢是有限數字、陣列長度不變', () => {
  const end = run(townPlan(), 300);
  const stats = deriveStats(end);
  assert.ok(stats.population >= 100, `人口 ${stats.population}`);
  assert.ok(Number.isFinite(end.money));
  assert.equal(end.level.length, MAP_W * MAP_H);
});

test('沒有水電也能起步：道路、住宅、商業、2 座公園跑 150 天，人口 ≥ 30、幸福度 ≥ 40、沒有缺電缺水', () => {
  const end = run(noUtilityPlan(), 150);
  const stats = deriveStats(end);
  assert.ok(stats.population >= 30, `人口 ${stats.population}`);
  assert.ok(stats.happiness >= 40, `幸福度 ${stats.happiness.toFixed(1)}`);
  assert.equal(stats.powerDemand, 0);
  assert.equal(stats.waterDemand, 0);
});

test('tick 結算疫病：涵蓋外的病人倒數、涵蓋內的痊癒，各發對應事件', () => {
  const s = cloneState(put(blankState(), [[5, 5, KIND.RES, 2], [20, 20, KIND.RES, 2], [23, 20, KIND.CLINIC]]));
  s.sick[idx(5, 5)] = 3;
  s.sick[idx(20, 20)] = 3;
  const r = tick(s);
  assert.equal(r.state.sick[idx(5, 5)], 2);
  assert.equal(r.state.sick[idx(20, 20)], 0);
  assert.deepEqual(r.events.filter((e) => e.type === 'illness_cured'), [{ type: 'illness_cured', x: 20, y: 20 }]);
});

test('錢為負時不會 game over，只是不能蓋', () => {
  const broke = { ...createState({ seed: 3 }), money: -50 };
  const r = tick(broke);
  assert.equal(r.state.day, 1);
  assert.equal(applyTool(r.state, 'road', 2, 2).ok, false);
});

test('里程碑事件在 tick 內產生並發獎金', () => {
  const s = put(blankState(), Array.from({ length: 2 }, (_, i) => [i, 1, KIND.RES, 3]));
  const r = tick(s);
  assert.ok(r.events.some((e) => e.type === 'milestone' && e.id === 'settlement'));
  assert.ok(r.state.money > 2400);
});

test('一個 tick 的事件只有災害與里程碑，狀態欄位不增加', () => {
  const end = run(townPlan(), 60);
  assert.deepEqual(Object.keys(end).sort(), Object.keys(createState({ seed: 1 })).sort());
  const seen = new Set();
  for (let d = 0, s = townPlan(); d < 120; d++) {
    const r = tick(s);
    assert.ok(r.events.every((e) => ['milestone', 'fire_start', 'fire_out', 'fire_destroyed', 'crime', 'illness_start', 'illness_cured', 'illness_end'].includes(e.type)));
    for (const e of r.events) seen.add(e.type);
    s = r.state;
  }
  // 固定佈局 120 天內人口破 30 與 100，必有里程碑；沒有事件的話上面的 every 什麼也沒驗
  assert.ok(seen.has('milestone'));
});

// 經濟平衡：水電與公園的維護費很重，初期入不敷出，錢是主要限制。固定佈局，之後不再花錢。
test('平衡：固定佈局開局只剩 $250，首月平均每日淨收入低於 −2，第 100 天已轉正', () => {
  const start = townPlan();
  assert.equal(start.money, 250);
  let early = start;
  let firstMonthNet = 0;
  for (let day = 0; day < 30; day++) {
    early = tick(early).state;
    firstMonthNet += deriveStats(early).net;
  }
  const dailyAverage = firstMonthNet / 30;
  assert.ok(dailyAverage < -2, `首月平均每日淨收入 ${dailyAverage.toFixed(2)}`);
  const late = run(early, 70);
  const stats = deriveStats(late);
  assert.ok(stats.population >= 100, `人口 ${stats.population}`);
  assert.ok(stats.net > 0, `第 100 天淨收入 ${stats.net}`);
});

test('平衡：人口約 160 時，擴建 10 格住宅（$150）要等 10–40 天的淨收入', () => {
  const s = run(townPlan(), 150);
  const stats = deriveStats(s);
  assert.ok(stats.population >= 140 && stats.population <= 200, `人口 ${stats.population}`);
  const days = 150 / stats.net;
  assert.ok(days >= 10 && days <= 40, `要等 ${days.toFixed(1)} 天`);
});

test('平衡：把錢花光後，30 天內只賺回一百多，不會回到數千', () => {
  const broke = { ...run(townPlan(), 100), money: 0 };
  const after = run(broke, 30);
  assert.ok(after.money > 50 && after.money < 500, `30 天後資金 ${Math.round(after.money)}`);
});
