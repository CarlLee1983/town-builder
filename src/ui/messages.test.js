import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  eventMessage, formatMoney, formatNet, formatDay, adviceText, adviceEntries, hoverLines, reasonText, buildFailText, unlockText,
  formatUsage, resourceLines, demandText, netLines, tutorialText, startHelp, siteText, noSiteText,
} from './messages.js';
import { KIND, TERRAIN } from '../rules/kinds.js';
import { toolById } from '../rules/tools.js';
import { SERVICE, UTILITY, INCOME, MAP_W } from '../rules/tuning.js';
import { blankState, put } from '../rules/fixtures.js';
import { cloneState } from '../rules/state.js';
import { idx } from '../rules/grid.js';
import { inspectCell } from '../rules/inspect.js';
import { applyTool } from '../rules/build.js';

test('格子資訊在地價下一行只列適用的近水與湖岸加成', () => {
  const lake = blankState();
  const river = blankState();
  for (let y = 8; y < 20; y++) {
    for (let x = 10; x < 40; x++) lake.terrain[idx(x, y)] = TERRAIN.WATER;
    for (let x = 0; x < MAP_W; x++) river.terrain[idx(x, y)] = TERRAIN.WATER;
  }
  const hover = (state, y) => hoverLines(inspectCell(state, 16, y), null, null);
  assert.deepEqual(hover(lake, 7), ['草地', '地價 0.45', '近水 +0.10 · 湖岸 +0.05']);
  assert.deepEqual(hover(lake, 6), ['草地', '地價 0.40', '近水 +0.10']);
  assert.deepEqual(hover(river, 7), ['草地', '地價 0.40', '近水 +0.10']);
  assert.deepEqual(hover(river, 6), ['草地', '地價 0.40', '近水 +0.10']);
  assert.deepEqual(hover(lake, 5), ['草地', '地價 0.30']);
  const bridge = applyTool(lake, 'road', 16, 8);
  assert.equal(bridge.ok, true);
  assert.deepEqual(hover(bridge.state, 8), ['橋']);
  assert.deepEqual(hover(bridge.state, 7), ['草地', '地價 0.45', '近水 +0.10 · 湖岸 +0.05']);
});

test('金額與日期格式', () => {
  assert.equal(formatMoney(1234.6), '$1,235');
  assert.equal(formatNet(54.8), '+55/日');
  assert.equal(formatNet(-3.2), '−3/日');
  assert.equal(formatDay(30), '第 1 年 2 月 1 日');
});

test('事件訊息：里程碑列出解鎖的工具', () => {
  assert.equal(
    eventMessage({ type: 'milestone', id: 'village', name: '村莊', reward: 500, unlocks: ['school', 'police'] }).text,
    '達成「村莊」！獎金 $500，解鎖學校、警察局',
  );
  assert.equal(
    eventMessage({ type: 'milestone', id: 'metropolis', name: '大都會', reward: 500, unlocks: [] }).text,
    '達成「大都會」！獎金 $500',
  );
  assert.equal(eventMessage({ type: 'fire_destroyed', count: 2 }).text, '2 棟建築被大火燒毀');
  assert.throws(() => eventMessage({ type: 'nope' }), /未知的事件類型/);
});

test('災害事件的通知文字與語氣', () => {
  assert.deepEqual(eventMessage({ type: 'crime', x: 3, y: 4, loss: 40 }), { text: '治安事件：有店家遭竊，損失 $40（警察局涵蓋範圍內不會發生）', tone: 'bad' });
  assert.deepEqual(eventMessage({ type: 'illness_start', x: 1, y: 1 }), { text: '疫病！有住宅的居民生病了，附近沒有診所或醫院', tone: 'bad' });
  assert.deepEqual(eventMessage({ type: 'illness_cured', x: 1, y: 1 }), { text: '診所迅速治好了一場疫病', tone: 'good' });
  assert.deepEqual(eventMessage({ type: 'illness_end', count: 3 }), { text: '3 棟住宅因疫病退化了一級', tone: 'bad' });
});

