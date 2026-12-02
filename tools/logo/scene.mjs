// Iconic logo: a flight through a field of Iconic tokens, with the wordmark on top. Static images and animated layers.
//
// The flight: every token is a point in 3D (camera at the origin, looking down +Z) and the camera moves forward at a
// constant speed. Screen position r = f·R/Z and size = f·S/Z, so tokens that pass close to the axis stay small and slow
// for long and then rush out, while those far off the axis leave the frame early and never get big: real parallax.
// Each token loops once per `period`: born at the far plane behind the text, it grows, speeds up and leaves the frame
// (or dissolves when it passes too close to the camera). Its opacity depends on its depth only, so nothing pops.
//
// Animated files are pure SVG + SMIL (no scripts), so they play in an <img> tag too. Layers line up in time:
//   bg-empty   the background alone
//   bg-start   tokens start to fly out of the center; after one period it is exactly bg-loop at its start
//   bg-loop    the steady flight, a seamless loop of `period` seconds
//   logo-appear, logo   the wordmark drawing itself / drawn, on a transparent background
// and ready-made mixes: standard (flight + the logo appearing), gradual (the logo first, then the flight starts),
// loop (flight + the finished logo).
//
// node tools/logo/scene.mjs <outDir>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import { wordmarkMarkup } from './wordmark.mjs';
import { randomStyle, tokenMarkup } from './tokens.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const f1 = (n) => +n.toFixed(1);
const f2 = (n) => +n.toFixed(2);
const f4 = (n) => +n.toFixed(4);

export const ICONS = [
  'lorc/crossed-swords', 'faithtoken/dragon-head', 'lorc/crown', 'lorc/potion-ball', 'lorc/broadsword', 'sbed/shield',
  'lorc/wizard-staff', 'delapouite/castle', 'lorc/anchor', 'lorc/heart-bottle', 'delapouite/bear-head', 'lorc/wolf-head',
  'lorc/rose', 'lorc/sun', 'lorc/moon', 'lorc/compass', 'lorc/hood', 'delapouite/dice-twenty-faces-twenty',
  'delapouite/spell-book', 'lorc/treasure-map', 'lorc/campfire', 'lorc/key', 'lorc/lantern', 'lorc/battle-axe',
  'lorc/bow-arrow', 'lorc/skull-crossed-bones', 'lorc/death-skull', 'lorc/dragon-spiral', 'lorc/fairy', 'lorc/spider-web',
  'lorc/tower-flag', 'lorc/two-coins', 'lorc/gem-pendant', 'lorc/hourglass', 'lorc/cut-diamond', 'lorc/eye-target',
  'lorc/thunder-struck', 'lorc/fire-ray', 'lorc/frozen-orb', 'lorc/sailboat', 'lorc/raven', 'lorc/owl', 'lorc/feather',
  'lorc/scroll-unfurled', 'lorc/magic-swirl', 'lorc/castle', 'delapouite/viking-helmet', 'delapouite/cauldron',
  'lorc/crossbow', 'delapouite/pirate-flag', 'lorc/mushroom-gills', 'lorc/oak', 'lorc/pine-tree', 'delapouite/horse-head',
  'lorc/griffin-symbol', 'lorc/chalice-drops', 'lorc/bolt-shield', 'lorc/locked-chest', 'lorc/ringed-planet', 'lorc/rocket',
  'delapouite/robot-golem', 'lorc/ghost', 'lorc/tentacle-strike', 'lorc/maze', 'lorc/vial', 'lorc/mailed-fist',
];

export function loadIcons(names = ICONS) {
  const out = [];
  for (const n of names) {
    const file = path.join(ROOT, 'library/icons', n + '.svg');
    if (!fs.existsSync(file)) continue;
    const src = fs.readFileSync(file, 'utf8');
    const ds = [...src.matchAll(/<path([^>]*)\sd="([^"]+)"/g)].map((m) => m[2]).filter((d) => !/^M0 0h512v512H0z$/.test(d));
    if (ds.length) out.push({ name: n, d: ds.join(' ') });
  }
  return out;
}

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

