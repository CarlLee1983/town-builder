import { inBounds, idx, NEIGHBORS4, xyOf } from '../rules/grid.js';
import { KIND, TERRAIN } from '../rules/kinds.js';
import { MAP_H, MAP_W } from '../rules/tuning.js';
import { cellToWorld, TILE_H, TILE_W } from '../scenes/iso.js';
import { topKey } from '../scenes/tileKeys.js';

const WIDTH = 1088;
const HEIGHT = 562;
const TOP_SOIL = 5;
const BASE_DEPTH = 22;
const TOP_MARGIN = 23;
const SCALE = Math.min(
  (WIDTH - 80) / ((MAP_W + MAP_H) * TILE_W / 2),
  (HEIGHT - TOP_MARGIN - BASE_DEPTH - 20) / ((MAP_W + MAP_H) * TILE_H / 2),
);
const HALF_W = TILE_W * SCALE / 2;
const HALF_H = TILE_H * SCALE / 2;
const TOP = [WIDTH / 2 - (MAP_W - MAP_H) * HALF_W / 2, TOP_MARGIN];

function project(x, y) {
  const point = cellToWorld(x, y);
  return [TOP[0] + point.x * SCALE, TOP[1] + HALF_H + point.y * SCALE];
}

function diamond(x, y) {
  return [[x, y - HALF_H], [x + HALF_W, y], [x, y + HALF_H], [x - HALF_W, y]];
}

function polygon(path, points) {
  path.moveTo(...points[0]);
  for (const point of points.slice(1)) path.lineTo(...point);
  path.closePath();
}

function fill(ctx, color, points) {
  ctx.beginPath();
  polygon(ctx, points);
  ctx.fillStyle = color;
  ctx.fill();
}

function oval(ctx, x, y, rx, ry, color) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
  ctx.fillStyle = color;
  ctx.fill();
}

function gradient(ctx, y0, y1, top, bottom) {
  const paint = ctx.createLinearGradient(0, y0, 0, y1);
  paint.addColorStop(0, top);
  paint.addColorStop(1, bottom);
  return paint;
}

function randomAt(x, y) {
  const bits = Math.imul(x + 293, 0x45d9f3b) ^ Math.imul(y + 109, 0x27d4eb2d);
  return (Math.imul(bits ^ (bits >>> 15), 0x45d9f3b) >>> 0) / 2 ** 32;
}

function drawBase(ctx, [back, right, front, left]) {
  const drop = ([x, y], amount) => [x, y + amount];
  const lowered = [back, right, front, left].map(point => drop(point, BASE_DEPTH));

  ctx.save();
  ctx.shadowColor = '#0b211bbd';
  ctx.shadowBlur = 17;
  ctx.shadowOffsetY = 6;
  fill(ctx, '#21392d', lowered);
  ctx.restore();

  for (const [a, b, sideColor, rimColor] of [
    [left, front, '#776b43', '#a4ad52'],
    [front, right, '#514e35', '#889645'],
  ]) {
    fill(ctx, sideColor, [a, b, drop(b, BASE_DEPTH - 3), drop(a, BASE_DEPTH - 3)]);
    fill(ctx, '#414736', [drop(a, BASE_DEPTH - 3), drop(b, BASE_DEPTH - 3), drop(b, BASE_DEPTH), drop(a, BASE_DEPTH)]);
    fill(ctx, rimColor, [a, b, drop(b, TOP_SOIL), drop(a, TOP_SOIL)]);
    const span = Math.round(Math.abs(b[0] - a[0]) / 11);
    for (let i = 1; i < span; i++) {
      const shade = randomAt(i, span);
      const x = a[0] + (b[0] - a[0]) * i / span;
      const y = a[1] + (b[1] - a[1]) * i / span;
      const streak = 7 + shade * 11;
      fill(ctx, shade > 0.5 ? '#e6cf8529' : '#312b273d', [
        [x, y + 8 + shade * 4], [x + streak, y + 9 + shade * 4],
        [x + streak - 4, y + 12 + shade * 4], [x + 1, y + 11 + shade * 4],
      ]);
    }
  }
}

