import { coverageMask, inBounds, idx, indexesWhere, NEIGHBORS4, xyOf } from './grid.js';
import { KIND, TERRAIN } from './kinds.js';
import { deriveStats } from './economy.js';
import { serviceMask } from './landvalue.js';
import { roadServiceMask } from './growth.js';
import { MAP_H, MAP_W, MILESTONES, ROAD_REACH, SERVICE } from './tuning.js';

const ROAD_TARGET = 5;
const RES_STRIP = 5;
const RES_TARGET = 2 * RES_STRIP;
const COM_TARGET = 2;
const SETTLEMENT = MILESTONES.find(({ id }) => id === 'settlement');
const PARK_RADIUS = SERVICE[KIND.PARK].radius;
const CENTER = idx(Math.floor(MAP_W / 2), Math.floor(MAP_H / 2));

export function distance(i, j) {
  const [x, y] = xyOf(i);
  const [u, v] = xyOf(j);
  return Math.abs(x - u) + Math.abs(y - v);
}

export function neighbors(i) {
  const [x, y] = xyOf(i);
  return NEIGHBORS4.map(([dx, dy]) => [x + dx, y + dy])
    .filter(([nx, ny]) => inBounds(nx, ny))
    .map(([nx, ny]) => idx(nx, ny));
}

function hasNearby(i, radius, predicate) {
  const [x, y] = xyOf(i);
  for (let dy = -radius; dy <= radius; dy++) {
    const span = radius - Math.abs(dy);
    for (let dx = -span; dx <= span; dx++) {
      if ((dx !== 0 || dy !== 0) && inBounds(x + dx, y + dy) && predicate(idx(x + dx, y + dy))) return true;
    }
  }
  return false;
}

function step(id, count, target, spots = []) {
  const cells = spots.map((i) => {
    const [x, y] = xyOf(i);
    return { x, y };
  });
  return { id, tool: ['road', 'res', 'com', 'park'].includes(id) ? id : null, cells, count, target };
}

function connectedRoads(state) {
  const unvisited = new Set(indexesWhere((i) => state.kind[i] === KIND.ROAD && state.terrain[i] !== TERRAIN.WATER));
  const groups = [];
  for (const start of unvisited) {
    const group = [start];
    unvisited.delete(start);
    for (const i of group) {
      for (const j of neighbors(i)) {
        if (unvisited.delete(j)) group.push(j);
      }
    }
    groups.push(group);
  }
  return groups.sort((a, b) => b.length - a.length);
}

// 已完成的格子也納入搜尋，逐格施工時就會留下同一條直線的其餘格子。
function straightLine(length, open, existing, anchor, suitable = () => true) {
  let best = [];
  let bestScore = Infinity;
  for (const [dx, dy] of [[1, 0], [0, 1]]) {
    for (const i of indexesWhere((i) => open(i) || existing.includes(i))) {
      const [x, y] = xyOf(i);
      if (!inBounds(x + (length - 1) * dx, y + (length - 1) * dy)) continue;
      const line = Array.from({ length }, (_, k) => idx(x + k * dx, y + k * dy));
      if (!existing.every((j) => line.includes(j)) || !line.every((j) => open(j) || existing.includes(j))) continue;
      const score = line.reduce((sum, j) => sum + distance(j, anchor), 0);
      if (score < bestScore && suitable(line)) {
        best = line;
        bestScore = score;
      }
    }
  }
  return best;
}

export function parallelRows(street, open) {
  const horizontal = xyOf(street[0])[1] === xyOf(street[1])[1];
  return [-1, 1, -2, 2].flatMap((offset) => {
    const coords = street.map((i) => {
      const [x, y] = xyOf(i);
      return horizontal ? [x, y + offset] : [x + offset, y];
    });
    if (!coords.every(([x, y]) => inBounds(x, y) && open(idx(x, y)))) return [];
    return [coords.map(([x, y]) => idx(x, y))];
  });
}

