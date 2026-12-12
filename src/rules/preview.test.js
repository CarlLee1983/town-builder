import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBackupPreview, buildPreview } from './preview.js';
import { TERRAIN } from './kinds.js';
import { createState } from './state.js';
import { tutorialStep } from './tutorial.js';

test('河畔開局保留預覽的每格地形和定向道路', () => {
  const preview = buildPreview('river', 41);
  const city = createState({ seed: 41, terrain: preview.terrain });
  assert.equal(preview.terrain.length, 2400);
  assert.deepEqual(city.terrain, preview.terrain);
  const original = createState({ seed: 41 }).terrain;
  assert.deepEqual(city.terrain.map((tile) => tile === TERRAIN.WATER), original.map((tile) => tile === TERRAIN.WATER));
  assert.deepEqual(preview.road, [32, 33, 34, 35, 36].map((x) => ({ x, y: 20 })));
  assert.deepEqual(tutorialStep(city).cells, preview.road);
  assert.equal(preview.plan, null);
  assert.equal(preview.backup, false);
});

test('湖區開局保留已驗證的地形和定向道路', () => {
  const preview = buildPreview('lake', 41);
  const city = createState({ seed: 41, relaxed: true, terrain: preview.terrain });
  assert.deepEqual(city.terrain, preview.terrain);
  assert.deepEqual(preview.road, [17, 18, 19, 20, 21].map((x) => ({ x, y: 20 })));
  assert.deepEqual(tutorialStep(city, false, preview.plan).cells, preview.road);
  assert.equal(preview.terrain.length, 2400);
  assert.equal(preview.backup, false);
});

test('備用湖區是可重現且經過相同開局檢查的地圖', () => {
  const backup = buildBackupPreview('lake');
  assert.deepEqual(backup, { ...buildPreview('lake', 41), backup: true });
  assert.deepEqual(backup, buildBackupPreview('lake'));
  assert.equal(buildBackupPreview('lake', () => false), null);
});
