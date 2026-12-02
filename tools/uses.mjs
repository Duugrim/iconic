// README "Many uses" picture: three slanted panels — map markers on a region map, an inventory of items, tokens on a
// battle map — all drawn with Iconic tokens (tools/logo/tokens.mjs, the module's own geometry). Everything around the
// tokens is procedural, seeded, so the picture is the same on every run. Text needs Segoe UI and Cambria (Windows).
// node tools/uses.mjs [out=media/uses.png]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import { tokenMarkup } from './logo/tokens.mjs';
import { loadIcons, rng } from './logo/scene.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(ROOT, process.argv[2] ?? 'media/uses.png');

const W = 1800;
const H = 520;
const T = 40; // half of a divider's slant: it runs from x+T at the top to x-T at the bottom
const X1 = 600;
const X2 = 1200;
const f1 = (n) => +n.toFixed(1);

// ---- icons and tokens ------------------------------------------------------------------------------------------
const ICON_NAMES = [
  'delapouite/castle', 'delapouite/village', 'lorc/campfire', 'lorc/anchor', 'delapouite/cave-entrance',
  'lorc/pine-tree', 'lorc/broadsword', 'lorc/heart-bottle', 'delapouite/spell-book', 'delapouite/ring',
  'delapouite/two-coins', 'lorc/visored-helm', 'delapouite/wizard-face', 'delapouite/orc-head', 'lorc/wolf-head',
];
const icons = new Map(loadIcons(ICON_NAMES).map((i) => [i.name, i]));
const missing = ICON_NAMES.filter((n) => !icons.has(n));
if (missing.length) throw new Error(`icons not found: ${missing.join(', ')}`);
const iconId = (n) => `ic-${n.replace(/\W/g, '-')}`;
const iconDefs = [...icons.values()].map((i) => `<path id="${iconId(i.name)}" d="${i.d}"/>`).join('');

let uid = 0;
const line = (color, widthPct) => ({ color, widthPct });
// an Iconic token of `size` px with its top-left corner at x, y
function token(x, y, size, icon, s) {
  const style = {
    shape: s.shape, field: s.field, radiusPct: s.radiusPct ?? 0,
    division: s.division ?? null, outline: s.outline ?? null, contour2: s.contour2 ?? null,
    icon: { color: s.color, scalePct: s.scalePct ?? 100, stroke: s.stroke ?? null },
  };
  return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${(size / 512).toFixed(4)})">${tokenMarkup(style, iconId(icon), `u${uid++}`)}</g>`;
}

