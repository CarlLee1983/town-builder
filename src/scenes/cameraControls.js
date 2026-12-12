import { cellToWorld, mapBounds, TILE_H, TILE_W } from './iso.js';

const MIN_ZOOM = 0.4;
const MAX_ZOOM = 3;
const WHEEL_STEP = 1.15; // 滾輪一格（deltaY 100）的縮放倍率
const WHEEL_NOTCH = 100;
const KEY_PAN_SPEED = 600; // 螢幕像素 / 秒
const PAN_MARGIN = 128; // 鏡頭中心可以超出地圖外框多遠（世界座標）：任何一個角落都能拖到畫面中央
const FIT_PADDING = 64; // 開局置中時地圖四周留的空間（世界座標），也容得下最高的建築
const DISTRICT_MAX_ZOOM = 1.45;
const INITIAL_ZOOM_FACTOR = 0.75;
export const DRAG_THRESHOLD = 8;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function cellBounds(cells) {
  const centers = cells.map(({ x, y }) => cellToWorld(x, y));
  const xs = centers.map(({ x }) => x);
  const ys = centers.map(({ y }) => y);
  return {
    left: Math.min(...xs) - TILE_W / 2,
    right: Math.max(...xs) + TILE_W / 2,
    top: Math.min(...ys) - TILE_H / 2,
    bottom: Math.max(...ys) + TILE_H / 2,
  };
}

// 鏡頭的位置只由 center（鏡頭中心的世界座標）與 zoom 決定，視窗大小變了也能用同一組值還原。
export default class CameraControls {
  // getInsets：回傳 { top, bottom }，上方狀態列與下方工具列佔掉的高度（CSS 像素）
  constructor(scene, getInsets, allowPrimaryPan = () => false, isLocked = () => false) {
    this.scene = scene;
    this.getInsets = getInsets;
    this.allowPrimaryPan = allowPrimaryPan;
    this.isLocked = isLocked;
    this.cam = scene.cameras.main;
    this.cursors = scene.input.keyboard.createCursorKeys();
    this.bounds = mapBounds();
    this.center = { x: (this.bounds.left + this.bounds.right) / 2, y: (this.bounds.top + this.bounds.bottom) / 2 };
    this.zoom = 1;
    this.minZoom = MIN_ZOOM;
    this.frameOffset = { x: 0, y: 0 };
    this.spaceHeld = false;
    this.spaceDragged = false;
    this.panPointer = null;
    this.pendingPan = null;
    this.pinch = null;
    this.touchLock = false;
    this.touches = new Set();
    this.pointersDown = new Set();
    scene.input.addPointer(1);
    scene.input.mouse.disableContextMenu();
    scene.input.on('wheel', (pointer, _over, _dx, dy) => {
      if (!this.isLocked()) this.zoomAt(pointer.x, pointer.y, WHEEL_STEP ** (-clamp(dy, -WHEEL_NOTCH, WHEEL_NOTCH) / WHEEL_NOTCH));
    });
    scene.input.on('pointerdown', (pointer) => this.onDown(pointer));
    scene.input.on('pointermove', (pointer) => this.onMove(pointer));
    scene.input.on('pointerup', (pointer) => this.onUp(pointer));
    scene.input.on('pointerupoutside', (pointer) => this.onUp(pointer));
    const onResize = () => this.applyInsets();
    scene.scale.on('resize', onResize);
    scene.events.once('shutdown', () => scene.scale.off('resize', onResize));
  }

  // 鏡頭只畫在狀態列與工具列之間，地圖才不會被 HUD 蓋住；視窗取整數像素，邊緣不會有半格的縫
  applyInsets() {
    const { top, bottom } = this.getInsets();
    const { width, height } = this.scene.scale;
    const y = Math.ceil(top);
    this.cam.setViewport(0, y, width, Math.max(1, Math.floor(height - bottom) - y));
    this.apply();
  }

  // 把 center、zoom 寫進鏡頭。Phaser 的 scroll 是視窗左上角，縮放繞著視窗中心。
  apply() {
    const { cam } = this;
    cam.setZoom(this.zoom);
    cam.setScroll(this.center.x - cam.width / 2, this.center.y - cam.height / 2);
  }

  // 放置工具要避開正在平移或縮放的手勢
  get busy() {
    return this.panPointer !== null || this.pinch !== null || this.touchLock;
  }

