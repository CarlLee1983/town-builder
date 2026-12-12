import { EventEmitter } from 'node:events';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankState } from '../rules/fixtures.js';
import { idx } from '../rules/grid.js';
import { KIND } from '../rules/kinds.js';
import { toolById } from '../rules/tools.js';
import CameraControls from './cameraControls.js';
import { cellToWorld } from './iso.js';
import Placement from './placement.js';
import TutorialGuide from './tutorialGuide.js';

function renderSurface() {
  const objects = [];
  const scene = {
    add: {
      graphics() {
        const graphic = {
          marks: [],
          setDepth(depth) { this.depth = depth; return this; },
          setVisible(visible) { this.visible = visible; return this; },
          clear() { this.marks.length = 0; return this; },
          fillStyle(color, alpha) { this.fill = { color, alpha }; return this; },
          lineStyle(width, color, alpha) { this.line = { width, color, alpha }; return this; },
          fillPoints(points) { this.marks.push({ points, ...this.fill }); return this; },
          strokePoints(points) { this.marks.push({ points, ...this.line }); return this; },
          lineBetween(x1, y1, x2, y2) { this.marks.push({ points: [{ x: x1, y: y1 }, { x: x2, y: y2 }], ...this.line }); return this; },
        };
        objects.push(graphic);
        return graphic;
      },
    },
  };
  return { guide: new TutorialGuide(scene), objects, scene };
}

test('分區與公園的提示各有色彩，清除後沒有殘影或多餘的繪圖物件', () => {
  const { guide, objects } = renderSurface();
  const colors = [];
  for (const id of ['res', 'com', 'park']) {
    guide.render({ id, cells: [{ x: 2, y: 1 }] });
    const [drawing] = objects;
    assert.equal(drawing.visible, true);
    assert.ok(drawing.depth > 66);
    assert.ok(drawing.marks[0].alpha > 0 && drawing.marks[0].alpha < 1);
    assert.deepEqual(drawing.marks[0].points.map(({ x, y }) => [Math.round(x), Math.round(y)]), [
      [32, 34], [60, 48], [32, 62], [4, 48],
    ]);
    colors.push(drawing.marks[0].color);
  }
  assert.equal(new Set(colors).size, 3);
  for (const step of [{ id: 'finance', cells: [] }, { id: 'grow', cells: [] }, null]) {
    guide.render(step);
    const [drawing] = objects;
    assert.equal(drawing.visible, false);
    assert.deepEqual(drawing.marks, []);
  }
  assert.equal(objects.length, 1);
});

test('道路提示是跨五格的虛線帶，箭頭朝向最後一格，已鋪設的格子留空', () => {
  const { guide, objects } = renderSurface();
  const cells = [9, 8, 7, 6, 5].map((x) => ({ x, y: 4 }));
  guide.render({ id: 'road', cells });
  const [drawing] = objects;
  const [surface] = drawing.marks;
  assert.ok(surface.alpha < 1);
  assert.ok(Math.min(...surface.points.map(({ x }) => x)) < 32);
  assert.ok(Math.max(...surface.points.map(({ x }) => x)) > 160);
  assert.ok(drawing.marks.filter(({ points }) => points.length === 2).length >= 10);
  const arrow = drawing.marks.findLast(({ points, width }) => points.length === 3 && !width);
  assert.ok(arrow.points[0].x < 96 && arrow.points[0].y < 176);
  assert.ok(arrow.points[1].x + arrow.points[2].x > 2 * 96);
  assert.ok(arrow.points[1].y + arrow.points[2].y > 2 * 176);

  guide.render({ id: 'road', cells: cells.filter(({ x }) => x !== 7) });
  assert.ok(drawing.marks.every(({ points }) =>
    points.every(({ x, y }) => x / 64 + y / 32 < 6.5)
      || points.every(({ x, y }) => x / 64 + y / 32 > 7.5)));
});

function focusSurface(width, height, insets) {
  const { scene } = renderSurface();
  const cam = {
    setViewport(x, y, width, height) { Object.assign(this, { x, y, width, height }); },
    setZoom() {},
    setScroll() {},
  };
  scene.cameras = { main: cam };
  scene.input = Object.assign(new EventEmitter(), {
    keyboard: { createCursorKeys: () => Object.fromEntries(['left', 'right', 'up', 'down'].map((key) => [key, { isDown: false }])) },
    mouse: { disableContextMenu() {} },
    addPointer() {},
  });
  scene.scale = { width, height, on() {} };
  scene.events = { once() {} };
  const controls = new CameraControls(scene, () => insets);
  const road = { id: 'road', cells: [18, 19, 20, 21, 22].map((x) => ({ x, y: 14 })) };
  const launchGuide = new TutorialGuide(scene, controls);
  const screenAt = (x, y) => {
    const world = cellToWorld(x, y);
    return controls.worldToScreen(world.x, world.y);
  };
  return { controls, road, launchGuide, screenAt, scene, input: scene.input };
}

test('手機上聚焦五格道路時保留周圍地塊，引導卡下緣也不會蓋到道路', () => {
  const { controls, road, launchGuide, screenAt } = focusSurface(375, 812, { top: 110, bottom: 120 });
  launchGuide.focus(road, { top: 124, left: 0 });
  assert.deepEqual(screenAt(20, 14), { x: 187.5, y: 463 });
  assert.ok(controls.zoom > 1);
  for (const [x, y] of [[17.5, 16.5], [22.5, 11.5], [17.5, 11.5], [22.5, 16.5]]) {
    const at = screenAt(x, y);
    assert.ok(at.x > 12 && at.x < 363 && at.y > 254 && at.y < 672);
  }

  launchGuide.render({ id: 'res', cells: [{ x: 18, y: 15 }] });
  assert.deepEqual(screenAt(20, 14), { x: 187.5, y: 463 });
});

