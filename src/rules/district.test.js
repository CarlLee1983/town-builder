import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyTool } from './build.js';
import { prepareOpening } from './district.js';
import { deriveStats } from './economy.js';
import { idx, inBounds, NEIGHBORS4 } from './grid.js';
import { roadServiceMask } from './growth.js';
import { KIND, TERRAIN } from './kinds.js';
import { buildPreview } from './preview.js';
import { tutorialStep } from './tutorial.js';

test('兩種地形的三種開局共用種子、地形與預鋪路網', () => {
  for (const type of ['river', 'lake']) {
    const candidate = buildPreview(type, 41);
    assert.ok(candidate?.district, type);
    const { seed, terrain, district } = JSON.parse(JSON.stringify(candidate));
    assert.deepEqual({ ...candidate, seed, terrain, district }, buildPreview(type, 41));
    const planned = prepareOpening(candidate);
    const free = prepareOpening(candidate, 'free');
    const demo = prepareOpening(candidate, 'demo', true);
    for (const city of [planned, free, demo]) {
      assert.equal(city.state.seed, 41);
      assert.deepEqual(city.state.terrain, candidate.terrain);
      assert.notEqual(city.state.terrain, candidate.terrain);
      assert.equal(city.state.day, 0);
    }
    const roads = (state) => state.kind.flatMap((kind, i) => kind === KIND.ROAD ? [i] : []);
    assert.deepEqual(roads(planned.state), roads(demo.state));
    assert.equal(roads(planned.state).length, district.roads.length);
    assert.ok(planned.state.kind.every((kind) => kind === KIND.ROAD || kind === KIND.NONE));
    assert.ok(free.state.kind.every((kind) => kind === KIND.NONE));
    assert.equal(planned.state.money, 2000);
    assert.equal(demo.state.money, 10000);
    assert.equal(demo.state.relaxed, true);
    assert.equal(planned.teach, true);
    assert.equal(free.teach, true);
    assert.equal(demo.teach, false);
    assert.equal(tutorialStep(planned.state, false, planned.plan).id, 'res');
    assert.deepEqual(tutorialStep(free.state, false, free.plan).cells, candidate.road);
    assert.equal(deriveStats(demo.state).population > 0, true);
    assert.ok(demo.state.kind.includes(KIND.COM));
    assert.ok(demo.state.kind.includes(KIND.PARK));
  }
});

test('拆除預鋪道路後，教學依現況建議住宅，原道路可再施工', () => {
  const candidate = buildPreview('lake', 41);
  const { state, plan } = prepareOpening(candidate);
  const [{ x, y }] = candidate.district.roads;
  const removed = applyTool(state, 'bulldoze', x, y);
  assert.equal(removed.ok, true);
  assert.equal(removed.state.kind[idx(x, y)], KIND.NONE);
  assert.equal(tutorialStep(removed.state, false, plan).id, 'res');
  assert.equal(applyTool(removed.state, 'road', x, y).ok, true);
});

test('種子掃描保留沿岸、連通、封閉且有道路服務的四到六個街廓', () => {
  const counts = new Set();
  for (const type of ['river', 'lake']) {
    for (const seed of [0, 1, 2, 3, 4, 41, 97, 2026]) {
      const candidate = buildPreview(type, seed);
      assert.ok(candidate, `${type} seed ${seed}`);
      const { blocks, roads, buildings } = candidate.district;
      const { state } = prepareOpening(candidate);
      assert.ok(blocks.length >= 4 && blocks.length <= 6);
      counts.add(blocks.length);
      const served = roadServiceMask(state);
      const interiors = new Set();
      for (const { west, east, north, south } of blocks) {
        for (let y = north; y <= south; y++) {
          for (let x = west; x <= east; x++) {
            const i = idx(x, y);
            assert.equal(state.terrain[i], TERRAIN.GRASS);
            if (x === west || x === east || y === north || y === south) {
              assert.equal(state.kind[i], KIND.ROAD);
            } else {
              assert.equal(state.kind[i], KIND.NONE);
              assert.equal(served[i], 1);
              assert.equal(interiors.has(i), false);
              interiors.add(i);
            }
          }
        }
      }
      assert.ok(buildings.length < interiors.size);
      for (const { x, y } of buildings) assert.ok(interiors.has(idx(x, y)));
      const nearWater = roads.filter(({ x, y }) => NEIGHBORS4.some(([dx, dy]) =>
        [1, 2].some((gap) => inBounds(x + gap * dx, y + gap * dy)
          && state.terrain[idx(x + gap * dx, y + gap * dy)] === TERRAIN.WATER)));
      assert.ok(nearWater.length >= 2);

      const remaining = new Set(roads.map(({ x, y }) => idx(x, y)));
      const connected = [roads[0]];
      remaining.delete(idx(roads[0].x, roads[0].y));
      for (const { x, y } of connected) {
        for (const [dx, dy] of NEIGHBORS4) {
          if (inBounds(x + dx, y + dy) && remaining.delete(idx(x + dx, y + dy))) {
            connected.push({ x: x + dx, y: y + dy });
          }
        }
      }
      assert.equal(remaining.size, 0);
    }
  }
  assert.deepEqual(counts, new Set([4, 5, 6]));
});

test('預鋪城鎮可依教學施工到財政，起始道路照常扣維護費', () => {
  for (const type of ['river', 'lake']) {
    const candidate = buildPreview(type, 41);
    let { state, plan } = prepareOpening(candidate);
    const expectedUpkeep = candidate.district.roads.length * 0.05;
    assert.ok(Math.abs(deriveStats(state).upkeep - expectedUpkeep) < 1e-9);
    for (const [id, count, length] of [['res', 0, 5], ['res', 5, 5], ['com', 0, 2], ['park', 0, 1]]) {
      const hint = tutorialStep(state, false, plan);
      assert.equal(hint.id, id);
      assert.equal(hint.count, count);
      assert.equal(hint.cells.length, length);
      for (const [i, { x, y }] of hint.cells.entries()) {
        assert.deepEqual(tutorialStep(state, false, plan).cells, hint.cells.slice(i));
        const result = applyTool(state, hint.tool, x, y);
        assert.equal(result.ok, true);
        state = result.state;
      }
    }
    assert.equal(tutorialStep(state, false, plan).id, 'finance');
    assert.equal(state.money, 1770);
  }
});
