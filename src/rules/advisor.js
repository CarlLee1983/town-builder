import { KIND, isZone, DEMAND_KEY } from './kinds.js';
import { deriveStats } from './economy.js';
import { roadServiceMask } from './growth.js';
import { inspectCell } from './inspect.js';
import { utilityBlockers } from './utilities.js';
import { isToolUnlocked } from './milestones.js';
import { TOOLS, toolById } from './tools.js';
import { HAZARDS, targetCoverage } from './hazards.js';
import { indexesWhere, xyOf } from './grid.js';
import { MILESTONES, ADVISOR, UPKEEP } from './tuning.js';

const advice = (code, tool = null, extra = {}) => ({ code, tool, ...extra });
const unlocked = (state, toolId) => isToolUnlocked(state, toolById(toolId));
const zoneCells = (state) => indexesWhere((i) => isZone(state.kind[i]));
const hasKind = (state, kind) => state.kind.includes(kind);

const UTILITY_ADVICE = { no_power: ['need_power', 'power'], no_water: ['need_water', 'water'] };

// 需求高但沒有空地可劃的分區，依顧問優先序（住宅、商業、工業、辦公）
const MORE_ZONES = [
  [KIND.RES, 'more_res'],
  [KIND.COM, 'more_com'],
  [KIND.IND, 'more_ind'],
  [KIND.OFFICE, 'more_office'],
];

// 住宅區、商業區的第一塊由 zone_res、zone_com 提示，more_* 只在已經有這種分區之後才說
const FIRST_ZONE_ADVICE = [KIND.RES, KIND.COM];

// 這個種類在道路服務範圍內有沒有還沒蓋的空地
function hasServedVacancy(state, kind) {
  const served = roadServiceMask(state);
  return indexesWhere((i) => state.kind[i] === kind && state.level[i] === 0 && served[i]).length > 0;
}

// 蓋得起而且養得起：付完建造費後，新設施的維護費拖累淨收入，剩下的資金要撐得過 runwayDays 天的虧損。
// 否則新手照著建議一座接一座蓋，維護費把淨收入壓成負的，錢一路見底、再也蓋不動任何東西
function affordable(state, toolId) {
  const tool = toolById(toolId);
  return state.money - tool.cost + (deriveStats(state).net - (UPKEEP[tool.kind] ?? 0)) * ADVISOR.runwayDays >= 0;
}

function needService(state) {
  const tally = new Map();
  for (const i of zoneCells(state)) {
    const [x, y] = xyOf(i);
    const info = inspectCell(state, x, y);
    const tool = info.reason === 'low_value' ? info.missing.find((id) => affordable(state, id)) : undefined;
    if (tool) tally.set(tool, (tally.get(tool) ?? 0) + 1);
  }
  // sort 是穩定的：次數相同時，先出現（工具列順序）的工具在前
  const [best] = [...tally].sort((a, b) => b[1] - a[1]);
  return best ? [advice('need_service', best[0])] : [];
}

// 治安、疫病、火災：人口快到門檻、對應工具已解鎖、目標建築大半沒被涵蓋
function needSafety(state, population) {
  return [['crime', 'need_police'], ['illness', 'need_clinic'], ['fire', 'need_fire']]
    .filter(([name]) => {
      const hazard = HAZARDS[name];
      if (population < hazard.minPop * ADVISOR.hazardMinPopShare || !unlocked(state, hazard.tool) || !affordable(state, hazard.tool)) return false;
      const { total, uncovered } = targetCoverage(state, hazard);
      return total > 0 && uncovered.length / total > ADVISOR.uncoveredShare;
    })
    .map(([name, code]) => advice(code, HAZARDS[name].tool));
}

function growAdvice(state, population) {
  const next = MILESTONES.find((m) => !state.milestones.includes(m.id));
  if (!next) return [];
  return [advice('grow', null, { milestone: next.id, remaining: Math.max(0, next.pop - population) })];
}

// 依優先序排列的規則；每條回傳 0 到多筆建議，advise 湊滿上限就停，後面昂貴的規則不用算。
const RULES = [
  (s) => (hasKind(s, KIND.ROAD) ? [] : [advice('build_road', 'road')]),
  (s) => (hasKind(s, KIND.RES) ? [] : [advice('zone_res', 'res')]),
  (s) => (hasKind(s, KIND.COM) ? [] : [advice('zone_com', 'com')]),
  (s) => (s.burn.some((d) => d > 0) ? [advice('fire_active', unlocked(s, 'fire') ? 'fire' : null)] : []),
  (s) => {
    const { net } = deriveStats(s);
    return net < 0 && s.money < ADVISOR.lowMoney ? [advice('low_money')] : [];
  },
  (s) => {
    const stats = deriveStats(s);
    if (stats.buildings === 0) return [];
    return utilityBlockers(stats, 1).map((blocker) => advice(...UTILITY_ADVICE[blocker]));
  },
  (s) => {
    const served = roadServiceMask(s);
    return zoneCells(s).some((i) => !served[i]) ? [advice('extend_road', 'road')] : [];
  },
  (s) => {
    const { demand } = deriveStats(s);
    return MORE_ZONES
      .filter(([kind]) => demand[DEMAND_KEY[kind]] > ADVISOR.demand)
      .filter(([kind]) => hasKind(s, kind) || !FIRST_ZONE_ADVICE.includes(kind))
      .map(([kind, code]) => [TOOLS.find((t) => t.kind === kind).id, code])
      .filter(([toolId]) => unlocked(s, toolId))
      .filter(([toolId]) => !hasServedVacancy(s, toolById(toolId).kind))
      .map(([toolId, code]) => advice(code, toolId));
  },
  (s) => {
    const { educatedPop, population } = deriveStats(s);
    return unlocked(s, 'office') && educatedPop < population * ADVISOR.educatedShare && affordable(s, 'school') ? [advice('need_school', 'school')] : [];
  },
  needService,
  (s) => needSafety(s, deriveStats(s).population),
  (s) => growAdvice(s, deriveStats(s).population),
];

const cache = new WeakMap();

// 純函式：依優先序回傳最多 maxAdvice 筆 { code, tool }，tool 是建議的工具 id 或 null。
// 顧問每次畫面更新都會問，狀態不可變，所以同一份狀態的答案可以快取（deriveStats 同理）。
export function advise(state) {
  let result = cache.get(state);
  if (!result) {
    const collected = [];
    for (const rule of RULES) {
      collected.push(...rule(state));
      if (collected.length >= ADVISOR.maxAdvice) break;
    }
    result = Object.freeze(collected.slice(0, ADVISOR.maxAdvice));
    cache.set(state, result);
  }
  return result;
}
