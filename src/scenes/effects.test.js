import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankState, put } from '../rules/fixtures.js';
import { KIND } from '../rules/kinds.js';
import Effects from './effects.js';

test('工業區升到 2、3 級時，煙從各自的 PNG 煙囪頂端冒出', () => {
  const images = [];
  const scene = {
    time: { addEvent() {} },
    tweens: { add() {} },
    add: {
      image(x, y, key) {
        images.push({ x, y, key });
        return { x, y, setDepth() { return this; }, setAlpha() { return this; } };
      },
    },
  };
  const effects = new Effects(scene);
  for (const level of [1, 2, 3]) {
    effects.setSmokers(put(blankState(), [[5, 5, KIND.IND, level]]));
    effects.puff();
  }
  assert.deepEqual(images, [{ x: -12, y: 131, key: 'smoke' }, { x: -12, y: 120, key: 'smoke' }]);
});
