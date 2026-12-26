// Draws the cards of Raja Rani: gold, enamel and stones, worked out point by point with the tools of the game logos
// (../names/tools.mjs). Three kinds of pictures, put together in src/components/RoleCard.js:
//   front-<colour>.jpg   the card in each colour a role can have: frame, palace arch, and an empty plate for the name
//   <icon>.png           what stands in the arch: a jewel for each icon a role can have
//   back.jpg             the back
//   light.png            soft golden light, for whoever has the turn
//
//   node cards.mjs <path to the sharp package> [front|back|icons|<name> …]      (sharp isn't part of the app)
import { fileURLToPath } from 'node:url';
import * as C from '../names/tools.mjs?448x630';
import * as J from '../names/tools.mjs?400x400';

const [where, ...only] = process.argv.slice(2);
C.use(where); J.use(where);
const { hex, mix3, step, clamp, clouds } = C;
const at = (name) => fileURLToPath(new URL(`../../assets/raja/${name}`, import.meta.url));
const wanted = (kind, name) => !only.length || only.includes(kind) || only.includes(name);
const turn = (n, cx, cy, f) => Array.from({ length: n }, (_, i) => `<g transform="rotate(${(i * 360) / n} ${cx} ${cy})">${f(i)}</g>`).join('');
const DARK = hex('#1a0a05');

/** One raised part: a dark line round it, its shadow, and what it is made of. */
function maker(T, pic) {
  return async (svg, stuff = 'gold', { bevel = 7, round = false, high = 1, line = 2.4, shadow = 5, span, bright = 0, rim } = {}) => {
    const m = await T.cover(svg), d = T.field(m), n = T.relief(d, bevel, { round, high, soft: 0.9 });
    let top = 1e9, bottom = 0;
    for (let i = 0; i < T.N; i++) if (m[i] > 0.5) { const y = Math.floor(i / T.W) / 2; if (y < top) top = y; if (y > bottom) bottom = y; }
    if (shadow) pic.lay(T.moved(T.blur(m, shadow), 1.5, shadow * 0.9), [0.03, 0, 0.05], 0.55);
    if (line) pic.lay(T.grown(d, line), DARK);
    const look = typeof stuff === 'function' ? stuff(n, d) : T.METAL[stuff] ? T.metal(T.METAL[stuff], n, { top: span?.[0] ?? top, bottom: span?.[1] ?? bottom, bright, rim }) : T.gem(n, hex(stuff));
    pic.lay(m, look);
    return { m, d, n };
  };
}
/** Smooth painted enamel or cloth in one colour, lit from the upper left. */
const enamel = (light, dark, gloss = 0.35) => (n) => { const a = hex(light), b = hex(dark); return (i, x, y) => { const lit = clamp(0.62 - n.x[i] * 0.45 - n.y[i] * 0.6 - y / 1400), c = mix3(b, a, lit), s = Math.max(0, -n.x[i] * 0.4 - n.y[i] * 0.55 + n.z[i] * 0.72) ** 24 * gloss; return c.map((v) => v + s * (1 - n.z[i] * 0.55)); }; };
const stone = (x, y, rx, ry = rx, a = 0) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" transform="rotate(${a} ${x} ${y})"/>`;

/* ---------- the front */
const COLOURS = {
  gold: ['#f6c544', '#b3700c', '#4a2403'], rose: ['#f2648a', '#a81543', '#430418'], teal: ['#2fc4b6', '#08726c', '#022b2c'], blue: ['#5b9bff', '#1a4cb4', '#061a4c'], slate: ['#8a95ad', '#3b4459', '#12161f'],
  violet: ['#a67bff', '#5524c4', '#1c0750'], orange: ['#ffa03c', '#bd5206', '#451802'], green: ['#5ccf74', '#157238', '#032a12'], red: ['#f4625a', '#a5160f', '#3f0405'], cyan: ['#45cdee', '#0c7596', '#022c3b'],
};
const ARCH = 'M52 408V206C52 176 62 160 84 152C84 128 102 112 126 112C134 88 156 74 180 78C196 70 214 56 224 34C234 56 252 70 268 78C292 74 314 88 322 112C346 112 364 128 364 152C386 160 396 176 396 206V408Z';
const mirror = (s) => `${s}<g transform="translate(448 0) scale(-1 1)">${s}</g>`;

