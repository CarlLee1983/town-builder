import { HAZARDS, isHazardActive, rollVictim, targetCoverage } from './hazards.js';
import { xyOf } from './grid.js';
import { CRIME } from './tuning.js';

// 治安事件只扣錢，不留逐格狀態：當天發生、當天結清。
export function stepCrime(state, rng) {
  if (!isHazardActive(state, HAZARDS.crime)) return { state, events: [] };
  const victim = rollVictim(rng, targetCoverage(state, HAZARDS.crime).uncovered, CRIME.chancePerTarget);
  if (victim === null) return { state, events: [] };
  const loss = CRIME.lossPerLevel * state.level[victim];
  const [x, y] = xyOf(victim);
  return {
    state: { ...state, money: state.money - loss, lastDisasterDay: state.day },
    events: [{ type: 'crime', x, y, loss }],
  };
}
