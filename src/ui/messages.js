// 給玩家看的文字：規則層只回傳代碼，翻成繁體中文都在這裡。
import { KIND, TERRAIN, isZone } from '../rules/kinds.js';
import { TOOLS, toolById } from '../rules/tools.js';
import { MILESTONES, ROAD_REACH, SERVICE, UTILITY, INCOME, ADVISOR, SPEEDS, STATION_RES_DEMAND_CAP, START_MONEY, RELAXED_MONEY } from '../rules/tuning.js';
import { advise } from '../rules/advisor.js';
import { formatDate } from '../rules/calendar.js';

export const formatMoney = (n) => `$${Math.round(n).toLocaleString('zh-TW')}`;

export function formatNet(net, digits = 0) {
  const scale = 10 ** digits;
  const value = Math.round(net * scale) / scale;
  return `${value >= 0 ? '+' : '−'}${perDay(value, digits)}`;
}

export function formatDay(day) {
  const { year, month, dayOfMonth } = formatDate(day);
  return `第 ${year} 年 ${month} 月 ${dayOfMonth} 日`;
}

const toolName = (id) => toolById(id).name;

// 事件 → { text, tone }；tone：good / bad / info
export function eventMessage(event) {
  switch (event.type) {
    case 'milestone': {
      const unlocks = event.unlocks.length > 0 ? `，解鎖${event.unlocks.map(toolName).join('、')}` : '';
      return { text: `達成「${event.name}」！獎金 $${event.reward}${unlocks}`, tone: 'good' };
    }
    case 'fire_start':
      return { text: '火災！有建築起火了，附近沒有消防局', tone: 'bad' };
    case 'fire_out':
      return { text: '消防局迅速撲滅了一場火警', tone: 'good' };
    case 'fire_destroyed':
      return { text: `${event.count} 棟建築被大火燒毀`, tone: 'bad' };
    case 'crime':
      return { text: `治安事件：有店家遭竊，損失 $${event.loss}（警察局涵蓋範圍內不會發生）`, tone: 'bad' };
    case 'illness_start':
      return { text: '疫病！有住宅的居民生病了，附近沒有診所或醫院', tone: 'bad' };
    case 'illness_cured':
      return { text: '診所迅速治好了一場疫病', tone: 'good' };
    case 'illness_end':
      return { text: `${event.count} 棟住宅因疫病退化了一級`, tone: 'bad' };
    default:
      throw new Error(`未知的事件類型：${event.type}`);
  }
}

const BUILD_FAIL = {
  out: '這裡不在地圖內',
  locked: '這個工具還沒解鎖',
  broke: '資金不足',
  occupied: '這格已經有東西了，先拆除',
  water: '不能蓋在水上（只有道路可以架橋）',
  nothing: '這裡沒有東西可以拆',
  unique: '市政廳全圖只能蓋一座',
};
export const buildFailText = (reason) => BUILD_FAIL[reason] ?? reason;

export function unlockText(tool) {
  const m = MILESTONES.find((x) => x.id === tool.unlock);
  return `人口 ${m.pop} 解鎖`;
}

