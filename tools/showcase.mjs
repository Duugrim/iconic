// README showcase: one token per background shape, each with its own icon, colors and options.
// Tokens are drawn with the logo's token code (tools/logo/tokens.mjs), which uses the module's own geometry.
// node tools/showcase.mjs [out=media/showcase.png]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import { tokenMarkup } from './logo/tokens.mjs';
import { loadIcons } from './logo/scene.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(ROOT, process.argv[2] ?? 'media/showcase.png');

const line = (color, widthPct) => ({ color, widthPct });
// [shape, icon, field, icon color, extras]
const TOKENS = [
  ['square', 'lorc/crossed-swords', '#8e1b1b', '#f5e6c8', { radiusPct: 14, scalePct: 70, outline: line('#d4af37', 3) }],
  ['circle', 'faithtoken/dragon-head', '#2d6a4f', '#ffd166', { outline: line('#ffd166', 3), contour2: { color: '#ffd166', widthPct: 1.2, gapPct: 3 } }],
  ['hex-flat', 'delapouite/castle', '#1d3557', '#f1faee', { division: { type: 'chief', color: '#457b9d' }, contour2: { color: '#c0c6d0', widthPct: 3, gapPct: 0 } }],
  ['hex-pointy', 'lorc/potion-ball', '#5a189a', '#ffffff', { outline: line('#e0aaff', 3), stroke: line('#240046', 2.5) }],
  ['shield-heater', 'lorc/wolf-head', '#e9e4d4', '#2b2d42', { outline: line('#2b2d42', 3), division: { type: 'quarterly', color: '#8d99ae' } }],
  ['shield-kite', 'lorc/rose', '#111318', '#d4af37', { outline: line('#d4af37', 3) }],
  ['shield-oval', 'lorc/sun', '#14213d', '#fca311', { outline: line('#fca311', 3), contour2: { color: '#fca311', widthPct: 1.2, gapPct: 3 } }],
  ['shield-french', 'lorc/anchor', '#264653', '#f4f1de', { outline: line('#e9c46a', 3), division: { type: 'barry', color: '#2a9d8f' } }],
  ['shield-baroque', 'lorc/crown', '#6a040f', '#ffba08', { outline: line('#ffba08', 3), stroke: line('#03071e', 2.5) }],
  ['shield-tilting', 'lorc/raven', '#d4af37', '#3b1f0a', { outline: line('#3b1f0a', 3), division: { type: 'chevron', color: '#8e1b1b' } }],
  ['shield-badge', 'lorc/wizard-staff', '#0f766e', '#ecfeff', { outline: line('#ecfeff', 3), division: { type: 'bend', color: '#134e4a' } }],
  ['shield-lozenge', 'lorc/campfire', '#c2410c', '#1c1917', { outline: line('#1c1917', 3), contour2: { color: '#1c1917', widthPct: 1.2, gapPct: 3 } }],
];

const COLS = 6;
const TILE = 512;
const GAP = 96;
const rows = Math.ceil(TOKENS.length / COLS);
const W = COLS * TILE + (COLS - 1) * GAP;
const H = rows * TILE + (rows - 1) * GAP;

const icons = new Map(loadIcons([...new Set(TOKENS.map((t) => t[1]))]).map((i) => [i.name, i]));
const missing = TOKENS.filter((t) => !icons.has(t[1])).map((t) => t[1]);
if (missing.length) throw new Error(`icons not found: ${missing.join(', ')}`);
const ids = new Map([...icons.keys()].map((n, i) => [n, `ic${i}`]));

const defs = [...icons.values()].map((i) => `<path id="${ids.get(i.name)}" d="${i.d}"/>`).join('');
const body = TOKENS.map(([shape, icon, field, color, x], n) => {
  const style = {
    shape, field,
    radiusPct: x.radiusPct ?? 0,
    division: x.division ?? null,
    outline: x.outline ?? null,
    contour2: x.contour2 ?? null,
    icon: { color, scalePct: x.scalePct ?? 100, stroke: x.stroke ?? null },
  };
  const tx = (n % COLS) * (TILE + GAP);
  const ty = Math.floor(n / COLS) * (TILE + GAP);
  return `<g transform="translate(${tx} ${ty})">${tokenMarkup(style, ids.get(icon), n)}</g>`;
}).join('');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}"><defs>${defs}</defs>${body}</svg>`;
const png = new Resvg(svg, { fitTo: { mode: 'width', value: 1800 } }).render().asPng();
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, png);
console.log(`${path.relative(ROOT, OUT)}: ${(png.length / 1024).toFixed(0)} KB`);
