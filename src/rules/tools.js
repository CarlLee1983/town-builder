import { KIND } from './kinds.js';
import { COST } from './tuning.js';

// 工具列的順序同時是數字鍵 1–9 的順序；unlock 指向 tuning.MILESTONES 的 id，null 是開局就有。
// group 讓介面分組；unique 的工具全圖只能蓋一座。
const tool = (id, name, kind, group, unlock, extra = {}) => ({ id, name, kind, group, cost: COST[id], unlock, drag: false, ...extra });

export const TOOLS = [
  tool('road', '道路', KIND.ROAD, 'infra', null, { drag: true }),
  tool('res', '住宅區', KIND.RES, 'zone', null, { drag: true }),
  tool('com', '商業區', KIND.COM, 'zone', null, { drag: true }),
  tool('office', '辦公區', KIND.OFFICE, 'zone', 'town', { drag: true }),
  tool('ind', '工業區', KIND.IND, 'zone', null, { drag: true }),
  tool('park', '公園', KIND.PARK, 'civic', null),
  tool('market', '市場', KIND.MARKET, 'civic', 'settlement'),
  tool('school', '學校', KIND.SCHOOL, 'civic', 'village'),
  tool('library', '圖書館', KIND.LIBRARY, 'civic', 'town'),
  tool('clinic', '診所', KIND.CLINIC, 'safety', 'settlement'),
  tool('hospital', '醫院', KIND.HOSPITAL, 'safety', 'borough'),
  tool('fire', '消防局', KIND.FIRE, 'safety', 'town'),
  tool('police', '警察局', KIND.POLICE, 'safety', 'village'),
  tool('power', '發電廠', KIND.POWER, 'infra', null),
  tool('water', '水塔', KIND.WATER, 'infra', null),
  tool('station', '車站', KIND.STATION, 'infra', 'borough'),
  tool('cityhall', '市政廳', KIND.CITYHALL, 'landmark', 'town', { unique: true }),
  tool('plaza', '廣場', KIND.PLAZA, 'landmark', 'city'),
  tool('bulldoze', '拆除', KIND.NONE, 'edit', null, { drag: true }),
];

export const toolById = (id) => TOOLS.find((t) => t.id === id);
