import { KIND, TERRAIN } from './kinds.js';
import { COST } from './tuning.js';
import { toolById } from './tools.js';
import { isToolUnlocked } from './milestones.js';
import { cloneState } from './state.js';
import { idx, inBounds } from './grid.js';

// 回傳 { ok: true, cost } 或 { ok: false, reason }。reason：
// out / locked / unique / broke / occupied / water / nothing
export function canBuild(state, toolId, x, y) {
  const tool = toolById(toolId);
  if (!inBounds(x, y)) return { ok: false, reason: 'out' };
  if (!isToolUnlocked(state, tool)) return { ok: false, reason: 'locked' };
  const i = idx(x, y);
  const onWater = state.terrain[i] === TERRAIN.WATER;
  const occupied = state.kind[i] !== KIND.NONE;
  let cost = tool.cost;
  if (tool.id === 'bulldoze') {
    if (!occupied && state.terrain[i] !== TERRAIN.TREE) return { ok: false, reason: 'nothing' };
  } else if (occupied) {
    return { ok: false, reason: 'occupied' };
  } else if (onWater) {
    if (tool.id !== 'road') return { ok: false, reason: 'water' };
    cost = COST.bridge;
  }
  if (tool.unique && state.kind.includes(tool.kind)) return { ok: false, reason: 'unique' };
  if (tool.id !== 'bulldoze' && (state.money < 0 || state.money < cost)) return { ok: false, reason: 'broke' };
  return { ok: true, cost };
}

function place(state, tool, x, y, cost) {
  const next = cloneState(state);
  const i = idx(x, y);
  next.money -= cost;
  if (tool.id === 'bulldoze') {
    if (next.kind[i] === KIND.NONE) next.terrain[i] = TERRAIN.GRASS;
    next.kind[i] = KIND.NONE;
    next.level[i] = 0;
    next.burn[i] = 0;
    next.sick[i] = 0;
  } else {
    if (next.terrain[i] === TERRAIN.TREE) next.terrain[i] = TERRAIN.GRASS;
    next.kind[i] = tool.kind;
    next.level[i] = 0;
  }
  return next;
}

export function applyTool(state, toolId, x, y) {
  const check = canBuild(state, toolId, x, y);
  if (!check.ok) return { state, ok: false, reason: check.reason };
  const next = place(state, toolById(toolId), x, y, check.cost);
  return { state: next, ok: true, cost: check.cost };
}

// 拖曳：已有東西的格子直接略過；沒錢或未解鎖就在該格停下。
export function applyToolPath(state, toolId, cells) {
  let current = state;
  let built = 0;
  let skipReason = null;
  for (const [x, y] of cells) {
    const r = applyTool(current, toolId, x, y);
    if (r.ok) {
      current = r.state;
      built++;
    } else if (r.reason === 'broke' || r.reason === 'locked') {
      return { state: current, built, reason: r.reason };
    } else {
      skipReason = r.reason;
    }
  }
  return { state: current, built, reason: built === 0 ? skipReason : null };
}
