import assert from 'node:assert/strict';
import { test } from 'node:test';
import { recommendSite } from './advisorSites.js';
import { applyTool, canBuild } from './build.js';
import { roadServiceMask } from './growth.js';
import { tutorialStep } from './tutorial.js';
import { CELL_COUNT, idx, inBounds } from './grid.js';
import { KIND, TERRAIN } from './kinds.js';
import { generateLake } from './lake.js';
import { planOpening } from './opening.js';
import { tick } from './sim.js';
import { createState } from './state.js';

test('開局複製預覽地形，保留所選模式與種子的初始設定', () => {
  const terrain = Object.freeze(new Array(CELL_COUNT).fill(TERRAIN.GRASS));
  const options = { seed: 42, relaxed: true };
  const state = createState({ ...options, terrain });
  assert.deepEqual(state.terrain, terrain);
  assert.notEqual(state.terrain, terrain);
  assert.deepEqual(state, { ...createState(options), terrain });
  state.terrain[idx(4, 4)] = TERRAIN.TREE;
  assert.equal(terrain[idx(4, 4)], TERRAIN.GRASS);
});

test('五格開局道路留下固定的逐格提示，並可施工到財政步驟', () => {
  const seed = 42;
  const terrain = Object.freeze(generateLake(seed));
  const plan = planOpening(terrain);
  assert.ok(plan);
  assert.deepEqual(plan, planOpening(generateLake(seed)));
  assert.equal(plan.road.length, 5);
  assert.deepEqual(plan.residential.map((row) => row.length), [5, 5]);
  assert.equal(plan.commercial.length, 2);
  const nextTo = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
  assert.ok(nextTo(...plan.commercial));

  let state = createState({ seed, terrain });
  for (const [tool, cells, startCount] of [
    ['road', plan.road, 0],
    ['res', plan.residential[0], 0],
    ['res', plan.residential[1], 5],
    ['com', plan.commercial, 0],
    ['park', [plan.park], 0],
  ]) {
    for (const [i, { x, y }] of cells.entries()) {
      const hint = tutorialStep(state, false, plan);
      assert.equal(hint.tool, tool);
      assert.equal(hint.count, startCount + i);
      assert.deepEqual(hint.cells, cells.slice(i));
      if (tool === 'res' || tool === 'com') assert.equal(roadServiceMask(state)[idx(x, y)], 1);
      const result = applyTool(state, tool, x, y);
      assert.equal(result.ok, true);
      state = result.state;
    }
  }

  assert.equal(state.money, 1720);
  assert.equal(state.rng, createState({ seed }).rng);
  assert.equal(tutorialStep(state, false, plan).id, 'finance');
  assert.equal(tutorialStep(state, true, plan).id, 'grow');

  const starter = state;
  for (let day = 0; day < 150 && !state.milestones.includes('settlement'); day++) {
    state = tick(state).state;
  }
  assert.equal(tutorialStep(state, true, plan).id, 'done');
  const site = recommendSite(state, { code: 'more_res', tool: 'res' });
  assert.ok(site);
  assert.equal(canBuild(state, 'res', site.x, site.y).ok, true);
  assert.equal(roadServiceMask(state)[idx(site.x, site.y)], 1);

  let expanded = starter;
  const { road, residential } = plan.expansion;
  assert.equal(road.length, 5);
  assert.ok(plan.road.some((cell) => nextTo(cell, road[0])));
  for (const [i, { x, y }] of road.entries()) {
    if (i > 0) assert.ok(nextTo(road[i - 1], road[i]));
    assert.notEqual(expanded.terrain[idx(x, y)], TERRAIN.WATER);
    const result = applyTool(expanded, 'road', x, y);
    assert.equal(result.ok, true);
    expanded = result.state;
  }
  assert.equal(residential.length, 10);
  const served = roadServiceMask(expanded);
  for (const { x, y } of residential) {
    assert.equal(served[idx(x, y)], 1);
    const result = applyTool(expanded, 'res', x, y);
    assert.equal(result.ok, true);
    expanded = result.state;
  }
  assert.equal(expanded.kind[idx(plan.park.x, plan.park.y)], KIND.PARK);
});

