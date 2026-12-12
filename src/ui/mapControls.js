import { icon } from './icons.js';
import { h, onPress } from './dom.js';
import { mapControlLabels as labels } from './messages.js';

function mapButton(id, label, action, iconId = id) {
  return onPress(h('button', {
    class: 'map-button',
    type: 'button',
    'data-map-action': id,
    'aria-label': label,
    title: label,
  },
  h('span', { class: 'map-icon', 'aria-hidden': 'true' }, icon(iconId)),
  h('span', { class: 'map-label' }, label)), action);
}

export function createMapControls(parent, { onTool, onZoom, onOverview, onDistrict }) {
  const move = mapButton('move', labels.move, () => onTool(null));
  const zoomIn = mapButton('zoom-in', labels.zoomIn, () => onZoom(1.25));
  const zoomOut = mapButton('zoom-out', labels.zoomOut, () => onZoom(0.8));
  const overview = mapButton('overview', labels.overview, () => onOverview());
  const district = mapButton('district', labels.district, () => onDistrict(), 'cityhall');
  const panel = h('div', { class: 'map-controls', role: 'group', 'aria-label': labels.group },
    move, zoomIn, zoomOut, overview, district);
  parent.append(panel);

  function render(tool) {
    const pressed = String(!tool);
    if (move.getAttribute('aria-pressed') !== pressed) move.setAttribute('aria-pressed', pressed);
  }
  render(null);

  return { panel, render, destroy: () => panel.remove() };
}
