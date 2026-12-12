import { generateTerrain } from './terrain.js';
import { CELL_COUNT } from './grid.js';
import { SAVE_VERSION, START_MONEY, RELAXED_MONEY } from './tuning.js';

// 逐格的資料層；複製狀態時這些陣列都要換新的。
export const LAYERS = ['terrain', 'kind', 'level', 'burn', 'sick'];
const NEVER = -1000;

export function createState({ seed = 1, relaxed = false, terrain } = {}) {
  return {
    version: SAVE_VERSION,
    seed,
    relaxed,
    day: 0,
    money: relaxed ? RELAXED_MONEY : START_MONEY,
    rng: (seed ^ 0x5bd1e995) >>> 0,
    terrain: terrain?.slice() ?? generateTerrain(seed),
    kind: new Array(CELL_COUNT).fill(0),
    level: new Array(CELL_COUNT).fill(0),
    burn: new Array(CELL_COUNT).fill(0), // 剩餘燃燒天數
    sick: new Array(CELL_COUNT).fill(0), // 剩餘生病天數
    milestones: [],
    lastDisasterDay: NEVER,
  };
}

export function cloneState(state) {
  const next = { ...state, milestones: [...state.milestones] };
  for (const layer of LAYERS) next[layer] = state[layer].slice();
  return next;
}
