import { isZone, DEMAND_KEY } from './kinds.js';
import { deriveStats } from './economy.js';
import { roadServiceMask } from './growth.js';
import { requiredLandValue, serviceMask, waterBonusesAt } from './landvalue.js';
import { utilityBlocker } from './utilities.js';
import { isToolUnlocked } from './milestones.js';
import { TOOLS } from './tools.js';
import { idx } from './grid.js';
import { MAX_LEVEL, SERVICE } from './tuning.js';

// reason 是給介面翻譯的代碼，依優先序：
// burning / sick / far / max / no_demand / no_power / no_water / low_value / growing
function zoneReason(state, stats, i) {
  const kind = state.kind[i];
  const level = state.level[i];
  if (state.burn[i] > 0) return 'burning';
  if (state.sick[i] > 0) return 'sick';
  if (!roadServiceMask(state)[i]) return 'far';
  if (level >= MAX_LEVEL) return 'max';
  if (stats.demand[DEMAND_KEY[kind]] <= 0) return 'no_demand';
  const blocker = utilityBlocker(stats, level);
  if (blocker) return blocker;
  if (stats.landValue[i] < requiredLandValue(kind, level + 1)) return 'low_value';
  return 'growing';
}

// 顧問會對每個地價不足的格子問一次，同一份狀態的涵蓋遮罩只算一次（狀態不可變，可以快取）
const maskCache = new WeakMap();
function cachedMask(state, kind) {
  let masks = maskCache.get(state);
  if (!masks) maskCache.set(state, (masks = new Map()));
  if (!masks.has(kind)) masks.set(kind, serviceMask(state, kind));
  return masks.get(kind);
}

// 這格還沒被涵蓋、而且玩家已解鎖的設施工具 id，地價加成大的排前面（同值照工具列順序）
function missingServices(state, i) {
  return TOOLS
    .filter((tool) => SERVICE[tool.kind] && isToolUnlocked(state, tool) && !(tool.unique && state.kind.includes(tool.kind)) && !cachedMask(state, tool.kind)[i])
    .sort((a, b) => SERVICE[b.kind].value - SERVICE[a.kind].value)
    .map((tool) => tool.id);
}

export function inspectCell(state, x, y) {
  const i = idx(x, y);
  const stats = deriveStats(state);
  const reason = isZone(state.kind[i]) ? zoneReason(state, stats, i) : null;
  return {
    x,
    y,
    terrain: state.terrain[i],
    kind: state.kind[i],
    level: state.level[i],
    landValue: stats.landValue[i],
    waterBonuses: waterBonusesAt(state.terrain, i),
    burn: state.burn[i],
    sick: state.sick[i],
    reason,
    missing: reason === 'low_value' ? missingServices(state, i) : [],
  };
}