  get interacting() {
    const { left, right, up, down } = this.cursors;
    return this.pointersDown.size > 0 || left.isDown || right.isDown || up.isDown || down.isDown;
  }

  // 參數與回傳的螢幕座標都是整個 canvas 的座標（含鏡頭視窗的位移）
  screenToWorld(sx, sy) {
    const { cam } = this;
    return { x: this.center.x + (sx - cam.x - cam.width / 2) / this.zoom, y: this.center.y + (sy - cam.y - cam.height / 2) / this.zoom };
  }

  worldToScreen(wx, wy) {
    const { cam } = this;
    return { x: (wx - this.center.x) * this.zoom + cam.width / 2 + cam.x, y: (wy - this.center.y) * this.zoom + cam.height / 2 + cam.y };
  }

  // 縮到整張地圖剛好放得進鏡頭視窗（含四周留白），並置中
  fit() {
    this.frame(this.bounds);
  }

  overview({ top = 0, left = 0, right = 0, bottom = 0 } = {}) {
    this.frame(this.bounds, {
      minZoom: 0, coveredTop: top, coveredLeft: left, coveredRight: right, coveredBottom: bottom,
    });
  }

  district(cells = [], { top = 0, left = 0, right = 0, bottom = 0 } = {}, { initial = false } = {}) {
    const x = (this.bounds.left + this.bounds.right) / 2;
    const y = (this.bounds.top + this.bounds.bottom) / 2;
    const bounds = cells.length ? cellBounds(cells) : { left: x, right: x, top: y, bottom: y };
    this.frame(bounds, {
      minZoom: 0, maxZoom: DISTRICT_MAX_ZOOM, zoomFactor: initial ? INITIAL_ZOOM_FACTOR : 1,
      coveredTop: top, coveredLeft: left, coveredRight: right, coveredBottom: bottom,
    });
  }

  // 引導卡會蓋住部分地圖，以剩下的可見範圍置中。
  frame({ left, right, top, bottom }, {
    paddingX = FIT_PADDING, paddingY = paddingX, minZoom = MIN_ZOOM, maxZoom = MAX_ZOOM, zoomFactor = 1,
    coveredTop = 0, coveredLeft = 0, coveredRight = 0, coveredBottom = 0,
  } = {}) {
    this.applyInsets();
    const { width, height } = this.cam;
    const hiddenLeft = clamp(coveredLeft, 0, width - 1);
    const hiddenRight = clamp(coveredRight, 0, width - hiddenLeft - 1);
    const hiddenTop = clamp(coveredTop, 0, height - 1);
    const hiddenBottom = clamp(coveredBottom, 0, height - hiddenTop - 1);
    const visibleWidth = width - hiddenLeft - hiddenRight;
    const visibleHeight = height - hiddenTop - hiddenBottom;
    const zoomX = visibleWidth / (right - left + paddingX * 2);
    const zoomY = visibleHeight / (bottom - top + paddingY * 2);
    const mapZoomX = visibleWidth / (this.bounds.right - this.bounds.left + FIT_PADDING * 2);
    const mapZoomY = visibleHeight / (this.bounds.bottom - this.bounds.top + FIT_PADDING * 2);
    this.zoom = Math.max(minZoom, Math.min(zoomX, zoomY, maxZoom) * zoomFactor);
    this.minZoom = Math.min(MIN_ZOOM, this.zoom, mapZoomX, mapZoomY);
    this.frameOffset = { x: (hiddenLeft - hiddenRight) / 2, y: (hiddenTop - hiddenBottom) / 2 };
    this.center = {
      x: (left + right) / 2 - this.frameOffset.x / this.zoom,
      y: (top + bottom) / 2 - this.frameOffset.y / this.zoom,
    };
    this.apply();
  }

  panByScreen(dx, dy) {
    const { left, right, top, bottom } = this.bounds;
    const { x, y } = this.center;
    // 總覽留白可能已經超出平移界線，第一次拖曳時仍從目前位置開始。
    this.center = {
      x: clamp(x - dx / this.zoom, Math.min(left - PAN_MARGIN, x), Math.max(right + PAN_MARGIN, x)),
      y: clamp(y - dy / this.zoom, Math.min(top - PAN_MARGIN, y), Math.max(bottom + PAN_MARGIN, y)),
    };
    this.apply();
  }

