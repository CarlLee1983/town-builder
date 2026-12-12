import { h } from './dom.js';
import { createHud } from './hud.js';
import { createToolbar } from './toolbar.js';
import { createMapControls } from './mapControls.js';
import { createAdvisorPanel } from './advisorPanel.js';
import { createTutorialPanel } from './tutorialPanel.js';
import { createNotices } from './notices.js';
import { createTooltip } from './tooltip.js';
import { createStartScreen, createWinScreen } from './overlays.js';
import './hud.css';
import './toolbar.css';
import './overlays.css';
import './tutorial.css';
import './mapControls.css';

// 疊在 canvas 上的 DOM 介面。
export function createUi(callbacks) {
  const root = h('div', { class: 'hud' });
  root.addEventListener('pointermove', () => callbacks.onOverHud());
  document.body.append(root);
  const controls = h('div');
  root.append(controls);
  const stack = h('div', { class: 'top-stack' });
  const under = h('div', { class: 'under-top' });
  controls.append(stack);
  const hud = createHud(stack, under, {
    ...callbacks,
    onPanel: togglePanel,
    onMenu(event) {
      restoreMenuFocus = event.detail === 0;
      callbacks.onMenu();
    },
  });
  stack.append(under);
  const advisor = createAdvisorPanel(under, {
    onTool(id, event) {
      callbacks.onTool(id);
      if (event.detail === 0 && active === 'build') focusTool();
    },
    onCloseSite(event) {
      setPanel(null);
      callbacks.onCloseSite();
      if (event.detail === 0) toolbar.advisor.focus();
    },
    onSite(advice, event) {
      callbacks.onSite(advice);
      if (current.site) {
        if (event.detail === 0) advisor.panel.focus();
        else event.currentTarget.blur();
      }
    },
  });
  const guide = createTutorialPanel(under, {
    ...callbacks,
    onTool(id) {
      setPanel('build');
      toolbar.revealTool(id);
      callbacks.onTutorialTool(id);
    },
  });
  const toolbar = createToolbar(controls, { onTool: callbacks.onTool, onPanel: togglePanel });
  const mapControls = createMapControls(under, callbacks);
  const notices = createNotices(under);
  const tooltip = createTooltip(controls);
  const start = createStartScreen(root, callbacks);
  const win = createWinScreen(root, callbacks.onWinContinue);
  const panels = { ...hud.panels, build: toolbar.palette, advisor: advisor.panel };
  const triggers = { ...hud.triggers, build: toolbar.build, advisor: toolbar.advisor };
  let active = null;
  let current = {};
  let restoreMenuFocus = false;

  function paintPanel() {
    for (const [name, panel] of Object.entries(panels)) {
      const expanded = name === active;
      panel.hidden = !expanded;
      triggers[name].setAttribute('aria-expanded', String(expanded));
    }
    toolbar.setExpanded(active === 'build');
    // 讓教學和詳情共用畫面一角，保留可以施工的地圖空間。
    guide.panel.hidden = !current.tutorial || current.site || ['city', 'time', 'advisor'].includes(active);
  }

  function setPanel(panel) {
    active = panel;
    paintPanel();
    if (current.state) hud.render(current.state, current.speed, current.tutorial?.id);
  }

  function focusTool() {
    const selected = toolbar.palette.querySelector('.tool[aria-pressed="true"]');
    (selected ?? toolbar.palette.querySelector('.tool-row button:not(:disabled)') ?? toolbar.build).focus();
  }

  function togglePanel(name, event) {
    const previous = active;
    setPanel(previous === name ? null : name);
    if (previous === 'build' && current.tool) callbacks.onTool(null);
    if (previous === 'advisor' && current.site) callbacks.onCloseSite();
    if (event.detail > 0) {
      event.currentTarget.blur();
    } else if (active === 'build') {
      focusTool();
    } else if (active) {
      panels[active].focus();
    }
  }

  function closePanel() {
    if (!active) return false;
    const previous = active;
    setPanel(null);
    if (previous === 'build' && current.tool) callbacks.onTool(null);
    if (previous === 'advisor' && current.site) callbacks.onCloseSite();
    triggers[previous].focus();
    return true;
  }

  function insets() {
    return {
      top: hud.topbar.getBoundingClientRect().bottom,
      bottom: window.innerHeight - toolbar.bar.getBoundingClientRect().top,
    };
  }

  paintPanel();

  return {
    render(state, { tool, speed, tutorial, site }) {
      if (site && site !== current.site) active = 'advisor';
      else if (tool && tool !== current.tool && !site) active = 'build';
      else if (!site && current.site && active === 'advisor') active = tool ? 'build' : null;
      current = { state, tool, speed, tutorial, site };
      advisor.render(state, site);
      guide.render(state, tutorial, speed);
      paintPanel();
      hud.render(state, speed, tutorial?.id);
      toolbar.render(state, tool, tutorial?.tool);
      mapControls.render(tool);
    },
    reset() {
      current = {};
      setPanel(null);
      toolbar.reset();
    },
    toolAt: toolbar.toolAt,
    shiftCategory(step) {
      if (current.site) callbacks.onCloseSite();
      setPanel('build');
      toolbar.shiftCategory(step);
    },
    closePanel,
    insets,
    overviewInsets() {
      const baseTop = insets().top;
      const controlsRect = mapControls.panel.getBoundingClientRect();
      const horizontal = controlsRect.width > controlsRect.height;
      const extra = {
        top: horizontal ? Math.max(0, controlsRect.bottom - baseTop) : 0,
        left: 0,
        right: horizontal ? 0 : window.innerWidth - controlsRect.left,
        bottom: 0,
      };
      for (const panel of [hud.panels.city, hud.panels.time, advisor.panel, guide.panel]) {
        if (panel.hidden) continue;
        const rect = panel.getBoundingClientRect();
        if (rect.left > window.innerWidth / 2) {
          extra.right = Math.max(extra.right, window.innerWidth - rect.left);
        } else if (rect.right > window.innerWidth / 2) {
          extra.top = Math.max(extra.top, rect.bottom - baseTop);
        } else {
          extra.left = Math.max(extra.left, rect.right);
        }
      }
      return extra;
    },
    notify: notices.notify,
    showTooltip: tooltip.show,
    hideTooltip: tooltip.hide,
    showStart(options) {
      controls.inert = true;
      start.show(options);
    },
    showStartError: start.showError,
    hideStart() {
      start.hide();
      controls.inert = false;
      if (restoreMenuFocus) {
        restoreMenuFocus = false;
        hud.menu.focus();
      }
    },
    showWin(state) {
      controls.inert = true;
      win.show(state);
    },
    hideWin() {
      win.hide();
      controls.inert = false;
    },
    destroy() {
      for (const part of [hud, advisor, guide, toolbar, mapControls, notices, tooltip, start, win]) part.destroy();
      root.remove();
    },
  };
}
