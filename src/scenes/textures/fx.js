import { TILE_W, TILE_H } from '../iso.js';

const PAL = { outline: 0x3f2631, white: 0xfff3d6, red: 0xd9534f, glass: 0xbfe3f5, yellow: 0xf7c948 };

function bakeRaw(scene, key, w, h, draw) {
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  draw(g);
  g.generateTexture(key, w, h);
  g.destroy();
}

function fill(g, color, points, alpha = 1) {
  g.fillStyle(color, alpha);
  g.fillPoints(points, true, true);
}

function bakeDiamond(scene, key, color, fillAlpha, width) {
  const x = TILE_W / 2;
  const y = TILE_H / 2;
  const points = (inset) => [
    { x, y: y - TILE_H * inset }, { x: x + TILE_W * inset, y },
    { x, y: y + TILE_H * inset }, { x: x - TILE_W * inset, y },
  ];
  bakeRaw(scene, key, TILE_W, TILE_H, (g) => {
    fill(g, color, points(0.48), fillAlpha);
    g.lineStyle(width, color, 1);
    g.strokePoints(points(0.47), true, true);
  });
}

function car(g) {
  const L = { x: 12, y: 6 };
  const W = { x: -4, y: 2 };
  const base = { x: 8, y: 6 };
  const corner = (a, b, z) => ({ x: base.x + L.x * a + W.x * b, y: base.y + L.y * a + W.y * b - z });
  const top = [corner(0, 0, 5), corner(1, 0, 5), corner(1, 1, 5), corner(0, 1, 5)];
  fill(g, 0xffffff, [corner(0, 1, 0), corner(1, 1, 0), corner(1, 1, 5), corner(0, 1, 5)]);
  fill(g, 0xcfc6c9, [corner(1, 0, 0), corner(1, 1, 0), corner(1, 1, 5), corner(1, 0, 5)]);
  fill(g, 0xffffff, top);
  fill(g, PAL.glass, [corner(0.25, 0.1, 5), corner(0.7, 0.1, 5), corner(0.7, 0.9, 5), corner(0.25, 0.9, 5)]);
}

export function bakeFx(scene) {
  bakeDiamond(scene, 'cursor_ok', 0xffffff, 0.18, 2);
  bakeDiamond(scene, 'cursor_bad', PAL.red, 0.25, 2);
  bakeDiamond(scene, 'cover', PAL.yellow, 0.3, 1);
  bakeRaw(scene, 'spark', 16, 16, (g) => {
    fill(g, PAL.white, [{ x: 8, y: 0 }, { x: 10, y: 6 }, { x: 16, y: 8 }, { x: 10, y: 10 }, { x: 8, y: 16 }, { x: 6, y: 10 }, { x: 0, y: 8 }, { x: 6, y: 6 }]);
    g.fillStyle(PAL.yellow, 1);
    g.fillCircle(8, 8, 3);
  });
  bakeRaw(scene, 'smoke', 12, 12, (g) => {
    g.fillStyle(0xd9d0d6, 1);
    g.fillCircle(6, 6, 5);
    g.fillStyle(0xeee6ea, 1);
    g.fillCircle(4.5, 4.5, 2.5);
  });
  bakeRaw(scene, 'person', 8, 14, (g) => {
    g.fillStyle(PAL.outline, 1);
    g.fillEllipse(4, 9, 7, 9);
    g.fillStyle(0xf0c9a0, 1);
    g.fillCircle(4, 3.5, 3);
    g.lineStyle(1, PAL.outline, 1);
    g.strokeCircle(4, 3.5, 3);
  });
  bakeRaw(scene, 'car', 24, 14, car);
}