async function front(name) {
  const [light, main, deep] = COLOURS[name].map(hex), pic = new C.Picture(), put = maker(C, pic), all = await C.cover('<rect width="448" height="630"/>');
  const card = await C.cover('<rect x="1" y="1" width="446" height="628" rx="40"/>'), cd = C.field(card);
  pic.lay(all, [0.07, 0.03, 0.1]);
  pic.lay(card, C.metal(C.METAL.gold, C.relief(cd, 11, { soft: 0.8 }), { top: 0, bottom: 630, bright: 0.02 }));
  // enamel with a fine woven pattern, darker towards the frame
  pic.lay(C.grown(cd, -15), DARK);
  pic.lay(C.grown(cd, -17.5), (i, x, y) => {
    const u = Math.sin((x + y) * 0.21), v = Math.sin((x - y) * 0.21), knot = step(0.86, 1, Math.abs(u * v)), net = Math.min(Math.abs(u), Math.abs(v)) < 0.1 ? 1 : 0;
    const c = mix3(main, deep, step(40, 640, y) * 0.75 + step(60, 0, cd[i] - 17) * 0.35), k = net * 0.07 + knot * 0.16;
    return c.map((q, j) => q + k * [1, 0.86, 0.5][j]);
  });
  // vines in the corners over the arch
  const leaf = (x, y, a, l, w) => `<path d="M0 0C${l * 0.3} ${-w} ${l * 0.8} ${-w * 0.8} ${l} 0C${l * 0.7} ${w * 0.7} ${l * 0.3} ${w * 0.6} 0 0Z" transform="translate(${x} ${y}) rotate(${a})"/>`;
  await put(mirror(`${leaf(36, 38, 12, 74, 15)}${leaf(36, 38, 78, 74, 15)}${leaf(42, 44, 45, 62, 17)}${leaf(110, 46, 6, 52, 9)}${leaf(46, 112, 84, 46, 9)}${stone(108, 60, 5)}${stone(62, 106, 5)}${stone(172, 44, 5.5)}`), 'gold', { bevel: 5, round: true, line: 1.6, shadow: 3 });
  // the arch: a gold moulding, and behind it the light of the hall
  const arch = await C.cover(`<path d="${ARCH}"/>`), ad = C.field(arch);
  pic.lay(C.moved(C.blur(C.grown(ad, 12), 7), 0, 6), [0.03, 0, 0.05], 0.6);
  pic.lay(C.grown(ad, 13), DARK);
  const mould = C.grown(ad, 11), md = C.field(mould);
  pic.lay(mould, C.metal(C.METAL.gold, C.relief(md, 6, { round: true, high: 1.1 }), { top: 24, bottom: 420, bright: 0.03 }));
  pic.lay(arch, DARK);
  pic.lay(C.grown(ad, -2.5), (i, x, y) => {
    const dx = x - 224, dy = y - 236, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx), ray = 0.5 + 0.5 * Math.cos(a * 24), wide = step(0.35, 0.65, ray);
    const c = mix3(mix3([1, 0.97, 0.86], light, step(0, 130, r)), mix3(main, deep, 0.35), step(90, 300, r)), k = (wide - 0.5) * 0.17 * step(40, 120, r) * step(320, 160, r);
    const shade = step(20, 0, ad[i]) * 0.5 + step(330, 408, y) * 0.3, dust = (clouds(x / 40, y / 40, 3) - 0.5) * 0.06;
    return c.map((q) => (q + k + dust) * (1 - shade));
  });
  // little pearls along the moulding, and a keystone
  await put(Array.from({ length: 9 }, (_, i) => mirror(stone(46.5, 218 + i * 22, 3.4))).join(''), 'gold', { bevel: 3.4, round: true, line: 1, shadow: 0, bright: 0.16 });
  await put(stone(224, 27, 13, 15), 'gold', { bevel: 5, round: true, line: 2, shadow: 3 });
  await put(stone(224, 27, 7.5, 9), name === 'red' || name === 'rose' ? '#25d0a0' : '#ff2e55', { bevel: 8, round: true, line: 0, shadow: 0 });
  // the plate for the name: gold with a dark field, and a small one for the amount
  const plate = (y, h, x, r) => `<path d="M${x + r} ${y}H${448 - x - r}Q${448 - x - r + 4} ${y + h * 0.3} ${448 - x} ${y + h / 2}Q${448 - x - r + 4} ${y + h * 0.7} ${448 - x - r} ${y + h}H${x + r}Q${x + r - 4} ${y + h * 0.7} ${x} ${y + h / 2}Q${x + r - 4} ${y + h * 0.3} ${x + r} ${y}Z"/>`;
  for (const [y, h, x, r, edge] of [[524, 82, 96, 28, 5], [398, 128, 11, 24, 8]]) {
    const { d } = await put(plate(y, h, x, r), 'gold', { bevel: edge, shadow: 7, line: 2.6 });
    pic.lay(C.grown(d, -edge - 0.5), DARK);
    pic.lay(C.grown(d, -edge - 2), (i, px, py) => { const t = (py - y) / h, glow = step(0.95, 0.1, Math.abs(px - 224) / 200); return mix3(mix3(deep, main, 0.42 * glow + 0.1), [0.02, 0, 0.03], step(0.25, 1.1, t) * 0.55).map((q) => q + step(0.4, 0.05, t) * 0.07); });
    pic.lay(C.within(C.grown(d, -edge - 6), C.without(C.grown(d, -edge - 6), C.grown(d, -edge - 7.6))), hex('#e9b949'), 0.55);
  }
  // varnish: a soft slanting light over everything
  const gloss = new Float32Array(C.N); for (let i = 0; i < C.N; i++) { const x = (i % C.W) / 2, y = Math.floor(i / C.W) / 2, t = x + y * 0.55; gloss[i] = Math.exp(-(((t - 190) / 62) ** 2)) * 0.5 * step(420, 120, y); }
  pic.shine(gloss, [1, 0.98, 0.92], 0.28);
  const size = await pic.photo(at(`front-${name}.jpg`), 84); console.log(`front-${name}`, Math.round(size / 1024), 'KB');
}

