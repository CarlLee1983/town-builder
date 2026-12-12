import Phaser from 'phaser';
import { createState } from '../rules/state.js';
import { prepareOpening } from '../rules/district.js';
import { xyOf } from '../rules/grid.js';
import { tick } from '../rules/sim.js';
import { tutorialStep } from '../rules/tutorial.js';
import { recommendSite, refreshSite } from '../rules/advisorSites.js';
import { canBuild } from '../rules/build.js';
import { inspectCell } from '../rules/inspect.js';
import { toolById } from '../rules/tools.js';
import { isToolUnlocked } from '../rules/milestones.js';
import { DAY_MS, AUTOSAVE_DAYS, MILESTONES } from '../rules/tuning.js';
import { createUi } from '../ui/index.js';
import { eventMessage, buildFailText, hoverLines, tutorialCompleteText, noSiteText, siteExpiredText } from '../ui/messages.js';
import { saveGame, loadGame, hasSave } from '../storage.js';
import Effects from './effects.js';
import MapView from './mapView.js';
import Actors from './actors.js';
import CameraControls from './cameraControls.js';
import TutorialGuide from './tutorialGuide.js';
import Placement from './placement.js';
import { bindKeys } from './keys.js';
import { cellToWorld } from './iso.js';

const MAX_DAYS_PER_FRAME = 3;
const FINAL_MILESTONE = MILESTONES[MILESTONES.length - 1].id; // 通關：最後一個里程碑
const ERROR_NOTICE_MS = 12000;
const randomSeed = () => Math.floor(Math.random() * 2 ** 31);

export default class TownScene extends Phaser.Scene {
  constructor() {
    super('town');
  }

