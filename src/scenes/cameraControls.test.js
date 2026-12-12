import { EventEmitter } from 'node:events';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blankState } from '../rules/fixtures.js';
import { idx } from '../rules/grid.js';
import { KIND } from '../rules/kinds.js';
import { toolById } from '../rules/tools.js';
import { cellToWorld } from './iso.js';
import CameraControls from './cameraControls.js';
import Placement from './placement.js';

function setup({ allowPrimaryPan = () => true, width = 800, height = 600, insets = { top: 0, bottom: 0 } } = {}) {
  const scene = {
    input: Object.assign(new EventEmitter(), {
      keyboard: { createCursorKeys: () => Object.fromEntries(['left', 'right', 'up', 'down'].map((key) => [key, { isDown: false }])) },
      mouse: { disableContextMenu() {} },
      addPointer() {},
      pointer1: { isDown: false },
      pointer2: { isDown: false },
    }),
    scale: Object.assign(new EventEmitter(), { width, height }),
    events: new EventEmitter(),
    cameras: {
      main: {
        setViewport(x, y, width, height) { Object.assign(this, { x, y, width, height }); },
        setZoom() {},
        setScroll() {},
      },
    },
  };
  const controls = new CameraControls(scene, () => insets, allowPrimaryPan);
  controls.applyInsets();
  return { controls, scene, input: scene.input };
}

function drag(input, { id = 0, wasTouch = false, left = false, right = false, middle = false } = {}) {
  const pointer = {
    id, wasTouch, x: 200, y: 200, isDown: true,
    leftButtonDown: () => left,
    rightButtonDown: () => right,
    middleButtonDown: () => middle,
  };
  input.emit('pointerdown', pointer);
  Object.assign(pointer, { x: 240, y: 215, prevPosition: { x: 200, y: 200 } });
  input.emit('pointermove', pointer);
  input.emit('pointerupoutside', { ...pointer, isDown: false });
}

test('未選工具時，左鍵與單指拖曳會移動地圖，放開後能再操作', () => {
  const { controls, input } = setup();
  const at = controls.worldToScreen(0, 0);
  drag(input, { left: true });
  assert.deepEqual(controls.worldToScreen(0, 0), { x: at.x + 40, y: at.y + 15 });
  assert.equal(controls.busy, false);
  drag(input, { id: 1, wasTouch: true });
  assert.deepEqual(controls.worldToScreen(0, 0), { x: at.x + 80, y: at.y + 30 });
  assert.equal(controls.busy, false);
});

test('選取工具時，右鍵、中鍵與空白鍵拖曳仍可移動地圖', () => {
  const { controls, input } = setup({ allowPrimaryPan: () => false });
  const at = controls.worldToScreen(0, 0);
  drag(input, { left: true });
  drag(input, { id: 1, wasTouch: true });
  assert.deepEqual(controls.worldToScreen(0, 0), at);
  drag(input, { right: true });
  drag(input, { middle: true });
  controls.setSpace(true);
  drag(input, { left: true });
  controls.setSpace(false);
  assert.equal(controls.consumeSpaceDrag(), true);
  assert.deepEqual(controls.worldToScreen(0, 0), { x: at.x + 120, y: at.y + 45 });
});

