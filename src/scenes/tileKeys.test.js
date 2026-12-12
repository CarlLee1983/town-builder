import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankState, put, setTerrain } from '../rules/fixtures.js';
import { cloneState } from '../rules/state.js';
import { KIND, TERRAIN } from '../rules/kinds.js';
import { idx } from '../rules/grid.js';
import { roadMask, topKey, topLayer, baseKey, overlayKey, FACILITY_KEY } from './tileKeys.js';

test('道路依四向連接自動接圖：北 1、東 2、南 4、西 8', () => {
  const s = put(blankState(), [[5, 5, KIND.ROAD], [5, 4, KIND.ROAD], [6, 5, KIND.ROAD], [4, 5, KIND.ROAD], [5, 6, KIND.ROAD], [9, 9, KIND.ROAD]]);
  assert.equal(roadMask(s, 5, 5), 15);
  assert.equal(roadMask(s, 5, 4), 4);
  assert.equal(roadMask(s, 6, 5), 8);
  assert.equal(roadMask(s, 9, 9), 0);
  assert.equal(topKey(s, 5, 5), 'road_15');
});

test('水上的道路是橋；地圖邊緣不會越界', () => {
  const s = put(setTerrain(blankState(), [[0, 0, TERRAIN.WATER]]), [[0, 0, KIND.ROAD], [1, 0, KIND.ROAD]]);
  assert.equal(topKey(s, 0, 0), 'bridge_2');
  assert.equal(topKey(s, 1, 0), 'road_8');
});

test('分區：空地用淡框貼圖，蓋好的依類型與等級', () => {
  const s = put(blankState(), [[1, 1, KIND.RES], [2, 1, KIND.COM, 2], [3, 1, KIND.IND, 3], [4, 1, KIND.PARK], [5, 1, KIND.FIRE]]);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((x) => topKey(s, x, 1)), ['zone_r', 'bld_c_2', 'bld_i_3', 'park', 'fire_station', null]);
});

test('辦公區有自己的分區貼圖：空地 zone_o，蓋好的 bld_o_等級', () => {
  const s = put(blankState(), [[1, 1, KIND.OFFICE], [2, 1, KIND.OFFICE, 1], [3, 1, KIND.OFFICE, 3]]);
  assert.deepEqual([1, 2, 3].map((x) => topKey(s, x, 1)), ['zone_o', 'bld_o_1', 'bld_o_3']);
});

test('每種設施各有自己的貼圖鍵，彼此不重複', () => {
  const kinds = [KIND.PARK, KIND.MARKET, KIND.SCHOOL, KIND.LIBRARY, KIND.CLINIC, KIND.HOSPITAL, KIND.FIRE, KIND.POLICE, KIND.POWER, KIND.WATER, KIND.STATION, KIND.CITYHALL, KIND.PLAZA];
  const s = put(blankState(), kinds.map((k, x) => [x, 1, k]));
  const keys = kinds.map((_, x) => topKey(s, x, 1));
  assert.deepEqual(keys, ['park', 'market', 'school', 'library', 'clinic', 'hospital', 'fire_station', 'police', 'power_plant', 'water_tower', 'station', 'city_hall', 'plaza']);
  assert.equal(new Set(keys).size, kinds.length);
  assert.deepEqual(Object.keys(FACILITY_KEY).map(Number).sort((a, b) => a - b), [...kinds].sort((a, b) => a - b));
});

test('深度層次：道路、橋、空分區是貼地的，建築與設施立起來', () => {
  const s = put(setTerrain(blankState(), [[4, 1, TERRAIN.WATER]]), [[1, 1, KIND.ROAD], [4, 1, KIND.ROAD], [2, 1, KIND.RES], [3, 1, KIND.RES, 2], [5, 1, KIND.PARK], [6, 1, KIND.POWER]]);
  assert.deepEqual([1, 4, 2, 3, 5, 6, 7].map((x) => topLayer(s, x, 1)), ['road', 'road', 'road', 'building', 'building', 'building', null]);
});

test('地形貼圖與疊加層：火焰與疫病圖示', () => {
  const s = cloneState(setTerrain(blankState(), [[2, 2, TERRAIN.WATER], [3, 2, TERRAIN.TREE]]));
  assert.equal(baseKey(s, 2, 2, 1), 'water_1');
  assert.equal(baseKey(s, 3, 2, 0), 'tree');
  assert.match(baseKey(s, 4, 2, 0), /^grass_[012]$/);
  assert.equal(overlayKey(s, 5, 5, 0), null);
  s.burn[idx(5, 5)] = 2;
  assert.equal(overlayKey(s, 5, 5, 1), 'flame_1');
  s.burn[idx(5, 5)] = 0;
  s.sick[idx(5, 5)] = 3;
  assert.equal(overlayKey(s, 5, 5, 0), 'sick');
  assert.equal(overlayKey(s, 5, 5, 1), 'sick');
});

test('同一格又著火又生病：火焰優先，火滅了才看得到疫病圖示', () => {
  const s = cloneState(blankState());
  s.burn[idx(6, 6)] = 2;
  s.sick[idx(6, 6)] = 3;
  assert.equal(overlayKey(s, 6, 6, 0), 'flame_0');
  s.burn[idx(6, 6)] = 0;
  assert.equal(overlayKey(s, 6, 6, 0), 'sick');
});
