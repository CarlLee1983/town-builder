import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { blankState, put, setTerrain } from '../../rules/fixtures.js';
import { idx } from '../../rules/grid.js';
import { KIND, TERRAIN } from '../../rules/kinds.js';
import { loadTileTextures, TEXTURE_ORIGIN } from './index.js';
import { bakeFx } from './fx.js';
import { baseKey, overlayKey, topKey } from '../tileKeys.js';

test('地圖可能用到的 70 張貼圖都從遊戲的部署路徑載入', () => {
  const keys = new Set();
  const terrain = setTerrain(blankState(), [[0, 1, TERRAIN.WATER], [1, 1, TERRAIN.TREE]]);
  for (const x of [0, 1, 2]) keys.add(baseKey(terrain, x, 0, 0));
  keys.add(baseKey(terrain, 1, 1, 0));
  for (const frame of [0, 1]) keys.add(baseKey(terrain, 0, 1, frame));

  const kinds = Object.values(KIND).filter((kind) => kind !== KIND.NONE && kind !== KIND.ROAD);
  const cells = kinds.flatMap((kind, x) => [0, 1, 2, 3].map((level) => [x, level, kind, level]));
  const town = put(terrain, cells);
  for (const [x, y] of cells) keys.add(topKey(town, x, y));

  const neighbors = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  for (const ground of [TERRAIN.GRASS, TERRAIN.WATER]) {
    const center = setTerrain(terrain, [[5, 5, ground]]);
    for (let mask = 0; mask < 16; mask++) {
      const roads = neighbors.filter((_, bit) => mask & (1 << bit)).map(([dx, dy]) => [5 + dx, 5 + dy, KIND.ROAD]);
      keys.add(topKey(put(center, [[5, 5, KIND.ROAD], ...roads]), 5, 5));
    }
  }

  town.burn[idx(5, 5)] = 1;
  town.sick[idx(6, 5)] = 1;
  for (const frame of [0, 1]) keys.add(overlayKey(town, 5, 5, frame));
  keys.add(overlayKey(town, 6, 5, 0));

  const queued = [];
  loadTileTextures({ image: (key, url) => queued.push([key, url]) }, '/games/town/');
  assert.equal(keys.size, 70);
  assert.deepEqual(queued.sort(), [...keys].map((key) => [key, `/games/town/tiles/${key}.png`]).sort());
});

test('載入清單上的每張 PNG 都存在且寬 64 像素', () => {
  loadTileTextures({
    image(key, path) {
      const png = readFileSync(new URL(`../../../public${path}`, import.meta.url));
      assert.equal(png.subarray(0, 16).toString('hex'), '89504e470d0a1a0a0000000d49484452', key);
      assert.equal(png.readUInt32BE(16), 64, key);
    },
  }, '/');
});

// 不開瀏覽器：用記錄用的假 Graphics 收集每張貼圖的尺寸與繪製範圍
function bakeRecorded() {
  const textures = new Map();
  const scene = {
    make: {
      graphics() {
        const rec = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, calls: 0 };
        const span = (x0, y0, x1, y1) => {
          rec.calls++;
          rec.minX = Math.min(rec.minX, x0, x1);
          rec.maxX = Math.max(rec.maxX, x0, x1);
          rec.minY = Math.min(rec.minY, y0, y1);
          rec.maxY = Math.max(rec.maxY, y0, y1);
        };
        const g = {
          fillStyle() {},
          lineStyle() {},
          fillPoints: (pts) => pts.forEach((p) => span(p.x, p.y, p.x, p.y)),
          strokePoints: (pts) => pts.forEach((p) => span(p.x, p.y, p.x, p.y)),
          fillEllipse: (x, y, w, h) => span(x - w / 2, y - h / 2, x + w / 2, y + h / 2),
          fillCircle: (x, y, r) => span(x - r, y - r, x + r, y + r),
          strokeCircle: (x, y, r) => span(x - r, y - r, x + r, y + r),
          generateTexture(key, w, h) {
            assert.ok(!textures.has(key), `貼圖 ${key} 烤了兩次`);
            textures.set(key, { w, h, ...rec });
          },
          destroy() {},
        };
        return g;
      },
    },
  };
  bakeFx(scene);
  return textures;
}

test('游標、涵蓋、粒子和行人車輛保留各自的貼圖尺寸與繪製範圍', () => {
  const textures = bakeRecorded();
  assert.deepEqual(TEXTURE_ORIGIN, { x: 0.5, y: 1 });
  assert.deepEqual(Object.fromEntries([...textures].map(([key, { w, h }]) => [key, [w, h]])), {
    cursor_ok: [64, 32], cursor_bad: [64, 32], cover: [64, 32],
    spark: [16, 16], smoke: [12, 12], person: [8, 14], car: [24, 14],
  });
  for (const [key, t] of textures) {
    assert.ok(t.calls > 0, `${key} 沒有畫任何東西`);
    assert.ok(t.minX >= 0 && t.maxX <= t.w, `${key} 左右超出：${t.minX}..${t.maxX} / ${t.w}`);
    assert.ok(t.minY >= 0 && t.maxY <= t.h, `${key} 上下超出：${t.minY}..${t.maxY} / ${t.h}`);
  }
});
