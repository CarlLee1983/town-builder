import { KIND } from './kinds.js';

// 地圖與時間
export const MAP_W = 60;
export const MAP_H = 40;
export const DAY_MS = 1200; // 1× 速度下一天的毫秒數
export const SPEEDS = [0, 1, 3];
export const AUTOSAVE_DAYS = 10;
export const DAYS_PER_MONTH = 30;
export const MONTHS_PER_YEAR = 12;
export const SAVE_VERSION = 4;
// 鍵名固定，版本只寫在內容裡：版本遞增後舊存檔才讀得到並被提示，而不是憑空消失
export const SAVE_KEY = 'town-builder:save';

// 地形
export const TREE_CHANCE = 0.06;
export const RIVER_AMPLITUDE = 5;
export const RIVER_WIDTH = 2;
export const RIVER_WIDE_CHANCE = 0.3;
export const LAKE_RIM = 3;
export const LAKE_MIN_WATER = Math.ceil(MAP_W * MAP_H * 0.15);
export const LAKE_MAX_WATER = Math.floor(MAP_W * MAP_H * 0.25);
export const LAKE_OPEN_WATER_SIDE = 6;
export const LAKE_BRIDGE_MIN_WATER = 2;
export const LAKE_BRIDGE_MAX_WATER = 5;
export const PREVIEW = { candidates: 16, timeoutMs: 2000, backupSeeds: { river: 41, lake: 41 } };
export const LAKE_SHAPE = {
  centerJitterX: 4.5,
  centerJitterY: 2.9,
  radiusX: 13.5,
  radiusY: 9.7,
  radiusVariationX: 2.4,
  radiusVariationY: 1.6,
  maxTilt: Math.PI / 6,
  shoreBend: 0.16,
  shoreBay: 0.09,
};

// 金錢：COST 以工具 id 為鍵（橋是道路鋪在水上的價錢）
export const START_MONEY = 2000;
export const RELAXED_MONEY = 10000;
export const COST = {
  road: 10, bridge: 40, res: 15, com: 20, office: 30, ind: 20,
  park: 40, market: 120, school: 200, library: 220,
  clinic: 150, hospital: 700, fire: 300, police: 220,
  power: 300, water: 150, station: 600, cityhall: 1500, plaza: 500, bulldoze: 3,
};
// 錢要是主要限制：收入刻意壓低，人口 1000 時每日淨收入只有二三十（用 bot.js 照顧問蓋實測）
export const INCOME = { perPop: 0.07, perComJob: 0.11, perIndJob: 0.095, perOffJob: 0.16, cityHallBonus: 1.1 };
// 每日維護費，以格子種類為鍵；沒列出的（分區）不收。
// 開局就蓋的道路、公園、水電、市場、診所收得輕，人口一百多時收入只有十幾，太重會虧到蓋不動東西；
// 後期才解鎖的大型設施收得重，這是後期錢花得掉的主要出口，不然收入會一路累積成幾十萬
export const UPKEEP = {
  [KIND.ROAD]: 0.05, [KIND.PARK]: 0.4, [KIND.MARKET]: 1, [KIND.SCHOOL]: 2, [KIND.LIBRARY]: 3,
  [KIND.CLINIC]: 1.5, [KIND.HOSPITAL]: 16, [KIND.FIRE]: 8, [KIND.POLICE]: 3,
  [KIND.POWER]: 1, [KIND.WATER]: 0.5, [KIND.STATION]: 12, [KIND.CITYHALL]: 24, [KIND.PLAZA]: 12,
};

// 分區與建築
export const MAX_LEVEL = 3;
export const ROAD_REACH = 2; // 分區離道路的曼哈頓距離上限
export const CAPACITY = {
  [KIND.RES]: [0, 6, 12, 24], // 1 級住宅人口多一點，開局不用靠公園就能攢到聚落
  [KIND.COM]: [0, 3, 8, 18],
  [KIND.OFFICE]: [0, 4, 12, 30],
  [KIND.IND]: [0, 4, 10, 22],
};
// 以「要升到的等級」為索引；工業區不受限。3 級要靠好幾種設施疊出來，是中後期人口成長的主要煞車
export const LEVEL_MIN_LAND_VALUE = [0, 0, 0.45, 0.82];

// 需求：商業、工業以人口為基準，辦公以受教育人口為基準；住宅看職缺、幸福度與車站
export const COM_JOBS_PER_POP = 0.35;
export const IND_JOBS_PER_POP = 0.4;
export const OFF_JOBS_PER_EDUCATED = 0.3;
export const DEMAND_MIN_TARGET = 6; // 目標職缺很少時的分母下限，避免需求一下衝到滿
// 沒有任何建築時也要能起步；也讓還沒有工作的小聚落需求仍為正
// 基準偏高是為了早期：那時職缺少、幸福度普通，住宅需求只有 0.4 多；後期幸福度高，需求本來就夾在 1
export const RES_DEMAND_BASE = 0.65;
export const RES_JOB_WEIGHT = 0.4;
export const RES_JOB_MIN_BASE = 20;
export const STATION_RES_DEMAND = 0.1;
export const STATION_RES_DEMAND_CAP = 2; // 超過兩座車站不再加成
export const GROW_CHANCE = 0.05;
export const DOWNGRADE_CHANCE = 0.05;