// ---------------------------------------------------------------- the field

export function makeField({ W, H, n, seed = 7, nTokens = 60, f = Math.max(W, H) * 0.5, zFar = 30, zLow = 0.5, size = 0.9,
  rMin = 1.1, rMax = 9, period = 12, zNear = 3.4, zGone = 1.2, icons = loadIcons() }) {
  const rand = rng(seed);
  const parts = [];
  for (let k = 0; k < n; k++) {
    const R = Math.sqrt(rMin * rMin + rand() * (rMax * rMax - rMin * rMin)); // uniform over the ring's area
    parts.push({
      R, th: rand() * Math.PI * 2, token: Math.floor(rand() * nTokens), phase: rand(),
      roll0: (rand() - 0.5) * 60, spin: (rand() < 0.5 ? -1 : 1) * (8 + rand() * 30),
      tiltAxis: rand() * 180, tiltAmp: 15 + rand() * 40, tiltW: 0.3 + rand() * 0.6, tiltP: rand() * Math.PI * 2,
    });
  }
  // the tokens: every one a library icon with its own Iconic style
  const tr = rng(seed * 7919 + 1);
  const tokens = Array.from({ length: nTokens }, () => ({ icon: Math.floor(tr() * icons.length), style: randomStyle(tr) }));
  return { W, H, f, zFar, zLow, size, period, zNear, zGone, parts, tokens, icons };
}

// a token at point u of its loop (0 = born at the far plane, 1 = at zLow)
export function sample(F, p, u) {
  const Z = F.zFar - (F.zFar - F.zLow) * u;
  const r = (F.f * p.R) / Z, px = (F.f * F.size) / Z;
  const x = F.W / 2 + r * Math.cos(p.th), y = F.H / 2 + r * Math.sin(p.th);
  const fadeIn = smooth(F.zFar, F.zFar * 0.55, Z);       // emerges from the depth
  const near = smooth(F.zGone, F.zNear, Z);              // dissolves when it passes too close to the camera
  const off = x < -px || x > F.W + px || y < -px || y > F.H + px || near <= 0;
  const tt = u * F.period;
  return {
    Z, x, y, px, off, a: 0.9 * fadeIn * near, roll: p.roll0 + p.spin * tt,
    k: Math.cos((p.tiltAmp * Math.sin(p.tiltW * tt + p.tiltP) * Math.PI) / 180),
  };
}

function tokenDefs(F, used) {
  const icons = new Set([...used].map((j) => F.tokens[j].icon));
  return [...icons].map((i) => `<path id="i${i}" d="${F.icons[i].d}"/>`).join('')
    + [...used].map((j) => `<g id="t${j}" transform="translate(-256 -256)">${tokenMarkup(F.tokens[j].style, 'i' + F.tokens[j].icon, j)}</g>`).join('');
}

const BG_DEFS = `<radialGradient id="bg" cx="50%" cy="50%" r="75%"><stop offset="0" stop-color="#161b36"/><stop offset="1" stop-color="#05060c"/></radialGradient>`;
const bgLayer = (W, H) => ({ defs: BG_DEFS, body: `<rect width="${W}" height="${H}" fill="url(#bg)"/>` });

// one token as nested groups: translate → roll → (tilt axis) → squash → (back) → token
function tokenGroup(p, attrs = {}) {
  const a = (name) => attrs[name] ?? '';
  return `<g opacity="${a('opacity') === '' ? 0 : a('opacity')}">${a('animOpacity')}`
    + `<g${a('translate')}>${a('animTranslate')}<g${a('rotate')}>${a('animRotate')}`
    + `<g transform="rotate(${f2(p.tiltAxis)})"><g${a('scale')}>${a('animScale')}`
    + `<use href="#t${p.token}" xlink:href="#t${p.token}" transform="rotate(${f2(-p.tiltAxis)})"/></g></g></g></g></g>`;
}

