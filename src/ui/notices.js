import { h } from './dom.js';

const NOTICE_MS = 6500;
const MAX_NOTICES = 5;

export function createNotices(root) {
  const list = h('div', { class: 'notices', 'aria-live': 'polite', 'aria-relevant': 'additions' });
  root.append(list);
  return {
    notify(text, tone = 'info', ms = NOTICE_MS) {
      const item = h('div', { class: `notice ${tone}` }, text);
      list.prepend(item);
      while (list.children.length > MAX_NOTICES) list.lastChild.remove();
      setTimeout(() => item.remove(), ms);
    },
    destroy: () => list.remove(),
  };
}
