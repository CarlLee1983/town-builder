import { h, onPress } from './dom.js';
import { formatMoney, formatDay, startHelp } from './messages.js';
import { deriveStats } from '../rules/economy.js';
import { createSelectionScreen } from './selectionScreen.js';

export function createStartScreen(root, { onNew, onContinue, onResume, checkReplacement, previewTexture }) {
  let options;
  const message = h('p', { class: 'start-message', role: 'alert' });
  const buttons = {
    new: h('button', { class: 'primary', type: 'button', onClick: () => {
      screen.hidden = true;
      selection.show(options);
    } }, '新遊戲'),
    continue: onPress(h('button', { type: 'button' }, '繼續'), onContinue),
    resume: onPress(h('button', { type: 'button' }, '回到遊戲'), onResume),
  };
  const screen = h('div', { class: 'overlay start' },
    h('div', { class: 'panel' },
      h('h1', {}, '澄埔鎮'),
      h('p', { class: 'subtitle' }, '選一張地圖，決定小鎮怎麼開局'),
      h('div', { class: 'start-help' }, ...startHelp.map((line) => h('p', {}, line))),
      message,
      h('div', { class: 'buttons' }, buttons.new, buttons.continue, buttons.resume)));
  screen.hidden = true;
  root.append(screen);
  const selection = createSelectionScreen(root, {
    checkReplacement,
    onNew,
    previewTexture,
    onBack: () => show({ ...options, ...checkReplacement() }),
  });

  function show(next) {
    options = next;
    buttons.continue.disabled = next.hasSave === false;
    buttons.resume.hidden = !next.canResume;
    screen.hidden = false;
    message.textContent = next.message;
    buttons.new.focus();
  }

  return {
    show,
    showError(error) {
      message.textContent = error;
    },
    hide() {
      screen.hidden = true;
      selection.hide();
    },
    get isOpen() {
      return !screen.hidden;
    },
    destroy() {
      selection.destroy();
      screen.remove();
    },
  };
}

export function createWinScreen(root, onContinue) {
  const summary = h('p', {});
  const screen = h('div', { class: 'overlay win' },
    h('div', { class: 'panel' },
      h('h1', {}, '澄埔鎮成為大都會了！'),
      summary,
      h('div', { class: 'buttons' }, onPress(h('button', { class: 'primary', type: 'button' }, '繼續遊玩'), onContinue))));
  screen.hidden = true;
  root.append(screen);

  return {
    show(state) {
      const pop = deriveStats(state).population;
      summary.textContent = `人口 ${pop.toLocaleString('zh-TW')}，資金 ${formatMoney(state.money)}，歷時 ${formatDay(state.day)}。你把小鎮規劃成了大都會，想繼續擴建也可以。`;
      screen.hidden = false;
    },
    hide() {
      screen.hidden = true;
    },
    destroy: () => screen.remove(),
  };
}
