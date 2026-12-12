import { MAP_W } from '../rules/tuning.js';
import { KIND } from '../rules/kinds.js';
import { actorCount, nextRoadStep } from '../rules/traffic.js';
import { deriveStats } from '../rules/economy.js';
import { cellToWorld, depthOf, LAYER } from './iso.js';

const PERSON_SPEED = 1.6; // 格 / 秒
const CAR_SPEED = 3.2;
const LANE_OFFSET = 0.16; // 格
const CAR_ORIGIN_Y = 0.7; // 小車貼圖的車輪落點，讓車貼在路面上

// 沿道路走動的小人與小車，數量隨人口，純裝飾。
export default class Actors {
  constructor(scene) {
    this.scene = scene;
    this.list = [];
    this.roads = [];
    this.state = null;
  }

  sync(state) {
    this.state = state;
    this.roads = [];
    for (let i = 0; i < state.kind.length; i++) if (state.kind[i] === KIND.ROAD) this.roads.push([i % MAP_W, Math.floor(i / MAP_W)]);
    const want = this.roads.length === 0 ? 0 : actorCount(deriveStats(state).population);
    while (this.list.length < want) this.list.push(this.spawn(this.list.length % 3 === 0));
    while (this.list.length > want) this.list.pop().sprite.destroy();
  }

  reset(state) {
    for (const a of this.list) a.sprite.destroy();
    this.list = [];
    this.sync(state);
  }

  spawn(isCar) {
    const sprite = this.scene.add.image(0, 0, isCar ? 'car' : 'person').setOrigin(0.5, isCar ? CAR_ORIGIN_Y : 1);
    if (isCar) sprite.setTint([0xf7c948, 0xd9534f, 0x5aa0d8][Math.floor(Math.random() * 3)]);
    const actor = { sprite, isCar, from: null, to: null, prev: null, t: 0, side: Math.random() < 0.5 ? -1 : 1 };
    this.place(actor);
    return actor;
  }

  place(actor) {
    const at = this.roads[Math.floor(Math.random() * this.roads.length)];
    actor.from = at;
    actor.prev = null;
    actor.to = nextRoadStep(this.state, at, null, Math.random) ?? at;
    actor.t = Math.random();
  }

  update(deltaMs) {
    if (!this.state || this.roads.length === 0) return;
    for (const a of this.list) {
      a.t += ((a.isCar ? CAR_SPEED : PERSON_SPEED) * deltaMs) / 1000;
      if (a.t >= 1) {
        a.t -= 1;
        const arrived = a.to;
        const stillRoad = this.state.kind[arrived[1] * MAP_W + arrived[0]] === KIND.ROAD;
        if (!stillRoad) {
          this.place(a);
        } else {
          a.prev = a.from;
          a.from = arrived;
          a.to = nextRoadStep(this.state, arrived, a.prev, Math.random) ?? arrived;
        }
      }
      this.draw(a);
    }
  }

  draw(a) {
    const dx = a.to[0] - a.from[0];
    const dy = a.to[1] - a.from[1];
    // 靠右行駛：垂直於行進方向偏移一小段（格子座標）
    const px = a.from[0] + dx * a.t + (dy !== 0 ? a.side * LANE_OFFSET : 0);
    const py = a.from[1] + dy * a.t + (dx !== 0 ? a.side * LANE_OFFSET : 0);
    const at = cellToWorld(px, py);
    // 深度跟著腳下最近的那一格：夾在前後建築之間才不會穿幫
    a.sprite.setPosition(at.x, at.y).setDepth(depthOf(Math.round(px), Math.round(py), LAYER.actor));
    // 車貼圖是沿 x 軸（右下）畫的；沿 y 軸行駛時左右翻轉，不旋轉
    if (a.isCar) a.sprite.setFlipX(dy !== 0);
  }
}
