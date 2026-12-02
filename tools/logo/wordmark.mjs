// Iconic wordmark: wide, even, monoline capitals with flat slab serifs; a tall first I whose serifs run out into
// straight blades; a lowercase i whose dot is a small Iconic token (a shield with an icon cut out of it).
//
// Every stroke has the same width and every curve is a rounded rectangle, so inner and outer edges stay parallel.
// Clean edges: all straight parts of the letters go into ONE path (nonzero fill, all subpaths clockwise), so the
// rasterizer sees their union and draws no seams where they overlap; and no two parts share an outer edge (stems end
// inside their serifs). The tall I's serifs and blades are one polygon each for the same reason.
//
// node tools/logo/wordmark.mjs <outDir>  → wordmark.svg + wordmark.png
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import { buildShapePath, getShapeSafeSquare } from '../../scripts/lib/bg-shapes.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export const G = {
  top: 100, base: 300,   // cap height 200
  t: 34,                 // stroke
  s: 12,                 // slab serif thickness
  e: 22,                 // serif overhang
  ov: 3,                 // overshoot of round letters
  tall: 34,              // how far the first I reaches above and below the others
  gap: 30,               // letter spacing
  spike: 80,             // length of the blades to the left of the I
  xh: 80,                // where the lowercase i starts below the cap line
  dot: { shape: 'shield-heater', icon: 'lorc/crown', size: 76, iconScale: 1.12 },
};

const f = (n) => +n.toFixed(2);
function poly(pts) {
  // clockwise on screen (y down), so every subpath winds the same way and nonzero fill makes a union
  let a = 0;
  for (let k = 0; k < pts.length; k++) {
    const [x0, y0] = pts[k], [x1, y1] = pts[(k + 1) % pts.length];
    a += x0 * y1 - x1 * y0;
  }
  const p = a < 0 ? [...pts].reverse() : pts;
  return p.map(([x, y], k) => `${k ? 'L' : 'M'}${f(x)},${f(y)}`).join(' ') + ' Z';
}
const rect = (x0, y0, x1, y1) => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
function rrect(x0, y0, x1, y1, r) {
  return `M${x0 + r},${y0} L${x1 - r},${y0} A${r},${r} 0 0 1 ${x1},${y0 + r} L${x1},${y1 - r} A${r},${r} 0 0 1 ${x1 - r},${y1} `
    + `L${x0 + r},${y1} A${r},${r} 0 0 1 ${x0},${y1 - r} L${x0},${y0 + r} A${r},${r} 0 0 1 ${x0 + r},${y0} Z`;
}

function ring(x0, x1, r) {
  const { top, base, t, ov } = G;
  return { outer: rrect(x0, top - ov, x1, base + ov, r), inner: rrect(x0 + t, top - ov + t, x1 - t, base + ov - t, r - t) };
}
function O(x, w = 184, r = 74) {
  const g = ring(x, x + w, r);
  return { eo: [g.outer + ' ' + g.inner], w };
}
// C: the ring with its right side open; the arms end in a flat vertical cut
function Cc(x, id, w = 168, r = 74) {
  const { top, base, t, ov } = G;
  const g = ring(x, x + w, r);
  const xe = x + w - 6;
  const mask = `<mask id="${id}" maskUnits="userSpaceOnUse" x="${x - 10}" y="${top - 20}" width="${w + 40}" height="${base - top + 40}">`
    + `<rect x="${x - 10}" y="${top - 20}" width="${w + 40}" height="${base - top + 40}" fill="#fff"/>`
    + `<path d="${rect(xe, top - 20, x + w + 30, base + 20)}" fill="#000"/>`
    + `<path d="${rect(x + r, top - ov + t, x + w + 30, base + ov - t)}" fill="#000"/></mask>`;
  return { defs: mask, masked: [{ id, d: g.outer + ' ' + g.inner }], w };
}
function N(x, w = 190) {
  const { top, base, t, s, e } = G;
  const l0 = x + e, l1 = l0 + t, r1 = x + w - e, r0 = r1 - t;
  const dw = t * 1.06;
  const y0 = top + s / 2, y1 = base - s / 2, a0 = (y0 - top) / (base - top), a1 = (y1 - top) / (base - top);
  const L = (a) => l0 + a * (r1 - dw - l0), R = (a) => l0 + dw + a * (r1 - l0 - dw);
  return {
    d: [
      rect(l0, y0, l1, y1), rect(r0, y0, r1, y1),
      poly([[L(a0), y0], [R(a0), y0], [R(a1), y1], [L(a1), y1]]),
      rect(x, base - s, l1 + e, base),        // foot of the left stem
      rect(r0 - e, top, x + w, top + s),      // head of the right stem
      rect(x, top, R(s / (base - top)), top + s),            // head where the diagonal starts
      rect(L((base - s - top) / (base - top)), base - s, x + w, base), // foot where the diagonal ends
    ],
    w,
  };
}
// lowercase i: a short stem with a flag serif to the left and a foot; the dot is a token
function lowerI(x) {
  const { base, t, s, e, top, xh } = G;
  const it = top + xh;
  return {
    d: [rect(x + e, it + s / 2, x + e + t, base - s / 2), rect(x, it, x + e + t, it + s), rect(x, base - s, x + 2 * e + t, base)],
    dotAt: { cx: x + e + t / 2, bottom: it - 12 },
    w: 2 * e + t,
  };
}

// the tall I's serif and its blades as one polygon: flat outer edge, the blades tapering to points
function bar(I1x, serifR, end, y, dir, { left = true, right = true } = {}) {
  const { s, spike } = G;
  const h = dir * s;
  const L = left ? [[I1x - spike, y], [I1x - spike * 0.1, y + h]] : [[I1x, y], [I1x, y + h]];
  const R = right ? [[end, y], [serifR + (end - serifR) * 0.35, y + h]] : [[serifR, y], [serifR, y + h]];
  return poly([L[0], R[0], R[1], L[1]]);
}

