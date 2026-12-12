import { createRng } from './random.js';
import { TERRAIN } from './kinds.js';
import { CELL_COUNT, NEIGHBORS4, idx, inBounds, xyOf } from './grid.js';
import { MAP_W, MAP_H, TREE_CHANCE, RIVER_AMPLITUDE, RIVER_WIDTH, RIVER_WIDE_CHANCE, LAKE_RIM, LAKE_MIN_WATER } from './tuning.js';

// 開發可能改變地表與設施，水域本身仍可用來辨認舊城鎮。
export function classifyTerrain(terrain) {
  if (terrain.length !== CELL_COUNT) return null;
  const left = [];
  let lakeRim = true;
  let waterCount = 0;
  let firstWater = -1;
  for (let i = 0; i < CELL_COUNT; i++) {
    if (terrain[i] !== TERRAIN.WATER) continue;
    if (firstWater === -1) firstWater = i;
    waterCount++;
    const [x, y] = xyOf(i);
    if (x === 0) left.push(i);
    if (x < LAKE_RIM || x >= MAP_W - LAKE_RIM || y < LAKE_RIM || y >= MAP_H - LAKE_RIM) lakeRim = false;
  }

  const lake = lakeRim && waterCount >= LAKE_MIN_WATER;
  if (!lake && left.length === 0) return null;

  const frontier = lake ? [firstWater] : left;
  const seen = new Uint8Array(CELL_COUNT);
  for (const i of frontier) seen[i] = 1;
  for (let head = 0; head < frontier.length; head++) {
    const [x, y] = xyOf(frontier[head]);
    if (!lake && x === MAP_W - 1) return 'river';
    for (const [dx, dy] of NEIGHBORS4) {
      if (!inBounds(x + dx, y + dy)) continue;
      const next = idx(x + dx, y + dy);
      if (seen[next] || terrain[next] !== TERRAIN.WATER) continue;
      seen[next] = 1;
      frontier.push(next);
    }
  }
  return lake && frontier.length === waterCount ? 'lake' : null;
}

export function generateTerrain(seed) {
  const rng = createRng(seed);
  const terrain = new Array(MAP_W * MAP_H).fill(TERRAIN.GRASS);
  const phase = rng() * Math.PI * 2;
  const freq = 0.12 + rng() * 0.08;
  const base = MAP_H * (0.4 + rng() * 0.2);
  let prev = null;
  for (let x = 0; x < MAP_W; x++) {
    const center = base + RIVER_AMPLITUDE * Math.sin(x * freq + phase) + (rng() - 0.5) * 2;
    const width = RIVER_WIDTH + (rng() < RIVER_WIDE_CHANCE ? 1 : 0);
    const top = Math.max(0, Math.min(MAP_H - width, Math.round(center - width / 2)));
    let from = top;
    let to = top + width - 1;
    // 相鄰兩欄的水若沒接上，補齊落差，河才是一條連續的水路
    if (prev) {
      if (from > prev.to) from = prev.to;
      if (to < prev.from) to = prev.from;
    }
    for (let y = from; y <= to; y++) terrain[y * MAP_W + x] = TERRAIN.WATER;
    prev = { from: top, to: top + width - 1 };
  }
  for (let i = 0; i < terrain.length; i++) {
    if (terrain[i] === TERRAIN.GRASS && rng() < TREE_CHANCE) terrain[i] = TERRAIN.TREE;
  }
  return terrain;
}
