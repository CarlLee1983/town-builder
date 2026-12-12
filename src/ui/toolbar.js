import { icon } from './icons.js';
import { h, onPress } from './dom.js';
import { isToolUnlocked } from '../rules/milestones.js';
import { hudLabels, unlockText } from './messages.js';
import {
  CATEGORIES, DEFAULT_CATEGORY, EDIT_TOOL, toolsInCategory, categoryOf, shiftCategory, createUnlockTracker,
} from './toolGroups.js';

function toolButton(tool, position, onTool) {
  const cost = h('span', { class: 'tool-cost' });
  const button = h('button', { class: 'tool', type: 'button', title: tool.name },
    h('span', { class: 'tool-key' }, position === null ? '' : String(position)),
    h('span', { class: 'tool-icon' }, icon(tool.id)),
    h('span', { class: 'tool-name' }, tool.name),
    cost);
  onPress(button, () => onTool(tool.id));
  return { tool, button, cost };
}

// 工具與分類共用一列，窄螢幕才分行。拆除固定在最右。
export function createToolbar(root, { onTool, onPanel }) {
  const tracker = createUnlockTracker();
  let category = DEFAULT_CATEGORY;
  let lastSelected = null;

  const rows = new Map(CATEGORIES.map((c) => [c.id, toolsInCategory(c.id).map((tool, i) => toolButton(tool, i + 1, onTool))]));
  const bulldoze = toolButton(EDIT_TOOL, null, onTool);
  bulldoze.button.classList.add('tool-edit');
  const items = [...rows.values()].flat().concat(bulldoze);

  const row = h('div', { class: 'tool-row' });
  const tabs = CATEGORIES.map((c) => {
    const badge = h('span', { class: 'tab-new' }, '新');
    const button = h('button', { class: 'tab', type: 'button' }, h('span', { class: 'tab-icon' }, icon(c.id)), h('span', { class: 'tab-name' }, c.name), badge);
    onPress(button, () => openCategory(c.id));
    return { id: c.id, button, badge };
  });
  const palette = h('div', { class: 'toolbar', id: 'town-tools', role: 'group', 'aria-label': hudLabels.build },
    row,
    h('div', { class: 'tab-row' }, h('div', { class: 'tabs', role: 'group', 'aria-label': hudLabels.categories }, ...tabs.map((t) => t.button)), bulldoze.button));
  const build = h('button', { class: 'build-toggle', type: 'button', 'aria-controls': palette.id,
    onClick: (event) => onPanel('build', event),
  }, hudLabels.build);
  const advisor = h('button', { type: 'button', 'aria-controls': 'town-advisor',
    onClick: (event) => onPanel('advisor', event),
  }, hudLabels.advisor);
  const bar = h('div', { class: 'build-dock' },
    h('div', { class: 'dock-actions' }, build, advisor), palette);
  root.append(bar);

  function paintTabs() {
    const fresh = tracker.freshCategories();
    for (const { id, button, badge } of tabs) {
      button.classList.toggle('active', id === category);
      button.setAttribute('aria-pressed', String(id === category));
      badge.hidden = !fresh.has(id);
    }
  }

  function openCategory(id) {
    category = id;
    tracker.dismiss(id);
    row.replaceChildren(...rows.get(id).map((item) => item.button));
    row.scrollLeft = 0;
    paintTabs();
  }
  openCategory(category);

  return {
    bar,
    palette,
    build,
    advisor,
    setExpanded(expanded) {
      const label = expanded ? hudLabels.done : hudLabels.build;
      if (build.textContent !== label) build.textContent = label;
      if (expanded) {
        tracker.dismiss(category);
        paintTabs();
      }
    },
    render(state, selected, suggested) {
      tracker.update(state);
      // 從顧問按鈕或數字鍵選到別頁的工具時，翻到它所在的頁籤
      if (selected !== lastSelected) {
        lastSelected = selected;
        const target = selected && categoryOf(selected);
        if (target) openCategory(target);
      }
      if (!palette.hidden) tracker.dismiss(category);
      paintTabs();
      const suggestedCategory = suggested && categoryOf(suggested);
      build.classList.toggle('tutorial-target', Boolean(suggested) && palette.hidden);
      for (const { id, button } of tabs) button.classList.toggle('tutorial-target', id === suggestedCategory);
      for (const { tool, button, cost } of items) {
        const unlocked = isToolUnlocked(state, tool);
        button.disabled = !unlocked;
        button.classList.toggle('selected', tool.id === selected);
        button.setAttribute('aria-pressed', String(tool.id === selected));
        button.classList.toggle('tutorial-target', tool.id === suggested);
        cost.textContent = unlocked ? `$${tool.cost}` : unlockText(tool);
      }
    },
    revealTool(id) {
      const target = categoryOf(id);
      if (target && target !== category) openCategory(target);
    },
    // 換一局：「新」標記重新以新狀態為基準，頁籤回到開局那一頁
    reset() {
      tracker.reset();
      lastSelected = null;
      openCategory(DEFAULT_CATEGORY);
    },
    toolAt: (n) => toolsInCategory(category)[n - 1]?.id ?? null,
    shiftCategory: (step) => openCategory(shiftCategory(category, step)),
    destroy: () => bar.remove(),
  };
}
