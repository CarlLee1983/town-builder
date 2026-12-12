import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOOLS, toolById } from './tools.js';
import { KIND, isZone, DEMAND_KEY } from './kinds.js';
import { MILESTONES, MILESTONE_REWARD, UPKEEP } from './tuning.js';

test('種類編號固定：存檔直接存這些數字', () => {
  assert.deepEqual(KIND, {
    NONE: 0, ROAD: 1, RES: 2, COM: 3, OFFICE: 4, IND: 5, PARK: 6, MARKET: 7, SCHOOL: 8, LIBRARY: 9,
    CLINIC: 10, HOSPITAL: 11, FIRE: 12, POLICE: 13, POWER: 14, WATER: 15, STATION: 16, CITYHALL: 17, PLAZA: 18,
  });
});

test('分區是住宅、商業、辦公、工業四種，各對應一個需求鍵', () => {
  const zones = Object.values(KIND).filter(isZone);
  assert.deepEqual(zones, [KIND.RES, KIND.COM, KIND.OFFICE, KIND.IND]);
  assert.deepEqual(zones.map((k) => DEMAND_KEY[k]), ['R', 'C', 'O', 'I']);
});

// [id, 名稱, group, 建造費, 每日維護, 解鎖里程碑]
const TABLE = [
  ['road', '道路', 'infra', 10, 0.05, null],
  ['res', '住宅區', 'zone', 15, 0, null],
  ['com', '商業區', 'zone', 20, 0, null],
  ['office', '辦公區', 'zone', 30, 0, 'town'],
  ['ind', '工業區', 'zone', 20, 0, null],
  ['park', '公園', 'civic', 40, 0.4, null],
  ['market', '市場', 'civic', 120, 1, 'settlement'],
  ['school', '學校', 'civic', 200, 2, 'village'],
  ['library', '圖書館', 'civic', 220, 3, 'town'],
  ['clinic', '診所', 'safety', 150, 1.5, 'settlement'],
  ['hospital', '醫院', 'safety', 700, 16, 'borough'],
  ['fire', '消防局', 'safety', 300, 8, 'town'],
  ['police', '警察局', 'safety', 220, 3, 'village'],
  ['power', '發電廠', 'infra', 300, 1, null],
  ['water', '水塔', 'infra', 150, 0.5, null],
  ['station', '車站', 'infra', 600, 12, 'borough'],
  ['cityhall', '市政廳', 'landmark', 1500, 24, 'town'],
  ['plaza', '廣場', 'landmark', 500, 12, 'city'],
  ['bulldoze', '拆除', 'edit', 3, 0, null],
];

test('工具表：順序、名稱、group、費用、維護、解鎖里程碑', () => {
  assert.deepEqual(TOOLS.map((t) => t.id), TABLE.map((r) => r[0]));
  for (const [id, name, group, cost, upkeep, unlock] of TABLE) {
    const tool = toolById(id);
    assert.equal(tool.name, name, id);
    assert.equal(tool.group, group, id);
    assert.equal(tool.cost, cost, id);
    assert.equal(tool.unlock, unlock, id);
    assert.equal(UPKEEP[tool.kind] ?? 0, upkeep, id);
  }
});

test('只有分區、道路、拆除可以拖曳，其餘單點', () => {
  assert.deepEqual(TOOLS.filter((t) => t.drag).map((t) => t.id), ['road', 'res', 'com', 'office', 'ind', 'bulldoze']);
});

test('里程碑：人口門檻與名稱，獎金各 $500', () => {
  assert.deepEqual(MILESTONES.map((m) => [m.id, m.name, m.pop]), [
    ['settlement', '聚落', 30], ['village', '村莊', 100], ['town', '小鎮', 300],
    ['borough', '市鎮', 600], ['city', '城市', 1000], ['metropolis', '大都會', 2500],
  ]);
  assert.equal(MILESTONE_REWARD, 500);
  const ids = MILESTONES.map((m) => m.id);
  assert.ok(TOOLS.every((t) => t.unlock === null || ids.includes(t.unlock)));
});