test('每個顧問代碼都有一句說明要蓋什麼的提示', () => {
  const advice = (code, tool = null, extra = {}) => ({ code, tool, ...extra });
  assert.equal(adviceText(advice('build_road', 'road')), '先鋪一條路：選「道路」，在地圖上拖曳');
  assert.equal(adviceText(advice('zone_res', 'res')), '在路邊劃住宅區：選「住宅區」，沿著道路兩側拖曳');
  assert.equal(adviceText(advice('zone_com', 'com')), '居民需要工作，劃商業區：選「商業區」');
  assert.match(adviceText(advice('fire_active', 'fire')), /蓋消防局/);
  assert.equal(adviceText(advice('fire_active')), '有建築正在燃燒，只能等它燒完；人口 300 解鎖消防局，之後就能撲滅火勢');
  assert.match(adviceText(advice('low_money')), /資金快見底/);
  assert.match(adviceText(advice('need_power', 'power')), /發電廠/);
  assert.match(adviceText(advice('need_water', 'water')), /水塔/);
  assert.match(adviceText(advice('extend_road', 'road')), /道路 2 格內/);
  assert.equal(adviceText(advice('more_res', 'res')), '居民想搬進來，但沒有空的住宅區了：再劃一些住宅區');
  assert.match(adviceText(advice('more_com', 'com')), /商業區/);
  assert.match(adviceText(advice('more_ind', 'ind')), /工業區/);
  assert.match(adviceText(advice('more_office', 'office')), /辦公區/);
  assert.match(adviceText(advice('need_school', 'school')), /學校/);
  assert.equal(adviceText(advice('need_service', 'market')), '有些建築地價不夠，升不了級：附近蓋市場可以提高地價');
  assert.match(adviceText(advice('need_police', 'police')), /警察局/);
  assert.match(adviceText(advice('need_clinic', 'clinic')), /診所/);
  assert.match(adviceText(advice('need_fire', 'fire')), /消防局/);
  assert.equal(adviceText(advice('grow', null, { milestone: 'village', remaining: 76 })), '再增加 76 人口就達成「村莊」：持續擴建，會有獎金並解鎖新設施');
  assert.throws(() => adviceText({ code: 'nope' }), /未知的顧問代碼/);
});

test('工具的解鎖文字取自里程碑人口', () => {
  assert.equal(unlockText(toolById('hospital')), '人口 600 解鎖');
  assert.equal(unlockText(toolById('plaza')), '人口 1000 解鎖');
});

test('建造失敗原因都有中文，包含市政廳只能一座', () => {
  assert.equal(buildFailText('unique'), '市政廳全圖只能蓋一座');
  assert.deepEqual(['out', 'locked', 'broke', 'occupied', 'water', 'nothing'].map(buildFailText), [
    '這裡不在地圖內',
    '這個工具還沒解鎖',
    '資金不足',
    '這格已經有東西了，先拆除',
    '不能蓋在水上（只有道路可以架橋）',
    '這裡沒有東西可以拆',
  ]);
});

test('格子資訊文字：類型、等級、地價、原因與建造費用', () => {
  const info = { kind: KIND.RES, terrain: TERRAIN.GRASS, level: 0, landValue: 0.3, burn: 0, reason: 'far', missing: [] };
  assert.deepEqual(hoverLines(info, { ok: true, cost: 15 }, toolById('res')), ['住宅區（空地）', '地價 0.30', '離道路太遠：要在道路 2 格內才會發展，把道路延伸過來', '住宅區 $15']);
  const bridge = { kind: KIND.ROAD, terrain: TERRAIN.WATER, level: 0, landValue: 0, reason: null, missing: [] };
  assert.deepEqual(hoverLines(bridge, { ok: false, reason: 'broke' }, toolById('res')), ['橋', '不能蓋：資金不足']);
  const hall = { kind: KIND.CITYHALL, terrain: TERRAIN.GRASS, level: 0, landValue: 0.5, reason: null, missing: [] };
  const { radius, value } = SERVICE[KIND.CITYHALL];
  assert.deepEqual(hoverLines(hall, null, null), [
    '市政廳', '地價 0.50', `全鎮稅收 +${Math.round((INCOME.cityHallBonus - 1) * 100)}%，全圖只能蓋一座`, `涵蓋半徑 ${radius} 格，範圍內地價 +${value}`,
  ]);
});

