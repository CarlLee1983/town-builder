import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runBot } from './bot.js';
import { pickCenter, roadCells, zoneCells, utilityCell, facilityCell } from './botSites.js';
import { blankState, put } from './fixtures.js';
import { advise } from './advisor.js';
import { deriveStats } from './economy.js';
import { KIND, TERRAIN } from './kinds.js';
import { createState } from './state.js';
import { MAP_W, MAP_H, DAYS_PER_MONTH } from './tuning.js';
import { idx, xyOf } from './grid.js';

const SEEDS = [1, 7, 42];
const DAYS = 1500;
const results = new Map();
// 三個種子各跑一次 1500 天，下面所有平衡檢查共用
const play = (seed) => {
  if (!results.has(seed)) results.set(seed, runBot({ seed, days: DAYS }));
  return results.get(seed);
};

// 里程碑達成日的寬鬆區間：太快就沒有成長感，太慢玩家會膩
const WINDOWS = {
  settlement: [20, 70],
  village: [70, 200],
  town: [180, 450],
  borough: [350, 800],
  city: [600, 1300],
};

test('bot：同一個種子跑兩次，結果完全相同', () => {
  const a = runBot({ seed: 3, days: 80 });
  const b = runBot({ seed: 3, days: 80 });
  assert.deepEqual(a.samples, b.samples);
  assert.equal(JSON.stringify(a.state), JSON.stringify(b.state));
  assert.equal(a.samples.length, 1);
  assert.equal(runBot({ seed: 3, days: 80, sampleEvery: 20 }).samples.length, 4);
});

test('平衡：跟著顧問蓋，聚落、村莊、市鎮和城市依期達成（3 個種子）', () => {
  for (const seed of SEEDS) {
    const { reached } = play(seed);
    for (const [id, [lo, hi]] of Object.entries(WINDOWS)) {
      if (id === 'town') continue;
      const day = reached[id]?.day;
      assert.ok(day >= lo && day <= hi, `種子 ${seed} 的 ${id} 在第 ${day} 天，應在 ${lo}–${hi}`);
    }
  }
});

test('平衡：至少兩個種子在 180–450 天達到小鎮，最多延後一個月', () => {
  const [lo, hi] = WINDOWS.town;
  const deadline = hi + DAYS_PER_MONTH;
  const days = SEEDS.map((seed) => play(seed).reached.town?.day);
  const withinWindow = days.filter((day) => day >= lo && day <= hi);
  assert.ok(withinWindow.length >= 2, `三個種子達到小鎮的日期：${days.join('、')}`);
  for (const [index, day] of days.entries()) {
    assert.ok(day >= lo && day <= deadline, `種子 ${SEEDS[index]} 在第 ${day} 天達到小鎮，應在 ${lo}–${deadline} 天內`);
  }
});

test('平衡：不會卡死——資金低於 0 的連續天數不超過 20', () => {
  for (const seed of SEEDS) {
    const { longestBroke } = play(seed);
    assert.ok(longestBroke <= 20, `種子 ${seed} 連續 ${longestBroke} 天資金為負`);
  }
});

test('平衡：錢是限制——資金從不超過已解鎖最貴設施建造費的 8 倍', () => {
  for (const seed of SEEDS) {
    const { maxMoneyRatio } = play(seed);
    assert.ok(maxMoneyRatio <= 8, `種子 ${seed} 最高 ${maxMoneyRatio.toFixed(2)} 倍`);
  }
});

test('平衡：人口達到 1000 的當天，每日淨收入在 +15 到 +80 之間', () => {
  for (const seed of SEEDS) {
    const { net } = play(seed).reached.city;
    assert.ok(net >= 15 && net <= 80, `種子 ${seed} 的淨收入 ${net}`);
  }
});

test('平衡：人口 100 之後幸福度不低於 45', () => {
  for (const seed of SEEDS) {
    const { minHappinessAfter100 } = play(seed);
    assert.ok(minHappinessAfter100 >= 45, `種子 ${seed} 最低幸福度 ${minHappinessAfter100.toFixed(1)}`);
  }
});

test('bot 跑完 1500 天，顧問仍會提供建議，有市政廳的城市不會再收到同一設施的建議', () => {
  let advisedCities = 0;
  for (const seed of SEEDS) {
    const { state } = play(seed);
    const hasHall = state.kind.includes(KIND.CITYHALL);
    assert.ok(deriveStats(state).population > 1000);
    const advice = advise(state);
    if (advice.length > 0) advisedCities++;
    assert.equal(advice.some((a) => a.tool === 'cityhall' && hasHall), false, `種子 ${seed}`);
  }
  assert.ok(advisedCities > 0, '三個城市都沒有任何建議');
});

