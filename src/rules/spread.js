import { indexesWhere, NEIGHBORS4, xyOf, idx, inBounds } from './grid.js';

// 四鄰裡可以被傳染的建築。要同時看 state 與 next：
// next 才知道同一輪稍早已毀壞或已傳染的格子；state 才知道哪些格子今天本來就在災害中，
// 剛結束或剛痊癒的格子今天不能再被後面的病灶傳回來。
function spreadTarget(state, next, i, covered, rng, { isTarget, spread }) {
  const [x, y] = xyOf(i);
  const { layer } = spread;
  const targets = NEIGHBORS4
    .map(([dx, dy]) => [x + dx, y + dy])
    .filter(([nx, ny]) => inBounds(nx, ny))
    .map(([nx, ny]) => idx(nx, ny))
    .filter((j) => isTarget(next, j) && state[layer][j] === 0 && next[layer][j] === 0 && !covered[j]);
  return targets.length > 0 ? targets[Math.floor(rng() * targets.length)] : null;
}

// 火災與疫病共用的每日結算：逐格倒數，涵蓋內的立刻解除，否則可能傳給一個鄰居，倒數到 0 時套用後果。
// 寫入呼叫端傳進來的 next（它自己複製的），回傳事件；結束的格子彙總成一個事件。
export function stepSpreading(state, next, rng, hazard) {
  const { layer, duration, chance, cleared, ended, onEnd } = hazard.spread;
  const covered = hazard.cover(state);
  const events = [];
  let endedCount = 0;

  for (const i of indexesWhere((j) => state[layer][j] > 0)) {
    if (covered[i]) {
      next[layer][i] = 0;
      const [x, y] = xyOf(i);
      events.push({ type: cleared, x, y });
      continue;
    }
    if (rng() < chance) {
      const target = spreadTarget(state, next, i, covered, rng, hazard);
      if (target !== null) next[layer][target] = duration;
    }
    next[layer][i] = state[layer][i] - 1;
    if (next[layer][i] === 0) {
      onEnd(next, i);
      endedCount++;
    }
  }
  if (endedCount > 0) events.push({ type: ended, count: endedCount });
  return events;
}