// the flight frozen at the start of the loop (what bg-loop shows at t = 0), with faint motion trails
function flightStill(F, { trails = true, shutter = 0.3 } = {}) {
  const placed = F.parts.map((p) => ({ p, q: sample(F, p, p.phase) })).filter((e) => !e.q.off).sort((a, b) => b.q.Z - a.q.Z);
  const used = new Set(placed.map((e) => e.p.token));
  const body = [];
  for (const { p, q } of placed) {
    if (trails) {
      const q0 = sample(F, p, Math.max(0, p.phase - shutter / F.period));
      const len = Math.hypot(q.x - q0.x, q.y - q0.y);
      if (len > 4 && q.x > 0 && q.x < F.W && q.y > 0 && q.y < F.H) {
        const w = q.px * 0.28;
        body.push(`<path transform="translate(${f2(q.x)} ${f2(q.y)}) rotate(${f2((p.th * 180) / Math.PI)})" fill="url(#trail)" opacity="${f2(q.a * 0.22)}" `
          + `d="M${f2(-len)},0 L0,${f2(-w / 2)} L0,${f2(w / 2)} Z"/>`);
      }
    }
    const s = q.px / 512;
    body.push(tokenGroup(p, {
      opacity: f2(q.a), translate: ` transform="translate(${f1(q.x)} ${f1(q.y)})"`, rotate: ` transform="rotate(${f1(q.roll)})"`,
      scale: ` transform="scale(${f4(s)} ${f4(s * q.k)})"`,
    }));
  }
  return {
    defs: `<linearGradient id="trail"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity="1"/></linearGradient>` + tokenDefs(F, used),
    body: body.join('\n'),
  };
}

// the flight, animated. mode 'loop': the steady loop from t = 0. mode 'start': no tokens at first; each one is born
// at its next pass through the far plane, starting `at` seconds in, so after one period it matches 'loop'.
function flightAnimated(F, { mode = 'loop', at = 0, samples = 24 } = {}) {
  const P = F.period;
  const tracks = [];
  for (const p of F.parts) {
    let uExit = 1;
    for (let u = 0; u <= 1; u += 0.0005) if (sample(F, p, u).off) { uExit = u; break; }
    if (uExit <= 0.002) continue;
    // keyframes evenly spaced in 1/Z: the screen motion between them is then even, and linear interpolation holds up
    const w0 = 1 / F.zFar, w1 = 1 / (F.zFar - (F.zFar - F.zLow) * uExit);
    const keys = [];
    for (let k = 0; k <= samples; k++) {
      const Z = 1 / (w0 + ((w1 - w0) * k) / samples);
      const u = Math.min(uExit, Math.max(0, (F.zFar - Z) / (F.zFar - F.zLow)));
      const q = sample(F, p, u);
      keys.push({ u, ...q, a: k === samples ? 0 : q.a });
    }
    if (uExit < 1) keys.push({ ...keys[keys.length - 1], u: 1, a: 0 });
    const ks = keys.filter((q, k) => k === 0 || q.u > keys[k - 1].u + 1e-5);
    ks[ks.length - 1].u = 1;
    tracks.push({ p, ks });
  }
  tracks.sort((a, b) => b.p.R - a.p.R);
  const used = new Set(tracks.map((t) => t.p.token));
  const body = tracks.map(({ p, ks }) => {
    const begin = mode === 'loop' ? at - p.phase * P : at + (1 - p.phase) * P;
    const common = `dur="${P}s" begin="${f2(begin)}s" repeatCount="indefinite" keyTimes="${ks.map((q) => f4(q.u)).join(';')}"`;
    const at3 = (type, values) => `<animateTransform attributeName="transform" type="${type}" values="${values}" ${common}/>`;
    return tokenGroup(p, {
      animOpacity: `<animate attributeName="opacity" values="${ks.map((q) => f2(q.a)).join(';')}" ${common}/>`,
      animTranslate: at3('translate', ks.map((q) => `${f1(q.x)} ${f1(q.y)}`).join(';')),
      animRotate: at3('rotate', ks.map((q) => f1(q.roll)).join(';')),
      animScale: at3('scale', ks.map((q) => { const s = q.px / 512; return `${f4(s)} ${f4(s * q.k)}`; }).join(';')),
    });
  });
  return { defs: tokenDefs(F, used), body: body.join('\n') };
}

