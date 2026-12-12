import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyTool } from './build.js';
import { tick } from './sim.js';
import { createState } from './state.js';
import { idx } from './grid.js';
import { blankState, put, setTerrain } from './fixtures.js';
import { KIND, TERRAIN } from './kinds.js';
import { MAP_H, MAP_W } from './tuning.js';
import { tutorialStep } from './tutorial.js';

test('逐格建造建議的道路時，保留原本的直線直到五格連通', () => {
  let state = blankState();
  const start = tutorialStep(state);
  assert.deepEqual(start, {
    id: 'road', tool: 'road', cells: start.cells, count: 0, target: 5,
  });
  const first = start.cells[0];
  assert.deepEqual(start.cells, Array.from({ length: 5 }, (_, offset) => ({
    x: first.x + offset, y: first.y,
  })));

  for (const [count, { x, y }] of start.cells.entries()) {
    const step = tutorialStep(state);
    assert.equal(step.count, count);
    assert.deepEqual(step.cells, start.cells.slice(count));
    state = applyTool(state, step.tool, x, y).state;
  }
  assert.equal(tutorialStep(state).id, 'res');
});

test('偏離建議的短路可以延伸，只有連通的陸上道路計入進度', () => {
  const state = put(setTerrain(blankState(), [[5, 4, TERRAIN.WATER]]), [
    [2, 4, KIND.ROAD], [3, 4, KIND.ROAD], [4, 4, KIND.ROAD],
    [5, 4, KIND.ROAD], [0, 0, KIND.ROAD],
  ]);
  const step = tutorialStep(state);
  assert.equal(step.id, 'road');
  assert.equal(step.count, 3);
  assert.equal(step.cells.length, 2);
  let built = state;
  for (const { x, y } of step.cells) built = applyTool(built, 'road', x, y).state;
  assert.equal(tutorialStep(built).id, 'res');
});

const starterRoad = [10, 11, 12, 13, 14].map((x) => [x, 10, KIND.ROAD]);
const starterHomes = [11, 12].flatMap((y) => [10, 11, 12, 13, 14].map((x) => [x, y, KIND.RES]));

test('玩家自選的已通路分區會計入，未通路分區不會計入', () => {
  const state = put(blankState(), [
    ...starterRoad, ...starterHomes.slice(0, 4), [10, 8, KIND.COM], [14, 9, KIND.COM],
    [20, 11, KIND.RES], [14, 13, KIND.RES],
  ]);
  const res = tutorialStep(state);
  assert.equal(res.id, 'res');
  assert.equal(res.count, 4);
  assert.equal(res.cells.length, 1);
  // 道路兩格範圍內的住宅也有服務。
  const ready = put(state, starterHomes.map(([x, y]) => [x, y, KIND.RES]));
  assert.equal(tutorialStep(ready).id, 'park');
  const park = tutorialStep(ready).cells[0];
  assert.ok(starterHomes.some(([x, y]) => Math.abs(park.x - x) + Math.abs(park.y - y) <= 3));
});

test('公園已涵蓋住宅仍要確認財政，並達到聚落里程碑才完成', () => {
  const starter = put(blankState(), [
    ...starterRoad, ...starterHomes, [12, 8, KIND.COM], [13, 8, KIND.COM], [12, 13, KIND.PARK],
  ]);
  assert.deepEqual(tutorialStep(starter), { id: 'finance', tool: null, cells: [], count: 0, target: 1 });
  assert.deepEqual(tutorialStep(starter, true), { id: 'grow', tool: null, cells: [], count: 0, target: 30 });

  const grown = put(starter, starterHomes.slice(0, 5).map(([x, y, kind]) => [x, y, kind, 1]));
  assert.equal(tutorialStep(grown, true).id, 'grow');
  const settled = { ...grown, milestones: ['settlement'] };
  assert.equal(tutorialStep(settled).id, 'finance');
  assert.deepEqual(tutorialStep(settled, true), { id: 'done', tool: null, cells: [], count: 30, target: 30 });
});

test('按各地圖種子的教學建造，可以在 150 天內長成聚落', () => {
  for (const seed of [0, 1, 2, 3, 7, 42, 45, 169, 301, 2026]) {
    let state = createState({ seed });
    for (const [expected, progress, target] of [
      ['road', 0, 5], ['res', 0, 10], ['res', 5, 10], ['com', 0, 2], ['park', 0, 1],
    ]) {
      const advice = tutorialStep(state);
      assert.equal(advice.id, expected, `seed ${seed}`);
      assert.equal(advice.count, progress);
      assert.equal(advice.target, target);
      assert.equal(advice.cells.length, expected === 'res' ? 5 : target, `seed ${seed} step ${advice.id}`);
      for (const [count, { x, y }] of advice.cells.entries()) {
        const current = tutorialStep(state);
        assert.deepEqual(current.cells, advice.cells.slice(count), `seed ${seed} step ${advice.id}`);
        assert.equal(state.terrain[idx(x, y)], TERRAIN.GRASS);
        assert.equal(state.kind[idx(x, y)], KIND.NONE);
        const build = applyTool(state, advice.tool, x, y);
        assert.equal(build.ok, true);
        state = build.state;
      }
    }

    assert.equal(tutorialStep(state).id, 'finance');
    for (let day = 0; day < 150 && !state.milestones.includes('settlement'); day++) {
      state = tick(state).state;
    }
    assert.equal(tutorialStep(state, true).id, 'done', `seed ${seed}, day ${state.day}`);
  }
});

test('道路服務範圍沒有空地時，先建短路接到可用分區', () => {
  const state = put(blankState(), [
    ...starterRoad,
    ...Array.from({ length: 5 }, (_, offset) => [10 + offset, 9, KIND.PARK]),
    ...Array.from({ length: 5 }, (_, offset) => [10 + offset, 11, KIND.PARK]),
    ...Array.from({ length: 5 }, (_, offset) => [10 + offset, 8, KIND.PARK]),
    ...Array.from({ length: 5 }, (_, offset) => [10 + offset, 12, KIND.PARK]),
    ...[8, 9, 15, 16].map((x) => [x, 10, KIND.PARK]),
    ...[[9, 9], [9, 11], [15, 9], [15, 11]].map(([x, y]) => [x, y, KIND.PARK]),
  ]);
  const extension = tutorialStep(state);
  assert.equal(extension.id, 'road');
  assert.equal(extension.cells.length, 1);
  const [{ x, y }] = extension.cells;
  const next = tutorialStep(applyTool(state, 'road', x, y).state);
  assert.equal(next.id, 'res');
  assert.ok(next.cells.length > 0);
});

test('住宅旁沒有公園用地時，引導到能同時容納住宅與公園的空地', () => {
  const state = put(blankState(), [
    ...starterRoad, ...starterHomes, [12, 8, KIND.COM], [13, 8, KIND.COM],
  ]);
  const blocked = [];
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      if (starterHomes.some(([hx, hy]) => Math.abs(x - hx) + Math.abs(y - hy) <= 3)) blocked.push([x, y, TERRAIN.TREE]);
    }
  }
  let current = setTerrain(state, blocked.filter(([x, y]) => state.kind[idx(x, y)] === KIND.NONE));
  for (const expected of ['road', 'res', 'park']) {
    const step = tutorialStep(current);
    assert.equal(step.id, expected);
    const [{ x, y }] = step.cells;
    current = applyTool(current, step.tool, x, y).state;
  }
  assert.equal(tutorialStep(current).id, 'finance');
});
