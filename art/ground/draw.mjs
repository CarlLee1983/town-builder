// 從專案根目錄執行 node art/ground/draw.mjs。轉圖需安裝 librsvg。
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ROAD_BIT } from '../../src/scenes/tileKeys.js';

const out = new URL('../../public/tiles/', import.meta.url);
mkdirSync(out, { recursive: true });

const polygon = (points, fill, attr = '') =>
  `<polygon points="${points.map((point) => point.join(',')).join(' ')}" fill="${fill}" ${attr}/>`;
const path = (d, fill, attr = '') => `<path d="${d}" fill="${fill}" ${attr}/>`;
const ellipse = (x, y, rx, ry, color, opacity = 1) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${color}" opacity="${opacity}"/>`;
const screen = ([u, v]) => [32 + (u - v) * 32, 16 + (u + v) * 16];
const quad = (u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(screen);
const diamond = (h, color, attr) => polygon(quad(-h, -h, h, h), color, attr);

function gradient(id, a, b) {
  return `<linearGradient id="${id}" x1="0" y1="0" x2="0.72" y2="1">
    <stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/>
  </linearGradient>`;
}

function exportTile(key, contents, height = 32) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="${height}" viewBox="0 0 64 ${height}">
    ${contents}
  </svg>`;
  execFileSync('rsvg-convert', ['-o', fileURLToPath(new URL(`${key}.png`, out)), '-'], { input: svg });
}

function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

function turfTuft(x, y, scale) {
  return `<g transform="translate(${x} ${y}) scale(${scale})">
    ${ellipse(0.6, 0.3, 3.1, 0.8, '#668326', 0.28)}
    ${path('M0 0 Q-1-3 -3.5-3.5 Q-1.5-1.5 -1.1 0Z M0.3 0 Q-0.1-4 1.8-5 Q1-2.5 1.3-0.3Z M1.7 0 Q2.2-2.8 4-2.9 Q2.8-1.5 2.5-0.1Z', '#789c27')}
    ${path('M0 0 Q-1-2.5 -1.9-2.9 Q-0.9-1 -0.5 0Z M1.1 0 Q2-3 3-3.1 Q2.3-1.5 1.8 0Z', '#d0dc54')}
  </g>`;
}

function flower(x, y, scale, petal) {
  const petals = [[-1.2, 0], [1.2, 0], [0, -0.85], [0, 0.85]]
    .map(([dx, dy]) => ellipse(dx, dy, 0.83, 0.63, petal)).join('');
  return `<g transform="translate(${x} ${y}) scale(${scale})">
    ${path('M0-0.3 Q-0.1 2.2 -0.8 3.8 M-0.5 2.8 Q-1.2 1.5 -2.1 1.6', 'none', 'stroke="#758c29" stroke-width="0.5"')}
    ${petals}${ellipse(0, 0, 0.65, 0.55, '#edb544')}
  </g>`;
}

function drawGrass(variant) {
  const random = seeded(7331 + variant * 705);
  const mottling = Array.from({ length: 330 }, () => {
    const [x, y] = screen([(random() - 0.5) * 0.97, (random() - 0.5) * 0.97]);
    const color = random() > 0.5 ? '#edeb6f' : '#698b21';
    return ellipse(x, y, 0.3 + random() * 1.3, 0.25 + random() * 0.52, color, 0.1 + random() * 0.13);
  }).join('');
  const tufts = [
    [[13, 16, 0.67], [28, 10, 0.74], [45, 17, 0.9], [31, 24, 0.65]],
    [[22, 11, 0.65], [17, 18, 0.8], [46, 16, 0.72], [38, 23, 0.8]],
    [[30, 9, 0.71], [48, 18, 0.66], [17, 18, 0.85], [27, 24, 0.75]],
  ][variant];
  const blooms = [
    [],
    [[34, 17, 0.82, '#fff5d5'], [38, 15.8, 1, '#fffdec'], [41.5, 18.3, 0.85, '#fff7e7']],
    [[28, 15.4, 0.87, '#fff5d5'], [31.4, 13.8, 0.92, '#ffe0ac'], [34.4, 16.4, 0.76, '#fffdec']],
  ][variant];
  return `${gradient('grass', '#c4d839', '#a7c336')}
    ${diamond(0.555, '#aebf33')}
    ${diamond(0.518, 'url(#grass)')}
    ${mottling}
    ${path('M1 16L32 0.6 62.8 16', 'none', 'stroke="#e8e96a" stroke-opacity="0.5" stroke-width="0.65"')}
    ${path('M1 16L32 31.4 62.8 16', 'none', 'stroke="#708622" stroke-opacity="0.56" stroke-width="0.65"')}
    ${tufts.map((data) => turfTuft(...data)).join('')}
    ${blooms.map((data) => flower(...data)).join('')}`;
}

function drawWater(frame) {
  const lines = [
    [16, 14, 6, 0.53], [32, 8, 7, 0.4], [38, 12, 9, 0.68],
    [28, 19, 14, 0.65], [39, 24, 6, 0.4], [51, 17, 5, 0.32], [15, 20, 4, 0.3],
  ];
  const glints = lines.map(([x, y, length, opacity], index) => {
    const shift = frame * (index % 2 === 0 ? 2.2 : -2);
    const d = `M${x + shift - length / 2} ${y} q${length * 0.21} -1.1 ${length / 2} -0.2 t${length / 2} 0.2`;
    return path(d, 'none', `stroke="#c3f3ee" stroke-opacity="${opacity}" stroke-width="0.85" stroke-linecap="round"`);
  }).join('');
  return `${diamond(0.555, '#479fb7')}
    ${path('M6 15Q17 9 28 13T57 14L48 19Q36 14 27 18T9 18Z', '#71c4d5', 'opacity="0.37"')}
    ${path('M22 25Q30 22 38 23T47 22', 'none', 'stroke="#338ca8" stroke-opacity="0.55" stroke-width="1.25"')}
    ${path('M23 7Q34 4 44 11', 'none', 'stroke="#9ad7de" stroke-opacity="0.4" stroke-width="1.1"')}
    ${glints}`;
}

for (let v = 0; v < 3; v++) exportTile(`grass_${v}`, drawGrass(v));
for (let f = 0; f < 2; f++) exportTile(`water_${f}`, drawWater(f));

const DIRECTIONS = [
  [ROAD_BIT.N, ([u, v]) => [u, v]],
  [ROAD_BIT.E, ([u, v]) => [-v, u]],
  [ROAD_BIT.S, ([u, v]) => [-u, -v]],
  [ROAD_BIT.W, ([u, v]) => [v, -u]],
];
const CURB = 0.29;
const ASPHALT = 0.22;
// 延伸到格邊外，讓相鄰道路的半透明像素重疊。
const REACH = 0.55;

function roadFootprint(mask, half) {
  return DIRECTIONS.flatMap(([bit, turn]) => {
    const start = [[-half, -half]];
    if (mask & bit) start.push([-half, -REACH], [half, -REACH], [half, -half]);
    return start.map(turn).map(screen);
  });
}

function lineIso(turn, from, to, style) {
  const [a, b] = [from, to].map(turn).map(screen);
  return path(`M${a.join(' ')}L${b.join(' ')}`, 'none', style);
}

function roadParts(mask, bridge) {
  const connected = DIRECTIONS.filter(([bit]) => mask & bit).length;
  return DIRECTIONS.map(([bit, turn]) => {
    const arm = Boolean(mask & bit);
    const lines = arm ? [0.31, 0.41, 0.51].flatMap((d) => [-1, 1].map((side) =>
      lineIso(turn, [side * ASPHALT, -d], [side * CURB, -d], 'stroke="#aa987f" stroke-width="0.4"'))) : [];
    if (!arm) {
      for (const t of [-0.13, 0, 0.13]) {
        lines.push(lineIso(turn, [t, -ASPHALT], [t, -CURB], 'stroke="#aa987f" stroke-width="0.4"'));
      }
    }

    let markings = '';
    if (arm && connected < 3) {
      markings = polygon([[-0.022, -0.42], [0.022, -0.42], [0.022, -0.28], [-0.022, -0.28]].map(turn).map(screen), '#f8edcf');
    }
    if (arm && connected >= 3) {
      markings = [-0.13, -0.045, 0.045, 0.13].map((t) =>
        polygon([[t - 0.023, -0.416], [t + 0.023, -0.416], [t + 0.023, -0.315], [t - 0.023, -0.315]].map(turn).map(screen), '#f5e8cc')).join('');
    }

    let guard = '';
    if (bridge) {
      const rail = (a, b) => {
        const dark = lineIso(turn, a, b, 'stroke="#705340" stroke-width="1.6" stroke-linecap="round"');
        const light = lineIso(turn, a, b, 'stroke="#ead5a3" stroke-width="0.75" stroke-linecap="round"');
        return `${dark}<g transform="translate(0 -0.4)">${light}</g>`;
      };
      if (arm) {
        guard = [-1, 1].map((side) => rail([side * 0.275, -0.29], [side * 0.275, -0.50])).join('');
      } else {
        guard = rail([-0.26, -0.275], [0.26, -0.275]);
      }
    }
    return { lines: lines.join(''), markings, guard };
  });
}

function drawRoad(mask, bridge) {
  const sidewalk = roadFootprint(mask, CURB);
  const surface = roadFootprint(mask, ASPHALT);
  const base = roadFootprint(mask, 0.307);
  const parts = roadParts(mask, bridge);
  const random = seeded(11757);
  const grain = Array.from({ length: 210 }, () => {
    const x = random() * 64;
    const y = random() * 32;
    return ellipse(x, y, 0.19 + random() * 0.42, 0.34, random() > 0.5 ? '#827983' : '#28232d', 0.24);
  }).join('');
  // 橋面與道路用同一截面，在水岸相接時才不會突然改變寬度。
  const edges = parts.map(({ lines }) => lines).join('');
  const marks = parts.map(({ markings }) => markings).join('');
  const guard = parts.map((part) => part.guard).join('');
  const deck = bridge ? `<g transform="translate(0 0.8)">
    ${polygon(base, '#805f4a', 'stroke="#533b37" stroke-width="0.51" stroke-linejoin="round"')}
  </g>` : '';
  let center = '';
  if (mask === (ROAD_BIT.N | ROAD_BIT.S)) center = polygon(quad(-0.022, -0.07, 0.022, 0.07), '#f8edcf');
  if (mask === (ROAD_BIT.E | ROAD_BIT.W)) center = polygon(quad(-0.07, -0.022, 0.07, 0.022), '#f8edcf');
  return `${gradient('sidewalk', '#f1dfb9', '#d6be98')}
    ${gradient('road', '#605d64', '#4f4d55')}
    <defs><clipPath id="asphalt-clip">${polygon(surface, '#fff')}</clipPath></defs>
    ${deck}
    ${polygon(base, '#84704e')}
    ${polygon(sidewalk, 'url(#sidewalk)')}
    ${edges}
    ${polygon(surface, '#49444b', 'stroke="#59473d" stroke-width="0.52" stroke-linejoin="round"')}
    ${polygon(surface, 'url(#road)')}
    <g clip-path="url(#asphalt-clip)">${grain}</g>
    ${center}${marks}${guard}`;
}

for (let mask = 0; mask < 16; mask++) {
  exportTile(`road_${mask}`, drawRoad(mask, false));
  exportTile(`bridge_${mask}`, drawRoad(mask, true));
}

const ZONE_COLORS = {
  r: ['#c1d982', '#a7c665', '#779840', '#e3edac'],
  c: ['#a8dcea', '#8cc2d9', '#548ea8', '#d5f3ef'],
  i: ['#efcf8b', '#dca65e', '#af793c', '#ffeba6'],
  o: ['#d5c8e7', '#b7a1d0', '#8472aa', '#eee0f0'],
};

function drawZone(zone) {
  const [light, dark, edge, inset] = ZONE_COLORS[zone];
  const lines = [];
  for (let n = -0.30; n <= 0.31; n += 0.15) {
    lines.push(lineIso(DIRECTIONS[0][1], [-0.33, n], [0.33, n], `stroke="${inset}" stroke-width="0.45" opacity="0.84"`));
    lines.push(lineIso(DIRECTIONS[1][1], [-0.33, n], [0.33, n], `stroke="${inset}" stroke-width="0.45" opacity="0.84"`));
  }
  const corners = quad(-0.37, -0.37, 0.37, 0.37)
    .map(([x, y]) => ellipse(x, y, 0.9, 0.7, '#f8eee0')).join('');
  return `${gradient('lot', light, dark)}
    ${diamond(0.467, edge)}
    ${diamond(0.447, 'url(#lot)')}
    ${diamond(0.388, 'none', `stroke="${edge}" stroke-width="0.62" stroke-dasharray="1.2 1.15"`)}
    ${lines.join('')}${corners}`;
}

for (const zone of Object.keys(ZONE_COLORS)) exportTile(`zone_${zone}`, drawZone(zone));

function drawFlame(frame) {
  const peak = frame ? 'Q31 20 39 22Q43 13 37 4' : 'Q33 20 37 23Q42 13 31 2';
  const ember = frame ? ellipse(49, 16, 1.3, 1.8, '#ffc052') : ellipse(17, 14.5, 1.3, 2, '#ffc052');
  return `${gradient('fire', '#ffb238', '#f45829')}
    ${ellipse(34, 48.5, 14, 3.2, '#73362b', 0.31)}
    ${path(`M31 2 Q26 15 21 21 Q19 25 20 32 Q16 29 15 24 Q8 36 17 46 Q23 52 33 51 Q47 50 49 40 Q50 32 45 26 Q45 32 41 34 ${peak} Q35 4 31 2Z`, 'url(#fire)', 'stroke="#93412e" stroke-width="1.5" stroke-linejoin="round"')}
    ${path('M33 16 Q32 23 27 30 Q24 34 24 40 Q20 37 20 34 Q16 47 29 49 Q41 49 43 41 Q44 36 40 31 Q39 36 36 37 Q38 25 33 16Z', '#ffc948')}
    ${path('M31 32 Q32 37 28 40 Q24 46 29 48 Q39 48 39 41 Q36 42 34 44 Q35 38 31 32Z', '#fff1a6')}
    ${path('M26 16Q24 21 23 25', 'none', 'stroke="#ffd582" stroke-width="0.9" stroke-linecap="round"')}
    ${ember}`;
}

for (let f = 0; f < 2; f++) exportTile(`flame_${f}`, drawFlame(f), 62);

exportTile('sick', `${gradient('badge', '#fffaf1', '#f4d8bd')}
  ${path('M33 5 C40 5 46 9 46 17 C46 23 41 27 36 28 L33 32 L30 28 C23 27 19 23 19 17 C19 10 24 5 33 5Z', '#5d332f', 'opacity="0.35"')}
  ${path('M31.5 4C39 4 44 9 44 16 C44 22.5 39.5 26.5 35 27 L31.5 31 L28 27 C23 26 19 22 19 16 C19 9 24 4 31.5 4Z', 'url(#badge)', 'stroke="#773b39" stroke-width="1.6" stroke-linejoin="round"')}
  ${path('M28.8 9.5 H34.2 V13.3 H38 V18.7 H34.2 V22.5 H28.8 V18.7 H25 V13.3 H28.8Z', '#da5147', 'stroke="#ae3733" stroke-width="0.65" stroke-linejoin="round"')}
  ${path('M29.6 10.4 H33.5 M25.9 14.25 H29.7', 'none', 'stroke="#ffb2a0" stroke-width="0.68" stroke-linecap="round"')}`, 32);
