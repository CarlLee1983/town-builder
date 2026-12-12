import { h, onPress } from './dom.js';
import { adviceEntries, advisorLabels, advisorPickText, hudLabels, siteText } from './messages.js';

export function createAdvisorPanel(parent, { onTool, onSite, onCloseSite }) {
  let shown = '';
  let focusedSite = null;
  const list = h('ul', { class: 'advisor-list' });
  const empty = h('p', { class: 'advisor-empty' }, hudLabels.adviceEmpty);
  const siteTitle = h('h2', { class: 'advisor-site-title' });
  const reason = h('p', { class: 'advisor-site-reason' });
  const cost = h('p', { class: 'advisor-site-cost' });
  const hint = h('p', { class: 'advisor-site-hint' });
  const close = onPress(h('button', { class: 'advisor-close-site', type: 'button' }, advisorLabels.closeSite), onCloseSite);
  const focused = h('div', { class: 'advisor-focused', hidden: '' },
    h('div', { class: 'advisor-site-head' }, siteTitle, close), reason, cost, hint);
  const overview = h('div', {}, h('h2', {}, advisorLabels.title), list, empty);
  const panel = h('section', {
    class: 'advisor', id: 'town-advisor', 'aria-label': advisorLabels.title, tabindex: '-1',
  }, overview, focused);
  parent.append(panel);

  const item = ({ advice, text, toolId, toolName }) => h('li', { class: 'advisor-item' },
    h('p', {}, text),
    ...(toolId ? [h('div', { class: 'advisor-actions' },
      onPress(h('button', { class: 'advisor-pick', type: 'button' }, advisorPickText(toolName)), (event) => onTool(toolId, event)),
      h('button', { class: 'advisor-site', type: 'button', onClick: (event) => onSite(advice, event) }, advisorLabels.site),
    )] : []));

  return {
    panel,
    render(state, site) {
      overview.hidden = Boolean(site);
      focused.hidden = !site;
      if (site) {
        if (focusedSite !== site) {
          const copy = siteText(site);
          siteTitle.textContent = copy.title;
          reason.textContent = copy.reason;
          cost.textContent = copy.cost;
          hint.textContent = copy.instruction;
        }
        focusedSite = site;
        return;
      }
      focusedSite = null;
      const entries = adviceEntries(state);
      const signature = JSON.stringify(entries);
      // 更新數值時保留仍可使用的按鈕與焦點。
      if (signature === shown) return;
      shown = signature;
      empty.hidden = entries.length > 0;
      list.replaceChildren(...entries.map(item));
    },
    destroy: () => panel.remove(),
  };
}
