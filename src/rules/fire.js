import { cloneState } from './state.js';
import { stepSpreading } from './spread.js';
import { HAZARDS, isHazardActive, rollVictim } from './hazards.js';
import { indexesWhere, xyOf, idx } from './grid.js';
import { FIRE } from './tuning.js';

// 起火點在消防局涵蓋內就當天撲滅，不留下火；否則開始燃燒。
export function startFire(state, x, y) {
  const i = idx(x, y);
  if (HAZARDS.fire.cover(state)[i]) return { state, events: [{ type: 'fire_out', x, y }] };
  const next = cloneState(state);
  next.burn[i] = FIRE.burnDays;
  next.lastDisasterDay = state.day;
  return { state: next, events: [{ type: 'fire_start', x, y }] };
}

// 呼叫時 state.day 已是「今天」：先處理正在燒的，再擲新火源。
export function stepFire(state, rng) {
  let next = cloneState(state);
  const events = stepSpreading(state, next, rng, HAZARDS.fire);

  if (isHazardActive(state, HAZARDS.fire)) {
    // 要看 next：同一輪剛燒毀的格子不能再被點燃
    const pool = indexesWhere((i) => HAZARDS.fire.isTarget(next, i) && next.burn[i] === 0);
    const victim = rollVictim(rng, pool, FIRE.chancePerBuilding);
    if (victim !== null) {
      const [x, y] = xyOf(victim);
      const started = startFire(next, x, y);
      next = started.state;
      events.push(...started.events);
    }
  }
  return { state: next, events };
}
