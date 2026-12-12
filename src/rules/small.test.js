import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatDate } from './calendar.js';
import { actorCount, nextRoadStep } from './traffic.js';
import { inspectCell } from './inspect.js';
import { blankState, put } from './fixtures.js';
import { KIND } from './kinds.js';
import { lineCells } from './grid.js';
import { cloneState } from './state.js';
import { idx } from './grid.js';

test('日期：一年 12 個月、每月 30 天，從第 1 年 1 月 1 日開始', () => {
  assert.deepEqual(formatDate(0), { year: 1, month: 1, dayOfMonth: 1 });
  assert.deepEqual(formatDate(29), { year: 1, month: 1, dayOfMonth: 30 });
  assert.deepEqual(formatDate(30), { year: 1, month: 2, dayOfMonth: 1 });
  assert.deepEqual(formatDate(359), { year: 1, month: 12, dayOfMonth: 30 });
  assert.deepEqual(formatDate(360), { year: 2, month: 1, dayOfMonth: 1 });
});

test('小人與小車數量隨人口，上限 40', () => {
  assert.equal(actorCount(0), 0);
  assert.equal(actorCount(59), 9);
  assert.equal(actorCount(5000), 40);
});

test('沿道路移動：優先不回頭，死路才折返，孤立路面沒有下一步', () => {
  const s = put(blankState(), [[1, 1, KIND.ROAD], [2, 1, KIND.ROAD], [3, 1, KIND.ROAD], [8, 8, KIND.ROAD]]);
  assert.deepEqual(nextRoadStep(s, [2, 1], [1, 1], () => 0), [3, 1]);
  assert.deepEqual(nextRoadStep(s, [3, 1], [2, 1], () => 0), [2, 1]);
  assert.equal(nextRoadStep(s, [8, 8], null, () => 0), null);
});

test('lineCells 把拖曳路徑補成連續格子', () => {
  assert.deepEqual(lineCells(0, 0, 3, 0), [[0, 0], [1, 0], [2, 0], [3, 0]]);
  assert.deepEqual(lineCells(2, 2, 2, 2), [[2, 2]]);
  const diag = lineCells(0, 0, 4, 2);
  assert.equal(diag.length, 5);
  assert.deepEqual(diag[4], [4, 2]);
});

// 水電放在遠處，避免 no_power / no_water 搶先成為原因
const grid = [[35, 20, KIND.POWER], [36, 20, KIND.WATER]];

test('格子資訊：離道路太遠、火災、最高級、發展中', () => {
  const base = put(blankState(), [[10, 10, KIND.ROAD], [11, 10, KIND.ROAD], [10, 12, KIND.RES], [10, 14, KIND.RES]]);
  assert.equal(inspectCell(base, 10, 14).reason, 'far');
  assert.equal(inspectCell(base, 10, 12).reason, 'growing');
  assert.equal(inspectCell(put(base, [[11, 12, KIND.RES, 3]]), 11, 12).reason, 'max');
  const f = cloneState(base);
  f.burn[idx(10, 12)] = 2;
  assert.equal(inspectCell(f, 10, 12).reason, 'burning');
  assert.equal(inspectCell(base, 10, 10).reason, null);
});

test('格子資訊：生病排在火災之後、離道路太遠之前，並帶剩餘天數', () => {
  const base = put(blankState(), [[10, 10, KIND.ROAD], [10, 12, KIND.RES, 1], [10, 17, KIND.RES, 1]]);
  const sick = cloneState(base);
  sick.sick[idx(10, 12)] = 4;
  sick.sick[idx(10, 17)] = 3;
  const info = inspectCell(sick, 10, 12);
  assert.equal(info.reason, 'sick');
  assert.equal(info.sick, 4);
  assert.equal(inspectCell(sick, 10, 17).reason, 'sick');
  sick.burn[idx(10, 12)] = 2;
  assert.equal(inspectCell(sick, 10, 12).reason, 'burning');
  assert.equal(inspectCell(base, 10, 12).sick, 0);
});

test('格子資訊：需求不足', () => {
  const noDemand = put(blankState(), [[10, 10, KIND.ROAD], [10, 12, KIND.COM]]);
  assert.equal(inspectCell(noDemand, 10, 12).reason, 'no_demand');
  const office = put(blankState(), [[10, 10, KIND.ROAD], [10, 12, KIND.OFFICE]]);
  assert.equal(inspectCell(office, 10, 12).reason, 'no_demand');
});

test('格子資訊：要升到 2 級以上才會缺電、缺水，缺電優先', () => {
  const cells = [[10, 10, KIND.ROAD], [10, 12, KIND.RES, 1], [11, 11, KIND.RES, 0], [30, 10, KIND.IND, 3], [13, 12, KIND.PARK], [10, 17, KIND.MARKET]];
  const dark = put(blankState(), cells);
  assert.equal(inspectCell(dark, 10, 12).reason, 'no_power');
  assert.equal(inspectCell(dark, 11, 11).reason, 'growing');
  assert.equal(inspectCell(put(dark, [grid[0]]), 10, 12).reason, 'no_water');
  assert.equal(inspectCell(put(dark, [grid[1]]), 10, 12).reason, 'no_power');
  assert.equal(inspectCell(put(dark, grid), 10, 12).reason, 'growing');
});

test('格子資訊：地價不足時列出尚未涵蓋、已解鎖的設施，依加成由大到小', () => {
  const poor = put(blankState(), [[10, 10, KIND.ROAD], [10, 12, KIND.RES, 1], [30, 10, KIND.IND, 3], ...grid]);
  const early = inspectCell(poor, 10, 12);
  assert.equal(early.reason, 'low_value');
  assert.equal(early.landValue < 0.45, true);
  // 開局只解鎖公園；其餘要里程碑
  assert.deepEqual(early.missing, ['park']);
  const all = { ...poor, milestones: ['settlement', 'village', 'town', 'borough', 'city'] };
  assert.deepEqual(inspectCell(all, 10, 12).missing, [
    'park', 'cityhall', 'plaza', 'school', 'hospital', 'market', 'station', 'library', 'clinic', 'fire', 'police',
  ]);
  // 已涵蓋的設施不再列出：市場 5 格內（+0.10）地價仍不到 0.45
  const covered = { ...put(poor, [[10, 17, KIND.MARKET]]), milestones: ['settlement'] };
  const info = inspectCell(covered, 10, 12);
  assert.equal(info.reason, 'low_value');
  assert.deepEqual(info.missing, ['park', 'clinic']);
});

test('格子資訊：只有地價不足才附 missing，其餘是空陣列', () => {
  const base = put(blankState(), [[10, 10, KIND.ROAD], [10, 12, KIND.RES]]);
  assert.deepEqual(inspectCell(base, 10, 12).missing, []);
});

test('格子資訊：工業區不受地價門檻限制', () => {
  const s = put(blankState(), [[10, 10, KIND.ROAD], [10, 12, KIND.IND, 1], [20, 20, KIND.RES, 3], ...grid]);
  assert.equal(inspectCell(s, 10, 12).reason, 'growing');
});