  zoomBy(factor) {
    const { cam, frameOffset } = this;
    this.zoomAt(cam.x + cam.width / 2 + frameOffset.x, cam.y + cam.height / 2 + frameOffset.y, factor);
  }

  // 以螢幕上 (sx, sy) 為中心縮放 factor 倍：縮放後那一點底下的世界座標不動
  zoomAt(sx, sy, factor) {
    const next = clamp(this.zoom * factor, this.minZoom, MAX_ZOOM);
    if (next === this.zoom) return;
    const anchor = this.screenToWorld(sx, sy);
    const { cam } = this;
    this.zoom = next;
    this.center = {
      x: anchor.x - (sx - cam.x - cam.width / 2) / next,
      y: anchor.y - (sy - cam.y - cam.height / 2) / next,
    };
    this.apply();
  }

  setSpace(held) {
    this.spaceHeld = held;
    if (held) this.spaceDragged = false;
  }

  // 空白鍵放開時：沒拖曳過才算「暫停」
  consumeSpaceDrag() {
    const dragged = this.spaceDragged;
    this.spaceDragged = false;
    return dragged;
  }

  onDown(pointer) {
    if (this.isLocked()) return;
    this.pointersDown.add(pointer.id);
    if (pointer.wasTouch) {
      this.touches.add(pointer.id);
      // 放置會接著處理同一個事件，不能等到下一幀才辨認雙指。
      if (this.touches.size > 1) {
        this.touchLock = true;
        this.pendingPan = null;
        if (this.touches.has(this.panPointer)) this.panPointer = null;
        this.updatePinch();
      }
      if (this.touchLock) return;
    }
    if (this.spaceHeld || (!pointer.wasTouch && (pointer.rightButtonDown() || pointer.middleButtonDown()))) {
      this.pendingPan = null;
      this.panPointer = pointer.id;
      if (this.spaceHeld) this.spaceDragged = true;
    } else if (!this.busy && this.allowPrimaryPan() && (pointer.wasTouch || pointer.leftButtonDown())) {
      this.pendingPan = { id: pointer.id, x: pointer.x, y: pointer.y };
    }
  }

  onMove(pointer) {
    if (this.isLocked() || !pointer.isDown) return;
    if (this.panPointer === pointer.id) {
      this.panByScreen(pointer.x - pointer.prevPosition.x, pointer.y - pointer.prevPosition.y);
      return;
    }
    const start = this.pendingPan;
    if (start?.id !== pointer.id || this.busy || !this.allowPrimaryPan()) return;
    const dx = pointer.x - start.x;
    const dy = pointer.y - start.y;
    if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    this.pendingPan = null;
    this.panPointer = pointer.id;
    this.panByScreen(dx, dy);
  }

  onUp(pointer) {
    this.pointersDown.delete(pointer.id);
    if (this.pendingPan?.id === pointer.id) this.pendingPan = null;
    if (this.panPointer === pointer.id) this.panPointer = null;
    if (pointer.wasTouch) {
      this.touches.delete(pointer.id);
      this.pinch = null;
      if (this.touches.size === 0) this.touchLock = false;
    }
  }

  update(deltaMs) {
    if (this.isLocked()) return;
    this.updatePinch();
    const step = (KEY_PAN_SPEED * deltaMs) / 1000;
    const dx = (this.cursors.left.isDown ? -1 : 0) + (this.cursors.right.isDown ? 1 : 0);
    const dy = (this.cursors.up.isDown ? -1 : 0) + (this.cursors.down.isDown ? 1 : 0);
    if (dx !== 0 || dy !== 0) this.panByScreen(-dx * step, -dy * step);
  }

  // 雙指：每一幀依兩指中點的位移平移、依距離比例連續縮放
  updatePinch() {
    if (this.touches.size < 2) return;
    const { pointer1, pointer2 } = this.scene.input;
    const mid = { x: (pointer1.x + pointer2.x) / 2, y: (pointer1.y + pointer2.y) / 2 };
    const dist = Math.hypot(pointer1.x - pointer2.x, pointer1.y - pointer2.y);
    if (this.pinch && this.pinch.dist > 0 && dist > 0) {
      this.panByScreen(mid.x - this.pinch.mid.x, mid.y - this.pinch.mid.y);
      this.zoomAt(mid.x, mid.y, dist / this.pinch.dist);
    }
    this.pinch = { mid, dist };
  }
}