function hasStarterLots(street, open) {
  const rows = parallelRows(street, open);
  if (rows.length < 2) return false;
  const reserved = new Set([...street, ...rows[0], ...rows[1]]);
  const served = coverageMask(street, ROAD_REACH);
  const commercial = (i) => served[i] && !reserved.has(i) && open(i);
  return indexesWhere(commercial).some((i) => neighbors(i).some(commercial));
}

function roadSuggestions(groups, open) {
  if (groups.length <= 1) {
    const starter = straightLine(ROAD_TARGET, open, groups[0] ?? [], CENTER, (line) => hasStarterLots(line, open));
    if (starter.length > 0) return starter.filter(open);
  }

  for (const group of groups) {
    const line = straightLine(ROAD_TARGET, open, group, CENTER);
    if (line.length > 0) return line.filter(open);
    const route = [...group];
    for (const i of route) {
      for (const j of neighbors(i)) {
        if (open(j) && !route.includes(j)) route.push(j);
        if (route.length === ROAD_TARGET) return route.slice(group.length);
      }
    }
  }
  return straightLine(ROAD_TARGET, open, [], CENTER);
}

function nearest(spots, anchor) {
  return spots.sort((a, b) => distance(a, anchor) - distance(b, anchor));
}

function zoneSuggestions(target, open, existing, anchor) {
  const sameLine = straightLine(target, open, existing, anchor);
  if (sameLine.length > 0) return sameLine.filter(open);

  const remaining = target - existing.length;
  const nearExisting = nearest([...existing], anchor)[0] ?? anchor;
  const newLine = straightLine(remaining, open, [], nearExisting);
  return newLine.length > 0 ? newLine : nearest(indexesWhere(open), nearExisting).slice(0, remaining);
}

// 清楚標出一格道路，等它打開分區後就回到原本的步驟。
function extendRoad(open, hasRoad, desired, anchor) {
  const unserved = (i) => !hasRoad(i) && desired(i);
  const candidates = nearest(indexesWhere((i) => open(i) && hasNearby(i, ROAD_REACH, unserved)), anchor);
  const road = candidates.find(hasRoad) ?? candidates[0];
  return step('road', 0, 1, road === undefined ? [] : [road]);
}

function residentialSuggestions(open, homes, anchor, road) {
  if (road.length === ROAD_TARGET) {
    const street = straightLine(ROAD_TARGET, (i) => road.includes(i), [], anchor);
    if (street.length > 0) {
      const rows = parallelRows(street, (i) => open(i) || homes.includes(i)).slice(0, 2);
      if (rows.length === 2 && homes.every((i) => rows.some((row) => row.includes(i)))) {
        return rows.find((row) => row.some(open)).filter(open);
      }
    }
  }
  if (homes.length < RES_STRIP) return zoneSuggestions(RES_STRIP, open, homes, anchor);

  // 第一排蓋完之後，第二次拖曳只應保留第二排還沒蓋的部分。
  const finished = straightLine(RES_STRIP, (i) => homes.includes(i), [], anchor);
  const active = finished.length > 0 ? homes.filter((i) => !finished.includes(i)) : [];
  const remaining = Math.min(RES_STRIP - active.length, RES_TARGET - homes.length);
  return zoneSuggestions(active.length + remaining, open, active, anchor);
}

function parkStep(open, hasRoad, homes, anchor) {
  const candidates = indexesWhere(open)
    .map((i) => ({ i, covered: homes.filter((j) => distance(i, j) <= PARK_RADIUS).length }))
    .filter(({ covered }) => covered > 0);
  candidates.sort((a, b) => b.covered - a.covered || distance(a.i, CENTER) - distance(b.i, CENTER));
  if (candidates.length > 0) return step('park', 0, 1, [candidates[0].i]);

  // 若原來的住宅旁都蓋滿了，找一個能安排公園的新住宅點。
  const parkable = (i) => open(i) && hasNearby(i, PARK_RADIUS, open);
  const [home] = nearest(indexesWhere((i) => hasRoad(i) && parkable(i)), anchor);
  return home === undefined ? extendRoad(open, hasRoad, parkable, anchor) : step('res', 0, 1, [home]);
}