// 顧問建議 → 一句話，說明要蓋什麼、為什麼。規則層只回傳代碼與工具 id。
const ADVICE_TEXT = {
  build_road: () => '先鋪一條路：選「道路」，在地圖上拖曳',
  zone_res: () => '在路邊劃住宅區：選「住宅區」，沿著道路兩側拖曳',
  zone_com: () => '居民需要工作，劃商業區：選「商業區」',
  fire_active: ({ tool }) => (tool
    ? '有建築正在燃燒：在附近蓋消防局，涵蓋範圍內的火會被撲滅'
    : `有建築正在燃燒，只能等它燒完；${unlockText(toolById('fire'))}消防局，之後就能撲滅火勢`),
  low_money: () => '資金快見底而且每天都在虧：先別蓋新設施，等稅收回來，或拆掉用不到的設施省維護費',
  need_power: () => '有建築需要電力才能再升級：蓋一座發電廠',
  need_water: () => '有建築需要水才能再升級：蓋一座水塔',
  extend_road: () => `有分區離道路太遠（要在道路 ${ROAD_REACH} 格內才會發展）：把道路延伸過去`,
  more_res: () => '居民想搬進來，但沒有空的住宅區了：再劃一些住宅區',
  more_com: () => '商業需求很高，但沒有空的商業區了：再劃一些商業區，居民才有地方消費與工作',
  more_ind: () => '工業需求很高，但沒有空的工業區了：再劃一些工業區，提供更多工作',
  more_office: () => '辦公需求很高，但沒有空的辦公區了：再劃一些辦公區',
  need_school: () => '辦公區需要受過教育的居民：在住宅附近蓋學校或圖書館',
  need_service: ({ tool }) => `有些建築地價不夠，升不了級：附近蓋${toolName(tool)}可以提高地價`,
  need_police: () => '很多商業與辦公建築不在警察局涵蓋範圍內，會被偷而損失資金：蓋警察局',
  need_clinic: () => '很多住宅不在診所或醫院涵蓋範圍內，疫病會蔓延並讓住宅退化：蓋診所',
  need_fire: () => '很多建築不在消防局涵蓋範圍內，起火會一路延燒：蓋消防局',
  grow: ({ milestone, remaining }) => {
    const m = MILESTONES.find((x) => x.id === milestone);
    return `再增加 ${remaining} 人口就達成「${m.name}」：持續擴建，會有獎金並解鎖新設施`;
  },
};

export function adviceText(advice) {
  const text = ADVICE_TEXT[advice.code];
  if (!text) throw new Error(`未知的顧問代碼：${advice.code}`);
  return text(advice);
}

// 顧問面板的每一筆：說明，加上能一鍵選取的工具（顧問只會建議已解鎖的工具，沒有工具就是 null）
export function adviceEntries(state) {
  return advise(state).map((advice) => ({
    advice, text: adviceText(advice), toolId: advice.tool, toolName: advice.tool ? toolName(advice.tool) : null,
  }));
}

export const advisorLabels = {
  title: '市政顧問',
  site: '查看選址',
  closeSite: '關閉',
};
export const siteExpiredText = '城鎮狀況已改變，請重新查看選址。';
export const advisorPickText = (name) => `選取${name}`;

const residentialImpact = (n) => n === 0 ? '不會影響現有住宅區的地價。' : `影響附近 ${n} 格住宅區的地價。`;
const SITE_REASONS = {
  starter: () => '周圍有空地，可沿路劃設分區。',
  connect: (n) => `讓 ${n} 格分區進入道路服務範圍，得以發展。`,
  zone: (value) => `在道路服務範圍內，優先選有利升級的高地價用地（此格 ${value.toFixed(2)}）。`,
  industry: residentialImpact,
  power: residentialImpact,
  water: (n) => `全鎮供水量增加 ${n}。`,
  school: (n) => `讓 ${n} 棟原本未受涵蓋的住宅獲得教育服務。`,
  safety: (n) => `新增 ${n} 棟建築的防護。`,
  fire: (n) => `可撲滅 ${n} 棟建築的火勢。`,
  service: (n) => `提高 ${n} 格地價不足的分區地價。`,
};

export function siteText(site) {
  return {
    title: `建議選址 · ${toolName(site.tool)}`,
    reason: SITE_REASONS[site.reason](site.value),
    cost: `建造 ${formatMoney(site.cost)} · 維護 $${perDay(site.upkeep, 2)}`,
    instruction: '點金色格建造，也可自行選址。',
  };
}

export function noSiteText(state, advice) {
  const tool = toolById(advice.tool);
  if (state.money < tool.cost) return `資金不足，${tool.name}至少需要 ${formatMoney(tool.cost)}。`;
  if (isZone(tool.kind)) {
    if (!state.kind.includes(KIND.ROAD)) return `請先鋪路，才能推薦有道路服務的${tool.name}用地。`;
    return `道路附近沒有合適的${tool.name}用地，可以先延伸道路。`;
  }
  return `目前找不到合適的${tool.name}選址。`;
}