// ---------------------------------------------------------------- the logo

// the wordmark centered, wmWidth wide, with a soft dark veil behind it. appear: null (drawn) or { at } (seconds):
// the veil fades in, the I's stem grows, the letters rise in one by one, the blades run out, the i's token pops in.
export function logoLayer({ W, H, wmWidth, appear = null, variant = 'dishonored' }) {
  const wm = wordmarkMarkup(variant);
  const { box } = wm;
  const bw = box.x1 - box.x0, bh = box.y1 - box.y0;
  const k = wmWidth / bw;
  const wx = W / 2 - (box.x0 + bw / 2) * k, wy = H / 2 - (box.y0 + bh / 2) * k;
  const T = appear ? appear.at : 0;
  const ease = 'calcMode="spline" keyTimes="0;1" keySplines="0.22 0.61 0.36 1"';
  const once = (begin, dur) => `begin="${f2(T + begin)}s" dur="${dur}s" fill="freeze"`;
  const defs = [`<radialGradient id="veil" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#090b16" stop-opacity="0.92"/><stop offset="0.6" stop-color="#090b16" stop-opacity="0.6"/><stop offset="1" stop-color="#090b16" stop-opacity="0"/></radialGradient>`, wm.defs];
  const body = [];
  // veil
  body.push(`<ellipse cx="${W / 2}" cy="${H / 2}" rx="${f2(wmWidth * 0.64)}" ry="${f2(bh * k * 1.1)}" fill="url(#veil)"${appear ? ' opacity="0"' : ''}>`
    + (appear ? `<animate attributeName="opacity" values="0;1" ${once(0, 1)} ${ease}/>` : '') + '</ellipse>');
  const pass = () => {
  const g = [];
  // stem of the I: grows from its middle
  const sy = (box.y0 + box.y1) / 2;
  g.push(appear
    ? `<g transform="translate(${box.stemX} ${sy})"><g transform="scale(1 0)"><animateTransform attributeName="transform" type="scale" values="1 0;1 1" ${once(0.1, 0.55)} ${ease}/>`
      + `<g transform="translate(${-box.stemX} ${-sy})">${wm.stem}</g></g></g>`
    : wm.stem);
  // letters: each fades in and rises a little, left to right
  wm.glyphs.forEach((gl, n) => {
    const b = 0.35 + n * 0.13;
    g.push(appear
      ? `<g opacity="0"><animate attributeName="opacity" values="0;1" ${once(b, 0.5)} ${ease}/>`
        + `<g transform="translate(0 26)"><animateTransform attributeName="transform" type="translate" values="0 26;0 0" ${once(b, 0.6)} ${ease}/>${gl.markup}</g></g>`
      : gl.markup);
  });
  // serifs and blades of the I: run out from the stem
  if (appear && !defs.some((d) => d.startsWith('<clipPath id="grow"'))) {
    const y0 = box.y0 - 20, h = box.y1 - box.y0 + 40, xr = box.x1 + 10, xl = box.x0 - 10;
    defs.push(`<clipPath id="grow"><rect x="${box.stemX}" y="${y0}" width="0" height="${h}"><animate attributeName="width" values="0;${f2(xr - box.stemX)}" ${once(0.75, 1.9)} ${ease}/></rect>`
      + `<rect x="${box.stemX}" y="${y0}" width="0" height="${h}"><animate attributeName="x" values="${box.stemX};${xl}" ${once(0.75, 1.9)} ${ease}/>`
      + `<animate attributeName="width" values="0;${f2(box.stemX - xl)}" ${once(0.75, 1.9)} ${ease}/></rect></clipPath>`);
  }
  g.push(`<g${appear ? ' clip-path="url(#grow)"' : ''}>${wm.bars.map((d) => `<path d="${d}"/>`).join('')}</g>`);
  // the i's token
  const dot = wm.dot;
  g.push(`<g transform="translate(${f2(dot.cx)} ${f2(dot.cy)})">`
    + (appear
      ? `<g transform="scale(0)"><animateTransform attributeName="transform" type="scale" values="0;1.2;1" keyTimes="0;0.6;1" ${once(2.15, 0.6)}/>`
        + `<g transform="rotate(-30)"><animateTransform attributeName="transform" type="rotate" values="-30;0" ${once(2.15, 0.6)} ${ease}/>${dot.body}</g></g>`
      : dot.body)
    + '</g>');
  return g.join('');
  };
  // a thin dark rim (the same letters, stroked, underneath) keeps the letters clean over passing tokens
  const tf = `transform="translate(${f2(wx)} ${f2(wy)}) scale(${f4(k)})"`;
  body.push(`<g fill="#090b16" stroke="#090b16" stroke-width="${f2(14 / k)}" stroke-linejoin="round" ${tf}>${pass()}</g>`);
  body.push(`<g fill="#fff" ${tf}>${pass()}</g>`);
  return { defs: defs.join(''), body: body.join('\n'), duration: appear ? T + 2.75 : 0 };
}

