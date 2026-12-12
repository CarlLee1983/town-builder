// 新手 bot 的選址：只用公開規則 API 的資料（格子種類、地形、顧問給的工具），不用顧問沒講的技巧。
import { KIND, TERRAIN, isZone } from './kinds.js';
import { MAP_W, MAP_H, ROAD_REACH, SERVICE, LAND } from './tuning.js';
import { CELL_COUNT, idx, xyOf, inBounds, NEIGHBORS4, coverageMask, indexesWhere } from './grid.js';
import { inspectCell } from './inspect.js';

const STREET_GAP = 5; // 道路間距：兩條平行路之間的 4 排分區剛好都在 ROAD_REACH 內
const START_ROAD_LEN = 8;
const CENTER_SCAN_RADIUS = 8;
const AVOID = 1000; // 會害到鄰居的位置（工業貼住宅等）的扣分，大到只有別無選擇才會選

const dist = (i, j) => {
  const [ax, ay] = xyOf(i);
  const [bx, by] = xyOf(j);
  return Math.abs(ax - bx) + Math.abs(ay - by);
};
const isFree = (state, i) => state.kind[i] === KIND.NONE && state.terrain[i] !== TERRAIN.WATER;
const within = (state, i, radius, pred) => {
  const [x, y] = xyOf(i);
  for (let dy = -radius; dy <= radius; dy++) {
    const span = radius - Math.abs(dy);
    for (let dx = -span; dx <= span; dx++) {
      if (inBounds(x + dx, y + dy) && pred(idx(x + dx, y + dy))) return true;
    }
  }
  return false;
};

// 起點：一條橫向道路的位置，挑附近空地最多、離地圖中央最近的（河會蜿蜒穿過地圖，不能亂挑）
export function pickCenter(state) {
  const mid = idx(Math.floor(MAP_W / 2), Math.floor(MAP_H / 2));
  let best = null;
  for (let i = 0; i < CELL_COUNT; i++) {
    const [x, y] = xyOf(i);
    const run = Array.from({ length: START_ROAD_LEN }, (_, k) => (inBounds(x - 3 + k, y) ? idx(x - 3 + k, y) : -1));
    if (run.some((c) => c < 0 || !isFree(state, c))) continue;
    let space = 0;
    for (let dy = -CENTER_SCAN_RADIUS; dy <= CENTER_SCAN_RADIUS; dy++) {
      const span = CENTER_SCAN_RADIUS - Math.abs(dy);
      for (let dx = -span; dx <= span; dx++) {
        if (inBounds(x + dx, y + dy) && isFree(state, idx(x + dx, y + dy))) space++;
      }
    }
    const score = space * 10 - dist(i, mid);
    if (!best || score > best.score) best = { i, score };
  }
  return best.i;
}

const onStreet = (center, i) => {
  const [cx, cy] = xyOf(center);
  const [x, y] = xyOf(i);
  return (x - cx) % STREET_GAP === 0 || (y - cy) % STREET_GAP === 0;
};

// 還沒有路：在起點鋪一條橫路；之後沿既有道路往外長成格狀街廓，每次挑離中心最近、貼著現有道路的街格
export function roadCells(state, center, count) {
  const [cx, cy] = xyOf(center);
  const roads = new Set(indexesWhere((i) => state.kind[i] === KIND.ROAD));
  if (roads.size === 0) return Array.from({ length: START_ROAD_LEN }, (_, k) => [cx - 3 + k, cy]);
  const picked = [];
  while (picked.length < count) {
    let best = null;
    for (let i = 0; i < CELL_COUNT; i++) {
      if (!isFree(state, i) || roads.has(i) || !onStreet(center, i)) continue;
      const [x, y] = xyOf(i);
      if (!NEIGHBORS4.some(([dx, dy]) => inBounds(x + dx, y + dy) && roads.has(idx(x + dx, y + dy)))) continue;
      const d = dist(i, center);
      if (!best || d < best.d) best = { i, d };
    }
    if (!best) break;
    roads.add(best.i);
    picked.push(xyOf(best.i));
  }
  return picked;
}