// 狀態列的水電：用量／供給
export const formatUsage = (used, supply) => `${Math.round(used)}/${Math.round(supply)}`;

const RESOURCE = {
  power: { label: '電力', tool: 'power', verb: '耗電' },
  water: { label: '用水', tool: 'water', verb: '用水' },
};

export function resourceLines(kind, used, supply) {
  const { label, tool, verb } = RESOURCE[kind];
  const usage = `用量 ${Math.round(used)}／供給 ${Math.round(supply)}`;
  if (used > supply) return [`${label}不足：${usage}`, `蓋${toolName(tool)}增加供給，否則建築無法再升級`];
  return [`${label}充足：${usage}`, `${UTILITY.minLevel} 級以上的建築才會${verb}`];
}

// 需求條的說明：高於顧問的提示門檻就叫玩家多劃，低於負的門檻就是過剩
const DEMAND_INFO = {
  R: ['住宅', '劃更多住宅區'],
  C: ['商業', '劃更多商業區，居民才有地方消費與工作'],
  O: ['辦公', '劃更多辦公區（要有學校或圖書館培養受教育居民）'],
  I: ['工業', '劃更多工業區，提供更多工作'],
};

export function demandText(key, value) {
  const [name, action] = DEMAND_INFO[key];
  if (value > ADVISOR.demand) return `${name}需求高：${action}`;
  if (value < -ADVISOR.demand) return `${name}過剩：暫時不要再劃${name}區`;
  return `${name}需求持平：目前供需大致平衡`;
}

const perDay = (n, digits) => {
  const value = digits === 0 ? Math.round(n) : n;
  return `${Math.abs(value).toLocaleString('zh-TW', { maximumFractionDigits: digits })}/日`;
};

export const netLines = ({ income, upkeep, net }, digits = 0) => [
  `收入 +${perDay(income, digits)}`, `維護費 −${perDay(upkeep, digits)}`, `淨收入 ${formatNet(net, digits)}`,
];

export const TUTORIAL_SPEED = SPEEDS.at(-1);
export const tutorialLabels = {
  name: '新手教學',
  skip: '略過教學',
  progress: '本步進度',
  finance: '即時每日收支',
  fullSpeed: `目前 ${TUTORIAL_SPEED}×`,
};
export const tutorialCompleteText = '新手教學完成！恭喜小鎮迎來 30 位居民。接下來由市政顧問提供建議。';
export const mapControlLabels = {
  group: '地圖操作',
  move: '移動模式',
  zoomIn: '放大',
  zoomOut: '縮小',
  overview: '全景',
  district: '市區',
};
export const startHelp = [
  '規劃城鎮從住宅開始，自由建設先鋪路，示範城鎮由市政顧問帶你接手。',
  '點「建設」選取工具後，在地圖上點一下或拖曳建造。',
  `點選「${mapControlLabels.move}」或按 Esc 取消工具。未選工具時，可用滑鼠左鍵或單指拖曳地圖。右鍵拖曳隨時可平移。`,
  `用滾輪或雙指縮放，也可點選「${mapControlLabels.zoomIn}」或「${mapControlLabels.zoomOut}」。按「${mapControlLabels.overview}」查看整張地圖，按「${mapControlLabels.district}」回到城鎮附近。`,
  '快捷鍵：數字鍵選工具，Q／E 切換分類，空白鍵暫停。',
];