// ---------------------------------------------------------------- files

function svgDoc(W, H, layers) {
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">\n`
    + `<defs>${layers.map((l) => l.defs ?? '').join('')}</defs>\n${layers.map((l) => l.body).join('\n')}\n</svg>\n`;
}

export function staticLogo({ W, H, n, seed, wmWidth, f, rMax }) {
  const F = makeField({ W, H, n, seed, f, rMax });
  return svgDoc(W, H, [bgLayer(W, H), flightStill(F), logoLayer({ W, H, wmWidth })]);
}

export function animatedSet({ W = 1024, H = 1024, n = 260, seed = 5, wmWidth = 860, logoAt = 0.6, flightAfterLogo = 2.6 } = {}) {
  const F = makeField({ W, H, n, seed });
  const bg = bgLayer(W, H);
  const loop = flightAnimated(F, { mode: 'loop' });
  const appear0 = logoLayer({ W, H, wmWidth, appear: { at: 0.3 } });
  return {
    'bg-empty': svgDoc(W, H, [bg]),
    'bg-start': svgDoc(W, H, [bg, flightAnimated(F, { mode: 'start' })]),
    'bg-loop': svgDoc(W, H, [bg, loop]),
    'logo-appear': svgDoc(W, H, [appear0]),
    logo: svgDoc(W, H, [logoLayer({ W, H, wmWidth })]),
    standard: svgDoc(W, H, [bg, loop, logoLayer({ W, H, wmWidth, appear: { at: logoAt } })]),
    gradual: svgDoc(W, H, [bg, flightAnimated(F, { mode: 'start', at: 0.3 + flightAfterLogo }), appear0]),
    loop: svgDoc(W, H, [bg, loop, logoLayer({ W, H, wmWidth })]),
  };
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const out = process.argv[2] || '.';
  fs.mkdirSync(path.join(out, 'anim'), { recursive: true });
  const statics = [
    ['logo-wide', { W: 2000, H: 640, n: 460, seed: 11, wmWidth: 1200, f: 600, rMax: 13 }],
    ['logo-square', { W: 1024, H: 1024, n: 300, seed: 5, wmWidth: 860 }],
  ];
  for (const [name, o] of statics) {
    const svg = staticLogo(o);
    fs.writeFileSync(path.join(out, name + '.svg'), svg);
    fs.writeFileSync(path.join(out, name + '.png'), new Resvg(svg, { fitTo: { mode: 'width', value: o.W } }).render().asPng());
    console.log(name, (svg.length / 1024).toFixed(0) + ' KB');
  }
  for (const [name, svg] of Object.entries(animatedSet())) {
    fs.writeFileSync(path.join(out, 'anim', name + '.svg'), svg);
    console.log('anim/' + name, (svg.length / 1024).toFixed(0) + ' KB');
  }
}
