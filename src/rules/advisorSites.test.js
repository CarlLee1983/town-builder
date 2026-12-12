import test from 'node:test';
import assert from 'node:assert/strict';
import { advise } from './advisor.js';
import { recommendSite, refreshSite } from './advisorSites.js';
import { blankState, put, setTerrain } from './fixtures.js';
import { idx } from './grid.js';
import { KIND, TERRAIN } from './kinds.js';
import { cloneState } from './state.js';

test('第一條路使用新手選址的第一格，回傳可直接施工的費用且不改動城市', () => {
  const state = blankState();
  const before = cloneState(state);
  const [advice] = advise(state);
  assert.deepEqual(recommendSite(state, advice), {
    x: 28, y: 20, tool: 'road', cost: 10, upkeep: 0.05, reason: 'starter', value: 0,
  });
  assert.deepEqual(state, before);
  assert.equal(recommendSite({ ...state, money: 9 }, advice), null);
});

test('延伸道路優先涵蓋最多尚未接通的分區，可計算橋梁費用及重驗選址', () => {
  const state = setTerrain(put(blankState(), [
    [1, 5, KIND.ROAD], [3, 5, KIND.RES], [8, 5, KIND.RES],
    [9, 4, KIND.COM], [9, 6, KIND.IND],
  ]), [[9, 5, TERRAIN.WATER]]);
  const advice = { code: 'extend_road', tool: 'road' };
  assert.deepEqual(recommendSite(state, advice), {
    x: 9, y: 5, tool: 'road', cost: 40, upkeep: 0.05, reason: 'connect', value: 3,
  });
  assert.deepEqual(recommendSite(state, advice, { x: 7, y: 5 }), {
    x: 7, y: 5, tool: 'road', cost: 10, upkeep: 0.05, reason: 'connect', value: 1,
  });
  assert.equal(recommendSite(state, advice, { x: 2, y: 5 }), null);
  assert.equal(recommendSite({ ...state, money: 39 }, advice, { x: 9, y: 5 }), null);
  assert.equal(recommendSite({ ...state, money: 39 }, advice).x, 10);
  assert.equal(recommendSite(put(state, [[9, 5, KIND.ROAD]]), advice), null);
});

test('住宅選址使用道路範圍內的住宅地價，計入實際工業與電廠的扣分', () => {
  const state = put(blankState(), [
    [10, 10, KIND.ROAD], [10, 8, KIND.POWER],
    [10, 12, KIND.IND, 1], [12, 11, KIND.PARK],
  ]);
  const advice = { code: 'zone_res', tool: 'res' };
  assert.deepEqual(recommendSite(state, advice), {
    x: 11, y: 9, tool: 'res', cost: 15, upkeep: 0, reason: 'zone', value: 0.25,
  });
  assert.equal(recommendSite(state, advice, { x: 11, y: 10 }).value, 0);
  assert.equal(recommendSite(state, advice, { x: 12, y: 11 }), null);
  assert.equal(recommendSite(state, advice, { x: 13, y: 10 }), null);
  assert.equal(recommendSite(blankState(), advice), null);
});

test('工業選址在道路範圍內把受影響的住宅分區降到最少', () => {
  const state = put(blankState(), [
    [10, 10, KIND.ROAD], [8, 10, KIND.RES, 1], [10, 8, KIND.RES],
  ]);
  const advice = { code: 'more_ind', tool: 'ind' };
  assert.deepEqual(recommendSite(state, advice), {
    x: 11, y: 11, tool: 'ind', cost: 20, upkeep: 0, reason: 'industry', value: 0,
  });
  assert.equal(recommendSite(state, advice, { x: 9, y: 9 }).value, 2);
  assert.equal(recommendSite(state, advice, { x: 15, y: 10 }), null);
});

test('電廠避開住宅並保留全域供電，即使離道路太遠也能建造', () => {
  const state = put(blankState(), [
    [10, 10, KIND.ROAD], [8, 10, KIND.RES, 1], [10, 8, KIND.RES],
  ]);
  const advice = { code: 'need_power', tool: 'power' };
  assert.deepEqual(recommendSite(state, advice), {
    x: 12, y: 11, tool: 'power', cost: 300, upkeep: 1, reason: 'power', value: 0,
  });
  assert.equal(recommendSite(state, advice, { x: 11, y: 11 }).value, 2);
  assert.equal(recommendSite({ ...state, money: 299 }, advice), null);
});

test('水塔的容量不看距離，優先選靠近城鎮的合法位置', () => {
  const state = put(blankState(), [[10, 10, KIND.ROAD]]);
  const advice = { code: 'need_water', tool: 'water' };
  assert.deepEqual(recommendSite(state, advice), {
    x: 10, y: 9, tool: 'water', cost: 150, upkeep: 0.5, reason: 'water', value: 150,
  });
  assert.equal(recommendSite(state, advice, { x: 0, y: 0 }).value, 150);
  assert.equal(recommendSite(state, advice, { x: 10, y: 10 }), null);
});

