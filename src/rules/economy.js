import { KIND, TERRAIN, isZone } from './kinds.js';
import { computeLandValue, educationMask } from './landvalue.js';
import {
  CAPACITY, INCOME, UPKEEP, HAPPINESS, LAND, UTILITY,
  COM_JOBS_PER_POP, IND_JOBS_PER_POP, OFF_JOBS_PER_EDUCATED, DEMAND_MIN_TARGET,
  RES_DEMAND_BASE, RES_JOB_WEIGHT, RES_JOB_MIN_BASE, STATION_RES_DEMAND, STATION_RES_DEMAND_CAP,
} from './tuning.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// counts: { pop, educatedPop, comJobs, indJobs, offJobs, stations }；happiness 0–100。
// 回傳 R/C/O/I 四個 -1 到 1 的需求。
export function demandFor({ pop, educatedPop, comJobs, indJobs, offJobs, stations }, happiness) {
  const jobGap = (comJobs + indJobs + offJobs - pop) / Math.max(RES_JOB_MIN_BASE, pop);
  const target = (base, perBase, jobs) => {
    const goal = base * perBase;
    return clamp((goal - jobs) / Math.max(DEMAND_MIN_TARGET, goal), -1, 1);
  };
  const stationBonus = STATION_RES_DEMAND * Math.min(stations, STATION_RES_DEMAND_CAP);
  return {
    R: clamp(RES_DEMAND_BASE + RES_JOB_WEIGHT * clamp(jobGap, -1, 1) + (happiness - 50) / 100 + stationBonus, -1, 1),
    C: target(pop, COM_JOBS_PER_POP, comJobs),
    O: target(educatedPop, OFF_JOBS_PER_EDUCATED, offJobs),
    I: target(pop, IND_JOBS_PER_POP, indJobs),
  };
}

// shortages：水、電各缺一種算 1，最多 2
export function happinessOf(avgLandValue, unemployment, day, lastDisasterDay, shortages) {
  const { landValue, employment, disasterPenalty, disasterDays, shortagePenalty } = HAPPINESS;
  const recent = Math.max(0, 1 - (day - lastDisasterDay) / disasterDays);
  const score = avgLandValue * landValue + (1 - unemployment) * employment - disasterPenalty * recent - shortagePenalty * shortages;
  return 100 * clamp(score, 0, 1);
}

// 分區種類 → 它提供的職缺欄位；住宅提供人口
const JOB_FIELD = { [KIND.COM]: 'comJobs', [KIND.OFFICE]: 'offJobs', [KIND.IND]: 'indJobs' };

function compute(state) {
  const landValue = computeLandValue(state);
  const educated = educationMask(state);
  const n = {
    pop: 0, educatedPop: 0, comJobs: 0, indJobs: 0, offJobs: 0,
    roads: 0, parks: 0, stations: 0, trees: 0, buildings: 0,
    plants: 0, towers: 0, powerDemand: 0, waterDemand: 0, upkeep: 0, cityHalls: 0,
  };
  let lvSum = 0;
  for (let i = 0; i < state.kind.length; i++) {
    const kind = state.kind[i];
    const level = state.level[i];
    n.upkeep += UPKEEP[kind] ?? 0;
    if (state.terrain[i] === TERRAIN.TREE) n.trees++;
    if (kind === KIND.ROAD) n.roads++;
    else if (kind === KIND.PARK) n.parks++;
    else if (kind === KIND.STATION) n.stations++;
    else if (kind === KIND.POWER) n.plants++;
    else if (kind === KIND.WATER) n.towers++;
    else if (kind === KIND.CITYHALL) n.cityHalls++;
    else if (isZone(kind) && level > 0) {
      n.buildings++;
      lvSum += landValue[i];
      n.powerDemand += UTILITY.power[level];
      n.waterDemand += UTILITY.water[level];
      const cap = CAPACITY[kind][level];
      if (kind === KIND.RES) {
        n.pop += cap;
        if (educated[i]) n.educatedPop += cap;
      } else {
        n[JOB_FIELD[kind]] += cap;
      }
    }
  }
  const jobs = n.comJobs + n.indJobs + n.offJobs;
  const powerSupply = n.plants * UTILITY.powerPerPlant;
  const waterSupply = n.towers * UTILITY.waterPerTower;
  const shortages = (n.powerDemand > powerSupply ? 1 : 0) + (n.waterDemand > waterSupply ? 1 : 0);
  const unemployment = n.pop > 0 ? Math.max(0, n.pop - jobs) / n.pop : 0;
  const avgLandValue = n.buildings > 0 ? lvSum / n.buildings : LAND.base;
  const happiness = happinessOf(avgLandValue, unemployment, state.day, state.lastDisasterDay, shortages);
  const gross = n.pop * INCOME.perPop + n.comJobs * INCOME.perComJob + n.indJobs * INCOME.perIndJob + n.offJobs * INCOME.perOffJob;
  const income = n.cityHalls > 0 ? gross * INCOME.cityHallBonus : gross;
  return {
    population: n.pop,
    educatedPop: n.educatedPop,
    comJobs: n.comJobs,
    indJobs: n.indJobs,
    offJobs: n.offJobs,
    jobs,
    roads: n.roads,
    parks: n.parks,
    stations: n.stations,
    trees: n.trees,
    buildings: n.buildings,
    powerSupply,
    powerDemand: n.powerDemand,
    waterSupply,
    waterDemand: n.waterDemand,
    unemployment,
    happiness,
    landValue,
    demand: demandFor({ pop: n.pop, educatedPop: n.educatedPop, comJobs: n.comJobs, indJobs: n.indJobs, offJobs: n.offJobs, stations: n.stations }, happiness),
    income,
    upkeep: n.upkeep,
    net: income - n.upkeep,
  };
}

// 狀態不可變，所以同一份狀態的統計可以放心快取。
const cache = new WeakMap();
export function deriveStats(state) {
  let stats = cache.get(state);
  if (!stats) {
    stats = compute(state);
    cache.set(state, stats);
  }
  return stats;
}
