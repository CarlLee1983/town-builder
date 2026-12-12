import { EventEmitter } from 'node:events';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blankState, put } from '../rules/fixtures.js';
import { idx } from '../rules/grid.js';
import { KIND } from '../rules/kinds.js';
import { toolById } from '../rules/tools.js';
import { tutorialStep } from '../rules/tutorial.js';
import { cellToWorld } from './iso.js';
import Placement from './placement.js';

function dragAcrossRoad(teach) {
  let state = put(blankState(), [1, 2, 3, 4].map((x) => [x, 4, KIND.ROAD]));
  let tool = toolById('road');
  let tutorial = teach ? tutorialStep(state) : null;
  let commits = 0;
  const input = new EventEmitter();
  const image = {
    setOrigin() { return this; },
    setDepth() { return this; },
    setVisible() { return this; },
    setPosition() { return this; },
    setTexture() { return this; },
  };
  new Placement({ input, add: { image: () => image } }, {
    controls: { cam: { x: -200, y: 0, width: 568, height: 225 }, busy: false, screenToWorld: (x, y) => ({ x, y }) },
    getState: () => state,
    getTool: () => tool,
    ...(teach ? { getTutorial: () => tutorial } : {}),
    isLocked: () => false,
    onBuilt(next) {
      state = next;
      commits++;
      if (tutorial && tutorialStep(state).id !== tutorial.id) {
        tutorial = tutorialStep(state);
        tool = null;
      }
    },
    onRejected() {},
    onHover() {},
  });

  input.emit('pointerdown', { ...cellToWorld(4, 4), leftButtonDown: () => true });
  input.emit('pointermove', { ...cellToWorld(7, 4), isDown: true });
  return {
    kinds: [5, 6, 7].map((x) => state.kind[idx(x, 4)]),
    commits,
  };
}

test('快速拖曳跨過教學目標時，只建到第五格道路', () => {
  assert.deepEqual(dragAcrossRoad(true), {
    kinds: [KIND.ROAD, KIND.NONE, KIND.NONE],
    commits: 1,
  });
});

test('一般拖曳仍補齊滑鼠跳過的格子，並一次提交', () => {
  assert.deepEqual(dragAcrossRoad(false), {
    kinds: [KIND.ROAD, KIND.ROAD, KIND.ROAD],
    commits: 1,
  });
});

test('工具列旁的空白處不能在鏡頭以外施工', () => {
  const controls = {
    cam: { x: 0, y: 51, width: 568, height: 174 },
    screenToWorld: () => cellToWorld(20, 22),
  };
  const pick = (y) => Placement.prototype.cellAt.call({ controls }, { x: 150, y });
  assert.deepEqual(pick(224), { x: 20, y: 22 });
  assert.equal(pick(225), null);
  assert.equal(pick(270), null);
});
