// 等角座標換算：純函式，不碰 Phaser，方便在 node 測試。
// 世界座標 1 單位 = 1 個貼圖像素；格子是 2:1 的菱形，(0, 0) 在地圖最上方。
import { MAP_W, MAP_H } from '../rules/tuning.js';

export const TILE_W = 64;
export const TILE_H = 32;

const HALF_W = TILE_W / 2;
const HALF_H = TILE_H / 2;

// 同一條對角線（x + y 相同）上的格子互不遮擋，所以層次以 x + y 為主；
// 同一格內的東西用小數位排先後，小數必須小於 1 才不會蓋過下一條對角線。
export const LAYER = { ground: 0, road: 0.1, actor: 0.15, building: 0.2, flame: 0.3, cover: 0.35 };

// 不屬於任何一格的東西（煙、閃光、游標）要永遠蓋在所有格子上面：深度比最大的 x + y（66）高很多
export const DEPTH_ON_TOP = { fx: 1000, cursor: 1100 };

// 該格菱形「中心」的世界座標；x、y 可以是小數（沿路走動的小人用）
export function cellToWorld(x, y) {
  return { x: (x - y) * HALF_W, y: (x + y) * HALF_H };
}

// 物件貼圖的原點 (0.5, 1) 對齊的位置：該格菱形最下方的頂點
export function cellBase(x, y) {
  const c = cellToWorld(x, y);
  return { x: c.x, y: c.y + HALF_H };
}

// 世界座標 → 格子（整數，不檢查邊界）。菱形在格子座標系裡是邊長 1 的方塊，四捨五入就對回該格。
export function worldToCell(wx, wy) {
  return {
    x: Math.floor(wx / TILE_W + wy / TILE_H + 0.5),
    y: Math.floor(wy / TILE_H - wx / TILE_W + 0.5),
  };
}

export function depthOf(x, y, layer = 0) {
  return x + y + layer;
}

// 整張地圖在世界座標的外框（含最外圍菱形的頂點）
export function mapBounds() {
  return {
    left: cellToWorld(0, MAP_H - 1).x - HALF_W,
    right: cellToWorld(MAP_W - 1, 0).x + HALF_W,
    top: cellToWorld(0, 0).y - HALF_H,
    bottom: cellToWorld(MAP_W - 1, MAP_H - 1).y + HALF_H,
  };
}