function drawTree(ctx, [x, y], shade) {
  const size = 0.84 + shade * 0.30;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  oval(ctx, 3, 2, 11.7, 3.65, '#27401c5e');
  fill(ctx, '#79522a', [[-2, 2], [-1.4, -10], [1.8, -10], [2.4, 2], [0, 3]]);
  oval(ctx, 0, -9.2, 8.7, 6.5, '#395b22');
  oval(ctx, 5.5, -12.4, 5, 6.5, '#4d7527');
  oval(ctx, -5.4, -13.1, 5.2, 6.2, '#638f2f');
  oval(ctx, -0.3, -17.2, 6.3, 6.3, '#6f9e37');
  oval(ctx, -1.8, -19.1, 4.8, 3.5, '#9bb94a');
  oval(ctx, -5.6, -15, 2.65, 2.7, '#86ab3a');
  oval(ctx, 3.7, -15.1, 3.2, 2.4, '#7b9f32');
  ctx.restore();
}

function drawWater(ctx, cells, terrain) {
  const water = new Path2D();
  const banks = new Path2D();
  const glints = new Path2D();

  for (const [x, y] of cells) {
    const [cx, cy] = project(x, y);
    // 沿地形格邊描岸，保留湖灣、河道寬度和地圖邊緣的出水口。
    const corners = diamond(cx, cy);
    polygon(water, corners);
    for (const [i, [dx, dy]] of NEIGHBORS4.entries()) {
      if (!inBounds(x + dx, y + dy) || terrain[idx(x + dx, y + dy)] === TERRAIN.WATER) continue;
      banks.moveTo(...corners[i]);
      banks.lineTo(...corners[(i + 1) % 4]);
    }
    const shade = randomAt(x, y);
    if (shade > 0.28) {
      const length = 4 + shade * 13;
      const offset = (shade - 0.56) * 7;
      glints.moveTo(cx - length / 2 + offset, cy + offset);
      glints.quadraticCurveTo(cx + offset, cy + offset - 2.1, cx + length / 2 + offset, cy + offset);
    }
  }

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#c5b87b';
  ctx.lineWidth = 6.5;
  ctx.stroke(banks);
  ctx.fillStyle = gradient(ctx, 100, 437, '#519da5', '#397b9a');
  ctx.fill(water);

  ctx.clip(water);
  ctx.strokeStyle = '#a5dfcfab';
  ctx.lineWidth = 8;
  ctx.stroke(banks);
  ctx.strokeStyle = '#d5ecdaba';
  ctx.lineWidth = 2;
  ctx.stroke(banks);
  ctx.strokeStyle = '#b1dfdc91';
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  ctx.stroke(glints);
  ctx.restore();
}

function frameCells(ctx, cells) {
  const points = cells.map(({ x, y }) => project(x, y));
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const left = Math.min(...xs) - 4 * HALF_W;
  const right = Math.max(...xs) + 4 * HALF_W;
  const top = Math.min(...ys) - 7 * HALF_H;
  const bottom = Math.max(...ys) + 4 * HALF_H;
  const zoom = Math.min(WIDTH / (right - left), HEIGHT / (bottom - top));
  ctx.translate(WIDTH / 2, HEIGHT / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-(left + right) / 2, -(top + bottom) / 2);
}

function nearbyShore(terrain, route) {
  const center = route[Math.floor(route.length / 2)];
  let nearest;
  let distance = 10;
  terrain.forEach((tile, index) => {
    if (tile !== TERRAIN.WATER) return;
    const [x, y] = xyOf(index);
    const steps = Math.abs(x - center.x) + Math.abs(y - center.y);
    if (steps >= distance) return;
    nearest = { x, y };
    distance = steps;
  });
  return nearest ? [...route, nearest] : route;
}