/* ---------- the back */
async function back() {
  const pic = new C.Picture(), put = maker(C, pic), card = await C.cover('<rect x="1" y="1" width="446" height="628" rx="40"/>'), cd = C.field(card), [cx, cy] = [224, 315];
  pic.lay(await C.cover('<rect width="448" height="630"/>'), [0.07, 0.03, 0.1]);
  pic.lay(card, C.metal(C.METAL.gold, C.relief(cd, 11, { soft: 0.8 }), { top: 0, bottom: 630, bright: 0.02 }));
  pic.lay(C.grown(cd, -15), DARK);
  pic.lay(C.grown(cd, -17.5), (i, x, y) => {
    const r = Math.hypot((x - cx) / 230, (y - cy) / 330), u = (x - cx) / 27, v = (y - cy) / 38, k0 = Math.cos((u + v) * Math.PI) * Math.cos((u - v) * Math.PI), damask = k0 + 0.3 * Math.cos(u * Math.PI * 4) * Math.cos(v * Math.PI * 4);
    const c = mix3(hex('#7a35e0'), hex('#1e0850'), step(0.05, 1.05, r)), k = step(0.3, 0.5, damask) * 0.05 - step(-0.5, -0.8, damask) * 0.045, nap = (clouds(x / 70, y / 70, 3) - 0.5) * 0.08;
    return c.map((q) => q + k + nap);
  });
  const ring = C.within(C.grown(cd, -27), C.without(C.grown(cd, -27), C.grown(cd, -29.5))); pic.lay(ring, hex('#e9b949'), 0.85);
  // quarter flowers in the corners
  const petal = (l, w, off = 0) => `<path d="M${cx} ${cy - off}C${cx - w} ${cy - off - l * 0.35} ${cx - w * 0.8} ${cy - off - l * 0.78} ${cx} ${cy - off - l}C${cx + w * 0.8} ${cy - off - l * 0.78} ${cx + w} ${cy - off - l * 0.35} ${cx} ${cy - off}Z"/>`;
  const flower = (s) => [[-191, -282], [191, -282], [-191, 282], [191, 282]].map(([x, y]) => `<g transform="translate(${x} ${y})">${s}</g>`).join('');
  const inside = C.grown(cd, -30);
  const quarter = async (svg, stuff, o) => { const m = C.within(await C.cover(flower(svg)), inside), d = C.field(m); pic.lay(C.within(C.grown(d, 2), inside), DARK); pic.lay(m, stuff === 'gold' ? C.metal(C.METAL.gold, C.relief(d, o, { round: true }), { top: 0, bottom: 630 }) : C.gem(C.relief(d, o, { round: true }), hex(stuff))); };
  await quarter(turn(12, cx, cy, () => petal(66, 17, 24)), 'gold', 6);
  await quarter(turn(12, cx, cy, () => petal(34, 11, 6)), '#b02ee0', 7);
  await quarter(stone(cx, cy, 11), 'gold', 7);
  // the mandala
  const glow = new Float32Array(C.N); for (let i = 0; i < C.N; i++) { const x = (i % C.W) / 2, y = Math.floor(i / C.W) / 2; glow[i] = Math.exp(-((Math.hypot(x - cx, y - cy) / 150) ** 2)); } pic.shine(glow, [0.8, 0.5, 1], 0.4);
  await put(turn(16, cx, cy, () => petal(66, 27, 96)), 'gold', { bevel: 7, round: true, line: 2.4, shadow: 7, span: [150, 480] });
  await put(turn(16, cx, cy, () => petal(42, 16, 107)), '#7b22d6', { bevel: 7, round: true, line: 1.6, shadow: 0 });
  await put(turn(16, cx, cy, (i) => `<g transform="rotate(11.25 ${cx} ${cy})">${stone(cx, cy - 157, i % 2 ? 6 : 4.5)}</g>`), 'gold', { bevel: 5, round: true, line: 1.6, shadow: 3, bright: 0.1 });
  await put(`<path fill-rule="evenodd" d="M${cx - 104} ${cy}a104 104 0 1 0 208 0a104 104 0 1 0 -208 0ZM${cx - 88} ${cy}a88 88 0 1 1 176 0a88 88 0 1 1 -176 0Z"/>`, 'gold', { bevel: 8, round: true, span: [210, 420] });
  await put(turn(24, cx, cy, () => stone(cx, cy - 96, 4)), '#fff4e0', { bevel: 5, round: true, line: 1, shadow: 0 });
  await put(turn(12, cx, cy, () => petal(52, 20, 34)), 'gold', { bevel: 6, round: true, line: 2, shadow: 5, span: [230, 400] });
  await put(turn(12, cx, cy, () => petal(31, 11.5, 44)), '#e2316b', { bevel: 6, round: true, line: 1.4, shadow: 0 });
  await put(stone(cx, cy, 37), 'gold', { bevel: 9, round: true, shadow: 6, line: 2.4 });
  await put(stone(cx, cy, 25), '#ff2450', { bevel: 26, round: true, line: 2, shadow: 0 });
  pic.shine(C.sparkle(cx - 9, cy - 11, 26), [1, 0.96, 0.96], 0.9);
  // a small crown above and below, so that either end is up
  const crown = `<path d="M194 116L186 78Q202 96 211 92L224 66L237 92Q246 96 262 78L254 116Q224 124 194 116Z"/>${stone(186, 76, 4.5)}${stone(224, 63, 5.5)}${stone(262, 76, 4.5)}`;
  await put(`${crown}<g transform="rotate(180 ${cx} ${cy})">${crown}</g>`, 'gold', { bevel: 6, round: true, shadow: 5, line: 2 });
  await put(`${stone(224, 104, 6)}<g transform="rotate(180 ${cx} ${cy})">${stone(224, 104, 6)}</g>`, '#ff2450', { bevel: 6, round: true, line: 1, shadow: 0 });
  const size = await pic.photo(at('back.jpg'), 86); console.log('back', Math.round(size / 1024), 'KB');
}

