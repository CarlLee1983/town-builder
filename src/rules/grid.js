import { MAP_W, MAP_H } from './tuning.js';

export const CELL_COUNT = MAP_W * MAP_H;
export const NEIGHBORS4 = [[0, -1], [1, 0], [0, 1], [-1, 0]];

export const idx = (x, y) => y * MAP_W + x;
export const xyOf = (i) => [i % MAP_W, Math.floor(i / MAP_W)];
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < MAP_W && y < MAP_H;

// 以符合條件的格子為中心，把曼哈頓距離 radius 內的格子標成 1。
export function coverageMask(sourceIndexes, radius) {
  const mask = new Uint8Array(CELL_COUNT);
  for (const i of sourceIndexes) {
    const [sx, sy] = xyOf(i);
    for (let dy = -radius; dy <= radius; dy++) {
      const span = radius - Math.abs(dy);
      for (let dx = -span; dx <= span; dx++) {
        if (inBounds(sx + dx, sy + dy)) mask[idx(sx + dx, sy + dy)] = 1;
      }
    }
  }
  return mask;
}

export function indexesWhere(predicate) {
  const out = [];
  for (let i = 0; i < CELL_COUNT; i++) if (predicate(i)) out.push(i);
  return out;
}

// Bresenham：滑鼠拖得快時兩次取樣之間會跳格，用它補成連續路徑。
export function lineCells(x0, y0, x1, y1) {
  const cells = [];
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    cells.push([x, y]);
    if (x === x1 && y === y1) return cells;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}
