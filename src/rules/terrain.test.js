import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyTerrain, generateTerrain } from './terrain.js';
import { TERRAIN } from './kinds.js';
import { MAP_W, MAP_H } from './tuning.js';

const count = (t, v) => t.filter((c) => c === v).length;

test('地圖 60×40，同種子結果相同、不同種子不同', () => {
  const a = generateTerrain(5);
  assert.equal(a.length, 2400);
  assert.deepEqual(a, generateTerrain(5));
  assert.notDeepEqual(a, generateTerrain(6));
});

test('河流從最左橫越到最右，每欄至少兩格水', () => {
  for (const seed of [1, 2, 3, 99]) {
    const t = generateTerrain(seed);
    assert.equal(classifyTerrain(t), 'river');
    for (let x = 0; x < MAP_W; x++) {
      let water = 0;
      for (let y = 0; y < MAP_H; y++) if (t[y * MAP_W + x] === TERRAIN.WATER) water++;
      assert.ok(water >= 2, `seed ${seed} 第 ${x} 欄只有 ${water} 格水`);
    }
  }
});

test('樹零散分布：約 6%，不長在水上', () => {
  const t = generateTerrain(11);
  const trees = count(t, TERRAIN.TREE);
  assert.ok(trees > 100 && trees < 175, `樹數 ${trees}`);
  assert.ok(count(t, TERRAIN.WATER) > MAP_W * 2);
});