function drawGuide(ctx, route) {
  const points = route.map(({ x, y }) => project(x, y));
  for (const [x, y] of points) fill(ctx, '#f6d56588', diamond(x, y));

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#332b1c';
  ctx.lineWidth = HALF_H * 1.25;
  ctx.stroke();
  ctx.setLineDash([HALF_H * 1.15, HALF_H * 0.75]);
  ctx.strokeStyle = '#fff1a2';
  ctx.lineWidth = HALF_H * 0.65;
  ctx.stroke();
  ctx.setLineDash([]);

  const [startX, startY] = points[0];
  oval(ctx, startX, startY, HALF_H * 0.8, HALF_H * 0.8, '#332b1c');
  oval(ctx, startX, startY, HALF_H * 0.55, HALF_H * 0.55, '#fff1a2');
  const [endX, endY] = points.at(-1);
  const [beforeX, beforeY] = points.at(-2);
  ctx.translate(endX, endY);
  ctx.rotate(Math.atan2(endY - beforeY, endX - beforeX));
  ctx.scale(HALF_H, HALF_H);
  fill(ctx, '#fff1a2', [[0.95, 0], [-0.65, -0.72], [-0.65, 0.72]]);
  ctx.strokeStyle = '#332b1c';
  ctx.lineWidth = 0.22;
  ctx.stroke();
  ctx.restore();
}

function drawObjects(ctx, state, objects, texture) {
  objects.sort((a, b) => (a.x + a.y) - (b.x + b.y) || a.x - b.x);
  ctx.imageSmoothingEnabled = false;
  for (const { x, y, shade } of objects) {
    const center = project(x, y);
    const key = topKey(state, x, y);
    if (key) {
      const image = texture(key);
      const width = 2 * HALF_W;
      const height = image.height * width / image.width;
      ctx.drawImage(image, center[0] - HALF_W, center[1] + HALF_H - height, width, height);
    } else {
      drawTree(ctx, center, shade);
    }
  }
}

export function drawPreview(canvas, candidate, state, { fullMap, texture, guide }) {
  const { terrain } = state;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('無法繪製地圖預覽');
  ctx.save();
  const scale = Math.min(canvas.width / WIDTH, canvas.height / HEIGHT);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, (canvas.width - WIDTH * scale) / 2, (canvas.height - HEIGHT * scale) / 2);
  const backdrop = ctx.createRadialGradient(WIDTH / 2, HEIGHT / 2, 120, WIDTH / 2, HEIGHT / 2, 610);
  backdrop.addColorStop(0, '#54674c');
  backdrop.addColorStop(1, '#263a31');
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  if (!fullMap) frameCells(ctx, guide ? nearbyShore(terrain, guide) : candidate.district.roads);

  const corners = [
    TOP, project(MAP_W - 0.5, -0.5),
    project(MAP_W - 0.5, MAP_H - 0.5), project(-0.5, MAP_H - 0.5),
  ];
  drawBase(ctx, corners);
  fill(ctx, gradient(ctx, 16, 525, '#b9cb62', '#9eb552'), corners);

  const water = [];
  const objects = [];
  const turf = new Path2D();
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const i = idx(x, y);
      const cell = terrain[i];
      const shade = randomAt(x, y);
      if (cell === TERRAIN.TREE || state.kind[i] !== KIND.NONE) objects.push({ x, y, shade });
      if (cell === TERRAIN.WATER) {
        water.push([x, y]);
        continue;
      }
      const [cx, cy] = project(x, y);
      if (shade < 0.20) fill(ctx, '#76934137', diamond(cx, cy));
      if (shade > 0.62) {
        const tx = cx + (shade - 0.80) * 23;
        const ty = cy + (shade - 0.71) * 10;
        turf.moveTo(tx - 3, ty + 1);
        turf.quadraticCurveTo(tx - 0.5, ty - 3, tx + 2.5, ty);
        turf.moveTo(tx + 3.5, ty + 1.5);
        turf.lineTo(tx + 5, ty + 0.7);
      }
    }
  }
  ctx.strokeStyle = '#6c8c42a0';
  ctx.lineWidth = 1;
  ctx.stroke(turf);
  drawWater(ctx, water, terrain);
  drawObjects(ctx, state, objects, texture);
  if (guide) drawGuide(ctx, guide);
  ctx.restore();
}