test('橫向手機把五格道路置中在引導卡右側，保留兩側地塊和足夠的點擊空間', () => {
  const { controls, road, launchGuide, screenAt } = focusSurface(568, 320, { top: 48, bottom: 92 });
  launchGuide.focus(road, { top: 0, left: 212 });
  const center = screenAt(20, 14);
  assert.ok(Math.abs(center.x - 390) < 0.01);
  assert.equal(center.y, 138);
  assert.ok(controls.zoom >= 1);
  for (const [x, y] of [[17.5, 16.5], [22.5, 11.5], [17.5, 11.5], [22.5, 16.5]]) {
    const at = screenAt(x, y);
    assert.ok(at.x > 220 && at.x < 560 && at.y > 54 && at.y < 222);
  }
});

test('手機引導會避開右側的地圖控制鈕', () => {
  const { road, launchGuide, screenAt } = focusSurface(375, 812, { top: 110, bottom: 120 });
  launchGuide.focus(road, { top: 124, right: 70 });
  assert.deepEqual(screenAt(20, 14), { x: 152.5, y: 463 });
  assert.ok(screenAt(22.5, 11.5).x < 305);
});

test('選址標記指向推薦格，關閉後清除，切回教學不會留下金色指標', () => {
  const { guide, objects } = renderSurface();
  const cells = [{ x: 3, y: 2 }];
  guide.render({ id: 'site', cells });
  const [drawing] = objects;
  const pin = drawing.marks.find((m) => m.color === 0xffca36 && m.points.length === 3 && !m.width);
  assert.deepEqual(pin.points[0], { x: 32, y: 78 });
  guide.render(null);
  assert.equal(drawing.visible, false);
  assert.equal(drawing.marks.length, 0);
  guide.render({ id: 'res', cells });
  assert.equal(drawing.marks.some((m) => m.points.length === 3), false);
});

test('後續提示等待手指放開才移到介面外的可見範圍', () => {
  const { controls, road, launchGuide, screenAt, scene, input } = focusSurface(393, 852, { top: 110, bottom: 165 });
  const insets = () => ({ top: 170, right: 72 });
  const image = {
    setOrigin() { return this; },
    setDepth() { return this; },
    setVisible() { return this; },
    setPosition() { return this; },
    setTexture() { return this; },
  };
  scene.add.image = () => image;
  let state = blankState();
  new Placement(scene, {
    controls,
    getState: () => state,
    getTool: () => toolById('road'),
    isLocked: () => false,
    onBuilt(next) { state = next; },
    onRejected() {},
    onHover() {},
  });
  launchGuide.focus(road, insets());
  const before = screenAt(20, 14);

  const touch = (event, x) => input.emit(event, { id: 1, wasTouch: true, ...screenAt(x, 14) });
  touch('pointerdown', 20);
  launchGuide.render({ id: 'res', cells: [{ x: 4, y: 4 }] });
  launchGuide.update(insets);
  assert.deepEqual(screenAt(20, 14), before);

  touch('pointerup', 22);
  launchGuide.update(insets);
  assert.deepEqual([20, 21, 22].map((x) => state.kind[idx(x, 14)]), [KIND.ROAD, KIND.ROAD, KIND.ROAD]);
  assert.deepEqual(screenAt(4, 4), { x: 160.5, y: 483.5 });
});

test('提示已可見時保留手動取景，重繪同一批提示也不拉回鏡頭', () => {
  const { controls, road, launchGuide, screenAt } = focusSurface(393, 852, { top: 110, bottom: 165 });
  const insets = () => ({ top: 170, right: 72 });
  launchGuide.focus(road, insets());
  controls.zoomBy(1.25);
  controls.panByScreen(25, 10);
  const manual = screenAt(20, 15);
  const zoom = controls.zoom;
  launchGuide.render({ id: 'res', cells: [{ x: 20, y: 15 }] });
  launchGuide.update(insets);
  assert.deepEqual(screenAt(20, 15), manual);
  assert.equal(controls.zoom, zoom);

  controls.panByScreen(300, 0);
  const panned = screenAt(20, 15);
  assert.ok(panned.x > 393);
  launchGuide.render({ id: 'res', cells: [{ x: 20, y: 15 }] });
  launchGuide.update(insets);
  assert.deepEqual(screenAt(20, 15), panned);

  launchGuide.requestFocus();
  launchGuide.update(insets);
  assert.deepEqual(screenAt(20, 15), { x: 160.5, y: 483.5 });
});

test('切換回市區後，已排程的教學提示不會改變視野，仍可主動前往提示格', () => {
  const { controls, launchGuide, screenAt } = focusSurface(393, 852, { top: 110, bottom: 165 });
  const insets = () => ({ top: 170, right: 72 });
  launchGuide.render({ id: 'res', cells: [{ x: 4, y: 4 }] });
  controls.district([{ x: 25, y: 20 }], insets());
  const at = screenAt(25, 20);

  launchGuide.keepView();
  launchGuide.update(insets);
  assert.deepEqual(screenAt(25, 20), at);

  launchGuide.requestFocus();
  launchGuide.update(insets);
  assert.deepEqual(screenAt(4, 4), { x: 160.5, y: 483.5 });
});