  create() {
    this.speed = 0;
    this.lastSpeed = 1;
    this.toolId = null;
    this.acc = 0;
    this.menuOpen = true; // 開始畫面、通關畫面開著時，時間與輸入都暫停
    this.started = false;
    this.state = createState({ seed: randomSeed() });

    this.fx = new Effects(this);
    this.map = new MapView(this, this.fx);
    this.actors = new Actors(this);
    this.controls = new CameraControls(this, () => this.ui.insets(), () => !this.toolId, () => this.menuOpen);
    // 方向鍵組也會攔截空白鍵，讓有焦點的按鈕保有原生鍵盤操作。
    this.input.keyboard.removeCapture(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.guide = new TutorialGuide(this, this.controls);
    this.placement = new Placement(this, {
      controls: this.controls,
      getState: () => this.state,
      getTutorial: () => this.tutorial,
      getTool: () => (this.toolId ? toolById(this.toolId) : null),
      isLocked: () => this.menuOpen,
      onBuilt: (state) => {
        this.hasBuilt = true;
        this.site = null;
        this.commit(state);
      },
      onRejected: (reason) => this.ui.notify(buildFailText(reason), 'bad', 2500),
      onHover: (cell, pointer) => this.showHover(cell, pointer),
    });
    this.ui = createUi({
      onSite: (advice) => this.showSite(advice),
      onCloseSite: () => this.selectTool(null),
      onZoom: (factor) => {
        this.clearMapInput();
        this.controls.zoomBy(factor);
      },
      onDistrict: () => this.showDistrict(),
      onOverview: () => {
        this.guide.keepView();
        this.clearMapInput();
        this.controls.overview(this.ui.overviewInsets());
      },
      onSkipTutorial: () => {
        this.tutorial = null;
        this.render();
      },
      onFinanceSeen: () => {
        this.financeSeen = true;
        this.advanceTutorial();
        this.render();
      },
      onTool: (id) => this.selectTool(id),
      onTutorialTool: (id) => {
        this.selectTool(id);
        this.guide.focus(this.tutorial, this.ui.overviewInsets());
      },
      onSpeed: (speed) => this.setSpeed(speed),
      onMenu: () => this.openMenu(),
      previewTexture: (key) => this.textures.get(key).getSourceImage(),
      onNew: (opts) => this.startNew(opts),
      checkReplacement: () => this.checkSavePresence(),
      onContinue: () => this.continueSaved(),
      onResume: () => this.closeMenu(),
      onOverHud: () => {
        this.placement.hide();
        this.ui.hideTooltip();
      },
      onWinContinue: () => this.closeMenu(this.ui.hideWin),
    });
    bindKeys(this, {
      controls: this.controls,
      isLocked: () => this.menuOpen,
      selectToolNumber: (n) => {
        const id = this.ui.toolAt(n);
        if (id) this.selectTool(id);
      },
      shiftCategory: (step) => this.ui.shiftCategory(step),
      togglePause: () => this.setSpeed(this.speed === 0 ? this.lastSpeed : 0),
      cancelTool: () => {
        if (!this.ui.closePanel()) this.selectTool(null);
      },
    });
    this.time.addEvent({ delay: 600, loop: true, callback: () => this.map.toggleFrame() });
    const reframe = () => this.guide.requestFocus();
    this.scale.on('resize', reframe);
    this.events.once('shutdown', () => {
      this.scale.off('resize', reframe);
      this.ui.destroy();
    });

    this.loadState(this.state);
    this.openMenu();
    if (import.meta.env.DEV) this.exposeDevHooks();
  }

  update(_time, delta) {
    this.controls.update(delta);
    if (!this.menuOpen) this.guide.update(() => this.ui.overviewInsets());
    this.actors.update(delta);
    if (this.menuOpen || this.speed === 0) return;
    this.acc += delta * this.speed;
    for (let n = 0; this.acc >= DAY_MS && n < MAX_DAYS_PER_FRAME && !this.menuOpen; n++) {
      this.acc -= DAY_MS;
      this.stepDay();
    }
    this.acc = Math.min(this.acc, DAY_MS);
  }

  stepDay() {
    const { state, events } = tick(this.state);
    if (this.site) {
      // 每日只重算正在看的位置，不能讓標記在玩家準備點下時跳到另一格。
      this.site = refreshSite(state, this.site);
      if (!this.site) {
        this.toolId = null;
        this.clearMapInput();
        this.ui.notify(siteExpiredText);
      }
    }
    this.commit(state, events);
    if (state.day % AUTOSAVE_DAYS === 0) this.save();
  }

  // 換成一份全新的狀態（新局、讀檔）：不放彈跳與閃光
  loadState(state, teach = false, plan = null) {
    this.state = state;
    this.site = null;
    this.toolId = null;
    this.financeSeen = false;
    this.openingPlan = plan;
    this.hasBuilt = false;
    this.tutorial = teach ? tutorialStep(state, this.financeSeen, this.openingPlan) : null;
    this.acc = 0;
    this.map.sync(state, false);
    this.actors.reset(state);
    this.fx.setSmokers(state);
    this.controls.fit();
    this.ui.reset();
    this.render();
  }

  commit(state, events = []) {
    this.state = state;
    this.map.sync(state, true);
    this.actors.sync(state);
    this.fx.setSmokers(state);
    this.advanceTutorial();
    this.render();
    this.placement.refreshCursor();
    for (const event of events) {
      const { text, tone } = eventMessage(event);
      this.ui.notify(text, tone);
      if (event.type === 'milestone' && event.id === FINAL_MILESTONE) this.showWin();
    }
  }

  advanceTutorial() {
    if (!this.tutorial) return;
    const next = tutorialStep(this.state, this.financeSeen, this.openingPlan);
    // 完成一段拖曳時停用剛教過的工具，避免手指滑過下一步提示時繼續花錢。
    if (next.id !== this.tutorial.id && this.toolId === this.tutorial.tool) {
      this.toolId = null;
      this.ui.hideTooltip();
    }
    this.tutorial = next.id === 'done' ? null : next;
    if (!this.tutorial) this.ui.notify(tutorialCompleteText, 'good');
  }

  showSite(advice) {
    const at = advice.code === 'build_road' && !this.hasBuilt ? this.openingPlan?.road[0] : null;
    const site = recommendSite(this.state, advice, at);
    if (!site) {
      this.selectTool(null);
      this.ui.notify(noSiteText(this.state, advice), 'info');
      return;
    }
    this.clearMapInput();
    this.site = { ...site, advice };
    this.toolId = site.tool;
    this.render();
    this.guide.focus(this.mapHint(), this.ui.overviewInsets());
  }

  mapHint() {
    return this.site ? { id: 'site', cells: [this.site] } : this.tutorial;
  }

  render() {
    this.game.canvas.style.cursor = this.toolId ? 'crosshair' : 'grab';
    this.ui.render(this.state, { tool: this.toolId, speed: this.speed, tutorial: this.tutorial, site: this.site });
    this.guide.render(this.mapHint());
    this.map.revealSite(this.site);
  }

  save() {
    try {
      saveGame(this.state);
    } catch (e) {
      this.ui.notify(`自動存檔失敗：${e.message}`, 'bad', ERROR_NOTICE_MS);
    }
  }

  startNew(candidate) {
    const { state, teach, plan } = prepareOpening(candidate, candidate.mode, candidate.relaxed);
    this.loadState(state, teach, plan);
    this.started = true;
    this.setSpeed(1);
    this.closeMenu();
    this.districtCells = candidate.mode === 'free' ? candidate.road : candidate.district.roads;
    this.showDistrict(true);
  }

  showDistrict(initial = false) {
    this.clearMapInput();
    this.guide.keepView();
    this.controls.district(this.districtCells, this.ui.overviewInsets(), { initial });
  }

  continueSaved() {
    let saved;
    try {
      saved = loadGame();
    } catch (e) {
      this.ui.showStartError(`讀檔失敗：${e.message}`);
      return;
    }
    this.loadState(saved);
    this.districtCells = saved.kind.flatMap((kind, i) => {
      if (!kind) return [];
      const [x, y] = xyOf(i);
      return [{ x, y }];
    });
    this.started = true;
    this.setSpeed(1);
    this.closeMenu();
    this.showDistrict(true);
  }

  openMenu() {
    this.menuOpen = true;
    // 選單的空白鍵與方向鍵交給瀏覽器操作按鈕和單選框。
    this.input.keyboard.disableGlobalCapture();
    this.clearMapInput();
    this.ui.showStart({ ...this.checkSavePresence(), canResume: this.started });
  }

  checkSavePresence() {
    try {
      return { hasSave: hasSave(), message: '' };
    } catch (e) {
      return { hasSave: null, message: `無法讀取存檔：${e.message}` };
    }
  }

  closeMenu(extra) {
    this.menuOpen = false;
    this.input.keyboard.enableGlobalCapture();
    this.ui.hideStart();
    extra?.();
  }

  showWin() {
    this.menuOpen = true;
    this.input.keyboard.disableGlobalCapture();
    this.ui.showWin(this.state);
  }

  clearMapInput() {
    this.placement.hide();
    this.ui.hideTooltip();
  }

  selectTool(id) {
    if (id !== null && !isToolUnlocked(this.state, toolById(id))) return;
    this.site = null;
    if (this.toolId !== id) this.placement.cancelGesture();
    this.toolId = id;
    if (id && id === this.tutorial?.tool) this.ui.hideTooltip();
    this.render();
    this.placement.refreshCursor();
  }

  setSpeed(speed) {
    this.speed = speed;
    if (speed > 0) this.lastSpeed = speed;
    this.render();
  }

  showHover(cell, pointer) {
    // 教學工具的游標已顯示能否施工，格子說明會遮住後面的提示。
    if (!cell || (this.toolId && this.toolId === this.tutorial?.tool)) {
      this.ui.hideTooltip();
      return;
    }
    const tool = this.toolId ? toolById(this.toolId) : null;
    const check = tool ? canBuild(this.state, tool.id, cell.x, cell.y) : null;
    this.ui.showTooltip(hoverLines(inspectCell(this.state, cell.x, cell.y), check, tool), pointer.x, pointer.y);
  }

  // 只在開發模式提供給冒煙測試用的唯讀取得函式
  exposeDevHooks() {
    window.__town = {
      getState: () => this.state,
      getTool: () => this.toolId,
      getSpeed: () => this.speed,
      cellToScreen: (x, y) => {
        const c = cellToWorld(x, y);
        const p = this.controls.worldToScreen(c.x, c.y);
        const rect = this.game.canvas.getBoundingClientRect();
        return { x: rect.left + p.x, y: rect.top + p.y };
      },
    };
  }
}
