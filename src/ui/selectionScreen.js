import { h } from './dom.js';
import { prepareOpening } from '../rules/district.js';
import { mapChoices, modeChoices, openingChoices, previewStatus, selectionLabels as copy } from './messages.js';
import { drawPreview } from './previewMap.js';
import { createPreviewSession } from './previewSession.js';
import './selection.css';

const button = (label, onClick, props = {}) => h('button', { type: 'button', onClick, ...props }, label);
const mapCanvas = () => h('canvas', { width: 1088, height: 562, role: 'img', 'aria-label': copy.preview });

export function createSelectionScreen(root, { onNew, onBack, checkReplacement, previewTexture }) {
  let shown;
  let canResume;
  let fullMap = false;
  const canvases = new WeakMap();
  const title = h('h2', { id: 'selection-title', tabindex: '-1' }, copy.title);
  const types = Object.entries(mapChoices).map(([type, map]) =>
    h('button', { type: 'button', onClick: () => session.select(type) },
      h('strong', {}, map.name), h('span', {}, map.detail)));
  const radios = modeChoices.map((_, i) => h('input', { type: 'radio', name: 'town-mode', value: i, onChange: updateSummary }));
  radios[0].checked = true;
  const modes = h('fieldset', { class: 'selection-modes' },
    h('legend', {}, copy.mode),
    ...modeChoices.map((mode, i) => h('label', {}, radios[i],
      h('span', {}, h('strong', {}, mode.name), h('small', {}, mode.detail)))));
  const openings = Object.entries(openingChoices).map(([key, opening]) => ({
    opening,
    radio: h('input', { type: 'radio', name: 'town-opening', value: key, onChange: redraw }),
  }));
  openings[0].radio.checked = true;
  const openingDetail = h('p', { id: 'selection-opening-detail', 'aria-live': 'polite' });
  const openingPicker = h('fieldset', { class: 'selection-openings', 'aria-describedby': 'selection-opening-detail' },
    h('legend', {}, copy.opening),
    h('div', { class: 'selection-opening-options' },
      ...openings.map(({ opening, radio }) => h('label', {}, radio, h('span', {}, opening.name)))),
    openingDetail);

  const mapTitle = h('h3', {}, copy.preview);
  const mapFrame = h('div', { class: 'selection-map' });
  const zoom = button(copy.overview, () => {
    fullMap = !fullMap;
    redraw();
  });
  const reroll = button(copy.reroll, () => session.reroll());
  const retry = button(copy.retry, () => session.retry());
  const backup = button(copy.useBackup, () => session.useBackup());
  const status = h('p', { role: 'status' });
  const roads = h('span', { class: 'road' }, copy.road);
  const guide = h('span', { class: 'guide' }, copy.guide);
  const buildings = h('span', { class: 'buildings' }, copy.buildings);
  const legend = h('figcaption', { class: 'selection-legend' },
    ...['water', 'woods', 'land'].map((key) => h('span', { class: key }, copy[key])),
    roads, guide, buildings);
  const figure = h('figure', { class: 'selection-preview' },
    h('div', { class: 'selection-preview-head' }, mapTitle, h('div', { class: 'selection-actions' }, zoom, reroll)),
    mapFrame,
    legend,
    h('div', { class: 'selection-status' }, status, retry, backup));

  const summary = h('p', { class: 'selection-summary', 'aria-live': 'polite' });
  const back = button(copy.back, () => {
    hide();
    onBack();
  });
  const start = button(copy.start, requestStart, { class: 'primary' });
  const screen = h('section', { class: 'overlay selection', 'aria-labelledby': 'selection-title' },
    h('div', { class: 'selection-panel' },
      h('header', { class: 'selection-header' }, title),
      h('div', { class: 'selection-body' },
        h('div', { class: 'selection-types', role: 'group', 'aria-label': copy.types }, ...types),
        h('div', { class: 'selection-deck' }, figure, h('div', {}, openingPicker, modes))),
      h('footer', { class: 'selection-footer' }, summary,
        h('div', { class: 'selection-actions' }, back, start))));

  const choice = h('strong', {});
  const storageError = h('p', { class: 'selection-storage-error' });
  const keep = button(copy.keep, cancelConfirmation, { autofocus: '' });
  const confirm = button(copy.confirm, startNew, { class: 'primary' });
  const dialog = h('dialog', { class: 'selection-confirm panel', 'aria-labelledby': 'selection-confirm-title' },
    h('h2', { id: 'selection-confirm-title' }, copy.confirmTitle),
    choice,
    h('p', {}, copy.confirmWarning),
    storageError,
    h('div', { class: 'selection-actions' }, keep, confirm));
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    cancelConfirmation();
  });
  screen.hidden = true;
  root.append(screen, dialog);
  const session = createPreviewSession(render);

  function chosenMode() {
    return Number(radios[1].checked);
  }

  function chosenOpening() {
    return openings.find(({ radio }) => radio.checked).radio.value;
  }

  function updateSummary() {
    const mode = chosenOpening();
    summary.textContent = `${mapChoices[shown.type].name} ／ ${openingChoices[mode].name} ／ ${modeChoices[chosenMode()].name}`;
    openingDetail.textContent = openingChoices[mode].detail;
  }

  function updateMap({ type, preview }) {
    const mode = chosenOpening();
    const free = mode === 'free';
    zoom.textContent = fullMap ? (free ? copy.route : copy.district) : copy.overview;
    zoom.disabled = !preview;
    roads.hidden = !preview || free;
    guide.hidden = !preview || !free;
    buildings.hidden = !preview || mode !== 'demo';
    if (!preview) {
      mapFrame.replaceChildren();
      return;
    }

    const key = `${mode}/${fullMap}`;
    let view = canvases.get(preview);
    if (view?.key !== key) {
      const canvas = mapCanvas();
      const { state } = prepareOpening(preview, mode);
      canvas.setAttribute('aria-label', `${mapChoices[type].name} · ${openingChoices[mode].name} · ${copy.preview}`);
      drawPreview(canvas, preview, state, { fullMap, texture: previewTexture, guide: free ? preview.road : null });
      view = { key, canvas };
      canvases.set(preview, view);
    }
    mapFrame.replaceChildren(view.canvas);
  }

  function redraw() {
    updateMap(shown);
    updateSummary();
  }

  function render(next) {
    const { type, preview, busy, error, canUseBackup } = next;
    if (preview !== shown?.preview) updateMap(next);
    shown = next;
    mapTitle.textContent = `${mapChoices[type].name} · ${copy.preview}`;
    const firstFailure = error && !preview;
    reroll.disabled = start.disabled = busy || !preview;
    retry.hidden = !firstFailure;
    backup.hidden = !firstFailure || !canUseBackup;
    status.textContent = previewStatus(next);
    status.classList.toggle('is-error', error);
    types.forEach((control, i) => control.setAttribute('aria-pressed', Object.keys(mapChoices)[i] === type));
    updateSummary();
  }

  function requestStart() {
    if (screen.hidden || dialog.open || !shown.preview || shown.busy) return;
    const result = checkReplacement();
    if (canResume || result.hasSave || result.message) {
      choice.textContent = summary.textContent;
      storageError.textContent = result.message;
      storageError.hidden = !result.message;
      dialog.showModal();
      keep.focus();
    } else {
      startNew();
    }
  }

  function cancelConfirmation() {
    dialog.close();
    start.focus();
  }

  function startNew() {
    if (screen.hidden) return;
    const preview = session.start();
    if (!preview) return;
    const relaxed = radios[1].checked;
    const mode = chosenOpening();
    radios[0].checked = true;
    openings[0].radio.checked = true;
    fullMap = false;
    shown = null;
    mapFrame.replaceChildren();
    hide();
    onNew({ ...preview, mode, relaxed });
  }

  function hide() {
    if (dialog.open) dialog.close();
    if (!screen.hidden) session.leave();
    screen.hidden = true;
  }

  return {
    show(options) {
      canResume = options.canResume;
      screen.hidden = false;
      session.open();
      title.focus({ preventScroll: true });
    },
    hide,
    destroy() {
      hide();
      screen.remove();
      dialog.remove();
    },
  };
}
