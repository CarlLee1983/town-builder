import { KIND, DEMAND_KEY, isZone } from './kinds.js';
import { cloneState } from './state.js';
import { deriveStats, demandFor } from './economy.js';
import { requiredLandValue, educationMask } from './landvalue.js';
import { utilityBlocker } from './utilities.js';
import { coverageMask, indexesWhere } from './grid.js';
import { shuffled } from './random.js';
import { CAPACITY, UTILITY, ROAD_REACH, MAX_LEVEL, GROW_CHANCE, DOWNGRADE_CHANCE } from './tuning.js';

export function roadServiceMask(state) {
  return coverageMask(indexesWhere((i) => state.kind[i] === KIND.ROAD), ROAD_REACH);
}

const JOB_FIELD = { [KIND.COM]: 'comJobs', [KIND.OFFICE]: 'offJobs', [KIND.IND]: 'indJobs' };

// 每天每個分區格依需求、地價與水電容量擲骰升降級。逐格處理並隨時更新需求與水電用量，
// 避免一天內把需求或容量「超賣」。
export function growZones(state, rng) {
  const next = cloneState(state);
  const stats = deriveStats(state);
  const served = roadServiceMask(state);
  const educated = educationMask(state);
  const counts = {
    pop: stats.population, educatedPop: stats.educatedPop,
    comJobs: stats.comJobs, indJobs: stats.indJobs, offJobs: stats.offJobs, stations: stats.stations,
  };
  const utilities = {
    powerSupply: stats.powerSupply, powerDemand: stats.powerDemand,
    waterSupply: stats.waterSupply, waterDemand: stats.waterDemand,
  };
  let demand = stats.demand;

  const setLevel = (i, kind, level) => {
    const from = next.level[i];
    const delta = CAPACITY[kind][level] - CAPACITY[kind][from];
    if (kind === KIND.RES) {
      counts.pop += delta;
      if (educated[i]) counts.educatedPop += delta;
    } else {
      counts[JOB_FIELD[kind]] += delta;
    }
    utilities.powerDemand += UTILITY.power[level] - UTILITY.power[from];
    utilities.waterDemand += UTILITY.water[level] - UTILITY.water[from];
    next.level[i] = level;
    demand = demandFor(counts, stats.happiness);
  };

  for (const i of shuffled(rng, next.kind.length)) {
    const kind = next.kind[i];
    if (!isZone(kind)) continue;
    const level = next.level[i];
    const d = demand[DEMAND_KEY[kind]];
    if (d < 0) {
      if (level > 0 && rng() < DOWNGRADE_CHANCE * -d) setLevel(i, kind, level - 1);
    } else if (d > 0 && level < MAX_LEVEL && served[i] && next.burn[i] === 0 && next.sick[i] === 0) {
      const lv = stats.landValue[i];
      if (lv >= requiredLandValue(kind, level + 1) && !utilityBlocker(utilities, level) && rng() < GROW_CHANCE * d * (0.5 + lv)) {
        setLevel(i, kind, level + 1);
      }
    }
  }
  return next;
}
