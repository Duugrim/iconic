// Tokens the way Iconic bakes them, for the logo background: background shape, field division, second contour,
// outline and a recolored, outlined icon. Shapes and divisions come from the module's own geometry
// (scripts/lib/bg-shapes.mjs, bg-division.mjs) and are layered like scripts/lib/svg-bake.mjs does, so a token here
// looks like one the editor makes. Plain Node: no DOM needed.
import { buildShapePath, getShapeBounds, getShapeSafeSquare, listBgShapes } from '../../scripts/lib/bg-shapes.mjs';
import { divisionRegions, polygonPath, DIVISION_IDS } from '../../scripts/lib/bg-division.mjs';

const VB = 512;

// field / charge color schemes, roughly heraldic: [field, icon, second color, outline]
const SCHEMES = [
  ['#8e1b1b', '#f5e6c8', '#d4af37', '#d4af37'],
  ['#1d3557', '#f1faee', '#c0c6d0', '#c0c6d0'],
  ['#2d6a4f', '#ffd166', '#1b4332', '#ffd166'],
  ['#5a189a', '#ffffff', '#c77dff', '#e0aaff'],
  ['#111318', '#d4af37', '#3a3f4b', '#d4af37'],
  ['#0f766e', '#ecfeff', '#134e4a', '#ecfeff'],
  ['#c2410c', '#1c1917', '#fbbf24', '#1c1917'],
  ['#e9e4d4', '#2b2d42', '#8d99ae', '#2b2d42'],
  ['#3d0c11', '#ff6b6b', '#1a0507', '#ff6b6b'],
  ['#264653', '#e9c46a', '#2a9d8f', '#e9c46a'],
  ['#d4af37', '#3b1f0a', '#8e1b1b', '#3b1f0a'],
  ['#4a4e69', '#f2e9e4', '#22223b', '#c9ada7'],
  ['#14213d', '#fca311', '#e5e5e5', '#fca311'],
  ['#6a040f', '#ffffff', '#03071e', '#ffba08'],
];

// one token style, drawn at random
export function randomStyle(rand) {
  const shapes = listBgShapes();
  const shape = shapes[Math.floor(rand() * shapes.length)];
  const [field, icon, second, outline] = SCHEMES[Math.floor(rand() * SCHEMES.length)];
  const divs = DIVISION_IDS.filter((d) => d !== 'none');
  return {
    shape: shape.id,
    radiusPct: shape.hasRadius && rand() < 0.4 ? 8 + rand() * 14 : 0,
    field,
    division: rand() < 0.35 ? { type: divs[Math.floor(rand() * divs.length)], color: second } : null,
    outline: rand() < 0.8 ? { color: outline, widthPct: 2 + rand() * 3 } : null,
    contour2: rand() < 0.3 ? { color: outline, widthPct: 1 + rand() * 1.5, gapPct: 1.5 + rand() * 2.5 } : null,
    icon: { color: icon, scalePct: 100 + rand() * 14, stroke: rand() < 0.35 ? { color: field === '#111318' ? '#000' : '#00000099', widthPct: 1.5 + rand() * 1.5 } : null },
  };
}

// markup of one token on a 512 box (0..512), referencing the icon path by id; `uid` keeps clip ids unique
export function tokenMarkup(style, iconRef, uid) {
  const min = VB;
  const ow = style.outline ? (min * style.outline.widthPct) / 100 : 0;
  const inset = ow / 2;
  const box = { x: inset, y: inset, w: VB - 2 * inset, h: VB - 2 * inset };
  const d = buildShapePath(style.shape, box, { radius: (min * style.radiusPct) / 100 });
  const out = [];
  const clip = `cl${uid}`;
  out.push(`<clipPath id="${clip}"><path d="${d}"/></clipPath>`);
  out.push(`<path d="${d}" fill="${style.field}"/>`);
  if (style.division) {
    const regions = divisionRegions(style.division.type, getShapeBounds(style.shape, box));
    const line = ow ? ` stroke="${style.outline.color}" stroke-width="${ow.toFixed(1)}" stroke-linejoin="round"` : '';
    out.push(`<g clip-path="url(#${clip})" fill="${style.division.color}">${regions.map((p) => `<path d="${polygonPath(p)}"${line}/>`).join('')}</g>`);
  }
  if (style.contour2) {
    const near = inset + (min * style.contour2.gapPct) / 100;
    const cw = (min * style.contour2.widthPct) / 100;
    const mask = `mk${uid}`;
    out.push(`<mask id="${mask}" maskUnits="userSpaceOnUse" x="0" y="0" width="${VB}" height="${VB}"><rect width="${VB}" height="${VB}" fill="#fff"/>`
      + `<path d="${d}" fill="none" stroke="#000" stroke-width="${(2 * near).toFixed(1)}"/></mask>`);
    out.push(`<path d="${d}" fill="none" stroke="${style.contour2.color}" stroke-width="${(2 * (near + cw)).toFixed(1)}" clip-path="url(#${clip})" mask="url(#${mask})"/>`);
  }
  if (ow) out.push(`<path d="${d}" fill="none" stroke="${style.outline.color}" stroke-width="${ow.toFixed(1)}" stroke-linejoin="round"/>`);
  // icon fitted into the shape's safe square
  const safe = getShapeSafeSquare(style.shape, box);
  const k = (safe.size / VB) * (style.icon.scalePct / 100);
  const st = style.icon.stroke
    ? ` stroke="${style.icon.stroke.color}" stroke-width="${((min * style.icon.stroke.widthPct) / 100 / k).toFixed(1)}" stroke-linejoin="round" style="paint-order:stroke fill"`
    : '';
  out.push(`<use href="#${iconRef}" xlink:href="#${iconRef}" fill="${style.icon.color}"${st} transform="translate(${safe.cx.toFixed(1)} ${safe.cy.toFixed(1)}) scale(${k.toFixed(4)}) translate(-256 -256)"/>`);
  return out.join('');
}
