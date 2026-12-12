import { recommendSite } from './advisorSites.js';
import { applyTool, canBuild } from './build.js';
import { CELL_COUNT, coverageMask, idx, inBounds, indexesWhere, xyOf } from './grid.js';
import { roadServiceMask } from './growth.js';
import { KIND, TERRAIN } from './kinds.js';
import { createState } from './state.js';
import { distance, neighbors, parallelRows, tutorialStep } from './tutorial.js';
import { MAP_H, MAP_W, ROAD_REACH, SERVICE } from './tuning.js';

const STREET_LENGTH = 5;
const EXPANSION_HOMES = 10;
const RESIDENTIAL_ADVICE = { code: 'more_res', tool: 'res' };
const CENTER = idx(Math.floor(MAP_W / 2), Math.floor(MAP_H / 2));

function cell(i) {
  const [x, y] = xyOf(i);
  return { x, y };
}

function starterStreets(grass) {
  const candidates = [];
  const starts = indexesWhere(grass);
  for (const [axis, [dx, dy]] of [[1, 0], [0, 1]].entries()) {
    for (const start of starts) {
      const [x, y] = xyOf(start);
      if (!inBounds(x + (STREET_LENGTH - 1) * dx, y + (STREET_LENGTH - 1) * dy)) continue;
      const street = Array.from({ length: STREET_LENGTH }, (_, k) => idx(x + k * dx, y + k * dy));
      if (!street.every(grass)) continue;
      const score = street.reduce((sum, i) => sum + distance(i, CENTER), 0);
      candidates.push({ street, start, axis, score });
    }
  }
  return candidates.sort((a, b) => a.score - b.score || a.axis - b.axis || a.start - b.start);
}

function* arrangements(street, grass) {
  const rows = parallelRows(street, grass);
  if (rows.length < 2) return;
  const served = coverageMask(street, ROAD_REACH);
  const lots = indexesWhere((i) => served[i] && grass(i) && !street.includes(i));

  for (const [first, row] of rows.entries()) {
    for (const second of rows.slice(first + 1)) {
      const homes = [...row, ...second];
      const shops = lots.filter((i) => !homes.includes(i));
      const parkArea = coverageMask(homes, SERVICE[KIND.PARK].radius);
      const parks = indexesWhere((i) => parkArea[i] && grass(i) && !street.includes(i) && !homes.includes(i))
        .map((i) => ({ i, covered: homes.filter((home) => distance(i, home) <= SERVICE[KIND.PARK].radius).length }))
        .sort((a, b) => b.covered - a.covered || distance(a.i, CENTER) - distance(b.i, CENTER));
      for (const shop of shops) {
        for (const neighbor of neighbors(shop)) {
          if (neighbor <= shop || !shops.includes(neighbor)) continue;
          for (const { i: park } of parks) {
            if (park === shop || park === neighbor) continue;
            yield { residential: [row, second], commercial: [shop, neighbor], park };
          }
        }
      }
    }
  }
}

function replay(state, plan) {
  const stages = [
    ['road', plan.road],
    ...plan.residential.map((row) => ['res', row]),
    ['com', plan.commercial],
    ['park', [plan.park]],
  ];
  for (const [tool, cells] of stages) {
    for (const [i, { x, y }] of cells.entries()) {
      const hint = tutorialStep(state, false, plan);
      if (hint.tool !== tool || hint.cells.length !== cells.length - i ||
          hint.cells[0].x !== x || hint.cells[0].y !== y) return null;
      const result = applyTool(state, tool, x, y);
      if (!result.ok) return null;
      state = result.state;
    }
  }
  return tutorialStep(state, false, plan).id === 'finance' ? state : null;
}

function findExpansion(street, occupied, land, adjacency, nearbyLots) {
  const open = (i) => land(i) && !occupied.has(i);
  const alreadyServed = new Set(street.flatMap(nearbyLots).filter(open));

  function walk(path, direction, straight) {
    const last = path.at(-1);
    if (path.length === STREET_LENGTH) {
      const lots = new Set(alreadyServed);
      for (const road of path) {
        for (const i of nearbyLots(road)) {
          if (open(i)) lots.add(i);
        }
      }
      for (const road of path) lots.delete(road);
      return lots.size >= EXPANSION_HOMES
        ? { road: path.map(cell), residential: [...lots].slice(0, EXPANSION_HOMES).map(cell) }
        : null;
    }
    for (const next of adjacency(last)) {
      if (!open(next) || path.includes(next) || (straight && next - last !== direction)) continue;
      const found = walk([...path, next], direction, straight);
      if (found) return found;
    }
    return null;
  }

  for (const straight of [true, false]) {
    for (const start of street) {
      for (const first of adjacency(start)) {
        if (!open(first)) continue;
        const found = walk([first], first - start, straight);
        if (found) return found;
      }
    }
  }
  return null;
}

function validateExpansion(state, expansion) {
  for (const { x, y } of expansion.road) {
    if (state.terrain[idx(x, y)] === TERRAIN.WATER) return false;
    const result = applyTool(state, 'road', x, y);
    if (!result.ok) return false;
    state = result.state;
  }
  const served = roadServiceMask(state);
  return expansion.residential.every(({ x, y }) => served[idx(x, y)] && canBuild(state, 'res', x, y).ok);
}

export function planOpening(terrain, shouldContinue = () => true) {
  if (terrain?.length !== CELL_COUNT || !shouldContinue()) return null;
  const grass = (i) => terrain[i] === TERRAIN.GRASS;
  const land = (i) => grass(i) || terrain[i] === TERRAIN.TREE;
  const initial = createState({ terrain });
  const adjacent = [];
  const reachableLots = [];
  const adjacency = (i) => adjacent[i] ??= neighbors(i);
  function nearbyLots(i) {
    if (!reachableLots[i]) {
      const served = coverageMask([i], ROAD_REACH);
      reachableLots[i] = indexesWhere((j) => served[j] && land(j));
    }
    return reachableLots[i];
  }

  for (const { street } of starterStreets(grass)) {
    if (!shouldContinue()) return null;
    for (const { residential, commercial, park } of arrangements(street, grass)) {
      if (!shouldContinue()) return null;
      const occupied = new Set([...street, ...residential.flat(), ...commercial, park]);
      const expansion = findExpansion(street, occupied, land, adjacency, nearbyLots);
      if (!expansion) continue;
      const plan = {
        road: street.map(cell),
        residential: residential.map((row) => row.map(cell)),
        commercial: commercial.map(cell),
        park: cell(park),
        expansion,
      };
      const built = replay(initial, plan);
      if (built && recommendSite(built, RESIDENTIAL_ADVICE) && validateExpansion(built, expansion)) {
        return shouldContinue() ? plan : null;
      }
    }
  }
  return null;
}
