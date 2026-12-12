import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRng, randInt, shuffled } from './random.js';

test('同一個種子產生同一串亂數，且落在 [0,1)', () => {
  const a = createRng(42);
  const b = createRng(42);
  const seqA = Array.from({ length: 5 }, a);
  assert.deepEqual(seqA, Array.from({ length: 5 }, b));
  assert.ok(seqA.every((v) => v >= 0 && v < 1));
  assert.notDeepEqual(seqA, Array.from({ length: 5 }, createRng(43)));
});

test('取出內部狀態後能從同一點接續', () => {
  const a = createRng(7);
  a();
  a();
  const resumed = createRng(a.state());
  assert.equal(resumed(), a());
});

test('randInt 含上下界', () => {
  assert.equal(randInt(() => 0, 40, 70), 40);
  assert.equal(randInt(() => 0.999999, 40, 70), 70);
});

test('shuffled 回傳 0..n-1 的排列，亂數固定為 0 時順序可預測', () => {
  assert.deepEqual([...shuffled(createRng(3), 6)].sort(), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(shuffled(() => 0, 4), [1, 2, 3, 0]);
});
