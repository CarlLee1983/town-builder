import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyToolPath } from './build.js';
import { blankState } from './fixtures.js';
import { CELL_COUNT, idx } from './grid.js';
import { TERRAIN } from './kinds.js';
import { generateLake, validLake } from './lake.js';
import { classifyTerrain } from './terrain.js';

function paintWater(terrain, x, y, width, height) {
  for (let dy = 0; dy < height; dy++) {
    for (let dx = 0; dx < width; dx++) terrain[idx(x + dx, y + dy)] = TERRAIN.WATER;
  }
}

function lakeWithWaterCount(height) {
  const terrain = new Array(CELL_COUNT).fill(TERRAIN.GRASS);
  paintWater(terrain, 10, 8, 40, height);
  paintWater(terrain, 10, 7, 38, 1);
  paintWater(terrain, 13, 6, 2, 1);
  return terrain;
}

test('湖面 360 與 600 格皆合格，少一格或多一格即淘汰', () => {
  const small = lakeWithWaterCount(8);
  const large = lakeWithWaterCount(14);
  assert.equal(small.filter((cell) => cell === TERRAIN.WATER).length, 360);
  assert.equal(large.filter((cell) => cell === TERRAIN.WATER).length, 600);
  assert.equal(validLake(small), true);
  assert.equal(validLake(large), true);
  small[idx(10, 8)] = TERRAIN.GRASS;
  large[idx(48, 7)] = TERRAIN.WATER;
  assert.equal(validLake(small), false);
  assert.equal(validLake(large), false);
});

test('湖區需要完整 6×6 的水面，即使水量合格', () => {
  const terrain = new Array(CELL_COUNT).fill(TERRAIN.GRASS);
  paintWater(terrain, 5, 8, 48, 5);
  paintWater(terrain, 5, 15, 25, 5);
  paintWater(terrain, 5, 13, 1, 2);
  paintWater(terrain, 13, 7, 2, 1);
  assert.equal(classifyTerrain(terrain), 'lake');
  assert.equal(validLake(terrain), false);
});

test('湖區外三圈須為陸地，分湖及斜接的水面均淘汰', () => {
  const rim = lakeWithWaterCount(10);
  paintWater(rim, 14, 2, 1, 4);
  assert.equal(validLake(rim), false);

  const split = lakeWithWaterCount(10);
  paintWater(split, 5, 6, 2, 2);
  assert.equal(validLake(split), false);

  const diagonal = lakeWithWaterCount(10);
  diagonal[idx(9, 6)] = TERRAIN.WATER;
  assert.equal(validLake(diagonal), false);
});

test('陸地孤島及僅斜接的陸地均淘汰', () => {
  const island = lakeWithWaterCount(10);
  island[idx(17, 13)] = TERRAIN.GRASS;
  assert.equal(classifyTerrain(island), 'lake');
  assert.equal(validLake(island), false);

  const diagonal = lakeWithWaterCount(10);
  diagonal[idx(10, 7)] = TERRAIN.GRASS;
  diagonal[idx(11, 8)] = TERRAIN.TREE;
  assert.equal(classifyTerrain(diagonal), 'lake');
  assert.equal(validLake(diagonal), false);
});

function lakeWithShortCrossing(span, vertical) {
  const terrain = new Array(CELL_COUNT).fill(TERRAIN.GRASS);
  paintWater(terrain, 10, 8, 40, 10);
  if (vertical) paintWater(terrain, 9, 10, 1, span);
  else paintWater(terrain, 12, 7, span, 1);
  return terrain;
}

test('只有 1 格或至少 6 格水面的直跨不算短橋', () => {
  for (const vertical of [false, true]) {
    assert.equal(validLake(lakeWithShortCrossing(1, vertical)), false);
    assert.equal(validLake(lakeWithShortCrossing(6, vertical)), false);
  }
});

test('可從有樹的岸端鋪路，橫跨 2 格水需 80 元，直跨 5 格需 200 元', () => {
  for (const { span, vertical, x, y, bridgeCost } of [
    { span: 2, vertical: false, x: 11, y: 7, bridgeCost: 80 },
    { span: 5, vertical: true, x: 9, y: 9, bridgeCost: 200 },
  ]) {
    const terrain = lakeWithShortCrossing(span, vertical);
    terrain[idx(x, y)] = TERRAIN.TREE;
    assert.equal(validLake(terrain), true);
    const state = { ...blankState(), terrain };
    const cells = Array.from({ length: span + 2 }, (_, i) => vertical ? [x, y + i] : [x + i, y]);
    const result = applyToolPath(state, 'road', cells);
    assert.equal(result.built, span + 2);
    assert.equal(state.money - result.state.money, bridgeCost + 20);
  }
});

test('同種子重現有樹林的湖區，不同種子會改變岸線', () => {
  const lake = generateLake(41);
  assert.equal(lake.length, CELL_COUNT);
  assert.deepEqual(lake, generateLake(41));
  const waterCount = lake.filter((cell) => cell === TERRAIN.WATER).length;
  assert.ok(waterCount >= 360 && waterCount <= 600, `湖面 ${waterCount} 格`);
  assert.ok(validLake(lake));
  assert.ok(lake.includes(TERRAIN.TREE));
  assert.notDeepEqual(
    lake.map((cell) => cell === TERRAIN.WATER),
    generateLake(42).map((cell) => cell === TERRAIN.WATER),
  );
});
