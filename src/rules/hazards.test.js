import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankState, put } from './fixtures.js';
import { HAZARDS, targetCoverage } from './hazards.js';
import { KIND } from './kinds.js';
import { idx } from './grid.js';

test('治安的目標是等級 ≥1 的商業與辦公，警察局半徑 8 內算涵蓋', () => {
  const s = put(blankState(), [
    [5, 5, KIND.COM, 1], [20, 5, KIND.COM, 2], [21, 5, KIND.OFFICE, 3], [22, 5, KIND.OFFICE, 0], [23, 5, KIND.RES, 3], [5, 13, KIND.POLICE],
  ]);
  const c = targetCoverage(s, HAZARDS.crime);
  assert.equal(c.total, 3);
  assert.deepEqual(c.uncovered, [idx(20, 5), idx(21, 5)]);
});

test('疫病的目標是等級 ≥1 的住宅，診所與醫院任一涵蓋就算（診所 5、醫院 10）', () => {
  const s = put(blankState(), [
    [5, 5, KIND.RES, 1], [20, 5, KIND.RES, 2], [30, 5, KIND.RES, 3], [30, 0, KIND.RES, 0], [5, 10, KIND.CLINIC], [30, 15, KIND.HOSPITAL],
  ]);
  const c = targetCoverage(s, HAZARDS.illness);
  assert.equal(c.total, 3);
  assert.deepEqual(c.uncovered, [idx(20, 5)]);
});

test('火災的目標是所有等級 ≥1 的分區建築，消防局半徑 8 內算涵蓋', () => {
  const s = put(blankState(), [
    [5, 5, KIND.RES, 1], [6, 5, KIND.COM, 1], [7, 5, KIND.OFFICE, 1], [8, 5, KIND.IND, 1], [9, 5, KIND.PARK], [10, 5, KIND.RES, 0], [20, 5, KIND.IND, 2], [7, 9, KIND.FIRE],
  ]);
  const c = targetCoverage(s, HAZARDS.fire);
  assert.equal(c.total, 5);
  assert.deepEqual(c.uncovered, [idx(20, 5)]);
});

test('各災害的人口門檻與對應工具', () => {
  assert.deepEqual(
    Object.entries(HAZARDS).map(([name, h]) => [name, h.minPop, h.tool]),
    [['fire', 350, 'fire'], ['crime', 150, 'police'], ['illness', 200, 'clinic']],
  );
});
