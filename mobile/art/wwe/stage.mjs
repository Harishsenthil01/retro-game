// The background of every WWE card: a sunburst in the card's own colour, as on the wrestling cards of the eighties, bright
// round the head and calmer towards the edges, with a fine print grain. The wrestler, cut out of the photo, stands in front.
export const W = 840, H = 748;
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const css = (c) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
const mix = (a, b, k) => css(hex(a).map((v, i) => v + (hex(b)[i] - v) * k));

/** The card's colour, clear enough to be a background: slate becomes blue, and nothing is nearly black. */
export function vivid(tone) {
  const [r, g, b] = hex(tone).map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = !d ? 0 : max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  const grey = d / (max || 1) < 0.16;
  const l0 = (max + min) / 2, s0 = d ? d / (1 - Math.abs(2 * l0 - 1)) : 0;
  const l = Math.max(0.4, Math.min(0.54, l0)), s = grey ? Math.min(s0, 0.14) : Math.max(0.52, Math.min(0.82, s0));
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const p = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return css(p.map((v) => (v + m) * 255));
}

const CX = 60, CY = 39, RAYS = 15;
export function backdrop(tone) {
  const t = vivid(tone);
  const rays = Array.from({ length: RAYS }, (_, i) => {
    const a = ((i * 2 - 0.5) / (RAYS * 2)) * Math.PI * 2, b = ((i * 2 + 0.5) / (RAYS * 2)) * Math.PI * 2;
    return `M${CX} ${CY}L${(CX + Math.sin(a) * 130).toFixed(2)} ${(CY - Math.cos(a) * 130).toFixed(2)} ${(CX + Math.sin(b) * 130).toFixed(2)} ${(CY - Math.cos(b) * 130).toFixed(2)}Z`;
  }).join('');
  return Buffer.from(`<svg width="${W}" height="${H}" viewBox="0 0 120 106.857"><defs>
    <radialGradient id="g" cx="${CX}" cy="${CY}" r="88" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${mix(t, '#fff6dc', 0.42)}"/><stop offset=".34" stop-color="${mix(t, '#ffffff', 0.08)}"/><stop offset=".72" stop-color="${mix(t, '#0a0a12', 0.3)}"/><stop offset="1" stop-color="${mix(t, '#0a0a12', 0.56)}"/></radialGradient>
    <radialGradient id="r" cx="${CX}" cy="${CY}" r="96" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff8e4" stop-opacity=".5"/><stop offset=".45" stop-color="#fff8e4" stop-opacity=".26"/><stop offset="1" stop-color="#fff8e4" stop-opacity=".1"/></radialGradient>
    <pattern id="d" width="1.9" height="1.9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx=".95" cy=".95" r=".42" fill="#000"/></pattern>
    <radialGradient id="e" cx="${CX}" cy="${CY}" r="84" gradientUnits="userSpaceOnUse"><stop offset=".42" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".34"/></radialGradient><mask id="m"><rect width="120" height="107" fill="url(#e)"/></mask></defs>
    <rect width="120" height="107" fill="url(#g)"/><path d="${rays}" fill="url(#r)"/><rect width="120" height="107" fill="url(#d)" mask="url(#m)"/></svg>`);
}

/** In front of the figure: the card's colour gets dark towards the bottom, where many photos end at the chest. */
export const front = (tone) => Buffer.from(`<svg width="${W}" height="${H}"><defs><linearGradient id="v" x1="0" y1="0" x2="0" y2="1">${[[0.5, 0], [0.7, 0.3], [0.86, 0.74], [1, 0.94]].map(([at, o]) => `<stop offset="${at}" stop-color="${mix(vivid(tone), '#07070d', 0.86)}" stop-opacity="${o}"/>`).join('')}</linearGradient></defs><rect width="${W}" height="${H}" fill="url(#v)"/></svg>`);
export const colours = { hex, mix };
