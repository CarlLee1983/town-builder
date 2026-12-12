// 測試專用：全草地、無樹的空白狀態與擺放工具，讓數值斷言不受地形影響。
import assert from 'node:assert/strict';
import { createState, cloneState } from './state.js';
import { KIND, TERRAIN } from './kinds.js';
import { idx } from './grid.js';

export function blankState(opts = {}) {
  const s = createState({ seed: 1, ...opts });
  return { ...s, terrain: s.terrain.map(() => TERRAIN.GRASS) };
}

// cells: [x, y, kind, level?]
export function put(state, cells) {
  const next = cloneState(state);
  for (const [x, y, kind, level = 0] of cells) {
    next.kind[idx(x, y)] = kind;
    next.level[idx(x, y)] = level;
  }
  return next;
}

// cells: [x, y, terrain]
export function setTerrain(state, cells) {
  const next = cloneState(state);
  for (const [x, y, t] of cells) next.terrain[idx(x, y)] = t;
  return next;
}

// n 棟住宅排成一列（預設 3 級，每棟 24 人），用來湊出人口門檻
export const homes = (n, level = 3, y = 3) => Array.from({ length: n }, (_, i) => [i, y, KIND.RES, level]);

// 依序回傳指定的亂數值，用完後回傳 0.99（幾乎什麼都不會發生）
export function rolls(...values) {
  const queue = [...values];
  return () => queue.shift() ?? 0.99;
}

export function near(actual, expected, eps = 1e-9) {
  assert.ok(Math.abs(actual - expected) < eps, `期望 ${expected}，實際 ${actual}`);
}
