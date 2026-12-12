import { h } from './dom.js';

const OFFSET = 16;

export function createTooltip(root) {
  const tip = h('div', { class: 'tooltip' });
  tip.hidden = true;
  root.append(tip);
  return {
    show(lines, clientX, clientY) {
      tip.replaceChildren(...lines.map((line, i) => h('div', { class: i === 0 ? 'tip-title' : 'tip-line' }, line)));
      tip.hidden = false;
      const { width, height } = tip.getBoundingClientRect();
      const x = clientX + OFFSET + width > window.innerWidth ? clientX - OFFSET - width : clientX + OFFSET;
      const y = clientY + OFFSET + height > window.innerHeight ? clientY - OFFSET - height : clientY + OFFSET;
      tip.style.transform = `translate(${Math.max(0, x)}px, ${Math.max(0, y)}px)`;
    },
    hide() {
      tip.hidden = true;
    },
    destroy: () => tip.remove(),
  };
}