export const mapChoices = {
  river: { name: '河畔', detail: '河流橫越地圖，可架橋連接兩岸。' },
  lake: { name: '湖區', detail: '陸路環湖相通，直接臨湖的用地地價較高。' },
};
export const openingChoices = {
  planned: { name: '規劃城鎮', detail: '沿水岸預鋪道路，街廓用途由你決定。' },
  free: { name: '自由建設', detail: '從空地開始，自己鋪設第一條街。' },
  demo: { name: '示範城鎮', detail: '接手已有住宅、商店與公共設施的小鎮。' },
};
export const modeChoices = [
  { name: '一般', detail: `有災害 · 開局資金 ${formatMoney(START_MONEY)}` },
  { name: '悠閒', detail: `無新災害 · 開局資金 ${formatMoney(RELAXED_MONEY)}` },
];
export const selectionLabels = {
  title: '選擇地圖',
  types: '地圖類型',
  opening: '開局方式',
  mode: '經營模式',
  preview: '地圖預覽',
  overview: '看全圖',
  district: '看街廓',
  route: '看教學路線',
  water: '水域',
  woods: '樹林',
  land: '空地',
  road: '道路',
  guide: '五格教學路線',
  buildings: '建物與公園',
  reroll: '換一張',
  retry: '重試',
  useBackup: '查看備用地圖',
  backup: '備用地圖',
  back: '返回主選單',
  start: '開始',
  confirmTitle: '確定開始新局？',
  confirmWarning: '開局會離開進行中的城鎮。新局首次自動存檔成功後會覆寫既有存檔。',
  keep: '返回選圖',
  confirm: '確認開局',
};

export function previewStatus({ type, preview, busy, error }) {
  if (busy) return preview ? '正在尋找新地圖…' : `正在準備${mapChoices[type].name}預覽…`;
  if (error) return preview ? '找不到新地圖，仍可用目前的地圖開始' : `暫時找不到可開局的${mapChoices[type].name}`;
  return preview?.backup ? selectionLabels.backup : '';
}

const TUTORIAL_COPY = {
  road: ['鋪設道路', '在陸地上沿標示按住拖曳，鋪出相連的道路，也可自行選址。', '格'],
  res: ['劃設住宅區', `可沿標示分兩排拖曳。住宅區離道路 ${ROAD_REACH} 格內，居民才會搬入。`, '格'],
  com: ['劃設商業區', `在離道路 ${ROAD_REACH} 格內劃商業區，為居民提供工作。`, '格'],
  park: ['興建公園', '在住宅附近蓋公園，提高周邊地價。', '座'],
  finance: ['查看每日收支', '分區發展後會帶來收入，扣掉道路和設施的維護費，就是每日淨收入。'],
  grow: ['等待小鎮成長', `讓時間前進，居民會陸續搬入。沿道路多劃住宅區，切到 ${TUTORIAL_SPEED}× 可縮短等待。`, '人'],
};

export function tutorialText({ id, tool, count, target }, stats) {
  const [title, instruction, unit] = TUTORIAL_COPY[id];
  const steps = Object.keys(TUTORIAL_COPY);
  return {
    title,
    instruction: id === 'road' && target === 1 ? '延長道路，騰出更多能發展的路邊空地。' : instruction,
    step: `${steps.indexOf(id) + 1} / ${steps.length}`,
    progress: unit ? `${Math.min(count, target)} / ${target} ${unit}` : '',
    action: tool ? `選取${toolName(tool)}` : id === 'finance' ? '了解，繼續' : `切到 ${TUTORIAL_SPEED}×`,
    finance: id === 'finance' ? netLines(stats, 4) : [],
  };
}

export function kindName(info) {
  if (info.kind === KIND.NONE) return ['草地', '水面', '樹木'][info.terrain];
  if (info.kind === KIND.ROAD && info.terrain === TERRAIN.WATER) return '橋';
  return TOOLS.find((t) => t.kind === info.kind).name;
}

// 還沒涵蓋到這格的設施，最多列三個加成最大的（inspectCell 已依加成排序）
function lowValueText(missing) {
  const base = '地價不足，無法再升級';
  if (missing.length === 0) return base;
  return `${base}。附近缺：${missing.slice(0, 3).map(toolName).join('、')}`;
}

