import { idx, xyOf } from './grid.js';
import { KIND, TERRAIN } from './kinds.js';
import { createRng, randInt, shuffled } from './random.js';
import { createState } from './state.js';
import { MAP_H, MAP_W, ROAD_REACH } from './tuning.js';

const SHORE_BUFFER = 2;
const STARTER_WIDTH = 7;
const DEMO_LOTS = [
  [KIND.SCHOOL, KIND.RES, KIND.RES, KIND.RES],
  [KIND.PARK, KIND.RES, KIND.RES],
  [KIND.MARKET, KIND.COM, KIND.COM, KIND.COM],
  [KIND.RES, KIND.RES, KIND.RES, KIND.RES],
  [KIND.PARK, KIND.RES, KIND.RES, KIND.RES],
  [KIND.COM, KIND.COM, KIND.RES],
];

// 統一從陸側朝水找岸線。河畔只比較南北岸，避免把橫貫地圖的水路誤當成側岸。
function findBlocks(type, terrain, rng, shouldContinue, bands, watersideWidth, wideBand = -1) {
  const sides = [
    { cross: MAP_H, along: MAP_W, cell: (u, v) => ({ x: v, y: u }) },
    { cross: MAP_H, along: MAP_W, cell: (u, v) => ({ x: v, y: MAP_H - 1 - u }) },
    { cross: MAP_W, along: MAP_H, cell: (u, v) => ({ x: u, y: v }) },
    { cross: MAP_W, along: MAP_H, cell: (u, v) => ({ x: MAP_W - 1 - u, y: v }) },
  ];
  const span = bands.reduce((sum, depth) => sum + depth, 0);
  let best = null;

  for (const { cross, along, cell } of sides.slice(0, type === 'lake' ? 4 : 2)) {
    if (!shouldContinue()) return null;
    const shore = Array.from({ length: along }, (_, v) => {
      for (let u = 0; u < cross; u++) {
        const { x, y } = cell(u, v);
        if (terrain[idx(x, y)] === TERRAIN.WATER) return u;
      }
      return -1;
    });
    const sideBias = rng() * 3;

    for (let start = SHORE_BUFFER; start + span < along - SHORE_BUFFER; start++) {
      const strips = [];
      let north = start;
      let score = Math.abs(start + span / 2 - along / 2) * 0.2 + sideBias + rng();
      for (const [band, depth] of bands.entries()) {
        const south = north + depth;
        const reach = shore.slice(north, south + 1);
        const closest = Math.min(...reach);
        const east = closest - SHORE_BUFFER;
        const middle = east - watersideWidth[band];
        strips.push({ north, south, east, middle });
        score += reach.reduce((sum, u) => sum + u - closest, 0) / reach.length;
        north = south;
      }
      const west = Math.min(...strips.map(({ middle }) => middle)) - STARTER_WIDTH;
      if (west < SHORE_BUFFER || score >= (best?.score ?? Infinity)) continue;
      const blocks = strips.flatMap(({ north, south, middle, east }, band) =>
        band === wideBand
          ? [{ west, east, north, south }]
          : [{ west, east: middle, north, south }, { west: middle, east, north, south }]);
      best = { blocks, cell, score };
    }
  }
  return best;
}

export function buildDistrict(type, seed, sourceTerrain, shouldContinue) {
  const rng = createRng(seed ^ 0x1087edba);
  const bandCount = randInt(rng, 2, 3);
  const wideBand = bandCount === 3 && rng() < 0.5 ? randInt(rng, 1, 2) : -1;
  const bands = Array.from({ length: bandCount }, () => randInt(rng, ROAD_REACH + 1, ROAD_REACH * 2 + 1));
  const watersideWidth = bands.map(() => randInt(rng, 3, 4));
  let layout = findBlocks(type, sourceTerrain, rng, shouldContinue, bands, watersideWidth, wideBand);
  if (!layout && shouldContinue()) {
    // 遇到彎曲或狹窄的岸線，縮成仍有四個街廓的最短配置。
    layout = findBlocks(type, sourceTerrain, rng, shouldContinue, [3, 3], [3, 3]);
  }
  if (!layout || !shouldContinue()) return null;
  const { blocks, cell } = layout;
  const terrain = sourceTerrain.slice();
  const streets = new Set();
  const buildings = [];
  for (const [i, { west, east, north, south }] of blocks.entries()) {
    const frontage = [];
    for (let v = north; v <= south; v++) {
      for (let u = west; u <= east; u++) {
        const { x, y } = cell(u, v);
        const index = idx(x, y);
        terrain[index] = TERRAIN.GRASS;
        if (u === west || u === east || v === north || v === south) streets.add(index);
        else if (u === west + 1 || u === east - 1 || v === north + 1 || v === south - 1) frontage.push({ x, y });
      }
    }

    const lots = shuffled(rng, frontage.length);
    for (const [j, kind] of DEMO_LOTS[i].entries()) {
      const level = kind === KIND.RES || kind === KIND.COM ? 1 : 0;
      buildings.push({ ...frontage[lots[j]], kind, level });
    }
  }

  const roads = Array.from(streets, (i) => {
    const [x, y] = xyOf(i);
    return { x, y };
  });
  const starter = blocks[0];
  const waterfront = blocks[1];
  const plan = {
    road: roads,
    roadsBuilt: true,
    residential: [1, 2].map((row) =>
      Array.from({ length: 5 }, (_, col) => cell(starter.west + 1 + col, starter.north + row))),
    commercial: [1, 2].map((col) => cell(waterfront.west + col, waterfront.north + 1)),
    park: cell(starter.west + 6, starter.north + 1),
  };
  const bounds = blocks.map(({ west, east, north, south }) => {
    const a = cell(west, north);
    const b = cell(east, south);
    return {
      west: Math.min(a.x, b.x),
      east: Math.max(a.x, b.x),
      north: Math.min(a.y, b.y),
      south: Math.max(a.y, b.y),
    };
  });
  return { terrain, district: { blocks: bounds, roads, buildings, plan } };
}

export function prepareOpening(candidate, mode = 'planned', relaxed = false) {
  const { seed, terrain, district, plan: freePlan } = candidate;
  const state = createState({ seed, terrain, relaxed });
  if (mode === 'free') return { state, plan: freePlan, teach: true };

  for (const { x, y } of district.roads) state.kind[idx(x, y)] = KIND.ROAD;
  if (mode === 'planned') return { state, plan: district.plan, teach: true };

  // 示範設施與街道已完工。第一級分區可直接運作，不需要先花錢補水電。
  for (const { x, y, kind, level } of district.buildings) {
    const i = idx(x, y);
    state.kind[i] = kind;
    state.level[i] = level;
  }
  return { state, plan: null, teach: false };
}