test('學校只計入沒有學校或圖書館涵蓋的已建住宅', () => {
  const state = put({ ...blankState(), milestones: ['village', 'town'] }, [
    [10, 10, KIND.RES, 1], [20, 10, KIND.RES, 1], [20, 11, KIND.RES, 1],
    [18, 10, KIND.RES], [10, 11, KIND.LIBRARY],
  ]);
  const advice = { code: 'need_school', tool: 'school' };
  assert.deepEqual(recommendSite(state, advice), {
    x: 17, y: 10, tool: 'school', cost: 200, upkeep: 2, reason: 'school', value: 2,
  });
  assert.equal(recommendSite(state, advice, { x: 14, y: 10 }).value, 1);
  assert.equal(recommendSite(put(state, [[21, 10, KIND.SCHOOL]]), advice), null);
  assert.equal(recommendSite({ ...state, milestones: ['settlement'] }, advice), null);
});

test('診所只計入新增醫療覆蓋的已建住宅，排除既有醫院涵蓋的住宅', () => {
  const state = put({ ...blankState(), milestones: ['settlement', 'borough'] }, [
    [5, 6, KIND.HOSPITAL], [6, 6, KIND.RES, 1],
    [20, 6, KIND.RES, 1], [20, 7, KIND.RES, 1], [20, 8, KIND.RES],
    [21, 6, KIND.COM, 1],
  ]);
  const advice = { code: 'need_clinic', tool: 'clinic' };
  const recommendation = recommendSite(state, advice);
  assert.equal(recommendation.reason, 'safety');
  assert.equal(recommendation.value, 2);
  assert.equal(recommendSite(state, advice, { x: 15, y: 6 }).value, 1);
  assert.equal(recommendSite(put(state, [[21, 5, KIND.CLINIC]]), advice), null);
});

test('警察局涵蓋的新增治安目標是已建商業與辦公區', () => {
  const state = put({ ...blankState(), milestones: ['village', 'town'] }, [
    [5, 6, KIND.POLICE], [8, 6, KIND.COM, 1],
    [20, 6, KIND.COM, 1], [20, 7, KIND.OFFICE, 1], [20, 8, KIND.RES, 1],
  ]);
  const advice = { code: 'need_police', tool: 'police' };
  assert.equal(recommendSite(state, advice).value, 2);
  assert.equal(recommendSite(state, advice, { x: 12, y: 6 }).value, 1);
});

test('救火選址只計入新消防局能撲滅的現有火災', () => {
  const state = put({ ...blankState(), milestones: ['town'] }, [
    [5, 6, KIND.FIRE], [8, 6, KIND.COM, 1],
    [20, 6, KIND.COM, 1], [20, 7, KIND.IND, 1], [20, 8, KIND.RES, 1],
  ]);
  for (const [x, y] of [[8, 6], [20, 6], [20, 7]]) state.burn[idx(x, y)] = 3;
  const advice = { code: 'fire_active', tool: 'fire' };
  const recommendation = recommendSite(state, advice);
  assert.equal(recommendation.reason, 'fire');
  assert.equal(recommendation.value, 2);
  assert.equal(recommendSite(state, advice, { x: 12, y: 6 }).value, 1);
  assert.equal(recommendSite(put(state, [[21, 6, KIND.FIRE]]), advice), null);
  assert.equal(recommendSite(state, { ...advice, tool: null }), null);
});

test('服務選址只計入缺少該項服務且地價阻礙成長的分區', () => {
  const state = put(blankState(), [
    [0, 0, KIND.POWER], [0, 1, KIND.WATER],
    [4, 4, KIND.PARK], [4, 5, KIND.RES, 2], [5, 5, KIND.ROAD],
    [12, 5, KIND.RES, 1], [13, 5, KIND.ROAD], [14, 5, KIND.RES, 1],
    [13, 8, KIND.RES, 1], [14, 6, KIND.RES],
  ]);
  const advice = { code: 'need_service', tool: 'park' };
  const recommendation = recommendSite(state, advice);
  assert.equal(recommendation.reason, 'service');
  assert.equal(recommendation.value, 2);
  assert.equal(recommendSite(state, advice, { x: 4, y: 6 }), null);
  assert.equal(recommendSite(state, advice, { x: 13, y: 9 }), null);
  assert.equal(recommendSite(put(state, [[13, 6, KIND.PARK]]), advice), null);
});

test('顧問撤回商業區建議時，即使原格仍合法也要移除標記', () => {
  const state = put(blankState(), [[10, 10, KIND.ROAD], [11, 10, KIND.ROAD]]);
  const advice = advise(state).find((a) => a.code === 'zone_com');
  const site = { ...recommendSite(state, advice), advice };
  assert.deepEqual(refreshSite(state, site), site);
  const next = put(cloneState(state), [[10, site.y === 9 ? 11 : 9, KIND.COM]]);
  assert.ok(recommendSite(next, advice, site));
  assert.equal(refreshSite(next, site), null);
});
