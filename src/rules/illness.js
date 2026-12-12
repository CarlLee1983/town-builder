import { cloneState } from './state.js';
import { stepSpreading } from './spread.js';
import { HAZARDS, isHazardActive, rollVictim, targetCoverage } from './hazards.js';
import { xyOf } from './grid.js';
import { ILLNESS } from './tuning.js';

// 呼叫時 state.day 已是「今天」：先處理生病的格子，再擲新病例。
export function stepIllness(state, rng) {
  const next = cloneState(state);
  const events = stepSpreading(state, next, rng, HAZARDS.illness);

  if (isHazardActive(state, HAZARDS.illness)) {
    // 目標是涵蓋外的住宅；今天剛傳染、剛痊癒或剛結束的都不再算
    const pool = targetCoverage(next, HAZARDS.illness).uncovered.filter((i) => state.sick[i] === 0 && next.sick[i] === 0);
    const victim = rollVictim(rng, pool, ILLNESS.chancePerTarget);
    if (victim !== null) {
      next.sick[victim] = ILLNESS.sickDays;
      next.lastDisasterDay = state.day;
      const [x, y] = xyOf(victim);
      events.push({ type: 'illness_start', x, y });
    }
  }
  return { state: next, events };
}
