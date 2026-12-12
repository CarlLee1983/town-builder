import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankState, put } from './fixtures.js';
import { advise } from './advisor.js';
import { cloneState } from './state.js';
import { KIND } from './kinds.js';
import { MILESTONES } from './tuning.js';
import { idx } from './grid.js';

const road = (x0, x1, y) => Array.from({ length: x1 - x0 + 1 }, (_, i) => [x0 + i, y, KIND.ROAD]);
const pairs = (s) => advise(s).map((a) => [a.code, a.tool]);
const codes = (s) => advise(s).map((a) => a.code);
// 水電放在遠處，不影響地價
const grid = [[35, 20, KIND.POWER], [36, 20, KIND.WATER]];
// 道路、一塊空的住宅區與商業區：前三條提示都不成立，也沒有任何需求缺口
const base = () => put(blankState(), [...road(10, 14, 10), [12, 9, KIND.RES], [12, 11, KIND.COM]]);
const withMilestones = (s, ids) => ({ ...s, milestones: ids });
const upTo = (id) => MILESTONES.slice(0, MILESTONES.findIndex((m) => m.id === id) + 1).map((m) => m.id);

test('1–3：沒有道路、住宅區、商業區時依序提示，最多 3 筆', () => {
  assert.deepEqual(advise(blankState()), [
    { code: 'build_road', tool: 'road' },
    { code: 'zone_res', tool: 'res' },
    { code: 'zone_com', tool: 'com' },
  ]);
  assert.deepEqual(pairs(put(blankState(), road(10, 14, 10))).slice(0, 2), [['zone_res', 'res'], ['zone_com', 'com']]);
  assert.deepEqual(pairs(put(blankState(), [...road(10, 14, 10), [12, 9, KIND.RES]]))[0], ['zone_com', 'com']);
  assert.deepEqual(pairs(put(blankState(), [...road(10, 14, 10), [12, 11, KIND.COM]]))[0], ['zone_res', 'res']);
});

test('8：還沒有住宅區或商業區時只提示 zone_*，不重複提示 more_*', () => {
  // 只有道路：住宅需求為正（0.5），但這時該說的是「劃第一塊住宅區」
  assert.deepEqual(codes(put(blankState(), road(10, 14, 10))), ['zone_res', 'zone_com', 'grow']);
  // 有人口、沒有商業區：商業需求高，同樣先說 zone_com
  const noShops = put(blankState(), [...road(10, 14, 10), [10, 9, KIND.RES, 3], ...grid]);
  assert.deepEqual(codes(noShops).slice(0, 2), ['zone_com', 'more_ind']);
  assert.equal(codes(noShops).includes('more_com'), false);
});

test('什麼都不缺時只剩 grow：下一個里程碑與還差的人口', () => {
  assert.deepEqual(advise(base()), [{ code: 'grow', tool: null, milestone: 'settlement', remaining: 30 }]);
  // 工業需求會隨人口出現，所以留一塊空的工業區，顧問才沒有別的話要說
  const grown = put(base(), [[12, 9, KIND.RES, 3], [13, 9, KIND.IND], ...grid]);
  assert.deepEqual(advise(grown), [{ code: 'grow', tool: null, milestone: 'settlement', remaining: 6 }]);
  assert.deepEqual(advise(withMilestones(grown, ['settlement'])), [{ code: 'grow', tool: null, milestone: 'village', remaining: 76 }]);
});

test('12：里程碑全部達成就不補 grow', () => {
  assert.deepEqual(advise(withMilestones(base(), MILESTONES.map((m) => m.id))), []);
});

test('4：有建築燃燒時提示；消防局解鎖前沒有建議工具', () => {
  const burning = cloneState(base());
  burning.burn[idx(12, 9)] = 3;
  assert.deepEqual(advise(burning)[0], { code: 'fire_active', tool: null });
  assert.deepEqual(advise(withMilestones(burning, upTo('town')))[0], { code: 'fire_active', tool: 'fire' });
  assert.equal(codes(base()).includes('fire_active'), false);
});

test('5：每日淨收入為負且資金低於 200 才提示', () => {
  assert.deepEqual(advise({ ...base(), money: 199 })[0], { code: 'low_money', tool: null });
  assert.equal(codes({ ...base(), money: 200 }).includes('low_money'), false);
  // 淨收入為正時，錢少也不提示
  const earning = put(base(), [[12, 9, KIND.RES, 3], [12, 11, KIND.COM, 3]]);
  assert.equal(codes({ ...earning, money: 50 }).includes('low_money'), false);
});

