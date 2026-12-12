import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES, DEFAULT_CATEGORY, toolsInCategory, categoryOf, shiftCategory, createUnlockTracker } from './toolGroups.js';
import { TOOLS } from '../rules/tools.js';
import { blankState } from '../rules/fixtures.js';

const ids = (category) => toolsInCategory(category).map((t) => t.id);
const withMilestones = (state, milestones) => ({ ...state, milestones });

test('分類頁籤依序是分區、民生、安全、基礎建設、地標', () => {
  assert.deepEqual(CATEGORIES.map((c) => c.id), ['zone', 'civic', 'safety', 'infra', 'landmark']);
  assert.deepEqual(CATEGORIES.map((c) => c.name), ['分區', '民生', '安全', '基礎建設', '地標']);
  assert.equal(DEFAULT_CATEGORY, 'infra');
});

test('每個分類的工具照工具表順序，拆除不在任何分類裡', () => {
  assert.deepEqual(ids('zone'), ['res', 'com', 'office', 'ind']);
  assert.deepEqual(ids('civic'), ['park', 'market', 'school', 'library']);
  assert.deepEqual(ids('safety'), ['clinic', 'hospital', 'fire', 'police']);
  assert.deepEqual(ids('infra'), ['road', 'power', 'water', 'station']);
  assert.deepEqual(ids('landmark'), ['cityhall', 'plaza']);
  const grouped = CATEGORIES.flatMap((c) => ids(c.id));
  assert.equal(grouped.length, TOOLS.length - 1);
  assert.equal(grouped.includes('bulldoze'), false);
});

test('工具所屬分類；拆除沒有分類', () => {
  assert.equal(categoryOf('road'), 'infra');
  assert.equal(categoryOf('hospital'), 'safety');
  assert.equal(categoryOf('bulldoze'), null);
});

test('Q／E 切換分類會頭尾相接', () => {
  assert.equal(shiftCategory('civic', 1), 'safety');
  assert.equal(shiftCategory('civic', -1), 'zone');
  assert.equal(shiftCategory('landmark', 1), 'zone');
  assert.equal(shiftCategory('zone', -1), 'landmark');
});

// 平衡調整會改變哪個里程碑解鎖哪些工具，所以從工具表取出預期的分類，並確認它們不是空的
const groupsUnlockedBy = (milestone) => [...new Set(TOOLS.filter((t) => t.unlock === milestone).map((t) => t.group))].sort();

test('解鎖追蹤：第一次看到的狀態是基準，之後新解鎖的工具讓所屬分類標「新」', () => {
  const settlement = groupsUnlockedBy('settlement');
  const village = groupsUnlockedBy('village');
  assert.ok(settlement.length >= 2 && village.length >= 2);
  const tracker = createUnlockTracker();
  tracker.update(blankState());
  assert.deepEqual([...tracker.freshCategories()], []);
  tracker.update(withMilestones(blankState(), ['settlement']));
  assert.deepEqual([...tracker.freshCategories()].sort(), settlement);
  // 同一份狀態再看一次不會多標
  tracker.update(withMilestones(blankState(), ['settlement']));
  assert.deepEqual([...tracker.freshCategories()].sort(), settlement);
  tracker.dismiss(settlement[0]);
  assert.deepEqual([...tracker.freshCategories()].sort(), settlement.slice(1));
  // 下一個里程碑又解鎖新工具：已被消掉的分類再度標新
  tracker.update(withMilestones(blankState(), ['settlement', 'village']));
  assert.deepEqual([...tracker.freshCategories()].sort(), [...new Set([...settlement.slice(1), ...village])].sort());
});

test('解鎖追蹤：換一局（reset）後以新狀態為基準，讀進來的舊進度不標新', () => {
  const tracker = createUnlockTracker();
  tracker.update(blankState());
  tracker.update(withMilestones(blankState(), ['settlement']));
  tracker.reset();
  assert.deepEqual([...tracker.freshCategories()], []);
  tracker.update(withMilestones(blankState(), ['settlement', 'village', 'town']));
  assert.deepEqual([...tracker.freshCategories()], []);
});
