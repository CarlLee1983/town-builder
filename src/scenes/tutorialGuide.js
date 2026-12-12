import { cellToWorld, DEPTH_ON_TOP } from './iso.js';
import { cellBounds } from './cameraControls.js';

const ZONE_COLORS = {
  res: { ink: 0x254533, light: 0xd9f99d },
  com: { ink: 0x233549, light: 0xb5ebff },
  park: { ink: 0x574529, light: 0xffdc84 },
};
const ROAD_COLORS = { ink: 0x20283b, light: 0xffefb1 };

function drawZone(graphics, cells, { ink, light }) {
  const inset = 0.44;
  for (const { x, y } of cells) {
    const outline = [
      cellToWorld(x - inset, y - inset), cellToWorld(x + inset, y - inset),
      cellToWorld(x + inset, y + inset), cellToWorld(x - inset, y + inset),
    ];
    graphics.fillStyle(light, 0.45).fillPoints(outline, true, true);
    graphics.lineStyle(4, ink, 0.85).strokePoints(outline, true, true);
    graphics.lineStyle(2, light, 1).strokePoints(outline, true, true);
  }
}

function drawSite(graphics, cell) {
  const ink = 0x492d26;
  const gold = 0xffca36;
  drawZone(graphics, [cell], { ink, light: gold });
  const { x, y } = cellToWorld(cell.x, cell.y);
  const arrow = [{ x, y: y - 2 }, { x: x - 9, y: y - 16 }, { x: x + 9, y: y - 16 }];
  graphics.fillStyle(gold, 1).fillPoints(arrow, true, true);
  graphics.lineStyle(2, ink, 1).strokePoints(arrow, true, true);
}

function drawRoadRun(graphics, first, dx, dy, length) {
  const point = (along, across) => cellToWorld(
    first.x + along * dx - across * dy,
    first.y + along * dy + across * dx,
  );
  const end = length - 1;
  const { ink, light } = ROAD_COLORS;
  const outline = [point(-0.43, -0.38), point(end + 0.43, -0.38),
    point(end + 0.43, 0.38), point(-0.43, 0.38)];
  graphics.fillStyle(ink, 0.64).fillPoints(outline, true, true);
  graphics.lineStyle(3, ink, 1).strokePoints(outline, true, true);
  graphics.lineStyle(1, light, 0.8).strokePoints(outline, true, true);

  const line = (a, b) => graphics.lineBetween(a.x, a.y, b.x, b.y);
  graphics.lineStyle(2, light, 0.88);
  for (let at = -0.28; at < end + 0.12; at += 0.5) {
    line(point(at, -0.29), point(at + 0.27, -0.29));
    line(point(at, 0.29), point(at + 0.27, 0.29));
  }

  const mid = end / 2;
  const arrow = [point(mid + 0.56, 0), point(mid - 0.2, -0.23), point(mid - 0.2, 0.23)];
  graphics.lineStyle(8, ink, 1);
  line(point(mid - 0.74, 0), point(mid + 0.05, 0));
  graphics.lineStyle(5, light, 1);
  line(point(mid - 0.74, 0), point(mid + 0.05, 0));
  graphics.lineStyle(2, ink, 1).strokePoints(arrow, true, true);
  graphics.fillStyle(light, 1).fillPoints(arrow, true, true);
}

function drawRoad(graphics, cells) {
  let start = 0;
  while (start < cells.length) {
    const first = cells[start];
    const next = cells[start + 1];
    const dx = next ? next.x - first.x : 0;
    const dy = next ? next.y - first.y : 0;
    if (Math.abs(dx) + Math.abs(dy) !== 1) {
      drawZone(graphics, [first], ROAD_COLORS);
      start++;
      continue;
    }
    let length = 2;
    while (start + length < cells.length) {
      const cell = cells[start + length];
      if (cell.x !== first.x + length * dx || cell.y !== first.y + length * dy) break;
      length++;
    }
    drawRoadRun(graphics, first, dx, dy, length);
    start += length;
  }
}

export default class TutorialGuide {
  constructor(scene, controls) {
    this.controls = controls;
    this.step = null;
    this.pendingFocus = false;
    // 由場景的顯示清單管理生命週期，提示放在游標下方、格子上方。
    this.graphics = scene.add.graphics().setDepth(DEPTH_ON_TOP.cursor - 1).setVisible(false);
  }

  render(step) {
    const previous = this.step;
    this.step = step;
    if (previous?.id === step?.id && previous?.cells.length === step?.cells.length &&
        (!step || step.cells.every(({ x, y }, i) => x === previous.cells[i].x && y === previous.cells[i].y))) return;
    this.requestFocus();
    this.graphics.clear();
    const show = Boolean(step?.cells.length);
    this.graphics.setVisible(show);
    if (!show) return;
    if (step.id === 'site') drawSite(this.graphics, step.cells[0]);
    else if (step.id === 'road') drawRoad(this.graphics, step.cells);
    else drawZone(this.graphics, step.cells, ZONE_COLORS[step.id]);
  }

  requestFocus() {
    this.pendingFocus = Boolean(this.step?.cells.length);
  }

  keepView() {
    this.pendingFocus = false;
  }

  update(getInsets) {
    if (!this.pendingFocus || this.controls.interacting) return;
    // 等輸入事件完成，讓放開手指時的最後一格用移鏡前的座標施工。
    this.pendingFocus = false;
    this.controls.applyInsets();
    const insets = getInsets();
    const { top = 0, left = 0, right = 0, bottom = 0 } = insets;
    const bounds = cellBounds(this.step.cells);
    const { cam } = this.controls;
    const start = this.controls.worldToScreen(bounds.left, bounds.top);
    const end = this.controls.worldToScreen(bounds.right, bounds.bottom);
    if (start.x < cam.x + left || start.y < cam.y + top ||
        end.x > cam.x + cam.width - right || end.y > cam.y + cam.height - bottom) {
      this.focus(this.step, insets, this.controls.zoom);
    }
  }

  focus(step, { top = 0, left = 0, right = 0, bottom = 0 } = {}, maxZoom = 1.8) {
    this.pendingFocus = false;
    if (!step?.cells.length) return;
    this.controls.frame(cellBounds(step.cells), {
      paddingX: 80, paddingY: 40, minZoom: 0, maxZoom,
      coveredTop: top, coveredLeft: left, coveredRight: right, coveredBottom: bottom,
    });
  }
}
