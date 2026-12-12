import { MAP_W, MAP_H } from '../rules/tuning.js';
import { baseKey, topKey, topLayer, overlayKey } from './tileKeys.js';
import { cellBase, depthOf, LAYER, TILE_W, TILE_H } from './iso.js';
import { TEXTURE_ORIGIN } from './textures/index.js';

// 把規則層的 state 畫成圖：每格一張地面圖、一張物件圖（道路、分區、建築），著火時再多一張火焰。
// 只更新和上一次不同的格子。位置用 cellBase、深度用 depthOf，建築才會正確蓋住後面的格子。
export default class MapView {
  constructor(scene, fx) {
    this.scene = scene;
    this.fx = fx;
    this.frame = 0;
    this.base = [];
    this.top = [];
    this.overlay = new Map();
    this.faded = [];
    this.baseKeys = [];
    this.topKeys = [];
    this.overlayKeys = [];
    this.kinds = [];
    this.levels = [];
    for (let i = 0; i < MAP_W * MAP_H; i++) {
      const x = i % MAP_W;
      const y = Math.floor(i / MAP_W);
      const at = cellBase(x, y);
      this.base.push(scene.add.image(at.x, at.y, 'grass_0').setOrigin(TEXTURE_ORIGIN.x, TEXTURE_ORIGIN.y).setDepth(depthOf(x, y, LAYER.ground)));
      this.top.push(scene.add.image(at.x, at.y, 'park').setOrigin(TEXTURE_ORIGIN.x, TEXTURE_ORIGIN.y).setVisible(false));
      this.baseKeys.push('grass_0');
      this.topKeys.push(null);
      this.overlayKeys.push(null);
      this.kinds.push(0);
      this.levels.push(0);
    }
  }

  // animate：放置彈跳與升級閃光；讀檔、開新局時不要放。
  sync(state, animate) {
    this.state = state;
    for (let i = 0; i < this.base.length; i++) {
      const x = i % MAP_W;
      const y = Math.floor(i / MAP_W);
      this.syncBase(i, baseKey(state, x, y, this.frame));
      this.syncTop(i, x, y, state, animate);
      this.syncOverlay(i, x, y, overlayKey(state, x, y, this.frame));
      this.kinds[i] = state.kind[i];
      this.levels[i] = state.level[i];
    }
  }

  syncBase(i, key) {
    if (key === this.baseKeys[i]) return;
    this.baseKeys[i] = key;
    this.base[i].setTexture(key);
  }

  syncTop(i, x, y, state, animate) {
    const key = topKey(state, x, y);
    const prev = this.topKeys[i];
    if (key === prev) return;
    this.topKeys[i] = key;
    const image = this.top[i];
    if (key === null) {
      image.setVisible(false);
      return;
    }
    image.setTexture(key).setVisible(true).setScale(1).setDepth(depthOf(x, y, LAYER[topLayer(state, x, y)]));
    if (!animate) return;
    if (prev === null) this.fx.bounce(image);
    else if (state.kind[i] === this.kinds[i] && state.level[i] > this.levels[i]) this.fx.sparkle(x, y);
  }

  syncOverlay(i, x, y, key) {
    const previous = this.overlayKeys[i];
    // 建築高度改變時，疫病圖示仍要跟著屋頂移動。
    if (key === previous && key !== 'sick') return;
    this.overlayKeys[i] = key;
    let image = this.overlay.get(i);
    if (key === null) {
      image?.setVisible(false);
      return;
    }
    const at = cellBase(x, y);
    if (!image) {
      image = this.scene.add.image(at.x, at.y, key).setOrigin(TEXTURE_ORIGIN.x, TEXTURE_ORIGIN.y).setDepth(depthOf(x, y, LAYER.flame));
      this.overlay.set(i, image);
    }
    const lift = key === 'sick' && this.topKeys[i] !== null ? this.top[i].height : 0;
    image.y = at.y - lift;
    if (key !== previous) image.setTexture(key).setVisible(true);
  }

  // 前排屋頂可能完全蓋住空地，讓金色標記看起來像在已開發的格子上。
  revealSite(site) {
    for (const image of this.faded) image.alpha = 1;
    this.faded.length = 0;
    if (!site) return;
    const at = cellBase(site.x, site.y);
    for (const image of this.top) {
      if (!image.visible || image.height <= TILE_H || image.y <= at.y || Math.abs(image.x - at.x) >= TILE_W) continue;
      if (image.y - image.height >= at.y) continue;
      image.alpha = 0.32;
      this.faded.push(image);
    }
  }

  // 水面與火焰的兩幀動畫
  toggleFrame() {
    this.frame = 1 - this.frame;
    if (this.state) this.sync(this.state, false);
  }
}