function buildWithTouch(tool = toolById('road')) {
  const { controls, scene, input } = setup({ allowPrimaryPan: () => !tool });
  controls.fit();
  const images = [];
  const imageMethods = {
    setOrigin() { return this; },
    setDepth() { return this; },
    setVisible(visible) { this.visible = visible; return this; },
    setPosition(x, y) { Object.assign(this, { x, y }); return this; },
    setTexture(texture) { this.texture = texture; return this; },
  };
  scene.add = {
    image(x, y, texture) {
      const image = { ...imageMethods, x, y, texture, visible: true };
      images.push(image);
      return image;
    },
  };
  let state = blankState();
  let hovered;
  const placement = new Placement(scene, {
    controls,
    getState: () => state,
    getTool: () => tool,
    isLocked: () => false,
    onBuilt(next) { state = next; },
    onRejected() {},
    onHover(cell) { hovered = cell; },
  });
  return {
    controls,
    placement,
    touch(event, id, x, y, wasCanceled = false) {
      const pointer = input[`pointer${id}`];
      const world = cellToWorld(x, y);
      Object.assign(pointer, controls.worldToScreen(world.x, world.y), {
        id, wasTouch: true, isDown: event === 'pointerdown' || event === 'pointermove', wasCanceled,
        prevPosition: { x: pointer.x, y: pointer.y },
      });
      input.emit(event, pointer);
    },
    roadAt: (x, y) => state.kind[idx(x, y)] === KIND.ROAD,
    kindAt: (x, y) => state.kind[idx(x, y)],
    hovered: () => hovered,
    preview: () => images.filter((image) => image.texture === 'cover' && image.visible).map(({ x, y }) => [x, y]),
  };
}

test('捏合即使在同一幀開始和結束，也不會用選取中的工具建造', () => {
  const city = buildWithTouch();
  city.touch('pointerdown', 1, 4, 4);
  city.touch('pointerdown', 2, 6, 4);
  city.touch('pointerup', 2, 6, 4);
  city.touch('pointermove', 1, 8, 4);
  city.touch('pointerup', 1, 8, 4);
  assert.deepEqual([4, 5, 6, 7, 8].map((x) => city.roadAt(x, 4)), [false, false, false, false, false]);
  city.touch('pointerdown', 1, 4, 4);
  assert.equal(city.roadAt(4, 4), false);
  city.touch('pointerup', 1, 4, 4);
  assert.equal(city.roadAt(4, 4), true);
});

test('第一指先滑過數格再開始捏合時，整段預覽都不施工', () => {
  const city = buildWithTouch();
  city.controls.overview();
  city.touch('pointerdown', 1, 4, 4);
  city.touch('pointermove', 1, 7, 4);
  assert.deepEqual(city.preview(), [[0, 144], [32, 160], [64, 176], [96, 192]]);
  city.touch('pointerdown', 2, 8, 4);
  assert.deepEqual(city.preview(), []);
  city.touch('pointerup', 2, 8, 4);
  city.touch('pointerup', 1, 7, 4);
  assert.deepEqual([4, 5, 6, 7].map((x) => city.roadAt(x, 4)), [false, false, false, false]);
});

test('未選工具時，單指點按查看地塊，拖曳平移則收起地塊提示', () => {
  const city = buildWithTouch(null);
  city.touch('pointerdown', 1, 4, 4);
  city.touch('pointerup', 1, 4, 4);
  assert.deepEqual(city.hovered(), { x: 4, y: 4 });

  city.touch('pointerdown', 1, 4, 4);
  city.touch('pointermove', 1, 7, 4);
  city.touch('pointerup', 1, 7, 4);
  assert.equal(city.hovered(), null);
});

test('單指拖曳在放開時補齊經過的道路，在外面放開或取消則清除預覽', () => {
  const city = buildWithTouch();
  city.touch('pointerdown', 1, 4, 4);
  city.touch('pointermove', 1, 7, 4);
  city.touch('pointerup', 1, 7, 4, true);
  assert.equal(city.roadAt(4, 4), false);
  assert.deepEqual(city.preview(), []);

  city.touch('pointerdown', 1, 4, 4);
  city.touch('pointermove', 1, 7, 4);
  city.touch('pointerupoutside', 1, 7, 4);
  assert.equal(city.roadAt(4, 4), false);
  assert.deepEqual(city.preview(), []);

  city.touch('pointerdown', 1, 4, 4);
  city.touch('pointermove', 1, 7, 4);
  city.placement.cancelGesture();
  city.touch('pointerup', 1, 7, 4);
  assert.equal(city.roadAt(4, 4), false);
  assert.deepEqual(city.preview(), []);

  city.touch('pointerdown', 1, 4, 4);
  city.touch('pointermove', 1, 7, 4);
  city.touch('pointermove', 1, 5, 4);
  city.touch('pointermove', 1, 7, 4);
  assert.equal(city.preview().length, 4);
  assert.deepEqual([4, 5, 6, 7].map((x) => city.roadAt(x, 4)), [false, false, false, false]);
  city.touch('pointerup', 1, 7, 4);
  assert.deepEqual([4, 5, 6, 7].map((x) => city.roadAt(x, 4)), [true, true, true, true]);
  assert.deepEqual(city.preview(), []);
});