test('6：有建築缺電缺水時分別提示，兩者可同時出現；供應後消失', () => {
  const dark = put(base(), [[12, 9, KIND.RES, 1]]);
  assert.deepEqual(pairs(dark).slice(0, 2), [['need_power', 'power'], ['need_water', 'water']]);
  assert.deepEqual(pairs(put(dark, [grid[0]]))[0], ['need_water', 'water']);
  assert.deepEqual(pairs(put(dark, [grid[1]]))[0], ['need_power', 'power']);
  const lit = codes(put(dark, grid));
  assert.equal(lit.includes('need_power') || lit.includes('need_water'), false);
  // 只有空的分區還不算有建築
  assert.equal(codes(base()).includes('need_power'), false);
});

test('7：有分區格不在道路服務範圍內時提示延伸道路', () => {
  assert.deepEqual(advise(put(base(), [[30, 20, KIND.RES]]))[0], { code: 'extend_road', tool: 'road' });
  assert.equal(codes(base()).includes('extend_road'), false);
});

// 一棟 1 級住宅與商業、水電齊備：住宅需求為正，而且沒有空的住宅區
const full = () => put(blankState(), [...road(10, 14, 10), [12, 9, KIND.RES, 1], [12, 11, KIND.COM, 1], ...grid]);

test('8：住宅需求 > 0.3 且道路旁沒有空的住宅區，提示多劃住宅區；有空地就不提示', () => {
  assert.equal(pairs(full())[0].join(), 'more_res,res');
  assert.equal(codes(put(full(), [[11, 9, KIND.RES]])).includes('more_res'), false);
  // 空地不在道路服務範圍內不算
  assert.equal(codes(put(full(), [[30, 20, KIND.RES]])).includes('more_res'), true);
});

// 大量住宅、少量職缺：商業與工業需求都很高
const crowded = () => put(blankState(), [...road(10, 14, 10), ...[10, 11, 12, 13].map((x) => [x, 9, KIND.RES, 3]), [12, 11, KIND.COM, 3], ...grid]);

test('8：商業、工業、辦公需求高時各自提示，未解鎖的工具跳過', () => {
  // 工業區開局就能蓋；辦公區要小鎮
  assert.deepEqual(pairs(crowded()).slice(0, 2), [['more_com', 'com'], ['more_ind', 'ind']]);
  const village = withMilestones(crowded(), upTo('village'));
  assert.deepEqual(pairs(village).slice(0, 2), [['more_com', 'com'], ['more_ind', 'ind']]);
  const school = withMilestones(put(crowded(), [[12, 5, KIND.SCHOOL]]), upTo('town'));
  assert.deepEqual(pairs(school), [['more_com', 'com'], ['more_ind', 'ind'], ['more_office', 'office']]);});

test('9：辦公區解鎖後，受教育人口不到一半就提示蓋學校', () => {
  const town = withMilestones(crowded(), upTo('town'));
  assert.deepEqual(pairs(town), [['more_com', 'com'], ['more_ind', 'ind'], ['need_school', 'school']]);
  assert.equal(codes(withMilestones(put(crowded(), [[12, 5, KIND.SCHOOL]]), upTo('town'))).includes('need_school'), false);
  // 辦公區還沒解鎖時不提示
  assert.equal(codes(crowded()).includes('need_school'), false);
});

test('10：地價不足的格子裡，缺最多的設施排第一；沒有人缺就不提示', () => {
  assert.deepEqual(pairs(full()), [['more_res', 'res'], ['more_ind', 'ind'], ['need_service', 'park']]);
  assert.equal(codes(crowded()).includes('need_service'), false);
});

// 11 棟 3 級住宅（264 人）、6 棟商業與 5 棟工業都是 3 級，兩所學校涵蓋所有住宅，另留一塊住宅與辦公空地：除了安全之外沒有別的缺口
const mature = (extra = [], ids = upTo('town')) => withMilestones(put(blankState(), [
  ...road(0, 30, 10),
  ...Array.from({ length: 11 }, (_, i) => [i, 9, KIND.RES, 3]),
  ...Array.from({ length: 6 }, (_, i) => [i, 11, KIND.COM, 3]),
  ...Array.from({ length: 5 }, (_, i) => [6 + i, 11, KIND.IND, 3]),
  [11, 9, KIND.RES], [12, 11, KIND.OFFICE], [2, 7, KIND.SCHOOL], [8, 7, KIND.SCHOOL], ...grid, ...extra,
]), ids);
const POLICE = [3, 13, KIND.POLICE];
const CLINIC = [2, 8, KIND.CLINIC];
const FIRE_STATION = [5, 13, KIND.FIRE];

test('11：目標大半沒被涵蓋時，依治安、疫病、火災的順序提示', () => {
  assert.deepEqual(pairs(mature()), [['need_police', 'police'], ['need_clinic', 'clinic'], ['need_fire', 'fire']]);
});

