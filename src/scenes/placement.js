import { MAP_W, MAP_H, SERVICE } from '../rules/tuning.js';
import { applyTool, applyToolPath, canBuild } from '../rules/build.js';
import { idx, lineCells } from '../rules/grid.js';
import { cellBase, depthOf, worldToCell, DEPTH_ON_TOP, LAYER } from './iso.js';
import { TEXTURE_ORIGIN } from './textures/index.js';
import { DRAG_THRESHOLD } from './cameraControls.js';

// 滑鼠與觸控 → 規則層的建造動作：單點、拖曳連續鋪設，並畫出游標與設施的涵蓋範圍。
export default class Placement {
  constructor(scene, { controls, getState, getTool, getTutorial = () => null, isLocked, onBuilt, onRejected, onHover }) {
    this.scene = scene;
    this.controls = controls;
    this.getState = getState;
    this.getTool = getTool;
    this.getTutorial = getTutorial;
    this.isLocked = isLocked;
    this.onBuilt = onBuilt;
    this.onRejected = onRejected;
    this.onHover = onHover;
    this.gesture = null;
    this.preview = [];
    this.cover = []; // 涵蓋高亮的物件池：只增不減，沒用到的藏起來
    this.coverKey = null;
    this.cursor = scene.add.image(0, 0, 'cursor_ok').setOrigin(TEXTURE_ORIGIN.x, TEXTURE_ORIGIN.y).setDepth(DEPTH_ON_TOP.cursor).setVisible(false);
    scene.input.on('pointerdown', (pointer) => this.onDown(pointer));
    scene.input.on('pointermove', (pointer) => this.onMove(pointer));
    scene.input.on('pointerup', (pointer) => this.onUp(pointer));
    scene.input.on('pointerupoutside', (pointer) => this.onUp(pointer, true));
  }

  cellAt(pointer) {
    const cam = this.controls.cam;
    if (pointer.x < cam.x || pointer.x >= cam.x + cam.width ||
        pointer.y < cam.y || pointer.y >= cam.y + cam.height) return null;
    const w = this.controls.screenToWorld(pointer.x, pointer.y);
    const { x, y } = worldToCell(w.x, w.y);
    return x >= 0 && y >= 0 && x < MAP_W && y < MAP_H ? { x, y } : null;
  }

  onDown(pointer) {
    if (this.isLocked() || this.controls.busy) {
      this.cancelGesture();
      this.updateHover(pointer);
      return;
    }
    if (!pointer.wasTouch && !pointer.leftButtonDown()) return;
    this.updateHover(pointer);
    const cell = this.cellAt(pointer);
    const tool = this.getTool();
    if (!cell || !tool) return;
    this.cancelGesture();
    this.gesture = {
      id: pointer.id,
      toolId: tool.id,
      cell,
      start: pointer.wasTouch ? { x: pointer.x, y: pointer.y } : null,
      touchCells: pointer.wasTouch ? new Map() : null,
    };
    // 第二指可能晚到，觸控路徑要等放開才施工。
    if (!pointer.wasTouch) this.apply(tool, [[cell.x, cell.y]], true);
  }

  onMove(pointer) {
    this.updateHover(pointer);
    if (this.controls.busy || this.isLocked()) {
      this.cancelGesture();
      return;
    }
    const gesture = this.gesture;
    if (!gesture || gesture.id !== pointer.id || !pointer.isDown) return;
    const tool = this.getTool();
    if (tool?.id !== gesture.toolId) return;
    if (!tool.drag) {
      if (gesture.start && this.touchMoved(pointer, gesture.start)) this.cancelGesture();
      return;
    }
    const cell = this.cell;
    const from = gesture.cell;
    if (!cell || (cell.x === from.x && cell.y === from.y)) return;
    const firstTouchMove = gesture.touchCells?.size === 0;
    if (firstTouchMove && !this.touchMoved(pointer, gesture.start)) return;
    const path = lineCells(from.x, from.y, cell.x, cell.y);
    gesture.cell = cell;
    if (gesture.touchCells) this.queueTouchCells(gesture.touchCells, firstTouchMove ? path : path.slice(1));
    else this.apply(tool, path.slice(1), false);
  }