// 分區蓋在道路服務範圍內的空地（不佔街格，留給日後的路）；工業遠離住宅、住宅遠離工業與電廠
export function zoneCells(state, center, kind, count) {
  const served = coverageMask(indexesWhere((i) => state.kind[i] === KIND.ROAD), ROAD_REACH);
  const penalty = (i) => {
    if (kind === KIND.IND) return within(state, i, LAND.industryRadius, (j) => state.kind[j] === KIND.RES) ? AVOID : 0;
    if (kind !== KIND.RES) return 0;
    const nearIndustry = within(state, i, LAND.industryRadius, (j) => state.kind[j] === KIND.IND);
    const nearPower = within(state, i, LAND.powerRadius, (j) => state.kind[j] === KIND.POWER);
    return nearIndustry || nearPower ? AVOID : 0;
  };
  const open = indexesWhere((i) => isFree(state, i) && served[i] && !onStreet(center, i));
  if (open.length === 0) return [];
  const scored = open.map((i) => ({ i, s: dist(i, center) + penalty(i) })).sort((a, b) => a.s - b.s || a.i - b.i);
  const first = scored[0];
  const rest = scored.slice(1)
    .map((c) => ({ ...c, s: dist(c.i, first.i) + (c.s >= AVOID ? AVOID : 0) }))
    .sort((a, b) => a.s - b.s || a.i - b.i);
  return [first, ...rest].slice(0, count).map((c) => xyOf(c.i));
}

// 發電廠、水塔：遠離道路服務範圍的空地，電廠再避開住宅
export function utilityCell(state, center, toolId) {
  const served = coverageMask(indexesWhere((i) => state.kind[i] === KIND.ROAD), ROAD_REACH);
  const open = indexesWhere((i) => isFree(state, i) && !served[i]);
  const clean = (i) => toolId !== 'power' || !within(state, i, LAND.powerRadius + 1, (j) => state.kind[j] === KIND.RES);
  const pool = open.filter(clean);
  const [best] = (pool.length > 0 ? pool : open).sort((a, b) => dist(a, center) - dist(b, center) || a - b);
  return best === undefined ? null : xyOf(best);
}

const builtZone = (state, kinds) => indexesWhere((i) => kinds.includes(state.kind[i]) && state.level[i] > 0);

// 顧問這一筆建議要照顧的建築：需求服務看地價不足的格子，其餘看工具對應的建築種類
function targetCells(state, advice) {
  if (advice.code === 'need_service') {
    return indexesWhere((i) => {
      if (!isZone(state.kind[i])) return false;
      const [x, y] = xyOf(i);
      const info = inspectCell(state, x, y);
      return info.reason === 'low_value' && info.missing.includes(advice.tool);
    });
  }
  const homes = [KIND.RES];
  const shops = [KIND.COM, KIND.OFFICE];
  const kinds = { school: homes, library: homes, clinic: homes, hospital: homes, police: shops }[advice.tool];
  return builtZone(state, kinds ?? [KIND.RES, KIND.COM, KIND.OFFICE, KIND.IND]);
}

// 設施蓋在「涵蓋內未被同種設施涵蓋的目標建築最多」的空地；同分取離中心近、不佔街格的
export function facilityCell(state, center, advice, kind) {
  const radius = SERVICE[kind].radius;
  const owned = indexesWhere((i) => state.kind[i] === kind);
  const targets = targetCells(state, advice).filter((t) => owned.every((o) => dist(o, t) > radius));
  let best = null;
  for (let i = 0; i < CELL_COUNT; i++) {
    if (!isFree(state, i)) continue;
    const count = targets.filter((t) => dist(i, t) <= radius).length;
    if (count === 0) continue;
    const score = count * 100 - dist(i, center) - (onStreet(center, i) ? 3 : 0);
    if (!best || score > best.score) best = { i, score };
  }
  return best ? xyOf(best.i) : null;
}
