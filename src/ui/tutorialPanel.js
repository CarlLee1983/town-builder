import { deriveStats } from '../rules/economy.js';
import { h, onPress } from './dom.js';
import { tutorialText, tutorialLabels, TUTORIAL_SPEED } from './messages.js';

export function createTutorialPanel(parent, { onTool, onSpeed, onSkipTutorial, onFinanceSeen }) {
  let step = null;
  let rendered = '';
  const order = h('span', { class: 'tutorial-order' });
  const title = h('h2', { class: 'tutorial-title', 'aria-live': 'polite' });
  const instruction = h('p', { class: 'tutorial-instruction' });
  const skip = onPress(h('button', { class: 'tutorial-skip', type: 'button' }, tutorialLabels.skip), () => onSkipTutorial());
  const action = onPress(h('button', { class: 'tutorial-action', type: 'button' }), () => {
    if (step.tool) onTool(step.tool);
    else if (step.id === 'finance') onFinanceSeen();
    else onSpeed(TUTORIAL_SPEED);
  });
  const progress = h('progress', { class: 'tutorial-progress', 'aria-label': tutorialLabels.progress });
  const count = h('span', { class: 'tutorial-count' });
  const measure = h('div', { class: 'tutorial-measure' }, progress, count);
  const finance = ['income', 'upkeep', 'net'].map((key) => h('li', { class: `tutorial-${key}` }));
  const finances = h('ul', { class: 'tutorial-finance', 'aria-label': tutorialLabels.finance }, ...finance);
  const panel = h('section', { class: 'tutorial', 'aria-label': tutorialLabels.name },
    h('div', { class: 'tutorial-head' }, h('span', {}, tutorialLabels.name, order), skip),
    title, instruction, finances,
    h('div', { class: 'tutorial-footer' }, measure, action));
  panel.hidden = true;
  parent.append(panel);

  return {
    panel,
    render(state, tutorial, speed) {
      step = tutorial;
      panel.hidden = !step;
      if (!step) return;
      const copy = tutorialText(step, step.id === 'finance' ? deriveStats(state) : null);
      const signature = JSON.stringify(copy);
      if (panel.dataset.step !== step.id) {
        panel.dataset.step = step.id;
        order.textContent = copy.step;
        title.textContent = copy.title;
        measure.hidden = !copy.progress;
        finances.hidden = copy.finance.length === 0;
      }
      if (rendered !== signature) {
        rendered = signature;
        instruction.textContent = copy.instruction;
        count.textContent = copy.progress;
        if (copy.progress) {
          progress.max = step.target;
          progress.value = step.count;
        }
        copy.finance.forEach((line, i) => { finance[i].textContent = line; });
      }
      const atFullSpeed = step.id === 'grow' && speed === TUTORIAL_SPEED;
      const actionLabel = atFullSpeed ? tutorialLabels.fullSpeed : copy.action;
      if (action.textContent !== actionLabel) action.textContent = actionLabel;
      action.disabled = atFullSpeed;
    },
    destroy: () => panel.remove(),
  };
}