  onUp(pointer, outside = false) {
    const gesture = this.gesture;
    if (!gesture || gesture.id !== pointer.id) return;
    this.cancelGesture();
    if (!gesture.start || outside || pointer.wasCanceled || this.controls.busy || this.isLocked()) return;
    const end = this.cellAt(pointer);
    if (!end) return;
    const tool = this.getTool();
    if (tool?.id !== gesture.toolId) return;
    const { cell, touchCells } = gesture;
    if (!touchCells.size && !this.touchMoved(pointer, gesture.start)) {
      this.apply(tool, [[cell.x, cell.y]], true);
    } else if (tool.drag) {
      // 快速滑動時，最後一次移動事件不一定落在放開的格子。
      for (const [x, y] of lineCells(cell.x, cell.y, end.x, end.y)) touchCells.set(idx(x, y), [x, y]);
      this.apply(tool, [...touchCells.values()], true);
    }
  }

  touchMoved(pointer, start) {
    return Math.hypot(pointer.x - start.x, pointer.y - start.y) >= DRAG_THRESHOLD;
  }

  cancelGesture() {
    const count = this.gesture?.touchCells?.size ?? 0;
    for (let i = 0; i < count; i++) this.preview[i].setVisible(false);
    this.gesture = null;
  }

  queueTouchCells(cells, path) {
    for (const [x, y] of path) {
      const key = idx(x, y);
      if (cells.has(key)) continue;
      const i = cells.size;
      cells.set(key, [x, y]);
      if (!this.preview[i]) {
        this.preview[i] = this.scene.add.image(0, 0, 'cover')
          .setOrigin(TEXTURE_ORIGIN.x, TEXTURE_ORIGIN.y).setDepth(DEPTH_ON_TOP.cursor - 1);
      }
      const at = cellBase(x, y);
      this.preview[i].setPosition(at.x, at.y).setVisible(true);
    }
  }

  apply(tool, cells, explicit) {
    if (cells.length > 1 && this.getTutorial()?.tool === tool.id) {
      // 同一次移動可能跨過多格，逐格提交才能在教學換步驟時停下。
      for (const [x, y] of cells) {
        const result = applyTool(this.getState(), tool.id, x, y);
        if (result.reason === 'broke' || result.reason === 'locked') break;
        if (!result.ok) continue;
        this.onBuilt(result.state);
        if (this.getTool()?.id !== tool.id) break;
      }
      return;
    }
    const result = applyToolPath(this.getState(), tool.id, cells);
    if (result.built > 0) this.onBuilt(result.state);
    else if (explicit && result.reason) this.onRejected(result.reason);
  }

  updateHover(pointer) {
    const cell = this.isLocked() || this.controls.busy ? null : this.cellAt(pointer);
    this.onHover(cell, pointer);
    this.cell = cell;
    this.refreshCursor(cell);
  }

  refreshCursor(cell = this.cell) {
    if (!cell) {
      this.cursor.setVisible(false);
      this.showCover(null, null);
      return;
    }
    const tool = this.getTool();
    const ok = !tool || canBuild(this.getState(), tool.id, cell.x, cell.y).ok;
    const at = cellBase(cell.x, cell.y);
    this.cursor.setPosition(at.x, at.y).setTexture(ok ? 'cursor_ok' : 'cursor_bad').setVisible(true);
    this.showCover(tool, cell);
  }

  // 選到有涵蓋範圍的設施時，游標周圍曼哈頓半徑內的格子亮起來
  showCover(tool, cell) {
    const rule = tool && cell ? SERVICE[tool.kind] : null;
    const key = rule ? `${tool.id}:${cell.x},${cell.y}` : null;
    if (key === this.coverKey) return;
    this.coverKey = key;
    let used = 0;
    if (rule) {
      for (let dy = -rule.radius; dy <= rule.radius; dy++) {
        const span = rule.radius - Math.abs(dy);
        for (let dx = -span; dx <= span; dx++) {
          const x = cell.x + dx;
          const y = cell.y + dy;
          if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) continue;
          const at = cellBase(x, y);
          this.coverImage(used++).setPosition(at.x, at.y).setDepth(depthOf(x, y, LAYER.cover)).setVisible(true);
        }
      }
    }
    for (let i = used; i < this.cover.length; i++) this.cover[i].setVisible(false);
  }

  coverImage(i) {
    if (!this.cover[i]) this.cover[i] = this.scene.add.image(0, 0, 'cover').setOrigin(TEXTURE_ORIGIN.x, TEXTURE_ORIGIN.y);
    return this.cover[i];
  }

  hide() {
    this.cursor.setVisible(false);
    this.showCover(null, null);
    this.cell = null;
    this.cancelGesture();
  }
}
