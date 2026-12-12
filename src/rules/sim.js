import { createRng } from './random.js';
import { growZones } from './growth.js';
import { stepFire } from './fire.js';
import { stepIllness } from './illness.js';
import { stepCrime } from './crime.js';
import { deriveStats } from './economy.js';
import { checkMilestones } from './milestones.js';

// 火災 → 疫病 → 治安：後面的災害看得到前面造成的損毀
const DISASTERS = [stepFire, stepIllness, stepCrime];

// 一個 tick 是一天：計時器（日期加一）→ 成長 → 火災 → 疫病 → 治安 → 收支 → 里程碑。
// 回傳 { state, events }，events 給介面做通知。
export function tick(state) {
  const rng = createRng(state.rng);
  let s = growZones({ ...state, day: state.day + 1 }, rng);
  const events = [];
  for (const step of DISASTERS) {
    const r = step(s, rng);
    s = r.state;
    events.push(...r.events);
  }
  s = { ...s, money: s.money + deriveStats(s).net };
  const m = checkMilestones(s);
  events.push(...m.events);
  return { state: { ...m.state, rng: rng.state() }, events };
}