export function iconPath(name) {
  const src = fs.readFileSync(path.join(ROOT, 'library/icons', name + '.svg'), 'utf8');
  return [...src.matchAll(/<path([^>]*)\sd="([^"]+)"/g)].map((m) => m[2]).filter((d) => !/^M0 0h512v512H0z$/.test(d)).join(' ');
}

const VARIANTS = {
  dishonored: { top: true, bottom: true, left: true },
  frame: { top: true, bottom: true, left: false },
  top: { top: true, bottom: false, left: false },
  bottom: { top: false, bottom: true, left: false },
};

export function build(variant = 'dishonored') {
  const { top, base, gap, tall, s: sh, e, t, spike } = G;
  const V = VARIANTS[variant] ?? VARIANTS.dishonored;
  const glyphs = [];   // C O N i C, each { d: [], eo: [], masked: [], defs }
  let x = 100;
  const add = (g) => {
    glyphs.push({ d: g.d ?? [], eo: g.eo ?? [], masked: g.masked ?? [], defs: g.defs ?? '', x0: x, x1: x + g.w });
    x += g.w + gap;
  };
  const I1x = x, serifR = x + 2 * e + t;
  const yT = top - tall, yB = base + tall;
  // the tall I's stem ends inside its bars
  const stem = rect(x + e, yT + sh / 2, x + e + t, yB - sh / 2);
  x += 2 * e + t + gap;
  add(Cc(x, 'c1'));
  add(O(x));
  add(N(x));
  const ii = lowerI(x);
  add(ii);
  const cx = x;
  add(Cc(x, 'c2'));
  const end = cx + 168;
  const bars = [
    bar(I1x, serifR, end, yT, 1, { left: V.left, right: V.top }),
    bar(I1x, serifR, end, yB, -1, { left: V.left, right: V.bottom }),
  ];
  return {
    glyphs, stem, bars, dot: ii.dotAt, width: end + 100,
    box: { x0: V.left ? I1x - spike : I1x, x1: end, y0: yT, y1: yB, I1x, serifR, stemX: I1x + e + t / 2 },
  };
}

// the i's dot: a token (shape with the icon cut out), centered on (0,0)
export function dotMarkup(id, { fg = '#fff' } = {}) {
  const { shape, icon, size } = G.dot;
  const box = { x: -size / 2, y: -size / 2, w: size, h: size };
  const d = buildShapePath(shape, box);
  const safe = getShapeSafeSquare(shape, box);
  const k = (safe.size / 512) * (G.dot.iconScale ?? 1);
  return {
    defs: `<mask id="${id}" maskUnits="userSpaceOnUse" x="${-size}" y="${-size}" width="${2 * size}" height="${2 * size}">`
      + `<path d="${d}" fill="#fff"/><path d="${iconPath(icon)}" fill="#000" transform="translate(${f(safe.cx)} ${f(safe.cy)}) scale(${f(k * 1e4) / 1e4}) translate(-256 -256)"/></mask>`,
    body: `<path d="${d}" mask="url(#${id})"/>`,
    half: size / 2,
  };
}

// the wordmark as pieces to drop into another SVG; stem, glyphs, bars and dot are separate so they can be animated
export function wordmarkMarkup(variant = 'dishonored', { id = 'wm' } = {}) {
  const { glyphs, stem, bars, dot, box } = build(variant);
  let defs = '';
  const glyphMarkup = glyphs.map((g) => {
    defs += g.defs.replace(/id="(c\d)"/g, `id="$1${id}"`);
    return (g.d.length ? `<path d="${g.d.join(' ')}"/>` : '')
      + g.eo.map((d) => `<path fill-rule="evenodd" d="${d}"/>`).join('')
      + g.masked.map((m) => `<path fill-rule="evenodd" mask="url(#${m.id}${id})" d="${m.d}"/>`).join('');
  });
  const dm = dotMarkup(`dot${id}`);
  return {
    defs: defs + dm.defs, glyphs: glyphMarkup.map((m, k) => ({ markup: m, x0: glyphs[k].x0, x1: glyphs[k].x1 })),
    stem: `<path d="${stem}"/>`, letters: `<path d="${stem}"/>` + glyphMarkup.join(''), bars, box,
    dot: { body: dm.body, cx: dot.cx, cy: dot.bottom - dm.half, size: G.dot.size },
  };
}

export function wordmarkSVG(variant = 'dishonored', { bg = '#0d0f1a', pad = 70 } = {}) {
  const { width } = build(variant);
  const wm = wordmarkMarkup(variant);
  const y0 = G.top - G.tall - pad, h = G.base - G.top + 2 * (G.tall + pad);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ${y0} ${width} ${h}" width="${width}" height="${h}">
<defs>${wm.defs}</defs>
${bg ? `<rect x="0" y="${y0}" width="${width}" height="${h}" fill="${bg}"/>` : ''}
<g fill="#fff">${wm.letters}${wm.bars.map((d) => `<path d="${d}"/>`).join('')}
<g transform="translate(${f(wm.dot.cx)} ${f(wm.dot.cy)})">${wm.dot.body}</g></g>
</svg>`;
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const out = process.argv[2] || '.';
  fs.mkdirSync(out, { recursive: true });
  const svg = wordmarkSVG('dishonored');
  fs.writeFileSync(path.join(out, 'wordmark.svg'), svg);
  fs.writeFileSync(path.join(out, 'wordmark.png'), new Resvg(svg, { fitTo: { mode: 'width', value: 1420 } }).render().asPng());
  console.log('ok');
}