// 水電是全域容量，不看距離；用量依建築等級（索引 0–3），四種分區相同。
// 1 級建築不耗水電，讓沒蓋電廠水塔的開局也能起步；2 級以上才要供給。
export const UTILITY = {
  powerPerPlant: 200,
  waterPerTower: 150,
  power: [0, 0, 2, 5],
  water: [0, 0, 2, 4],
  minLevel: 2, // 升到這一級以上才需要水電
};

// 設施的涵蓋範圍（曼哈頓半徑）與對範圍內每一格的地價加成；同種多座不疊加。
// 消防局的半徑同時是火災的撲滅範圍。
export const SERVICE = {
  [KIND.PARK]: { radius: 3, value: 0.15 },
  [KIND.MARKET]: { radius: 5, value: 0.1 },
  [KIND.SCHOOL]: { radius: 6, value: 0.12 },
  [KIND.LIBRARY]: { radius: 5, value: 0.08 },
  [KIND.CLINIC]: { radius: 5, value: 0.08 },
  [KIND.HOSPITAL]: { radius: 10, value: 0.12 },
  [KIND.FIRE]: { radius: 8, value: 0.06 },
  [KIND.POLICE]: { radius: 8, value: 0.06 },
  [KIND.STATION]: { radius: 7, value: 0.1 },
  [KIND.CITYHALL]: { radius: 10, value: 0.15 },
  [KIND.PLAZA]: { radius: 5, value: 0.15 },
};
// 提供教育的設施：涵蓋內的住宅人口算「受教育人口」
export const EDUCATION_KINDS = [KIND.SCHOOL, KIND.LIBRARY];
// 提供醫療的設施：涵蓋內的住宅不會染疫，生病的格子立刻痊癒
export const HEALTH_KINDS = [KIND.CLINIC, KIND.HOSPITAL];

// 地價：設施加成在 SERVICE；這裡是地形與扣分。扣分只作用在住宅格。
export const LAND = {
  base: 0.3,
  water: 0.1,
  waterRadius: 2,
  lakeShore: 0.05,
  tree: 0.05,
  industry: -0.25,
  industryRadius: 3,
  power: -0.2,
  powerRadius: 4,
};

export const HAPPINESS = { landValue: 0.8, employment: 0.3, disasterPenalty: 0.25, disasterDays: 20, shortagePenalty: 0.15 };

// 里程碑；工具的解鎖指向這裡的 id，火災也從對應的人口門檻開始
export const MILESTONE_REWARD = 500;
export const MILESTONES = [
  { id: 'settlement', name: '聚落', pop: 30 },
  { id: 'village', name: '村莊', pop: 100 },
  { id: 'town', name: '小鎮', pop: 300 },
  { id: 'borough', name: '市鎮', pop: 600 },
  { id: 'city', name: '城市', pop: 1000 },
  { id: 'metropolis', name: '大都會', pop: 2500 },
];

// minPop 比消防局的解鎖人口（300）高一點，留給玩家蓋消防局的緩衝
export const FIRE = {
  minPop: 350,
  chancePerBuilding: 0.00015,
  burnDays: 4,
  spreadChance: 0.25,
};

// 治安：目標是警察局涵蓋外、等級 ≥1 的商業與辦公建築，損失依等級；不留逐格狀態
export const CRIME = { minPop: 150, chancePerTarget: 0.0006, lossPerLevel: 20 };

// 疫病：目標是診所與醫院涵蓋外、等級 ≥1 的住宅建築；病滿 sickDays 天後降一級
export const ILLNESS = { minPop: 200, chancePerTarget: 0.0003, sickDays: 6, spreadChance: 0.3 };

// 顧問：門檻都是「比例」或絕對值，讓提示在玩家真的需要時才出現
export const ADVISOR = {
  maxAdvice: 3,
  demand: 0.3, // 需求超過這個值、又沒有空地可劃，才提示多劃一些
  lowMoney: 200,
  // 建議蓋設施前，付完建造費、再扣掉它的維護費拖累後，資金要撐得過這麼多天的虧損；
  // 沒有這條時，照建議一座接一座蓋會把淨收入壓成負的，錢見底後就蓋不動任何東西
  runwayDays: 300,
  educatedShare: 0.5, // 受教育人口低於人口的這個比例，辦公區就發展不起來
  hazardMinPopShare: 0.7, // 人口到災害門檻的這個比例就先提醒
  uncoveredShare: 0.4,
};

// 裝飾用的小人與小車
export const ACTOR_MAX = 40;
export const ACTOR_POP_PER = 6;
