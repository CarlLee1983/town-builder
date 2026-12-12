// 把狀態對應成貼圖名稱：純函式，不碰 Phaser，方便在 node 測試。
import { KIND, TERRAIN } from '../rules/kinds.js';
import { MAP_W, MAP_H } from '../rules/tuning.js';

export const ZONE_LETTER = { [KIND.RES]: 'r', [KIND.COM]: 'c', [KIND.OFFICE]: 'o', [KIND.IND]: 'i' };

export const FACILITY_KEY = {
  [KIND.PARK]: 'park',
  [KIND.MARKET]: 'market',
  [KIND.SCHOOL]: 'school',
  [KIND.LIBRARY]: 'library',
  [KIND.CLINIC]: 'clinic',
  [KIND.HOSPITAL]: 'hospital',
  [KIND.FIRE]: 'fire_station',
  [KIND.POLICE]: 'police',
  [KIND.POWER]: 'power_plant',
  [KIND.WATER]: 'water_tower',
  [KIND.STATION]: 'station',
  [KIND.CITYHALL]: 'city_hall',
  [KIND.PLAZA]: 'plaza',
};

const roadAt = (state, x, y) => x >= 0 && y >= 0 && x < MAP_W && y < MAP_H && state.kind[y * MAP_W + x] === KIND.ROAD;

export const ROAD_BIT = { N: 1, E: 2, S: 4, W: 8 };

export function roadMask(state, x, y) {
  return (roadAt(state, x, y - 1) ? ROAD_BIT.N : 0)
    | (roadAt(state, x + 1, y) ? ROAD_BIT.E : 0)
    | (roadAt(state, x, y + 1) ? ROAD_BIT.S : 0)
    | (roadAt(state, x - 1, y) ? ROAD_BIT.W : 0);
}

export function baseKey(state, x, y, frame) {
  const terrain = state.terrain[y * MAP_W + x];
  if (terrain === TERRAIN.WATER) return `water_${frame}`;
  if (terrain === TERRAIN.TREE) return 'tree';
  return `grass_${(x * 7 + y * 13) % 3}`;
}

// 蓋在格子上的東西；空地回傳 null
export function topKey(state, x, y) {
  const i = y * MAP_W + x;
  const kind = state.kind[i];
  const level = state.level[i];
  if (kind === KIND.NONE) return null;
  if (kind === KIND.ROAD) return `${state.terrain[i] === TERRAIN.WATER ? 'bridge' : 'road'}_${roadMask(state, x, y)}`;
  if (!(kind in ZONE_LETTER)) return FACILITY_KEY[kind];
  return level === 0 ? `zone_${ZONE_LETTER[kind]}` : `bld_${ZONE_LETTER[kind]}_${level}`;
}

// 貼地的東西（道路、橋、空分區）要排在同一格的建築與火焰之前；空地是 null
export function topLayer(state, x, y) {
  const i = y * MAP_W + x;
  const kind = state.kind[i];
  if (kind === KIND.NONE) return null;
  return kind === KIND.ROAD || (state.level[i] === 0 && kind in ZONE_LETTER) ? 'road' : 'building';
}

// 疊在格子上的火焰或疫病圖示；兩者都沒有就是 null。火燒毀的是整棟建築，所以火焰優先
export function overlayKey(state, x, y, frame) {
  const i = y * MAP_W + x;
  if (state.burn[i] > 0) return `flame_${frame}`;
  return state.sick[i] > 0 ? 'sick' : null;
}