test('原因文字：缺電、缺水、地價不足會列出可以蓋的設施', () => {
  assert.equal(reasonText({ reason: 'burning', burn: 3 }), '火災中，3 天後燒毀');
  assert.equal(reasonText({ reason: 'sick', sick: 4 }), '疫病中，4 天後降一級：蓋診所或醫院，涵蓋內會立刻痊癒');
  assert.equal(reasonText({ reason: 'no_power' }), '電力不足，無法再升級：蓋發電廠');
  assert.equal(reasonText({ reason: 'no_water' }), '水量不足，無法再升級：蓋水塔');
  assert.equal(reasonText({ reason: 'far' }), '離道路太遠：要在道路 2 格內才會發展，把道路延伸過來');
  assert.equal(reasonText({ reason: 'low_value', missing: [] }), '地價不足，無法再升級');
  assert.equal(reasonText({ reason: 'low_value', missing: ['park', 'market'] }), '地價不足，無法再升級。附近缺：公園、市場');
  assert.equal(reasonText({ reason: 'low_value', missing: ['park', 'school', 'market', 'clinic'] }), '地價不足，無法再升級。附近缺：公園、學校、市場');
  assert.equal(reasonText({ reason: null }), null);
});

test('設施格的提示：作用與涵蓋半徑取自 tuning', () => {
  const at = (kind) => ({ kind, terrain: TERRAIN.GRASS, level: 0, landValue: 0.5, reason: null, missing: [] });
  const park = SERVICE[KIND.PARK];
  assert.deepEqual(hoverLines(at(KIND.PARK), null, null), [
    '公園', '地價 0.50', '提高地價，建築才升得到高等級', `涵蓋半徑 ${park.radius} 格，範圍內地價 +${park.value}`,
  ]);
  assert.equal(hoverLines(at(KIND.FIRE), null, null)[2], '範圍內起火會被撲滅，也能阻止火勢蔓延');
  assert.equal(hoverLines(at(KIND.POLICE), null, null)[2], '範圍內的商業與辦公不會被偷');
  assert.equal(hoverLines(at(KIND.CLINIC), null, null)[2], '範圍內的住宅不會染疫，生病的會立刻痊癒');
  assert.equal(hoverLines(at(KIND.SCHOOL), null, null)[2], '範圍內的居民算受教育人口（辦公區需要）');
  assert.equal(hoverLines(at(KIND.POWER), null, null)[2], `供應電力 ${UTILITY.powerPerPlant}，2 級以上的建築才耗電`);
  assert.equal(hoverLines(at(KIND.WATER), null, null).length, 3);
  assert.equal(hoverLines(at(KIND.ROAD), null, null).length, 2);
});

test('顧問清單：每筆附說明與可選取的工具；沒有工具的建議不附按鈕', () => {
  assert.deepEqual(adviceEntries(blankState()), [
    { advice: { code: 'build_road', tool: 'road' }, text: '先鋪一條路：選「道路」，在地圖上拖曳', toolId: 'road', toolName: '道路' },
    { advice: { code: 'zone_res', tool: 'res' }, text: '在路邊劃住宅區：選「住宅區」，沿著道路兩側拖曳', toolId: 'res', toolName: '住宅區' },
    { advice: { code: 'zone_com', tool: 'com' }, text: '居民需要工作，劃商業區：選「商業區」', toolId: 'com', toolName: '商業區' },
  ]);
  const burning = cloneState(put(blankState(), [[10, 10, KIND.ROAD], [11, 10, KIND.ROAD], [12, 9, KIND.RES, 1], [12, 11, KIND.COM]]));
  burning.burn[idx(12, 9)] = 3;
  const [first] = adviceEntries(burning);
  assert.deepEqual(first, { advice: { code: 'fire_active', tool: null }, text: '有建築正在燃燒，只能等它燒完；人口 300 解鎖消防局，之後就能撲滅火勢', toolId: null, toolName: null });
});

test('道路選址顯示金色標記的操作、建造費與精確的每日維護費', () => {
  const copy = siteText({ x: 8, y: 10, tool: 'road', reason: 'starter', cost: 10, upkeep: 0.05, value: 0 });
  assert.equal(copy.title, '建議選址 · 道路');
  assert.equal(copy.reason, '周圍有空地，可沿路劃設分區。');
  assert.equal(copy.cost, '建造 $10 · 維護 $0.05/日');
  assert.equal(copy.instruction, '點金色格建造，也可自行選址。');
});

test('無法建議住宅選址時提示先鋪路，資金不足時列出最低費用', () => {
  const advice = { code: 'zone_res', tool: 'res' };
  assert.equal(noSiteText(blankState(), advice), '請先鋪路，才能推薦有道路服務的住宅區用地。');
  assert.equal(noSiteText({ ...blankState(), money: 5 }, advice), '資金不足，住宅區至少需要 $15。');
});

