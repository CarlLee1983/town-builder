import { MAX_LEVEL } from '../../rules/tuning.js';
import { FACILITY_KEY, ZONE_LETTER } from '../tileKeys.js';

// 格子貼圖寬 64，最下方 32 像素是菱形，物件往上延伸。道路與橋由底層貼圖提供草地與水面。
export const TEXTURE_ORIGIN = { x: 0.5, y: 1 };

export function loadTileTextures(loader, baseUrl) {
  const keys = ['grass_0', 'grass_1', 'grass_2', 'water_0', 'water_1', 'tree', 'flame_0', 'flame_1', 'sick'];
  keys.push(...Object.values(FACILITY_KEY));
  for (let mask = 0; mask < 16; mask++) keys.push(`road_${mask}`, `bridge_${mask}`);
  for (const letter of Object.values(ZONE_LETTER)) {
    keys.push(`zone_${letter}`);
    for (let level = 1; level <= MAX_LEVEL; level++) keys.push(`bld_${letter}_${level}`);
  }
  for (const key of keys) loader.image(key, `${baseUrl}tiles/${key}.png`);
}
