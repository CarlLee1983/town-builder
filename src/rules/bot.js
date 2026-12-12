// 確定性的新手玩家：每天照顧問的建議蓋東西，只用公開規則 API，不用顧問沒講的技巧。
// 用來量平衡：跟著顧問走的人，各里程碑什麼時候到、錢夠不夠、幸福度掉不掉。
import { advise } from './advisor.js';
import { applyTool } from './build.js';
import { tick } from './sim.js';
import { deriveStats } from './economy.js';
import { createState } from './state.js';
import { isToolUnlocked } from './milestones.js';
import { TOOLS, toolById } from './tools.js';
import { MILESTONES } from './tuning.js';
import { pickCenter, roadCells, zoneCells, utilityCell, facilityCell } from './botSites.js';

const DEFAULT_SAMPLE_EVERY = 50;
const MAX_ACTIONS_PER_DAY = 12;
const ROAD_BATCH = 6;
const ZONE_BATCH = { res: 6, com: 4, ind: 4, office: 3 }; // 一次拖出來的格數

const snapshot = (state) => {
  const s = deriveStats(state);
  return { day: state.day, pop: s.population, money: Math.round(state.money), net: Math.round(s.net * 10) / 10, happiness: Math.round(s.happiness * 10) / 10 };
};

// 依序蓋 cells（工具都是單格付費），蓋不下去（沒錢、被佔）就停；回傳新狀態，一格都沒蓋就是原狀態
function buildAll(state, toolId, cells) {
  let s = state;
  for (const [x, y] of cells) {
    const r = applyTool(s, toolId, x, y);
    if (!r.ok) break;
    s = r.state;
  }
  return s;
}

const extendRoad = (state, center) => buildAll(state, 'road', roadCells(state, center, ROAD_BATCH));

// 照一筆有工具的建議動手；做不到（沒錢、沒位置）就回傳原狀態
function follow(state, center, advice) {
  const tool = toolById(advice.tool);
  if (tool.id === 'road') return extendRoad(state, center);
  if (tool.id in ZONE_BATCH) {
    const cells = zoneCells(state, center, tool.kind, ZONE_BATCH[tool.id]);
    // 服務範圍內沒有空地了：新手會自然把路接出去，開出新的地
    return cells.length > 0 ? buildAll(state, tool.id, cells) : extendRoad(state, center);
  }
  if (tool.id === 'power' || tool.id === 'water') {
    const cell = utilityCell(state, center, tool.id);
    return buildAll(state, tool.id, cell ? [cell] : []);
  }
  const cell = facilityCell(state, center, advice, tool.kind);
  return buildAll(state, tool.id, cell ? [cell] : []);
}

const GROWTH_TOOLS = ['road', ...Object.keys(ZONE_BATCH)];

// 一天內反覆照建議做，直到沒事可做或到動作上限。蓋不起的建議跳過、改做下一筆：
// 新手不會為了存錢蓋一座上千元的設施而把便宜的擴建全停下來，便宜的做完了錢自然就存起來。
// 顧問說「資金快見底先別蓋新設施」時，只蓋道路與分區（會增加收入），不蓋要維護費的設施。
function playDay(state, center) {
  let s = state;
  for (let n = 0; n < MAX_ACTIONS_PER_DAY; n++) {
    const advices = advise(s);
    const frugal = advices.some((a) => a.code === 'low_money');
    const next = advices
      .filter((a) => a.tool && !(frugal && !GROWTH_TOOLS.includes(a.tool)))
      .map((a) => follow(s, center, a))
      .find((result) => result !== s);
    if (!next) return s;
    s = next;
  }
  return s;
}

// 已解鎖設施裡最貴的建造費；「錢是限制」的檢查用它當尺
const priciestUnlocked = (state) => Math.max(...TOOLS.filter((t) => isToolUnlocked(state, t)).map((t) => t.cost));

export function runBot({ seed, days, sampleEvery = DEFAULT_SAMPLE_EVERY }) {
  let state = createState({ seed });
  const center = pickCenter(state);
  const reached = {};
  const samples = [];
  let brokeStreak = 0;
  let longestBroke = 0;
  let maxMoneyRatio = 0;
  let minHappinessAfter100 = Infinity;
  for (let day = 1; day <= days; day++) {
    state = playDay(state, center);
    state = tick(state).state;
    const stats = deriveStats(state);
    for (const m of MILESTONES) {
      if (!(m.id in reached) && state.milestones.includes(m.id)) reached[m.id] = snapshot(state);
    }
    brokeStreak = state.money < 0 ? brokeStreak + 1 : 0;
    longestBroke = Math.max(longestBroke, brokeStreak);
    maxMoneyRatio = Math.max(maxMoneyRatio, state.money / priciestUnlocked(state));
    if (stats.population >= 100) minHappinessAfter100 = Math.min(minHappinessAfter100, stats.happiness);
    if (day % sampleEvery === 0) samples.push(snapshot(state));
  }
  return { seed, days, reached, samples, longestBroke, maxMoneyRatio, minHappinessAfter100, state };
}
