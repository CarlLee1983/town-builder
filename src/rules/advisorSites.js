import { advise } from './advisor.js';
import { canBuild } from './build.js';
import { CELL_COUNT, idx, inBounds, xyOf } from './grid.js';
import { roadServiceMask } from './growth.js';
import { HAZARDS } from './hazards.js';
import { inspectCell } from './inspect.js';
import { KIND, isZone } from './kinds.js';
import { computeLandValue, educationMask } from './landvalue.js';
import { isToolUnlocked } from './milestones.js';
import { toolById } from './tools.js';
import { tutorialStep } from './tutorial.js';
import { MAP_W, MAP_H, ROAD_REACH, LAND, SERVICE, UPKEEP, UTILITY } from './tuning.js';

const ADVICE_HAZARDS = {
  fire_active: HAZARDS.fire,
  need_clinic: HAZARDS.illness,
  need_police: HAZARDS.crime,
  need_fire: HAZARDS.fire,
};

function nearbyCount(predicate, radius) {
  // 重驗單格只需要看涵蓋範圍內的目標，整圖選址時也能重用已判斷過的格子。
  const targets = new Uint8Array(CELL_COUNT);
  return (x, y) => {
    let count = 0;
    for (let ny = Math.max(0, y - radius); ny <= Math.min(MAP_H - 1, y + radius); ny++) {
      const span = radius - Math.abs(ny - y);
      for (let nx = Math.max(0, x - span); nx <= Math.min(MAP_W - 1, x + span); nx++) {
        const i = idx(nx, ny);
        if (!targets[i]) targets[i] = predicate(i) ? 2 : 1;
        count += targets[i] - 1;
      }
    }
    return count;
  };
}

function coverageScore(predicate, radius) {
  const count = nearbyCount(predicate, radius);
  return (x, y) => count(x, y) || null;
}

function townCenter(state) {
  let x = 0;
  let y = 0;
  let count = 0;
  for (let i = 0; i < CELL_COUNT; i++) {
    if (state.kind[i] !== KIND.ROAD && !isZone(state.kind[i])) continue;
    const [nx, ny] = xyOf(i);
    x += nx;
    y += ny;
    count++;
  }
  return count > 0 ? [x / count, y / count] : [(MAP_W - 1) / 2, (MAP_H - 1) / 2];
}

function chooseSite(state, tool, { reason, score, minimize = false }, at) {
  function evaluate(x, y) {
    if (!Number.isInteger(x) || !Number.isInteger(y) || !inBounds(x, y)) return null;
    const check = canBuild(state, tool.id, x, y);
    if (!check.ok) return null;
    const value = score(x, y);
    if (value === null) return null;
    return { x, y, tool: tool.id, cost: check.cost, upkeep: UPKEEP[tool.kind] ?? 0, reason, value };
  }

  if (at) return evaluate(at.x, at.y);
  const [cx, cy] = townCenter(state);
  let best = null;
  let bestRank = -Infinity;
  let bestDistance = Infinity;
  for (let i = 0; i < CELL_COUNT; i++) {
    const [x, y] = xyOf(i);
    const candidate = evaluate(x, y);
    if (!candidate) continue;
    const distance = (x - cx) ** 2 + (y - cy) ** 2;
    const rank = minimize ? -candidate.value : candidate.value;
    if (rank > bestRank || (rank === bestRank && (
      distance < bestDistance || (distance === bestDistance && candidate.cost < best.cost)
    ))) {
      best = candidate;
      bestRank = rank;
      bestDistance = distance;
    }
  }
  return best;
}

export function recommendSite(state, advice, at = null) {
  const tool = toolById(advice?.tool);
  if (!tool || !isToolUnlocked(state, tool) || state.money < tool.cost) return null;
  if (tool.unique && state.kind.includes(tool.kind)) return null;
  if (advice.code === 'build_road' && tool.id === 'road') {
    const first = at ?? tutorialStep(state).cells[0];
    return first ? chooseSite(state, tool, { reason: 'starter', score: () => 0 }, first) : null;
  }
  if (advice.code === 'extend_road' && tool.id === 'road') {
    const served = roadServiceMask(state);
    const score = coverageScore((i) => isZone(state.kind[i]) && !served[i], ROAD_REACH);
    return chooseSite(state, tool, { reason: 'connect', score }, at);
  }
  if (tool.kind === KIND.POWER) {
    const score = nearbyCount((i) => state.kind[i] === KIND.RES, LAND.powerRadius);
    return chooseSite(state, tool, { reason: 'power', score, minimize: true }, at);
  }
  if (tool.kind === KIND.WATER) {
    return chooseSite(state, tool, { reason: 'water', score: () => UTILITY.waterPerTower }, at);
  }
  if (advice.code === 'need_school' && tool.kind === KIND.SCHOOL) {
    const educated = educationMask(state);
    const score = coverageScore(
      (i) => state.kind[i] === KIND.RES && state.level[i] > 0 && !educated[i],
      SERVICE[tool.kind].radius,
    );
    return chooseSite(state, tool, { reason: 'school', score }, at);
  }
  const hazard = ADVICE_HAZARDS[advice.code];
  if (hazard?.tool === tool.id) {
    const covered = hazard.cover(state);
    const active = advice.code === 'fire_active';
    const score = coverageScore(
      (i) => hazard.isTarget(state, i) && !covered[i] && (!active || state[hazard.spread.layer][i] > 0),
      SERVICE[tool.kind].radius,
    );
    return chooseSite(state, tool, { reason: active ? 'fire' : 'safety', score }, at);
  }
  if (advice.code === 'need_service' && SERVICE[tool.kind]) {
    const score = coverageScore((i) => {
      if (!isZone(state.kind[i])) return false;
      const [x, y] = xyOf(i);
      const info = inspectCell(state, x, y);
      return info.reason === 'low_value' && info.missing.includes(tool.id);
    }, SERVICE[tool.kind].radius);
    return chooseSite(state, tool, { reason: 'service', score }, at);
  }
  if (isZone(tool.kind)) {
    const served = roadServiceMask(state);
    if (tool.kind === KIND.IND) {
      const count = nearbyCount((i) => state.kind[i] === KIND.RES, LAND.industryRadius);
      const score = (x, y) => served[idx(x, y)] ? count(x, y) : null;
      return chooseSite(state, tool, { reason: 'industry', score, minimize: true }, at);
    }
    // 住宅的地價扣分只作用在住宅格，以一次計算評估所有原本空著的候選格。
    const prospect = tool.kind === KIND.RES
      ? { ...state, kind: state.kind.map((kind) => kind === KIND.NONE ? KIND.RES : kind) }
      : state;
    const landValue = computeLandValue(prospect);
    const score = (x, y) => {
      const i = idx(x, y);
      return served[i] ? landValue[i] : null;
    };
    return chooseSite(state, tool, { reason: 'zone', score }, at);
  }
  return null;
}

export function refreshSite(state, site) {
  const { advice } = site;
  if (!advise(state).some((a) => a.code === advice.code && a.tool === advice.tool)) return null;
  const current = recommendSite(state, advice, site);
  return current ? { ...current, advice } : null;
}