/* ---------- the jewels, 400 × 400, with their middle at 200, 200 */
const flip = (s) => `${s}<g transform="translate(400 0) scale(-1 1)">${s}</g>`;
const ICONS = {
  async crown(put) {
    await put('<path d="M84 268Q200 226 316 268L306 206Q200 150 94 206Z"/>', enamel('#e8274f', '#5a0418'), { bevel: 34, round: true, line: 3 });
    await put(flip('<path d="M76 270L46 126Q92 176 122 164Q150 150 144 88Q176 156 200 160V278Q130 276 76 270Z"/>') + '<path d="M168 160Q196 130 200 50Q204 130 232 160L228 280H172Z"/>', 'gold', { bevel: 10, round: true, span: [50, 290], shadow: 9 });
    await put('<path d="M66 258Q200 300 334 258L326 322Q200 366 74 322Z"/>', 'gold', { bevel: 10, round: true, high: 1.2, bright: 0.04 });
    await put([[46, 120, 13], [144, 80, 13], [200, 40, 17], [256, 80, 13], [354, 120, 13]].map((a) => stone(...a)).join(''), 'gold', { bevel: 13, round: true, bright: 0.1 });
    await put(stone(200, 314, 25, 19) + stone(200, 196, 15, 23), '#ff1f4b', { bevel: 20, round: true });
    await put(flip(stone(134, 307, 16, 14, 10) + stone(118, 214, 9, 14, -14)), '#12c98a', { bevel: 14, round: true });
    await put(flip(stone(92, 296, 9) + stone(168, 313, 6)), '#fff2e2', { bevel: 8, round: true });
  },
  async tiara(put) {
    await put(flip('<path fill-rule="evenodd" d="M34 300C52 214 112 150 200 140V166C130 176 84 226 70 304Z"/>'), 'gold', { bevel: 9, round: true, span: [130, 310], shadow: 9 });
    const drop = (x, y, l, w, a) => `<path d="M${x} ${y}C${x - w} ${y - l * 0.3} ${x - w * 0.7} ${y - l * 0.72} ${x} ${y - l}C${x + w * 0.7} ${y - l * 0.72} ${x + w} ${y - l * 0.3} ${x} ${y}Z" transform="rotate(${a} ${x} ${y})"/>`;
    await put(flip(drop(142, 162, 76, 24, -24) + drop(94, 204, 62, 20, -44) + drop(60, 256, 46, 15, -62)) + drop(200, 152, 116, 34, 0), 'gold', { bevel: 9, round: true, shadow: 6 });
    await put(flip(drop(138, 152, 50, 14, -24) + drop(86, 196, 40, 12, -44)) + drop(200, 134, 80, 20, 0), '#ff3d86', { bevel: 16, round: true });
    await put('<path fill-rule="evenodd" d="M60 306Q200 250 340 306L334 336Q200 284 66 336Z"/>', 'gold', { bevel: 8, round: true, shadow: 7, bright: 0.04 });
    await put(stone(200, 34, 11) + flip(stone(108, 92, 8) + stone(48, 158, 7) + stone(18, 232, 6)), '#fff3ea', { bevel: 10, round: true });
    await put(stone(200, 200, 17, 21) + flip(stone(150, 212, 9) + stone(112, 238, 8)), '#fff3ea', { bevel: 15, round: true });
    await put(stone(200, 296, 13, 11) + flip(stone(140, 302, 9) + stone(94, 316, 7)), '#1fd6a0', { bevel: 10, round: true, shadow: 2 });
    await put('<path d="M200 232C182 252 180 272 200 284C220 272 218 252 200 232Z"/>', '#ff1f6b', { bevel: 15, round: true });
  },
  async scroll(put) {
    await put('<path d="M352 34C300 58 246 128 214 214L204 262L222 252C286 210 340 140 352 34Z"/>', enamel('#ffffff', '#b8c7d8', 0.15), { bevel: 16, round: true, shadow: 8 });
    await put('<path d="M348 40C296 96 246 170 196 288L188 284C232 166 288 88 348 40Z"/>', 'gold', { bevel: 4, line: 1.4, shadow: 0 });
    await put('<path d="M96 104H290V318H96Z"/>', enamel('#fff3d2', '#c99a52', 0.1), { bevel: 14, round: true, shadow: 10 });
    await put('<path d="M122 150H262V158H122ZM122 178H246V186H122ZM122 206H256V214H122ZM122 234H214V242H122Z"/>', () => () => hex('#7a4a1c'), { bevel: 2, line: 0, shadow: 0 });
    for (const y of [96, 322]) { await put(`<rect x="76" y="${y - 21}" width="234" height="42" rx="20"/>`, enamel('#ffe9b4', '#a8702a', 0.4), { bevel: 21, round: true, shadow: 6 }); await put(flip('').length ? `<rect x="54" y="${y - 27}" width="30" height="54" rx="12"/><rect x="302" y="${y - 27}" width="30" height="54" rx="12"/>${stone(48, y, 11)}${stone(338, y, 11)}` : '', 'gold', { bevel: 9, round: true, shadow: 5 }); }
    await put('<path d="M236 268L222 356L246 340L262 362L268 276Z"/>', enamel('#e02a4a', '#6a0718'), { bevel: 5, shadow: 4 });
    await put(turn(12, 250, 262, () => stone(250, 226, 11)) + stone(250, 262, 36), enamel('#f23a58', '#7c0a20', 0.7), { bevel: 9, round: true, shadow: 6 });
    await put('<path d="M228 276L224 248L238 258L250 240L262 258L276 248L272 276Z"/>', 'gold', { bevel: 4, round: true, line: 1.5, shadow: 1, bright: 0.1 });
  },
  async shield(put) {
    const lathi = '<g transform="rotate(42 200 200)"><rect x="189" y="4" width="22" height="392" rx="11"/></g>';
    await put(flip(lathi), enamel('#b87333', '#3e1c08', 0.4), { bevel: 11, round: true, shadow: 7 });
    await put(flip('<g transform="rotate(42 200 200)"><rect x="185" y="0" width="30" height="34" rx="9"/><rect x="185" y="366" width="30" height="34" rx="9"/><rect x="186" y="70" width="28" height="12" rx="4"/></g>'), 'gold', { bevel: 6, round: true, shadow: 3 });
    const S = 'M200 44C238 72 282 82 322 80C332 196 298 296 200 352C102 296 68 196 78 80C118 82 162 72 200 44Z';
    const { d } = await put(`<path d="${S}"/>`, 'gold', { bevel: 12, shadow: 12, round: true });
    void d;
    await put('<path d="M200 74C234 96 268 104 298 103C302 196 274 276 200 322C126 276 98 196 102 103C132 104 166 96 200 74Z"/>', (n) => { const a = enamel('#3f86ff', '#04154a', 0.3)(n); return (i, x, y) => { const c = a(i, x, y), k = Math.abs(Math.sin(Math.atan2(y - 190, x - 200) * 12)) > 0.7 ? 0.05 : 0; return c.map((v) => v + k); }; }, { bevel: 16, round: true, shadow: 0 });
    const star = Array.from({ length: 16 }, (_, i) => { const r = i % 2 ? 38 : 84, a = (i * Math.PI) / 8 - Math.PI / 2; return `${i ? 'L' : 'M'}${200 + r * Math.cos(a)} ${188 + r * Math.sin(a)}`; }).join('') + 'Z';
    await put(`<path d="${star}"/>`, 'gold', { bevel: 26, high: 0.8, shadow: 6 });
    await put(stone(200, 188, 27), 'steel', { bevel: 8, round: true, shadow: 3 });
    await put(stone(200, 188, 17), '#ff2347', { bevel: 17, round: true, shadow: 0 });
  },
  async mask(put) {
    // a crescent moon behind, feathers, and the mask in front
    await put('<path d="M236 22A150 150 0 1 0 356 262A128 128 0 1 1 236 22Z"/>', 'gold', { bevel: 12, round: true, shadow: 7 });
    const M = 'M22 158C70 128 142 134 200 172C258 134 330 128 378 158C384 226 346 290 284 288C246 286 222 262 200 236C178 262 154 286 116 288C54 290 16 226 22 158Z';
    await put(`<path d="${M}"/>`, 'gold', { bevel: 10, round: true, shadow: 12 });
    await put('<path d="M38 170C84 146 144 152 200 190C256 152 316 146 362 170C364 226 330 274 284 272C250 270 226 244 200 214C174 244 150 270 116 272C70 274 36 226 38 170Z"/>', enamel('#4a4f66', '#0a0b14', 0.8), { bevel: 26, round: true, shadow: 0 });
    await put(flip('<path d="M74 212C96 180 140 182 160 216C138 240 100 242 74 212Z"/>'), 'gold', { bevel: 5, round: true, shadow: 0 });
    await put(flip('<path d="M84 212C102 190 134 192 150 215C132 231 104 232 84 212Z"/>'), (n, d) => (i) => { const t = clamp(d[i] / 14); return mix3(hex('#ff8a1e'), hex('#fff3b0'), t); }, { bevel: 8, line: 2, shadow: 0 });
    await put('<path d="M200 128L214 164L200 200L186 164Z"/>', '#ff2347', { bevel: 13, shadow: 4 });
    await put(flip(stone(52, 184, 5) + stone(66, 250, 5) + stone(116, 262, 5) + stone(160, 172, 5)), 'gold', { bevel: 5, round: true, line: 1, shadow: 0, bright: 0.1 });
  },
  async gem(put) {
    const cut = [['M110 70H290L250 140H150Z', '#8fe9ff'], ['M110 70L40 150L150 140Z', '#4cc8f0'], ['M290 70L360 150L250 140Z', '#2aa6da'], ['M40 150L150 140L200 352Z', '#1f8fd0'], ['M150 140H250L200 352Z', '#6fdcfb'], ['M360 150L250 140L200 352Z', '#0f6db4']];
    await put('<path d="M110 58H290L374 150L200 370L26 150Z"/>', 'gold', { bevel: 10, round: true, shadow: 12 });
    await put('<path d="M112 70H288L358 150L200 350L42 150Z"/>', () => () => hex('#0a3a66'), { shadow: 0, bevel: 3 });
    for (const [d, c] of cut) await put(`<path d="${d}"/>`, (n) => { const a = hex(c); return (i, x, y) => { const k = 0.8 + ((400 - x - y) / 900) - n.x[i] * 0.3 - n.y[i] * 0.3; return a.map((v) => v * k + Math.max(0, k - 1) * 0.5); }; }, { bevel: 5, line: 0.8, shadow: 0 });
  },
  async sword(put) {
    const T = '<g transform="rotate(38 200 210)"><path d="M186 292L182 110C182 66 196 34 226 12C228 60 224 90 220 122L214 292Z"/></g>', H = '<g transform="rotate(38 200 210)"><path d="M150 290C168 282 232 282 250 290C252 306 240 314 216 310L214 362C226 368 226 388 200 390C174 388 174 368 186 362L184 310C160 314 148 306 150 290Z"/></g>';
    await put(flip(T), 'steel', { bevel: 13, shadow: 9 }); await put(flip(H), 'gold', { bevel: 9, round: true, shadow: 6 });
    await put(stone(200, 208, 38), 'gold', { bevel: 10, round: true }); await put(stone(200, 208, 24), '#ff3a1f', { bevel: 24, round: true, shadow: 0 });
  },
  async lotus(put) {
    const P = (l, w, a) => `<path transform="rotate(${a} 200 300)" d="M200 300C${200 - w} ${300 - l * 0.35} ${200 - w * 0.8} ${300 - l * 0.75} 200 ${300 - l}C${200 + w * 0.8} ${300 - l * 0.75} ${200 + w} ${300 - l * 0.35} 200 300Z"/>`;
    for (const [l, w, a] of [[170, 40, 82], [200, 48, 60], [226, 54, 38], [246, 58, 18]]) { await put(flip(P(l, w, -a)), 'gold', { bevel: 6, round: true, shadow: 6 }); await put(flip(P(l - 18, w - 12, -a)), enamel('#ff9ec4', '#c01868', 0.5), { bevel: 22, round: true, shadow: 0, line: 1 }); }
    await put(P(258, 60, 0), 'gold', { bevel: 6, round: true, shadow: 6 }); await put(P(238, 46, 0), enamel('#ffd0e2', '#d8327e', 0.5), { bevel: 26, round: true, shadow: 0, line: 1 });
    await put('<path d="M66 306Q200 262 334 306Q300 356 200 360Q100 356 66 306Z"/>', enamel('#4fd08a', '#064a2c', 0.5), { bevel: 18, round: true }); await put(stone(200, 312, 16, 13) + flip(stone(150, 314, 8) + stone(112, 312, 6)), 'gold', { bevel: 9, round: true, shadow: 2 });
  },
  async star(put) {
    const S = (n, R, r, o = 0) => Array.from({ length: n * 2 }, (_, i) => { const q = i % 2 ? r : R, a = (i * Math.PI) / n - Math.PI / 2 + o; return `${i ? 'L' : 'M'}${200 + q * Math.cos(a)} ${200 + q * Math.sin(a)}`; }).join('') + 'Z';
    await put(`<path d="${S(16, 180, 96, Math.PI / 16)}"/>`, 'steel', { bevel: 22, shadow: 10 }); await put(`<path d="${S(8, 186, 76)}"/>`, 'gold', { bevel: 46, high: 0.8, shadow: 7 });
    await put(stone(200, 200, 46), 'gold', { bevel: 9, round: true }); await put(stone(200, 200, 33), '#3a7bff', { bevel: 33, round: true, shadow: 0 });
  },
  async coin(put) {
    const coin = async (x, y, r) => { await put(stone(x, y, r), 'gold', { bevel: 9, round: true, shadow: 9 }); await put(turn(28, x, y, () => stone(x, y - r + 15, 3.4)), 'gold', { bevel: 4, round: true, line: 1, shadow: 0, bright: 0.14 }); await put(stone(x, y, r - 26), enamel('#e6a627', '#7a4305', 0.5), { bevel: 5, shadow: 0, line: 2 }); };
    await coin(278, 126, 98); await coin(92, 292, 70); await coin(190, 226, 126);
    await put('<path transform="translate(-10 -25)" d="M150 184H254L246 204H222Q228 212 229 222H252L244 242H226Q216 270 184 272L232 318H200L152 268V252H176Q196 252 202 242H150V222H203Q200 204 180 204H150Z"/>', 'gold', { bevel: 6, shadow: 3, bright: 0.12 });
  },
  async key(put) {
    await put(`<g transform="rotate(40 200 200)"><path fill-rule="evenodd" d="M186 170H214V372H186ZM214 292H258V318H244V330H258V356H214Z"/>${turn(4, 200, 104, () => '<path fill-rule="evenodd" d="M156 52a44 44 0 1 0 88 0a44 44 0 1 0 -88 0ZM178 52a22 22 0 1 1 44 0a22 22 0 1 1 -44 0Z"/>')}<rect x="172" y="170" width="56" height="18" rx="8"/></g>`, 'gold', { bevel: 9, round: true, shadow: 11 });
    await put('<g transform="rotate(40 200 200)">' + stone(200, 104, 24) + '</g>', '#12c98a', { bevel: 24, round: true });
  },
  async castle(put) {
    const dome = (x, y, r, h) => `<path d="M${x - r} ${y}C${x - r * 1.35} ${y - h * 0.5} ${x - r * 0.4} ${y - h * 0.7} ${x} ${y - h}C${x + r * 0.4} ${y - h * 0.7} ${x + r * 1.35} ${y - h * 0.5} ${x + r} ${y}Z"/>`;
    await put(`<path d="M52 180H112V350H52ZM288 180H348V350H288Z"/><path d="M112 200H288V350H112Z"/>`, enamel('#ffe8c2', '#a0622c', 0.2), { bevel: 6, shadow: 10 });
    await put(dome(82, 176, 32, 84) + dome(318, 176, 32, 84) + dome(200, 194, 66, 148), 'gold', { bevel: 24, round: true, shadow: 6 });
    await put('<path d="M42 172H122V188H42ZM278 172H358V188H278ZM104 190H296V208H104ZM40 344H360V364H40Z"/>' + stone(82, 86, 7) + stone(318, 86, 7) + stone(200, 38, 9), 'gold', { bevel: 6, round: true, shadow: 4 });
    await put('<path d="M160 344V274C160 250 186 244 200 226C214 244 240 250 240 274V344Z"/>', 'gold', { bevel: 7, round: true, shadow: 3 }); await put('<path d="M170 344V278C170 260 190 254 200 242C210 254 230 260 230 278V344Z"/>', enamel('#7a2a12', '#1c0602'), { bevel: 8, shadow: 0 });
    await put(flip('<path d="M72 330V276C72 264 82 262 82 254C82 262 92 264 92 276V330ZM128 330V282C128 270 138 268 138 260C138 268 148 270 148 282V330Z"/>'), () => () => hex('#2b1020'), { bevel: 3, shadow: 0, line: 1.5 });
  },
};
async function icon(name) {
  const pic = new J.Picture(); await ICONS[name](maker(J, pic));
  for (const [x, y, r] of [[118, 92, 30], [292, 250, 22]]) pic.shine(J.sparkle(x, y, r), [1, 0.98, 0.9], 0.7);
  const size = await pic.save(at(`${name}.png`)); console.log(name, Math.round(size / 1024), 'KB');
}

for (const name of Object.keys(COLOURS)) if (wanted('front', `front-${name}`)) await front(name);
if (wanted('back', 'back')) await back();
if (wanted('light', 'light')) {
  const pic = new J.Picture(), m = new Float32Array(J.N);
  for (let i = 0; i < J.N; i++) { const x = (i % J.W) / 2 - 200, y = Math.floor(i / J.W) / 2 - 200; m[i] = clamp(1 - Math.hypot(x, y) / 198) ** 1.9; }
  await pic.lay(m, [1, 0.8, 0.36], 0.95).save(at('light.png'));
}
for (const name of Object.keys(ICONS)) if (wanted('icons', name)) await icon(name);
