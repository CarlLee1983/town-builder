import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankState, put } from './fixtures.js';
import { encodeSave, decodeSave } from './save.js';
import { createState, LAYERS } from './state.js';
import { KIND, TERRAIN } from './kinds.js';
import { MAP_W, SAVE_VERSION, SAVE_KEY } from './tuning.js';
import { classifyTerrain } from './terrain.js';
import { computeLandValue } from './landvalue.js';
import { idx } from './grid.js';

function lakeState() {
  const state = blankState();
  for (let y = 7; y < 25; y++) {
    for (let x = 10; x < 34; x++) state.terrain[idx(x, y)] = TERRAIN.WATER;
  }
  return state;
}

test('存檔轉成文字再讀回來，內容一致', () => {
  const s = put(blankState(), [[3, 3, KIND.RES, 2], [4, 3, KIND.PLAZA]]);
  assert.deepEqual(decodeSave(encodeSave(s)), s);
});

test('讀回開發過的 v4 河畔與湖區時會保留逐格地形，水域身分仍可辨認', () => {
  const river = createState({ seed: 11, relaxed: true });
  for (const [state, type] of [[river, 'river'], [lakeState(), 'lake']]) {
    const bridge = state.terrain.indexOf(TERRAIN.WATER);
    state.kind[bridge] = KIND.ROAD;
    state.terrain[1] = TERRAIN.TREE;
    state.kind[2] = KIND.RES;
    state.level[2] = 2;
    state.burn[2] = 3;
    state.sick[2] = 5;
    Object.assign(state, { day: 37, money: 4123, rng: 731, milestones: ['village'] });
    const loaded = decodeSave(JSON.stringify({ v: 4, state }));
    assert.deepEqual(loaded, state);
    assert.equal(classifyTerrain(loaded.terrain), type);
  }
});

test('讀回空白與零星水域的 v4 地圖時不會誤判為湖區', () => {
  const state = blankState();
  assert.equal(classifyTerrain(decodeSave(encodeSave(state)).terrain), null);
  state.terrain[10 * MAP_W + 17] = TERRAIN.WATER;
  assert.equal(classifyTerrain(decodeSave(encodeSave(state)).terrain), null);
});

test('河畔與湖區讀檔時依保存的地形計算岸邊地價', () => {
  const river = blankState();
  for (let x = 0; x < MAP_W; x++) river.terrain[idx(x, 10)] = TERRAIN.WATER;
  for (const [original, cells, expected] of [
    [put(river, [[16, 10, KIND.ROAD]]), [[16, 9], [16, 8]], [0.4, 0.4]],
    [put(lakeState(), [[12, 7, KIND.ROAD]]), [[12, 6], [12, 5]], [0.45, 0.4]],
  ]) {
    const loaded = decodeSave(encodeSave(original));
    const withDifferentSeed = decodeSave(encodeSave({ ...loaded, seed: original.seed + 1000 }));
    for (const state of [loaded, withDifferentSeed]) {
      assert.deepEqual(state.terrain, original.terrain);
      const landValue = computeLandValue(state);
      assert.deepEqual(cells.map(([x, y]) => landValue[idx(x, y)]), expected);
    }
  }
});

test('存檔版本 4，逐格資料有地形、種類、等級、火、疫病五層，沒有新手引導欄位', () => {
  assert.equal(SAVE_VERSION, 4);
  assert.deepEqual(LAYERS, ['terrain', 'kind', 'level', 'burn', 'sick']);
  const keys = Object.keys(createState({ seed: 1 })).sort();
  assert.deepEqual(keys, ['burn', 'day', 'kind', 'lastDisasterDay', 'level', 'milestones', 'money', 'relaxed', 'rng', 'seed', 'sick', 'terrain', 'version']);
});

test('損毀的文字會丟出帶原因的錯誤', () => {
  assert.throws(() => decodeSave('{壞掉'), /存檔內容不是有效的 JSON/);
  assert.throws(() => decodeSave('null'), /存檔格式不正確/);
});

test('版本不符、陣列長度不對都拒絕', () => {
  const ok = JSON.parse(encodeSave(blankState()));
  assert.throws(() => decodeSave(JSON.stringify({ ...ok, v: SAVE_VERSION + 1 })), /存檔版本/);
  const bad = structuredClone(ok);
  bad.state.level.pop();
  assert.throws(() => decodeSave(JSON.stringify(bad)), /level/);
  const noMoney = structuredClone(ok);
  noMoney.state.money = 'abc';
  assert.throws(() => decodeSave(JSON.stringify(noMoney)), /money/);
});

test('存檔鍵名固定不帶版本，版本只寫在內容裡，舊版（v2）存檔讀檔時會被拒絕並說明', () => {
  assert.equal(SAVE_KEY, 'town-builder:save');
  const old = JSON.parse(encodeSave(blankState()));
  assert.throws(() => decodeSave(JSON.stringify({ ...old, v: 2 })), /存檔版本 2 與遊戲版本 4 不相容/);
});

test('逐格檢查 kind、level、terrain、burn、sick 在合法範圍，否則視為讀檔失敗', () => {
  const ok = JSON.parse(encodeSave(blankState()));
  const tamper = (layer, i, value) => {
    const bad = structuredClone(ok);
    bad.state[layer][i] = value;
    return JSON.stringify(bad);
  };
  assert.throws(() => decodeSave(tamper('kind', 7, 99)), /kind 第 7 格/);
  assert.throws(() => decodeSave(tamper('kind', 7, 19)), /kind 第 7 格/);
  assert.throws(() => decodeSave(tamper('level', 3, 4)), /level 第 3 格/);
  assert.throws(() => decodeSave(tamper('level', 0, 9)), /level 第 0 格/);
  assert.throws(() => decodeSave(tamper('terrain', 0, -1)), /terrain 第 0 格/);
  assert.throws(() => decodeSave(tamper('level', 5, 1.5)), /level 第 5 格/);
  assert.throws(() => decodeSave(tamper('burn', 2, -3)), /burn 第 2 格/);
  assert.throws(() => decodeSave(tamper('burn', 2, 'x')), /burn 第 2 格/);
  assert.throws(() => decodeSave(tamper('sick', 9, -1)), /sick 第 9 格/);
  assert.throws(() => decodeSave(tamper('sick', 9, 2.5)), /sick 第 9 格/);
  assert.doesNotThrow(() => decodeSave(tamper('kind', 7, 18)));
});
