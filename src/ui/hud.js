import { icon } from './icons.js';
import { h, onPress } from './dom.js';
import { deriveStats } from '../rules/economy.js';
import { SPEEDS } from '../rules/tuning.js';
import { demandText, formatDay, formatMoney, hudLabels as labels, netLines, resourceLines, TUTORIAL_SPEED } from './messages.js';

function details(title, count) {
  const lines = Array.from({ length: count }, () => h('li'));
  const panel = h('section', {}, h('h3', {}, title), h('ul', {}, ...lines));
  return {
    panel,
    render(values) {
      values.forEach((value, i) => {
        if (lines[i].textContent !== value) lines[i].textContent = value;
      });
    },
  };
}

export function createHud(parent, under, { onSpeed, onMenu, onPanel }) {
  const cash = h('b', { class: 'status-cash' });
  const people = h('b', { class: 'status-people' });
  const city = h('button', {
    class: 'status-button', type: 'button', 'aria-controls': 'town-report',
    onClick: (event) => onPanel('city', event),
  }, h('span', { class: 'status-city' }, labels.city), cash, icon('pop'), people,
  h('span', { class: 'status-chevron', 'aria-hidden': 'true' }, '⌄'));
  const timeIcon = icon('pause');
  const speedValue = h('b');
  const time = h('button', {
    class: 'time-toggle', type: 'button', 'aria-controls': 'town-time',
    onClick: (event) => onPanel('time', event),
  }, timeIcon, speedValue);
  const menu = onPress(h('button', { class: 'menu', type: 'button' }, labels.menu), onMenu);
  const topbar = h('header', { class: 'topbar' }, city, h('div', { class: 'topbar-actions' }, time, menu));
  parent.append(topbar);

  const happiness = h('p', { class: 'report-happiness' });
  const finance = details(labels.finance, 3);
  const resources = details(labels.resources, 4);
  const demand = details(labels.demand, 4);
  const report = h('section', {
    class: 'hud-detail', id: 'town-report', 'aria-label': labels.report, tabindex: '-1',
  }, h('h2', {}, labels.report), happiness, finance.panel, resources.panel, demand.panel);
  const date = h('p', { class: 'time-date' });
  const speeds = SPEEDS.map((speed) => {
    const label = speed === 0 ? labels.pause : labels.speed(speed);
    const button = onPress(h('button', { class: 'speed', type: 'button', 'aria-label': label }, speed === 0 ? label : `${speed}×`), () => onSpeed(speed));
    return { speed, button };
  });
  const clock = h('section', { class: 'hud-detail', id: 'town-time', 'aria-label': labels.time, tabindex: '-1' },
    h('h2', {}, labels.time), date,
    h('div', { class: 'speeds', role: 'group', 'aria-label': labels.time }, ...speeds.map(({ button }) => button)));
  under.append(report, clock);

  let reportState;

  return {
    topbar,
    menu,
    panels: { city: report, time: clock },
    triggers: { city, time },
    render(state, speed, step) {
      const stats = deriveStats(state);
      const funds = formatMoney(state.money);
      const population = stats.population.toLocaleString('zh-TW');
      if (cash.textContent !== funds || people.textContent !== population) {
        cash.textContent = funds;
        people.textContent = population;
        city.setAttribute('aria-label', `${labels.city}，${labels.money} ${funds}，${labels.population} ${population}`);
      }
      city.classList.toggle('tutorial-target', step === 'finance');
      time.classList.toggle('tutorial-target', step === 'grow');
      const paused = speed === 0;
      timeIcon.hidden = !paused;
      speedValue.hidden = paused;
      speedValue.textContent = paused ? '' : `${speed}×`;
      time.setAttribute('aria-label', `${labels.time}，${paused ? labels.pause : labels.speed(speed)}`);
      date.textContent = formatDay(state.day);
      for (const entry of speeds) {
        entry.button.setAttribute('aria-pressed', String(entry.speed === speed));
        entry.button.classList.toggle('tutorial-target', step === 'grow' && entry.speed === TUTORIAL_SPEED);
      }
      if (report.hidden || state === reportState) return;
      reportState = state;
      happiness.textContent = `${labels.happiness} ${Math.round(stats.happiness)}`;
      finance.render(netLines(stats, 4));
      resources.render([
        ...resourceLines('power', stats.powerDemand, stats.powerSupply),
        ...resourceLines('water', stats.waterDemand, stats.waterSupply),
      ]);
      demand.render(['R', 'C', 'O', 'I'].map((key) => demandText(key, stats.demand[key])));
    },
    destroy() {
      topbar.remove();
      report.remove();
      clock.remove();
    },
  };
}