// 以下是選址：位置要合理，不是隨便挑一格
test('選址：起點是一條 8 格的橫路，全是空地、不碰河', () => {
  for (const seed of SEEDS) {
    const s = createState({ seed });
    const center = pickCenter(s);
    const cells = roadCells(s, center, 6);
    const [cx, cy] = xyOf(center);
    assert.deepEqual(cells, Array.from({ length: 8 }, (_, k) => [cx - 3 + k, cy]));
    assert.ok(cells.every(([x, y]) => x >= 0 && x < MAP_W && y >= 0 && y < MAP_H && s.terrain[idx(x, y)] !== TERRAIN.WATER), `種子 ${seed}`);
  }
});

test('選址：道路沿既有道路、街格間距 5 往外延伸，先補離中心近的', () => {
  const s = blankState();
  const center = pickCenter(s);
  const [cx, cy] = xyOf(center);
  const road = Array.from({ length: 8 }, (_, k) => [cx - 3 + k, cy, KIND.ROAD]);
  const next = roadCells(put(s, road), center, 6);
  assert.equal(next.length, 6);
  assert.ok(next.every(([x, y]) => (x - cx) % 5 === 0 || (y - cy) % 5 === 0));
  // 離中心最近的是起點正上、正下方，兩格並列
  assert.deepEqual(next.slice(0, 2).sort((a, b) => a[1] - b[1]), [[cx, cy - 1], [cx, cy + 1]]);
});

test('選址：分區蓋在道路服務範圍（2 格）內的空地，不佔街格；住宅離工業與電廠遠', () => {
  const s = blankState();
  const center = pickCenter(s);
  const [cx, cy] = xyOf(center);
  const road = Array.from({ length: 8 }, (_, k) => [cx - 3 + k, cy, KIND.ROAD]);
  const withRoad = put(s, road);
  const cells = zoneCells(withRoad, center, KIND.RES, 4);
  assert.equal(cells.length, 4);
  for (const [x, y] of cells) {
    assert.ok(Math.abs(y - cy) <= 2 && x >= cx - 5 && x <= cx + 6, `(${x}, ${y}) 不在服務範圍`);
    assert.notEqual(y, cy);
  }
  // 工業區已經貼著最近的位置：新住宅避開它半徑 3 以內
  const near = put(withRoad, [[cx, cy - 1, KIND.IND, 1]]);
  for (const [x, y] of zoneCells(near, center, KIND.RES, 4)) {
    assert.ok(Math.abs(x - cx) + Math.abs(y - (cy - 1)) > 3, `(${x}, ${y}) 太靠近工業區`);
  }
});

test('選址：設施蓋在涵蓋範圍內「還沒被同種設施涵蓋的目標」最多的空地', () => {
  const s = blankState();
  const center = pickCenter(s);
  // 兩群住宅相隔很遠，左邊 3 棟、右邊 1 棟；已有診所涵蓋左邊，所以新診所要去右邊
  const homes = [[2, 2, KIND.RES, 2], [3, 2, KIND.RES, 2], [4, 2, KIND.RES, 2], [30, 20, KIND.RES, 2]];
  const state = put(s, [...homes, [3, 4, KIND.CLINIC]]);
  const [x, y] = facilityCell(state, center, { code: 'need_clinic', tool: 'clinic' }, KIND.CLINIC);
  assert.ok(Math.abs(x - 30) + Math.abs(y - 20) <= 5, `診所蓋在 (${x}, ${y})`);
  assert.equal(state.kind[idx(x, y)], KIND.NONE);
});

test('選址：電廠遠離住宅與道路服務範圍', () => {
  const s = blankState();
  const center = pickCenter(s);
  const [cx, cy] = xyOf(center);
  const state = put(s, [...Array.from({ length: 8 }, (_, k) => [cx - 3 + k, cy, KIND.ROAD]), [cx, cy - 1, KIND.RES, 1]]);
  const [x, y] = utilityCell(state, center, 'power');
  assert.ok(Math.abs(y - cy) > 2, `電廠在 (${x}, ${y})，在道路服務範圍內`);
  assert.ok(Math.abs(x - cx) + Math.abs(y - (cy - 1)) > 4);
});
