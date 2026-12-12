import { KIND, isZone } from './kinds.js';
import { deriveStats } from './economy.js';
import { serviceMask, healthMask } from './landvalue.js';
import { indexesWhere } from './grid.js';
import { FIRE, CRIME, ILLNESS } from './tuning.js';

const isCommercial = (kind) => kind === KIND.COM || kind === KIND.OFFICE;

// 三種災害的共同描述：誰是目標、誰的涵蓋能擋下、人口門檻、顧問建議蓋什麼工具。
// 有 spread 的災害（火災、疫病）是逐格計時、會蔓延、涵蓋內即解除、結束時有後果，由 spread.js 一併結算；
// 治安沒有逐格狀態，所以沒有 spread。
export const HAZARDS = {
  fire: {
    minPop: FIRE.minPop,
    tool: 'fire',
    isTarget: (state, i) => isZone(state.kind[i]) && state.level[i] > 0,
    cover: (state) => serviceMask(state, KIND.FIRE),
    spread: {
      layer: 'burn',
      duration: FIRE.burnDays,
      chance: FIRE.spreadChance,
      cleared: 'fire_out',
      ended: 'fire_destroyed',
      onEnd: (next, i) => {
        next.level[i] = 0;
      },
    },
  },
  crime: {
    minPop: CRIME.minPop,
    tool: 'police',
    isTarget: (state, i) => isCommercial(state.kind[i]) && state.level[i] > 0,
    cover: (state) => serviceMask(state, KIND.POLICE),
  },
  illness: {
    minPop: ILLNESS.minPop,
    tool: 'clinic',
    isTarget: (state, i) => state.kind[i] === KIND.RES && state.level[i] > 0,
    cover: healthMask,
    spread: {
      layer: 'sick',
      duration: ILLNESS.sickDays,
      chance: ILLNESS.spreadChance,
      cleared: 'illness_cured',
      ended: 'illness_end',
      onEnd: (next, i) => {
        next.level[i] = Math.max(0, next.level[i] - 1);
      },
    },
  },
};

// 悠閒模式不發生新災害；人口沒到門檻也不發生
export const isHazardActive = (state, hazard) => !state.relaxed && deriveStats(state).population >= hazard.minPop;

// 目標建築總數，以及其中沒被涵蓋的格子索引
export function targetCoverage(state, hazard) {
  const covered = hazard.cover(state);
  const targets = indexesWhere((i) => hazard.isTarget(state, i));
  return { total: targets.length, uncovered: targets.filter((i) => !covered[i]) };
}

// 每個候選目標每天各擲一次機率（合起來是 chancePerTarget × 數量），命中就隨機挑一個；沒命中回傳 null
export function rollVictim(rng, pool, chancePerTarget) {
  if (pool.length === 0 || rng() >= chancePerTarget * pool.length) return null;
  return pool[Math.floor(rng() * pool.length)];
}
