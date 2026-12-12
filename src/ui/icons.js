import { h } from './dom.js';

const paths = {
  pop: 'M12 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 21v-2q0-5 6-5t6 5v2M16 5a4 4 0 0 1 0 7m1 3q5 0 5 6',
  happy: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M8 9h.2M16 9h.2M7 14q5 7 10 0',
  pause: 'M7 4h2v16H7zM15 4h2v16h-2z',
  warning: 'M12 2 1.5 21h21ZM12 9v5m0 3v.2',
  advisor: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M17 7l-3 7-7 3 3-7Z',
  move: 'M6 13V6a1.7 1.7 0 0 1 3.4 0v5-7a1.7 1.7 0 0 1 3.4 0v7-6a1.7 1.7 0 0 1 3.4 0v7-4a1.8 1.8 0 0 1 3.6 0v7q0 7-7 7-4 0-6-3l-4-6q-1-4 2-2Z',
  'zoom-in': 'M4 12h16M12 4v16',
  'zoom-out': 'M4 12h16',
  overview: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M8 12l4-3 4 3-4 3Z',
  zone: 'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z',
  civic: 'M2 5q5-2 10 1 5-3 10-1v14q-5-2-10 1-5-3-10-1ZM12 6v14',
  safety: 'M12 2 3 5v6q0 7 9 11 9-4 9-11V5ZM8 12l3 3 5-6',
  infra: 'M2 19h20M4 19V5m16 14V5M2 10h20M4 18a8 8 0 0 1 16 0',
  landmark: 'M5 22V3q4-2 8 0t8 0v10q-4 2-8 0t-8 0',
  road: 'M7 3 2 21M17 3l5 18M12 3v3m0 5v3m0 5v2',
  res: 'M2 11 12 3l10 8M5 9v12h14V9M10 21v-7h4v7',
  com: 'M3 10l2-7h14l2 7q-3 5-6 0-3 5-6 0-3 5-6 0ZM4 12v9h16v-9M9 21v-6h6v6',
  office: 'M5 21V3h14v18M3 21h18M9 7h1m4 0h1M9 11h1m4 0h1M9 15h1m4 0h1',
  ind: 'M3 21V4h4l1 9 6-5v5l7-5v13ZM7 17h1m4 0h1m4 0h1',
  park: 'M12 22v-7M7 18a5 5 0 0 1-1-10 6 6 0 0 1 12 0 5 5 0 0 1-1 10ZM3 22h18',
  market: 'M2 4h3l3 12h11l3-9H6M10 20a1 1 0 1 1-2 0 1 1 0 1 1 2 0M20 20a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
  school: 'M2 9l10-5 10 5-10 5ZM6 12v5q6 5 12 0v-5M22 9v8',
  library: 'M3 4h5v16H3ZM8 6h5v14H8ZM14 6l4-1 4 14-4 1ZM3 16h10',
  clinic: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z',
  hospital: 'M3 21h18M5 21V3h14v18M9 9h6m-3-3v6M10 21v-5h4v5',
  fire: 'M12 22C1 21 3 11 7 8q0 4 3 5 4-6 1-11 7 3 7 10l2-3q5 12-8 13Z',
  police: 'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z',
  power: 'M14 2 4 14h7l-1 8 10-13h-7Z',
  water: 'M12 2Q4 11 4 14a8 8 0 0 0 16 0q0-3-8-12ZM8 14q0 3 3 4',
  station: 'M5 17V6q0-3 3-3h8q3 0 3 3v11ZM5 11h14M8 14h.1m7.9 0h.1M8 17l-4 5m12-5 4 5M7 20h10',
  cityhall: 'M2 9l10-6 10 6ZM5 12v6m5-6v6m4-6v6m5-6v6M2 21h20',
  plaza: 'M2 14h20q-1 5-10 5T2 14ZM12 14V7q-4-7-9 0m9 0q4-7 9 0M8 22h8m-4-3v3',
  bulldoze: 'M3 16 15 4l5 5L8 21H5l-3-3ZM10 9l5 5M8 21h14',
};

const colors = {
  advisor: '#f7c948', warning: '#ff8f7a', happy: '#ffda78', pop: '#a4def4',
  power: '#ffda78', water: '#8cdcff', res: '#afe493', com: '#91d7ff',
  office: '#edb9ff', ind: '#ffcb75', park: '#afe493', bulldoze: '#ffad98',
};

export function iconUrl(id) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${colors[id] ?? '#fff3d6'}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[id]}"/></svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}

export function icon(id) {
  return h('img', { class: 'hud-icon', src: iconUrl(id), alt: '', draggable: 'false' });
}
