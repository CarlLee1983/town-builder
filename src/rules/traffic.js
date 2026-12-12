import { KIND } from './kinds.js';
import { NEIGHBORS4, idx, inBounds } from './grid.js';
import { ACTOR_MAX, ACTOR_POP_PER } from './tuning.js';

export const actorCount = (pop) => Math.min(ACTOR_MAX, Math.floor(pop / ACTOR_POP_PER));

// 裝飾用的小人與小車：沿道路走，盡量不回頭，死路才折返。
export function nextRoadStep(state, [x, y], prev, rng) {
  const options = NEIGHBORS4
    .map(([dx, dy]) => [x + dx, y + dy])
    .filter(([nx, ny]) => inBounds(nx, ny) && state.kind[idx(nx, ny)] === KIND.ROAD);
  if (options.length === 0) return null;
  const ahead = options.filter(([nx, ny]) => !prev || nx !== prev[0] || ny !== prev[1]);
  const pool = ahead.length > 0 ? ahead : options;
  return pool[Math.floor(rng() * pool.length)];
}
