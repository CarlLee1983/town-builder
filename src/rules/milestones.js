import { MILESTONES, MILESTONE_REWARD } from './tuning.js';
import { TOOLS } from './tools.js';
import { deriveStats } from './economy.js';
import { cloneState } from './state.js';

export function isToolUnlocked(state, tool) {
  return tool.unlock === null || state.milestones.includes(tool.unlock);
}

export function checkMilestones(state) {
  const pop = deriveStats(state).population;
  const reached = MILESTONES.filter((m) => pop >= m.pop && !state.milestones.includes(m.id));
  if (reached.length === 0) return { state, events: [] };
  const next = cloneState(state);
  const events = [];
  for (const m of reached) {
    next.milestones.push(m.id);
    next.money += MILESTONE_REWARD;
    events.push({
      type: 'milestone',
      id: m.id,
      name: m.name,
      reward: MILESTONE_REWARD,
      unlocks: TOOLS.filter((t) => t.unlock === m.id).map((t) => t.id),
    });
  }
  return { state: next, events };
}