function terrainPatch(terrain, x, y, vertical = false, forestFrom = 5) {
  function paint(dx, dy, kind) {
    const [nx, ny] = vertical ? [x + dy, y + dx] : [x + dx, y + dy];
    if (inBounds(nx, ny)) terrain[idx(nx, ny)] = kind;
  }

  for (let dx = forestFrom; dx <= 10; dx++) {
    for (let dy = -3; dy <= 3; dy++) paint(dx, dy, TERRAIN.TREE);
  }
  for (let dx = 0; dx < 5; dx++) {
    for (let dy = -1; dy <= 1; dy++) paint(dx, dy, TERRAIN.GRASS);
  }
  for (const [dx, dy] of [[1, -2], [2, -2], [-1, 0]]) paint(dx, dy, TERRAIN.GRASS);
}

test('只能拆除教學的公園才能連到腹地時，淘汰該開局', () => {
  const terrain = new Array(CELL_COUNT).fill(TERRAIN.WATER);
  terrainPatch(terrain, 18, 14, false, 11);
  for (let x = 7; x <= 16; x++) {
    for (let y = 11; y <= 17; y++) terrain[idx(x, y)] = TERRAIN.TREE;
  }
  assert.equal(planOpening(terrain), null);
});

test('開局路線同分時先比較方向，再比較起點座標', () => {
  for (const [first, second, vertical] of [
    [[16, 19], [40, 19], false],
    [[13, 15], [19, 9], true],
  ]) {
    const terrain = new Array(CELL_COUNT).fill(TERRAIN.WATER);
    terrainPatch(terrain, ...second, vertical);
    assert.deepEqual(planOpening(terrain)?.road[0], { x: second[0], y: second[1] });
    terrainPatch(terrain, ...first);
    const road = planOpening(terrain)?.road;
    assert.deepEqual(road, Array.from({ length: 5 }, (_, dx) => ({ x: first[0] + dx, y: first[1] })));
  }
  const terrain = new Array(CELL_COUNT).fill(TERRAIN.WATER);
  terrainPatch(terrain, 28, 13);
  for (let y = 10; y <= 16; y++) {
    for (let x = 27; x < 39; x++) terrain[idx(x, 40 - y)] = terrain[idx(x, y)];
  }
  assert.deepEqual(planOpening(terrain)?.road[0], { x: 28, y: 13 });
});

test('最近的空地只能鋪道路時，改用較遠且能完成教學的路線', () => {
  const terrain = new Array(CELL_COUNT).fill(TERRAIN.WATER);
  for (let x = 18; x <= 22; x++) terrain[idx(x, 14)] = TERRAIN.GRASS;
  assert.equal(planOpening(terrain), null);

  terrainPatch(terrain, 6, 13);
  assert.deepEqual(planOpening(terrain)?.road[0], { x: 6, y: 13 });
});

test('改在預覽路線外合法鋪路後，依實際施工進度提示', () => {
  const terrain = new Array(CELL_COUNT).fill(TERRAIN.GRASS);
  const state = createState({ terrain });
  const plan = planOpening(terrain);
  const built = applyTool(state, 'road', 3, 3).state;
  const hint = tutorialStep(built, false, plan);
  assert.equal(hint.count, 1);
  assert.deepEqual(hint, tutorialStep(built));
  assert.ok(hint.cells.some(({ x, y }) => Math.abs(x - 3) + Math.abs(y - 3) === 1));
});

test('第二條街留下九格可用住宅地時淘汰，增加第十格才合格', () => {
  const terrain = new Array(CELL_COUNT).fill(TERRAIN.WATER);
  terrainPatch(terrain, 18, 14, false, 11);
  for (let x = 23; x <= 27; x++) {
    terrain[idx(x, 13)] = TERRAIN.TREE;
    terrain[idx(x, 14)] = TERRAIN.TREE;
    if (x < 27) terrain[idx(x, 15)] = TERRAIN.TREE;
  }
  assert.equal(planOpening(terrain), null);

  terrain[idx(27, 15)] = TERRAIN.TREE;
  assert.deepEqual(planOpening(terrain)?.expansion.road, [23, 24, 25, 26, 27].map((x) => ({ x, y: 14 })));
});

test('開局檢查逾時後不回傳計畫，可對同一地形重新檢查', () => {
  const terrain = Object.freeze(generateLake(42));
  let checksLeft = 1;
  assert.equal(planOpening(terrain, () => checksLeft-- > 0), null);
  assert.ok(planOpening(terrain));
});