test('11：對應設施涵蓋了大部分目標就不提示（未涵蓋比例 ≤ 0.4）', () => {
  assert.deepEqual(codes(mature([POLICE])), ['need_clinic', 'need_fire', 'grow']);
  assert.deepEqual(codes(mature([CLINIC])), ['need_police', 'need_fire', 'grow']);
  assert.deepEqual(codes(mature([FIRE_STATION])), ['need_police', 'need_clinic', 'grow']);
  assert.deepEqual(codes(mature([POLICE, CLINIC, FIRE_STATION])), ['grow']);
});

test('11：工具還沒解鎖不提示；人口離門檻還遠也不提示', () => {
  // 里程碑 村莊：警察局（村莊）與診所（聚落）已解鎖，消防局（小鎮）還沒
  assert.deepEqual(codes(mature([], upTo('village'))), ['need_police', 'need_clinic', 'grow']);
  assert.deepEqual(codes(mature([], [])), ['grow']);
  // 兩棟 3 級住宅只有 48 人，低於警察 105、診所 140、消防 245
  const small = withMilestones(put(blankState(), [...road(0, 30, 10), [0, 9, KIND.RES, 3], [1, 9, KIND.RES, 3], [0, 11, KIND.COM, 3], ...grid]), upTo('town'));
  assert.equal(codes(small).some((c) => c.startsWith('need_') && c !== 'need_school'), false);
});

test('10：全圖只能蓋一座的設施（市政廳）已經蓋了，就不再建議它，改建議下一個', () => {
  // 3 級住宅要地價 0.7，公園與學校只給到 0.57；市政廳蓋在涵蓋（半徑 10）以外。
  // 留著空的住宅區與工業區、學校涵蓋住宅，顧問才沒有別的話要說
  const town = (extra = []) => ({
    ...withMilestones(put(full(), [[12, 9, KIND.RES, 2], [12, 7, KIND.PARK], [12, 4, KIND.SCHOOL], [11, 9, KIND.RES], [13, 9, KIND.IND], ...extra]), upTo('city')),
    money: 20000,
  });
  assert.deepEqual(pairs(town()).find(([code]) => code === 'need_service'), ['need_service', 'cityhall']);
  assert.deepEqual(pairs(town([[1, 25, KIND.CITYHALL]])).find(([code]) => code === 'need_service'), ['need_service', 'plaza']);
});

test('10：養不起的設施不建議：付完建造費、再扣維護費拖累後，資金撐不過 300 天的虧損', () => {
  // 3 級住宅要地價 0.7，公園只給到 0.45；這個小鎮淨收入約 -0.58，公園（$40、維護 0.4）要資金 ≥ 40 + 0.98 × 300 = 334
  const needy = put(full(), [[12, 9, KIND.RES, 2], [11, 9, KIND.RES], [13, 9, KIND.IND]]);
  const needPark = (money) => pairs({ ...needy, money }).some(([code, tool]) => code === 'need_service' && tool === 'park');
  assert.equal(needPark(340), true);
  assert.equal(needPark(330), false);
});

test('11：安全設施也要養得起：淨收入扛不住維護費時，要有足夠的資金才建議', () => {
  // 在遠處加三座醫院（每座維護 16）：淨收入 33.76 - 48 = -14.24。
  // 診所（$150、維護 1.5）要資金 ≥ 150 + 15.74 × 300 = 4872，警察局（$220、維護 3）≥ 5392，消防局（$300、維護 8）≥ 6972
  const strained = (money) => ({ ...mature([[30, 25, KIND.HOSPITAL], [31, 25, KIND.HOSPITAL], [32, 25, KIND.HOSPITAL]]), money });
  assert.deepEqual(codes(strained(2000)), ['grow']);
  assert.deepEqual(codes(strained(6000)), ['need_police', 'need_clinic', 'grow']);
  assert.deepEqual(codes(strained(9000)), ['need_police', 'need_clinic', 'need_fire']);
});

test('不改動傳入的狀態，同一份狀態重複詢問得到同樣的答案', () => {
  const s = put(base(), [[12, 9, KIND.RES, 1]]);
  const before = JSON.stringify(s);
  const first = advise(s);
  assert.equal(JSON.stringify(s), before);
  assert.deepEqual(advise(s), first);
});

test('優先序：前面的規則先佔滿 3 筆，後面的規則不出現', () => {
  const s = put(blankState(), [[12, 9, KIND.RES, 1], [30, 20, KIND.COM]]);
  assert.deepEqual(codes(s), ['build_road', 'need_power', 'need_water']);
});
