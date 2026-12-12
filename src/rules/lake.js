import { canBuild } from './build.js';
import { CELL_COUNT, NEIGHBORS4, idx, inBounds, xyOf } from './grid.js';
import { KIND, TERRAIN } from './kinds.js';
import { createRng } from './random.js';
import { classifyTerrain } from './terrain.js';
import {
  LAKE_BRIDGE_MAX_WATER, LAKE_BRIDGE_MIN_WATER, LAKE_MAX_WATER, LAKE_OPEN_WATER_SIDE,
  LAKE_RIM, LAKE_SHAPE, MAP_H, MAP_W, START_MONEY, TREE_CHANCE,
} from './tuning.js';

export function generateLake(seed) {
  const rng = createRng(seed);
  const terrain = new Array(CELL_COUNT).fill(TERRAIN.GRASS);
  const centerX = (MAP_W - 1) / 2 + (rng() * 2 - 1) * LAKE_SHAPE.centerJitterX;
  const centerY = (MAP_H - 1) / 2 + (rng() * 2 - 1) * LAKE_SHAPE.centerJitterY;
  const radiusX = LAKE_SHAPE.radiusX + rng() * LAKE_SHAPE.radiusVariationX;
  const radiusY = LAKE_SHAPE.radiusY + rng() * LAKE_SHAPE.radiusVariationY;
  const tilt = (rng() * 2 - 1) * LAKE_SHAPE.maxTilt;
  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);
  const bendPhase = rng() * Math.PI * 2;
  const bayPhase = rng() * Math.PI * 2;

  for (let y = LAKE_RIM; y < MAP_H - LAKE_RIM; y++) {
    for (let x = LAKE_RIM; x < MAP_W - LAKE_RIM; x++) {
      const dx = x - centerX;
      const dy = y - centerY;
      const u = (cos * dx + sin * dy) / radiusX;
      const v = (-sin * dx + cos * dy) / radiusY;
      const angle = Math.atan2(v, u);
      // 疊加不同尺度的曲線，讓湖岸出現深入陸地的小灣。
      const shore = 1 + LAKE_SHAPE.shoreBend * Math.sin(3 * angle + bendPhase)
        + LAKE_SHAPE.shoreBay * Math.sin(5 * angle + bayPhase);
      if (u * u + v * v <= shore * shore) terrain[idx(x, y)] = TERRAIN.WATER;
    }
  }

  for (let i = 0; i < terrain.length; i++) {
    if (terrain[i] === TERRAIN.GRASS && rng() < TREE_CHANCE) terrain[i] = TERRAIN.TREE;
  }
  return terrain;
}

function waterSquareAt(terrain, x, y) {
  for (let dy = 0; dy < LAKE_OPEN_WATER_SIDE; dy++) {
    for (let dx = 0; dx < LAKE_OPEN_WATER_SIDE; dx++) {
      if (terrain[idx(x + dx, y + dy)] !== TERRAIN.WATER) return false;
    }
  }
  return true;
}

function hasOpenWater(terrain) {
  for (let y = LAKE_RIM; y <= MAP_H - LAKE_RIM - LAKE_OPEN_WATER_SIDE; y++) {
    for (let x = LAKE_RIM; x <= MAP_W - LAKE_RIM - LAKE_OPEN_WATER_SIDE; x++) {
      if (waterSquareAt(terrain, x, y)) return true;
    }
  }
  return false;
}

const isLand = (cell) => cell === TERRAIN.GRASS || cell === TERRAIN.TREE;

function landDistances(terrain, start) {
  const distance = new Int16Array(CELL_COUNT).fill(-1);
  const frontier = [start];
  distance[start] = 0;
  for (let head = 0; head < frontier.length; head++) {
    const current = frontier[head];
    const [x, y] = xyOf(current);
    for (const [dx, dy] of NEIGHBORS4) {
      if (!inBounds(x + dx, y + dy)) continue;
      const next = idx(x + dx, y + dy);
      if (distance[next] >= 0 || !isLand(terrain[next])) continue;
      distance[next] = distance[current] + 1;
      frontier.push(next);
    }
  }
  return distance;
}

function hasShortBridge(terrain) {
  const state = { terrain, kind: new Array(CELL_COUNT).fill(KIND.NONE), money: START_MONEY, milestones: [] };
  for (let i = 0; i < CELL_COUNT; i++) {
    if (terrain[i] !== TERRAIN.WATER) continue;
    const [x, y] = xyOf(i);
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const startX = x - dx;
      const startY = y - dy;
      const start = idx(startX, startY);
      if (!isLand(terrain[start])) continue;

      // 外三圈已確認是陸地，沿水面掃描不會超出地圖。
      let span = 1;
      while (span <= LAKE_BRIDGE_MAX_WATER && terrain[idx(x + span * dx, y + span * dy)] === TERRAIN.WATER) {
        span++;
      }
      if (span < LAKE_BRIDGE_MIN_WATER || span > LAKE_BRIDGE_MAX_WATER) continue;

      const endX = x + span * dx;
      const endY = y + span * dy;
      const end = idx(endX, endY);
      if (!isLand(terrain[end])) continue;
      if (!canBuild(state, 'road', startX, startY).ok || !canBuild(state, 'road', endX, endY).ok) continue;
      if (span + 1 < landDistances(terrain, start)[end]) return true;
    }
  }
  return false;
}

export function validLake(terrain) {
  if (!terrain || classifyTerrain(terrain) !== 'lake') return false;
  const waterCount = terrain.filter((cell) => cell === TERRAIN.WATER).length;
  if (waterCount > LAKE_MAX_WATER || !hasOpenWater(terrain) || !isLand(terrain[0])) return false;

  const distance = landDistances(terrain, 0);
  return distance.filter((steps) => steps >= 0).length === CELL_COUNT - waterCount
    && hasShortBridge(terrain);
}