export function reasonText(info) {
  switch (info.reason) {
    case 'burning':
      return `火災中，${info.burn} 天後燒毀`;
    case 'sick':
      return `疫病中，${info.sick} 天後降一級：蓋診所或醫院，涵蓋內會立刻痊癒`;
    case 'far':
      return `離道路太遠：要在道路 ${ROAD_REACH} 格內才會發展，把道路延伸過來`;
    case 'max':
      return '已達最高等級';
    case 'no_demand':
      return '這類需求不足，暫時不會發展';
    case 'no_power':
      return '電力不足，無法再升級：蓋發電廠';
    case 'no_water':
      return '水量不足，無法再升級：蓋水塔';
    case 'low_value':
      return lowValueText(info.missing);
    case 'growing':
      return '發展中';
    default:
      return null;
  }
}

const FACILITY_ROLE = {
  [KIND.PARK]: '提高地價，建築才升得到高等級',
  [KIND.MARKET]: '提高地價，商業與居民生活所需',
  [KIND.SCHOOL]: '範圍內的居民算受教育人口（辦公區需要）',
  [KIND.LIBRARY]: '範圍內的居民算受教育人口（辦公區需要）',
  [KIND.CLINIC]: '範圍內的住宅不會染疫，生病的會立刻痊癒',
  [KIND.HOSPITAL]: '範圍內的住宅不會染疫，生病的會立刻痊癒',
  [KIND.FIRE]: '範圍內起火會被撲滅，也能阻止火勢蔓延',
  [KIND.POLICE]: '範圍內的商業與辦公不會被偷',
  [KIND.POWER]: `供應電力 ${UTILITY.powerPerPlant}，${UTILITY.minLevel} 級以上的建築才耗電`,
  [KIND.WATER]: `供應用水 ${UTILITY.waterPerTower}，${UTILITY.minLevel} 級以上的建築才用水`,
  [KIND.STATION]: `提高住宅需求（最多算 ${STATION_RES_DEMAND_CAP} 座）`,
  [KIND.CITYHALL]: `全鎮稅收 +${Math.round((INCOME.cityHallBonus - 1) * 100)}%，全圖只能蓋一座`,
  [KIND.PLAZA]: '提高地價，市民聚會的地方',
};

// 設施格：它的作用，加上涵蓋半徑與地價加成（道路與分區沒有）
function facilityLines(kind) {
  const role = FACILITY_ROLE[kind];
  if (!role) return [];
  const service = SERVICE[kind];
  return service ? [role, `涵蓋半徑 ${service.radius} 格，範圍內地價 +${service.value}`] : [role];
}

export function hoverLines(info, buildCheck, tool) {
  const level = info.reason !== null ? (info.level === 0 ? '（空地）' : ` Lv.${info.level}`) : '';
  const lines = [`${kindName(info)}${level}`];
  if (info.terrain !== TERRAIN.WATER) {
    lines.push(`地價 ${info.landValue.toFixed(2)}`);
    const { nearWater, lakeShore } = info.waterBonuses ?? {};
    const bonuses = [];
    if (nearWater) bonuses.push(`近水 +${nearWater.toFixed(2)}`);
    if (lakeShore) bonuses.push(`湖岸 +${lakeShore.toFixed(2)}`);
    if (bonuses.length) lines.push(bonuses.join(' · '));
  }
  const reason = reasonText(info);
  if (reason) lines.push(reason);
  lines.push(...facilityLines(info.kind));
  if (tool) lines.push(buildCheck.ok ? `${tool.name} $${buildCheck.cost}` : `不能${tool.id === 'bulldoze' ? '拆' : '蓋'}：${buildFailText(buildCheck.reason)}`);
  return lines;
}

export const hudLabels = {
  city: '市政',
  report: '城鎮概況',
  money: '資金',
  population: '人口',
  happiness: '幸福度',
  finance: '每日收支',
  resources: '水電供應',
  demand: '分區需求',
  time: '時間控制',
  pause: '暫停',
  speed: (value) => `${value} 倍速`,
  menu: '選單',
  build: '建設',
  done: '完成',
  advisor: '顧問',
  categories: '建設分類',
  adviceEmpty: '城鎮目前沒有新的建議。',
};
