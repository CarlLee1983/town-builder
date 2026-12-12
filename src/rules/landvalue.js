import { KIND, TERRAIN } from './kinds.js';
import { CELL_COUNT, coverageMask, indexesWhere, idx, xyOf, inBounds } from './grid.js';
import { LAND, LEVEL_MIN_LAND_VALUE, SERVICE, EDUCATION_KINDS, HEALTH_KINDS } from './tuning.js';
import { classifyTerrain } from './terrain.js';

const AROUND = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

// 某種設施的涵蓋遮罩（曼哈頓半徑內為 1）。地價加成、火災撲滅、教育人口、介面提示都靠它。
export function serviceMask(state, kind) {
  const rule = SERVICE[kind];
  if (!rule) throw new Error(`種類 ${kind} 沒有涵蓋範圍`);
  return coverageMask(indexesWhere((i) => state.kind[i] === kind), rule.radius);
}

export const stationMask = (state) => serviceMask(state, KIND.FIRE);

// 這幾種設施任一涵蓋到
function anyServiceMask(state, kinds) {
  const mask = new Uint8Array(CELL_COUNT);
  for (const kind of kinds) {
    const covered = serviceMask(state, kind);
    for (let i = 0; i < CELL_COUNT; i++) if (covered[i]) mask[i] = 1;
  }
  return mask;
}

export const educationMask = (state) => anyServiceMask(state, EDUCATION_KINDS);
export const healthMask = (state) => anyServiceMask(state, HEALTH_KINDS);

// 升到某一級需要的地價。工業區不看地價，只看需求、道路與水電。
export const requiredLandValue = (kind, toLevel) => (kind === KIND.IND ? 0 : LEVEL_MIN_LAND_VALUE[toLevel]);

function hasTreeNearby(state, i) {
  const [x, y] = xyOf(i);
  return AROUND.some(([dx, dy]) => inBounds(x + dx, y + dy) && state.terrain[idx(x + dx, y + dy)] === TERRAIN.TREE);
}

// 用地形圖層快取，讓格子資訊取用計價依據，也讓橋下水域繼續計入。
const waterBonusCache = new WeakMap();
function waterBonuses(terrain) {
  const cached = waterBonusCache.get(terrain);
  if (cached) return cached;
  const water = indexesWhere((i) => terrain[i] === TERRAIN.WATER);
  const near = coverageMask(water, LAND.waterRadius);
  const shore = classifyTerrain(terrain) === 'lake' ? coverageMask(water, 1) : null;
  const nearWater = new Float64Array(CELL_COUNT);
  const lakeShore = new Float64Array(CELL_COUNT);
  for (let i = 0; i < CELL_COUNT; i++) {
    if (terrain[i] === TERRAIN.WATER) continue;
    if (near[i]) nearWater[i] = LAND.water;
    if (shore?.[i]) lakeShore[i] = LAND.lakeShore;
  }
  const bonuses = { nearWater, lakeShore };
  waterBonusCache.set(terrain, bonuses);
  return bonuses;
}

export function waterBonusesAt(terrain, i) {
  const { nearWater, lakeShore } = waterBonuses(terrain);
  return { nearWater: nearWater[i], lakeShore: lakeShore[i] };
}

// 回傳每格的地價（0–1）；每格各加各的，最後夾在範圍內。
export function computeLandValue(state) {
  const near = (pred, radius) => coverageMask(indexesWhere(pred), radius);
  const services = Object.keys(SERVICE).map((kind) => [serviceMask(state, Number(kind)), SERVICE[kind].value]);
  const { nearWater, lakeShore } = waterBonuses(state.terrain);
  const industry = near((i) => state.kind[i] === KIND.IND && state.level[i] > 0, LAND.industryRadius);
  const power = near((i) => state.kind[i] === KIND.POWER, LAND.powerRadius);
  const value = new Float64Array(CELL_COUNT);
  for (let i = 0; i < CELL_COUNT; i++) {
    let v = LAND.base;
    for (const [mask, bonus] of services) if (mask[i]) v += bonus;
    v += nearWater[i] + lakeShore[i];
    if (hasTreeNearby(state, i)) v += LAND.tree;
    if (state.kind[i] === KIND.RES) {
      if (industry[i]) v += LAND.industry;
      if (power[i]) v += LAND.power;
    }
    // 0.3 + 0.15 在浮點數是 0.44999999999999996，會剛好卡在 0.45 的門檻下；四捨五入到 6 位消除誤差
    value[i] = Math.round(Math.max(0, Math.min(1, v)) * 1e6) / 1e6;
  }
  return value;
}
