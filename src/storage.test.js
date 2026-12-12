import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasSave, loadGame, saveGame } from './storage.js';
import { blankState, put } from './rules/fixtures.js';
import { KIND, TERRAIN } from './rules/kinds.js';

const KEY = 'town-builder:save';

function withStorage(entries, run) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const data = new Map(entries);
  const writes = [];
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => data.get(key) ?? null,
      setItem(key, value) {
        writes.push(key);
        data.set(key, value);
      },
    },
  });
  try {
    run(data, writes);
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  }
}

test('讀取 1,120 格的 v3 存檔時回報版本不相容，並保留原檔', () => {
  const state = { seed: 1, day: 37, money: 4123, rng: 731, lastDisasterDay: -1, milestones: [], relaxed: true };
  for (const layer of ['terrain', 'kind', 'level', 'burn', 'sick']) state[layer] = Array(1120).fill(0);
  const oldSave = JSON.stringify({ v: 3, state });

  withStorage([[KEY, oldSave]], (data, writes) => {
    assert.equal(hasSave(), true);
    assert.throws(() => loadGame(), /存檔版本 3 與遊戲版本 4 不相容/);
    assert.deepEqual(writes, []);
    assert.deepEqual([...data], [[KEY, oldSave]]);
  });
});

test('以固定鍵名寫入 v4 城鎮，再讀回 2,400 格的完整資料', () => {
  const state = put(blankState({ relaxed: true }), [[59, 39, KIND.RES, 2], [58, 39, KIND.ROAD]]);
  state.terrain[2398] = TERRAIN.WATER;
  state.burn[2399] = 3;
  state.sick[2399] = 5;
  Object.assign(state, { day: 37, money: 4123, rng: 731, milestones: ['village'] });

  withStorage([], (data, writes) => {
    saveGame(state);
    assert.deepEqual(writes, [KEY]);
    assert.equal(JSON.parse(data.get(KEY)).v, 4);
    const loaded = loadGame();
    for (const layer of ['terrain', 'kind', 'level', 'burn', 'sick']) assert.equal(loaded[layer].length, 2400);
    assert.equal(loaded.kind[2399], KIND.RES);
    assert.deepEqual(loaded, state);
  });
});