function plannedBuildStep(state, plan, open) {
  const indexes = (cells) => cells.map(({ x, y }) => idx(x, y));
  const road = indexes(plan.road);
  if (plan.roadsBuilt && road.some((i) => state.kind[i] !== KIND.ROAD)) return null;
  const [firstRow, secondRow] = plan.residential.map(indexes);
  const shops = indexes(plan.commercial);
  const park = indexes([plan.park]);
  const stages = [
    ['road', KIND.ROAD, road, 0, ROAD_TARGET],
    ['res', KIND.RES, firstRow, 0, RES_TARGET],
    ['res', KIND.RES, secondRow, RES_STRIP, RES_TARGET],
    ['com', KIND.COM, shops, 0, COM_TARGET],
    ['park', KIND.PARK, park, 0, 1],
  ];
  const occupied = indexesWhere((i) => state.kind[i] !== KIND.NONE);
  const builtInPlan = stages.flatMap(([, kind, cells]) => cells.filter((i) => state.kind[i] === kind));
  if (occupied.length !== builtInPlan.length) return null;

  for (const [stageIndex, [id, kind, cells, previous, target]] of stages.entries()) {
    const remaining = cells.filter((i) => state.kind[i] !== kind);
    if (remaining.length === 0) continue;
    if (!remaining.every(open)) return null;
    if (stages.slice(stageIndex + 1).some(([, laterKind, later]) => later.some((i) => state.kind[i] === laterKind))) return null;
    return step(id, previous + cells.length - remaining.length, target, remaining);
  }
  return null;
}

export function tutorialStep(state, financeSeen = false, plan = null) {
  const open = (i) => state.kind[i] === KIND.NONE && state.terrain[i] === TERRAIN.GRASS;
  const planned = plan && plannedBuildStep(state, plan, open);
  if (planned) return planned;
  const groups = connectedRoads(state);
  const roadCount = groups[0]?.length ?? 0;
  if (roadCount < ROAD_TARGET) return step('road', roadCount, ROAD_TARGET, roadSuggestions(groups, open));
  const served = roadServiceMask(state);
  const hasRoad = (i) => served[i] === 1;
  const lots = (i) => hasRoad(i) && open(i);
  const homes = indexesWhere((i) => state.kind[i] === KIND.RES && hasRoad(i));
  const shops = indexesWhere((i) => state.kind[i] === KIND.COM && hasRoad(i));
  const roadAnchor = nearest([...groups[0]], CENTER)[0];
  if (homes.length < RES_TARGET) {
    const cells = residentialSuggestions(lots, homes, roadAnchor, groups[0]);
    if (cells.length > 0) return step('res', homes.length, RES_TARGET, cells);
    return extendRoad(open, hasRoad, (i) => open(i) || state.kind[i] === KIND.RES, roadAnchor);
  }
  const homeAnchor = nearest([...homes], roadAnchor)[0];
  if (shops.length < COM_TARGET) {
    const cells = zoneSuggestions(COM_TARGET, lots, shops, homeAnchor);
    if (cells.length > 0) return step('com', shops.length, COM_TARGET, cells);
    return extendRoad(open, hasRoad, (i) => open(i) || state.kind[i] === KIND.COM, homeAnchor);
  }
  const parkCoverage = serviceMask(state, KIND.PARK);
  if (!homes.some((i) => parkCoverage[i])) return parkStep(open, hasRoad, homes, homeAnchor);
  if (!financeSeen) return step('finance', 0, 1);
  if (state.milestones.includes(SETTLEMENT.id)) return step('done', SETTLEMENT.pop, SETTLEMENT.pop);
  return step('grow', deriveStats(state).population, SETTLEMENT.pop);
}
