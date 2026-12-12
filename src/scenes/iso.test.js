import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAP_W, MAP_H } from '../rules/tuning.js';
import { TILE_W, TILE_H, cellToWorld, worldToCell, depthOf, mapBounds, cellBase } from './iso.js';

test('格子尺寸是 2:1 菱形 64×32', () => {
  assert.equal(TILE_W, 64);
  assert.equal(TILE_H, 32);
});

test('cellToWorld 回傳菱形中心：寫死的數值', () => {
  assert.deepEqual(cellToWorld(0, 0), { x: 0, y: 0 });
  assert.deepEqual(cellToWorld(3, 1), { x: 64, y: 64 });
  assert.deepEqual(cellToWorld(1, 3), { x: -64, y: 64 });
  assert.deepEqual(cellToWorld(59, 39), { x: 640, y: 1568 });
});

test('cellBase 是菱形最下頂點，貼圖原點 (0.5, 1) 對在這裡', () => {
  assert.deepEqual(cellBase(3, 1), { x: 64, y: 80 });
});

test('全部 60×40 格 cellToWorld → worldToCell 來回一致', () => {
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const w = cellToWorld(x, y);
      assert.deepEqual(worldToCell(w.x, w.y), { x, y }, `(${x},${y})`);
    }
  }
});

test('菱形四個頂點往內 1 單位的點仍屬於該格', () => {
  for (const [x, y] of [[0, 0], [7, 3], [20, 14], [59, 39]]) {
    const c = cellToWorld(x, y);
    const inner = [
      [c.x, c.y - TILE_H / 2 + 1],
      [c.x + TILE_W / 2 - 1, c.y],
      [c.x, c.y + TILE_H / 2 - 1],
      [c.x - TILE_W / 2 + 1, c.y],
    ];
    for (const [wx, wy] of inner) assert.deepEqual(worldToCell(wx, wy), { x, y }, `(${x},${y}) at ${wx},${wy}`);
  }
});

test('菱形內任一點都對回同一格；跨過邊就換格', () => {
  const c = cellToWorld(5, 5);
  assert.deepEqual(worldToCell(c.x + 16, c.y + 6), { x: 5, y: 5 });
  assert.deepEqual(worldToCell(c.x - 16, c.y - 6), { x: 5, y: 5 });
  // 右上緣外側：往 +x 的下一格是右下、往 -y 的下一格是右上
  assert.deepEqual(worldToCell(c.x + 24, c.y - 12), { x: 5, y: 4 });
  assert.deepEqual(worldToCell(c.x + 24, c.y + 12), { x: 6, y: 5 });
  assert.deepEqual(worldToCell(c.x - 24, c.y + 12), { x: 5, y: 6 });
  assert.deepEqual(worldToCell(c.x - 24, c.y - 12), { x: 4, y: 5 });
});

test('worldToCell 不檢查邊界：地圖外回傳負數或超出的格', () => {
  assert.deepEqual(worldToCell(0, -40), { x: -1, y: -1 });
  assert.deepEqual(worldToCell(0, 1984), { x: 62, y: 62 });
});

test('depthOf 是 x + y，層次小數不會跨到下一條對角線', () => {
  assert.equal(depthOf(3, 1), 4);
  assert.equal(depthOf(0, 0), 0);
  assert.equal(depthOf(59, 39), 98);
  assert.equal(depthOf(3, 1, 0.25), 4.25);
});

test('mapBounds 是整張地圖的菱形外框', () => {
  assert.deepEqual(mapBounds(), { left: -1280, right: 1920, top: -16, bottom: 1584 });
});