test('點按公園的手指滑遠再回到起點時，不會建造公園', () => {
  const city = buildWithTouch(toolById('park'));
  city.touch('pointerdown', 1, 4, 4);
  city.touch('pointermove', 1, 7, 4);
  city.touch('pointermove', 1, 4, 4);
  city.touch('pointerup', 1, 4, 4);
  assert.equal(city.kindAt(4, 4), KIND.NONE);

  city.touch('pointerdown', 1, 4, 4);
  city.touch('pointerup', 1, 4, 4);
  assert.equal(city.kindAt(4, 4), KIND.PARK);
});

test('手機總覽把整張地圖放進遮擋以外的範圍，放大時保持可見區中心', () => {
  const { controls } = setup({ width: 375, height: 812, insets: { top: 110, bottom: 165 } });
  controls.overview({ top: 148, left: 110, right: 50, bottom: 32 });
  const leftTop = controls.worldToScreen(-1280, -16);
  const rightBottom = controls.worldToScreen(1920, 1584);
  assert.ok(leftTop.x >= 110 && leftTop.y >= 258);
  assert.ok(rightBottom.x <= 325 && rightBottom.y <= 615);
  assert.ok(rightBottom.x - leftTop.x > 200);
  assert.deepEqual(controls.worldToScreen(320, 784), { x: 217.5, y: 436.5 });

  controls.zoomBy(1.15);
  assert.deepEqual(controls.worldToScreen(320, 784), { x: 217.5, y: 436.5 });
  assert.ok(controls.worldToScreen(1920, 1584).x > rightBottom.x);
  assert.ok(controls.worldToScreen(1920, 1584).x < 340);
});

test('手機開局採中景，平移與全景後可回到同一街廓的近景', () => {
  const { controls } = setup({ width: 393, height: 852, insets: { top: 54, bottom: 82 } });
  const covered = { top: 150, right: 70 };
  const streets = [{ x: 17, y: 20 }, { x: 27, y: 20 }, { x: 27, y: 25 }];
  const project = ({ x, y }) => {
    const world = cellToWorld(x, y);
    return controls.worldToScreen(world.x, world.y);
  };
  controls.district(streets, covered, { initial: true });
  const startZoom = controls.zoom;
  for (const road of streets) {
    const { x, y } = project(road);
    assert.ok(x > 20 && x < 303 && y > 224 && y < 750);
  }

  const position = project(streets[0]);
  controls.panByScreen(100, 30);
  assert.deepEqual(project(streets[0]), { x: position.x + 100, y: position.y + 30 });
  controls.overview(covered);
  assert.ok(controls.zoom < startZoom);

  controls.district(streets, covered);
  assert.ok(controls.zoom > startZoom);
  assert.deepEqual(project({ x: 23.25, y: 21.25 }), { x: 161.5, y: 487 });
  const nearZoom = controls.zoom;
  controls.zoomBy(0.8);
  assert.ok(controls.zoom < nearZoom);
});

test('觸控放開的位置超過最後一次移動時，鋪路會補到終點', () => {
  for (const moved of [false, true]) {
    const city = buildWithTouch();
    city.touch('pointerdown', 1, 4, 4);
    if (moved) city.touch('pointermove', 1, 5, 4);
    city.touch('pointerup', 1, 7, 4);
    assert.deepEqual([4, 5, 6, 7].map((x) => city.roadAt(x, 4)), [true, true, true, true]);
    assert.deepEqual(city.preview(), []);
  }
});