// ---- map --------------------------------------------------------------------------------------------------------
function mapPanel() {
  const rand = rng(7);
  // the land: a noisy blob that runs off the panel's left and top, leaving sea to the right and below
  const cx = 250, cy = 210, rx = 330, ry = 250;
  const waves = Array.from({ length: 6 }, (_, i) => ({ k: 2 + i * 2 + Math.floor(rand() * 2), a: 0.11 / (i + 1), p: rand() * 6.3 }));
  const land = [];
  for (let i = 0; i < 260; i++) {
    const t = (i / 260) * Math.PI * 2;
    const r = 1 + waves.reduce((s, w) => s + w.a * Math.sin(w.k * t + w.p), 0) + (rand() - 0.5) * 0.025;
    land.push([cx + Math.cos(t) * rx * r, cy + Math.sin(t) * ry * r]);
  }
  const landD = 'M' + land.map((p) => p.map(f1).join(' ')).join('L') + 'Z';
  const inLand = (x, y) => {
    let inside = false;
    for (let i = 0, j = land.length - 1; i < land.length; j = i++) {
      const [xi, yi] = land[i], [xj, yj] = land[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
  const out = [];
  out.push(`<rect x="0" y="0" width="${X1 + T}" height="${H}" fill="url(#sea)"/>`);
  // shallows, then the land with its coast
  out.push(`<path d="${landD}" fill="none" stroke="#b9d3cc" stroke-width="26" stroke-linejoin="round"/>`);
  out.push(`<path d="${landD}" fill="none" stroke="#a5c6c0" stroke-width="12" stroke-linejoin="round"/>`);
  out.push(`<path d="${landD}" fill="url(#land)" stroke="#6f5d3d" stroke-width="2.5" stroke-linejoin="round"/>`);
  // a river from the hills down to the sea
  out.push(`<path d="M300 150 C 330 210, 300 250, 360 290 S 470 340, 590 470" fill="none" stroke="#7da3ab" stroke-width="3.5" stroke-linecap="round"/>`);
  // hills: little two-tone peaks along a ridge
  for (let i = 0; i < 9; i++) {
    const x = 210 + i * 22 + (rand() - 0.5) * 14, y = 120 - i * 7 + (rand() - 0.5) * 16, s = 0.8 + rand() * 0.5;
    out.push(`<g transform="translate(${f1(x)} ${f1(y)}) scale(${s.toFixed(2)})"><path d="M-18 10 L0 -16 L18 10Z" fill="#d6c493"/><path d="M0 -16 L18 10 L4 10 Z" fill="#b39f6c"/><path d="M-18 10 L0 -16 L18 10" fill="none" stroke="#5e4e32" stroke-width="2" stroke-linejoin="round"/></g>`);
  }
  // forests: clusters of small pines, only on land
  const trees = [];
  for (const [fx, fy, n, sp] of [[110, 300, 26, 70], [420, 160, 16, 50], [180, 440, 12, 40]]) {
    for (let i = 0; i < n; i++) {
      const x = fx + (rand() - 0.5) * sp * 2, y = fy + (rand() - 0.5) * sp * 1.3;
      if (inLand(x, y + 10) && inLand(x + 12, y)) trees.push([x, y]);
    }
  }
  trees.sort((a, b) => a[1] - b[1]);
  for (const [x, y] of trees) {
    out.push(`<use href="#${iconId('lorc/pine-tree')}" fill="#56744a" transform="translate(${f1(x - 11)} ${f1(y - 11)}) scale(0.043)"/>`);
  }
  // markers: kite-shield pins whose tip marks the spot
  const pins = [
    ['delapouite/castle', 255, 255, { field: '#1d3557', color: '#f1faee', outline: line('#d4af37', 4), division: { type: 'chief', color: '#457b9d' } }],
    ['delapouite/village', 120, 175, { field: '#2d6a4f', color: '#ffd166', outline: line('#ffd166', 4) }],
    ['lorc/campfire', 150, 395, { field: '#c2410c', color: '#1c1917', outline: line('#1c1917', 4) }],
    ['lorc/anchor', 470, 360, { field: '#264653', color: '#f4f1de', outline: line('#e9c46a', 4) }],
    ['delapouite/cave-entrance', 360, 112, { field: '#111318', color: '#e5e5e5', outline: line('#9d0208', 4) }],
  ];
  // roads between them
  const at = Object.fromEntries(pins.map(([n, x, y]) => [n, [x, y]]));
  const road = (a, b, bend) => {
    const [ax, ay] = at[a], [bx, by] = at[b];
    const mx = (ax + bx) / 2 + bend[0], my = (ay + by) / 2 + bend[1];
    return `<path d="M${ax} ${ay} Q${mx} ${my} ${bx} ${by}" fill="none" stroke="#8a6b42" stroke-width="2.5" stroke-dasharray="7 6" stroke-linecap="round"/>`;
  };
  out.push(road('delapouite/castle', 'delapouite/village', [10, -30]));
  out.push(road('delapouite/castle', 'lorc/campfire', [-40, 10]));
  out.push(road('delapouite/castle', 'lorc/anchor', [30, -10]));
  out.push(road('delapouite/castle', 'delapouite/cave-entrance', [-20, -10]));
  for (const [icon, x, y, s] of pins) {
    const size = icon === 'delapouite/castle' ? 92 : 72;
    out.push(`<ellipse cx="${x}" cy="${y}" rx="${size * 0.16}" ry="${size * 0.06}" fill="#000" opacity="0.3"/>`);
    out.push(`<g filter="url(#shadow)">${token(x - size / 2, y - size, size, icon, { shape: 'shield-kite', ...s })}</g>`);
  }
  out.push(`<rect x="0" y="0" width="${X1 + T}" height="${H}" fill="url(#vignette)"/>`);
  out.push(`<rect x="0" y="0" width="${X1 + T}" height="${H}" filter="url(#paper)" opacity="0.22"/>`);
  return out.join('');
}

// ---- items ------------------------------------------------------------------------------------------------------
function itemsPanel() {
  const out = [];
  const x0 = X1 - T, x1 = X2 + T;
  out.push(`<rect x="${x0}" y="0" width="${x1 - x0}" height="${H}" fill="url(#sheet)"/>`);
  const L = 668, R = 1132; // the list stays clear of both slanted edges
  out.push(`<text x="${L}" y="58" font-family="Cambria" font-size="28" font-weight="bold" fill="#efe6cf">Inventory</text>`);
  out.push(`<text x="${R - 96}" y="58" font-family="Segoe UI" font-size="13" fill="#9a90a6" text-anchor="end" letter-spacing="1">QTY</text>`);
  out.push(`<text x="${R - 12}" y="58" font-family="Segoe UI" font-size="13" fill="#9a90a6" text-anchor="end" letter-spacing="1">WEIGHT</text>`);
  out.push(`<path d="M${L} 74 H${R}" stroke="#d4af37" stroke-opacity="0.5" stroke-width="1.5"/>`);
  // [icon, name, kind, qty, weight, token style]; the outline color is the item's rarity
  const items = [
    ['lorc/broadsword', 'Longsword', 'Weapon · Martial', '1', '3 lb', { field: '#343a46', color: '#e8e8e8', outline: line('#a7adb5', 5) }],
    ['lorc/heart-bottle', 'Potion of Healing', 'Consumable · Uncommon', '3', '1.5 lb', { field: '#4a0c12', color: '#ff7b7b', outline: line('#4caf50', 5) }],
    ['delapouite/spell-book', 'Spellbook', 'Gear · Rare', '1', '3 lb', { field: '#241a44', color: '#dccbff', outline: line('#4f8ef7', 5) }],
    ['delapouite/ring', 'Ring of Protection', 'Wondrous · Very rare', '1', '—', { field: '#2a1238', color: '#f2d27a', outline: line('#b05cf0', 5) }],
    ['delapouite/two-coins', 'Gold Pieces', 'Treasure', '48', '1 lb', { field: '#2b2410', color: '#f2c94c', outline: line('#a7adb5', 5) }],
  ];
  items.forEach(([icon, name, kind, qty, weight, s], i) => {
    const y = 88 + i * 74;
    out.push(`<rect x="${L}" y="${y}" width="${R - L}" height="64" rx="8" fill="${i % 2 ? '#2a2531' : '#302a38'}"/>`);
    out.push(token(L + 8, y + 6, 52, icon, { shape: 'square', radiusPct: 14, scalePct: 82, ...s }));
    out.push(`<text x="${L + 76}" y="${y + 30}" font-family="Segoe UI" font-size="19" font-weight="600" fill="#f1eadb">${name}</text>`);
    out.push(`<text x="${L + 76}" y="${y + 50}" font-family="Segoe UI" font-size="13" fill="#9a90a6">${kind}</text>`);
    out.push(`<text x="${R - 96}" y="${y + 39}" font-family="Segoe UI" font-size="17" fill="#e4dccb" text-anchor="end">${qty}</text>`);
    out.push(`<text x="${R - 12}" y="${y + 39}" font-family="Segoe UI" font-size="17" fill="#e4dccb" text-anchor="end">${weight}</text>`);
  });
  return out.join('');
}

// ---- actors -----------------------------------------------------------------------------------------------------
function actorsPanel() {
  const rand = rng(11);
  const out = [];
  const x0 = X2 - T, G = 70;
  // stone floor: every cell a slab of its own shade, with a crack now and then
  for (let gy = 0; gy * G < H; gy++) {
    for (let gx = 0; x0 + gx * G < W; gx++) {
      const x = x0 + gx * G, y = gy * G;
      const v = Math.floor(rand() * 18);
      out.push(`<rect x="${x}" y="${y}" width="${G}" height="${G}" fill="rgb(${68 + v},${64 + v},${58 + v})"/>`);
      out.push(`<rect x="${x + 3}" y="${y + 3}" width="${G - 6}" height="${G - 6}" rx="3" fill="none" stroke="#26231f" stroke-width="2" opacity="0.7"/>`);
      if (rand() < 0.25) {
        const a = [x + 10 + rand() * 50, y + 10 + rand() * 50];
        out.push(`<path d="M${a.map(f1).join(' ')} l${f1((rand() - 0.5) * 30)} ${f1((rand() - 0.5) * 30)} l${f1((rand() - 0.5) * 24)} ${f1((rand() - 0.5) * 24)}" fill="none" stroke="#35312b" stroke-width="1.5" opacity="0.7"/>`);
      }
    }
  }
  // a brick wall along the top
  out.push(`<rect x="${x0}" y="0" width="${W - x0}" height="52" fill="#2a2420"/>`);
  for (let row = 0; row < 3; row++) {
    for (let bx = x0 - (row % 2) * 28; bx < W; bx += 56) {
      const v = Math.floor(rand() * 16);
      out.push(`<rect x="${bx + 2}" y="${row * 17 + 2}" width="52" height="14" rx="2" fill="rgb(${92 + v},${74 + v},${62 + v})"/>`);
    }
  }
  out.push(`<rect x="${x0}" y="51" width="${W - x0}" height="10" fill="#000" opacity="0.25"/>`);
  // the grid
  for (let gx = 0; x0 + gx * G <= W; gx++) out.push(`<path d="M${x0 + gx * G} 0 V${H}" stroke="#000" stroke-opacity="0.35" stroke-width="1.5"/>`);
  for (let gy = 0; gy * G <= H; gy++) out.push(`<path d="M${x0} ${gy * G} H${W}" stroke="#000" stroke-opacity="0.35" stroke-width="1.5"/>`);
  // torchlight around the party, darkness at the edges
  out.push(`<rect x="${x0}" y="0" width="${W - x0}" height="${H}" fill="url(#torch)"/>`);
  // tokens: grid-aligned, circles with a ring, like Foundry tokens
  const cell = (c) => x0 + c * G;
  const tokens = [
    ['lorc/visored-helm', cell(3), 3 * G, 2, { field: '#1d3557', color: '#f1faee', outline: line('#d4af37', 5), contour2: { color: '#d4af37', widthPct: 1.5, gapPct: 3 } }],
    ['delapouite/wizard-face', cell(2), 5 * G, 2, { field: '#3c096c', color: '#e0aaff', outline: line('#c77dff', 5), division: { type: 'chief', color: '#5a189a' } }],
    ['delapouite/orc-head', cell(6), 1 * G, 2, { field: '#6a040f', color: '#f2e8cf', outline: line('#1a0507', 5), stroke: line('#1a0507', 2.5) }],
    ['lorc/wolf-head', cell(6), 4 * G, 1, { field: '#3a3a3a', color: '#e5e5e5', outline: line('#d00000', 6) }],
  ];
  for (const [icon, x, y, n, s] of tokens) {
    const size = n * G - 8;
    out.push(`<g filter="url(#shadow)">${token(x + 4, y + 4, size, icon, { shape: 'circle', scalePct: 88, ...s })}</g>`);
  }
  out.push(`<rect x="${x0}" y="0" width="${W - x0}" height="${H}" fill="url(#vignette)"/>`);
  return out.join('');
}

// ---- assembly ---------------------------------------------------------------------------------------------------
const panel = (a, b) => `${a + T} 0 ${b + T} 0 ${b - T} ${H} ${a - T} ${H}`;
const clips = [
  `<clipPath id="p1"><polygon points="${panel(-200, X1)}"/></clipPath>`,
  `<clipPath id="p2"><polygon points="${panel(X1, X2)}"/></clipPath>`,
  `<clipPath id="p3"><polygon points="${panel(X2, W + 200)}"/></clipPath>`,
  `<clipPath id="frame"><rect width="${W}" height="${H}" rx="18"/></clipPath>`,
].join('');
const defs = `<defs>${iconDefs}${clips}
  <linearGradient id="sea" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9fbfba"/><stop offset="1" stop-color="#7fa3a2"/></linearGradient>
  <radialGradient id="land" cx="0.45" cy="0.45" r="0.7"><stop offset="0" stop-color="#ecdfba"/><stop offset="1" stop-color="#d6c59a"/></radialGradient>
  <linearGradient id="sheet" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#25202b"/><stop offset="1" stop-color="#1a161f"/></linearGradient>
  <radialGradient id="vignette" cx="0.5" cy="0.5" r="0.75"><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.45"/></radialGradient>
  <radialGradient id="torch" gradientUnits="userSpaceOnUse" cx="${X2 + 230}" cy="300" r="380"><stop offset="0" stop-color="#ffb347" stop-opacity="0.16"/><stop offset="0.6" stop-color="#ffb347" stop-opacity="0.05"/><stop offset="1" stop-color="#000" stop-opacity="0.35"/></radialGradient>
  <filter id="shadow" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#000" flood-opacity="0.5"/></filter>
  <filter id="paper" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3"/><feColorMatrix type="saturate" values="0"/></filter>
</defs>`;

const divider = (x) => `<path d="M${x + T} -2 L${x - T} ${H + 2}" stroke="#141118" stroke-width="10"/><path d="M${x + T} -2 L${x - T} ${H + 2}" stroke="#d4af37" stroke-opacity="0.65" stroke-width="2"/>`;
const label = (x, text) => {
  const w = text.length * 11 + 34;
  return `<g transform="translate(${x} ${H - 52})"><rect width="${w}" height="32" rx="16" fill="#141118" fill-opacity="0.82" stroke="#d4af37" stroke-opacity="0.6" stroke-width="1.5"/>`
    + `<text x="${w / 2}" y="21.5" font-family="Segoe UI" font-size="15" font-weight="bold" letter-spacing="1.5" fill="#efe6cf" text-anchor="middle">${text}</text></g>`;
};

const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}">${defs}
<g clip-path="url(#frame)">
  <g clip-path="url(#p1)">${mapPanel()}</g>
  <g clip-path="url(#p2)">${itemsPanel()}</g>
  <g clip-path="url(#p3)">${actorsPanel()}</g>
  ${divider(X1)}${divider(X2)}
  ${label(20, 'MAP')}${label(X1 - T + 20, 'ITEMS')}${label(X2 - T + 20, 'ACTORS')}
</g></svg>`;

const png = new Resvg(svg, {
  fitTo: { mode: 'width', value: W },
  font: { loadSystemFonts: true, defaultFontFamily: 'Segoe UI' },
}).render().asPng();
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, png);
console.log(`${path.relative(ROOT, OUT)}: ${(png.length / 1024).toFixed(0)} KB`);