test('水電用量／供給文字與說明', () => {
  assert.equal(formatUsage(12, 200), '12/200');
  assert.deepEqual(resourceLines('power', 12, 200), ['電力充足：用量 12／供給 200', `${UTILITY.minLevel} 級以上的建築才會耗電`]);
  assert.deepEqual(resourceLines('power', 250, 200), ['電力不足：用量 250／供給 200', '蓋發電廠增加供給，否則建築無法再升級']);
  assert.deepEqual(resourceLines('water', 9, 0), ['用水不足：用量 9／供給 0', '蓋水塔增加供給，否則建築無法再升級']);
});

test('需求說明：高、持平、過剩各一句可行動的話', () => {
  assert.equal(demandText('R', 0.8), '住宅需求高：劃更多住宅區');
  assert.equal(demandText('C', 0.31), '商業需求高：劃更多商業區，居民才有地方消費與工作');
  assert.equal(demandText('O', 0.5), '辦公需求高：劃更多辦公區（要有學校或圖書館培養受教育居民）');
  assert.equal(demandText('I', 1), '工業需求高：劃更多工業區，提供更多工作');
  assert.equal(demandText('R', 0.3), '住宅需求持平：目前供需大致平衡');
  assert.equal(demandText('C', -0.3), '商業需求持平：目前供需大致平衡');
  assert.equal(demandText('I', -0.31), '工業過剩：暫時不要再劃工業區');
});

test('每日淨收入明細：收入、維護費、淨收入', () => {
  assert.deepEqual(netLines({ income: 123.4, upkeep: 40.2, net: 83.2 }), ['收入 +123/日', '維護費 −40/日', '淨收入 +83/日']);
  assert.deepEqual(netLines({ income: 10, upkeep: 25, net: -15 }), ['收入 +10/日', '維護費 −25/日', '淨收入 −15/日']);
});

test('鋪路教學顯示本步目標、進度和可用工具', () => {
  const guide = tutorialText({ id: 'road', tool: 'road', count: 2, target: 5 });
  assert.equal(guide.step, '1 / 6');
  assert.equal(guide.progress, '2 / 5 格');
  assert.equal(guide.action, '選取道路');
  assert.match(guide.instruction, /自行選址/);

  const extension = tutorialText({ id: 'road', tool: 'road', count: 0, target: 1 });
  assert.equal(extension.progress, '0 / 1 格');
  assert.match(extension.instruction, /延長道路/);
});

test('收支教學顯示實際收入與維護費，讓玩家確認後再繼續', () => {
  const step = { id: 'finance', tool: null, count: 0, target: 1 };
  const guide = tutorialText(step, { income: 20, upkeep: 16, net: 4 });
  assert.equal(guide.step, '5 / 6');
  assert.equal(guide.action, '了解，繼續');
  assert.deepEqual(guide.finance, ['收入 +20/日', '維護費 −16/日', '淨收入 +4/日']);
  const opening = tutorialText(step, { income: 0.42, upkeep: 0.65, net: 0.42 - 0.65 });
  assert.deepEqual(opening.finance, ['收入 +0.42/日', '維護費 −0.65/日', '淨收入 −0.23/日']);
  const balanced = tutorialText(step, { income: 0.3, upkeep: 0.1 + 0.2, net: 0.3 - (0.1 + 0.2) });
  assert.deepEqual(balanced.finance, ['收入 +0.3/日', '維護費 −0.3/日', '淨收入 +0/日']);
});

test('成長教學顯示人口目標，提示沿路擴增住宅區並提供快轉', () => {
  const guide = tutorialText({ id: 'grow', tool: null, count: 24, target: 30 });
  assert.equal(guide.progress, '24 / 30 人');
  assert.match(guide.instruction, /沿道路多劃住宅區/);
  assert.equal(guide.action, '切到 3×');
});

test('操作說明提示怎麼進入移動模式及在建造時平移', () => {
  const help = startHelp.join(' ');
  assert.match(help, /規劃城鎮.*自由建設.*示範城鎮/);
  assert.match(help, /「移動模式」或按 Esc/);
  assert.match(help, /未選工具時，可用滑鼠左鍵或單指拖曳/);
  assert.match(help, /右鍵拖曳隨時可平移/);
});

test('操作說明列出能查看街廓和整張地圖的視野按鈕', () => {
  const help = startHelp.join(' ');
  assert.match(help, /「市區」回到城鎮附近/);
  assert.match(help, /「全景」查看整張地圖/);
});
