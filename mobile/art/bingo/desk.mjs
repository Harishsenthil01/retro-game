// Draws the table Paper Bingo is played on: solid walnut, oiled and lacquered, in the light of a window. Worked out point by
// point the way wood grows and light falls, so nothing belongs to anybody else.
//
//   node desk.mjs <path to the sharp package> [out.jpg] [scale, 0.5 for a quick look]      (sharp isn't part of the app)
//
// What makes it look like wood and not like a drawing of it:
//   - the pattern is where the board cuts through the yearly rings, but the tone along the rings is noise in many sizes, never a
//     line repeated at the same distance; the fibres pull the rings apart, so the tips of the arches are feathered
//   - pores: thousands of short dark strokes that follow the fibres, more of them where a year begins
//   - the lacquer mirrors the window, and the tiny ups and downs of the fibres break that light
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const W = 1080, H = 2200; // upright, like a phone: Paper Bingo is played upright
const QUALITY = 80;

/* ---------- small tools */
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const chance = (x, y = 0) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); h = Math.imul(h ^ (h >>> 15), 2246822519); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const smooth = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const line = (x, s) => { const i = Math.floor(x); return mix(chance(i, s), chance(i + 1, s), smooth(x - i)); }; // noise along a line
const noise = (x, y) => {
  const xi = Math.floor(x), yi = Math.floor(y), u = smooth(x - xi), v = smooth(y - yi);
  return mix(mix(chance(xi, yi), chance(xi + 1, yi), u), mix(chance(xi, yi + 1), chance(xi + 1, yi + 1), u), v);
};
const clouds = (x, y, n = 3) => { let s = 0, a = 0.5, t = 0; for (let i = 0; i < n; i++) { s += noise(x, y) * a; t += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.2; } return s / t; };
const linear = (v) => (v / 255) ** 2.2, screen = (v) => 255 * clamp(v) ** (1 / 2.2);
const hex = (s) => [1, 3, 5].map((i) => linear(parseInt(s.slice(i, i + 2), 16)));

/* ---------- the boards, from the left. `pith`: where the middle of the trunk lies, from the board's left edge; `deep`: how far
   under the table it is, and how that changes along the board (`rise`, `wave`); `year`: how wide a year is; `tone`, `red` */
const BOARDS = [
  { w: 318, pith: -260, deep: 120, rise: 0.02, wave: 60, year: 21, tone: -0.02, red: 0.45 },
  { w: 436, pith: 236, deep: 150, rise: 0.085, wave: 95, year: 25, tone: 0.045, red: 0.2 },
  { w: 326, pith: 640, deep: 170, rise: -0.03, wave: 70, year: 19, tone: -0.045, red: 0.6 },
];
let left = 0;
for (const [i, b] of BOARDS.entries()) { Object.assign(b, { i, x: left, s: i * 53.7 + 11 }); left += b.w; }

// Walnut from its darkest streaks to its lightest sapwood, and what age adds: a red and a cool, almost violet brown.
const TONES = [[0, '#1c100a'], [0.2, '#321d12'], [0.42, '#50311d'], [0.62, '#6f472a'], [0.82, '#8f6039'], [1, '#b0804f']].map(([t, c]) => [t, hex(c)]);
const RED = [1.13, 0.96, 0.86], COOL = [0.95, 0.98, 1.1];
const tone = (t) => { t = clamp(t); let k = 1; while (k < TONES.length - 1 && t > TONES[k][0]) k++; const [a, ca] = TONES[k - 1], [b, cb] = TONES[k], q = (t - a) / (b - a); return [0, 1, 2].map((i) => mix(ca[i], cb[i], q)); };

/** The wood at (x, y): its colour, and how high the surface is there. `x` from the left edge of the table. */
function wood(b, x, y) {
  const { s } = b;
  // `u`: across the fibres. They run along the board but never quite straight.
  const u = x - b.x + (clouds(x * 0.0022 + s, y * 0.0011 + s, 2) - 0.5) * 74 + (noise(x * 0.011 + s, y * 0.0034) - 0.5) * 9;
  const pull = clouds(u * 0.24 + s, y * 0.0042, 2) - 0.5, tug = noise(u * 0.62 + s, y * 0.011) - 0.5; // bundles of fibres
  // How deep the heart of the trunk lies here; the slow change of it makes the arches.
  const deep = b.deep + (y - H * 0.45) * b.rise + (clouds(y * 0.0013 + s, 3.7 + s, 2) - 0.5) * 2 * b.wave + (noise(u * 0.012 + s, y * 0.0028) - 0.5) * 16;
  const r = Math.hypot(u - b.pith, deep) + pull * 13 + tug * 3.2;
  const years = r / b.year + (line(r * 0.011, b.i + 5) - 0.5) * 3.4, year = Math.floor(years), at = years - year;
  // Autumn wood: dark at the end of a year and gone at once; some years are strong, some hardly there.
  const strong = chance(year, b.i + 11) ** 1.5, autumn = step(0.25, 0.9, at) ** 1.7 * (1 - step(0.93, 1, at)) * mix(0.12, 1, strong);
  const bands = (line(r * 0.021, b.i + 21) - 0.5) * 0.5 + (line(r * 0.067, b.i + 31) - 0.5) * 0.27 + (line(r * 0.21, b.i + 41) - 0.5) * 0.17;
  // Fibres from a hand's width down to a hair.
  const fibre = (clouds(u * 0.085 + s, y * 0.0019, 2) - 0.5) * 0.36 + (noise(u * 0.33 + s, y * 0.0052) - 0.5) * 0.2 + (noise(u * 0.93, y * 0.011 + s) - 0.5) * 0.17 + (noise(u * 1.9 + s, y * 0.03) - 0.5) * 0.12;
  // Pores.
  let pore = 0;
  for (let k = 0; k < 4; k++) {
    const pitch = 2.1 + k * 0.45, row = u / pitch + k * 0.37 + 57 * k, ri = Math.floor(row), long = 15 + k * 13, place = y / long + chance(ri, b.i + k * 7) * 9, pi = Math.floor(place), c = chance(pi * 3 + k, ri * 5 + b.i);
    if (c < 0.77 - 0.17 * (1 - at) * (0.4 + strong)) continue;
    const len = 0.25 + 0.72 * chance(pi, ri + 91), t = (place - pi) / len;
    if (t < 1) pore = Math.max(pore, Math.sqrt(Math.sqrt(4 * t * (1 - t))) * (1 - step(0.12, 0.5, Math.abs(row - ri - 0.5))) * mix(0.35, 1, chance(pi, ri + 17)));
  }
  // The fibres rise and sink a little on their way, and that shimmers: soft bars of light across the board.
  const curl = noise(u * 0.008 + s, y * 0.021 + (u * 0.006) + s) * 0.6 + noise(u * 0.017, y * 0.052 + s) * 0.4 - 0.5;
  const patch = clouds(x * 0.0026 + s, y * 0.0014 + s, 3) - 0.5;
  const streak = step(0.6, 0.86, clouds(u * 0.021 + s, y * 0.0006 + s, 2)); // the dark streaks walnut is loved for
  const t = 0.5 + b.tone + bands * 0.62 + fibre * 0.74 - autumn * 0.27 - streak * 0.17 + patch * 0.26 + curl * 0.115;
  const c = tone(t), warm = clamp(b.red + patch * 1.3 + (line(r * 0.03, b.i + 61) - 0.5) * 0.5), dark = 1 - pore * 0.56;
  for (let i = 0; i < 3; i++) c[i] *= mix(COOL[i], RED[i], warm) * dark;
  return { c, high: fibre * 1.5 - pore * 1.25 - autumn * 0.25 + (clouds(x * 0.012, y * 0.004 + s, 2) - 0.5) * 2.2 };
}

/* ---------- light */
/** What the lacquer mirrors: a tall window at the upper left, with its bars, far out of focus. */
function mirrored(x, y) {
  const a = x * 0.93 + y * 0.36, d = -x * 0.36 + y * 0.93, tall = step(-420, 160, d) * (1 - step(640, 1500, d));
  return (Math.exp(-(((a - 300) / 170) ** 2)) + Math.exp(-(((a - 700) / 150) ** 2)) * 0.62) * tall;
}
/** Sunlight through the same window, lying softly across the table. */
function sun(x, y) {
  const a = x * 0.86 + y * 0.5, d = -x * 0.5 + y * 0.86; let l = 0;
  for (const [from, to, k] of [[250, 610, 1], [690, 1050, 0.9], [1430, 1730, 0.55]]) l += step(from - 70, from + 70, a) * (1 - step(to - 80, to + 80, a)) * k;
  return l * (1 - 0.55 * Math.exp(-(((d - 420) / 60) ** 2))) * (1 - step(900, 1900, d) * 0.5);
}

/* ---------- the whole table */
function seams(x, y) { // how far it is to the nearest joint, and on which side of it
  let near = 1e9, side = 0, board = BOARDS.at(-1);
  for (const b of BOARDS) {
    const edge = b.x + b.w + (noise(y * 0.004, b.i * 9 + 2) - 0.5) * 1.6;
    if (b !== BOARDS.at(-1) && Math.abs(x - edge) < near) { near = Math.abs(x - edge); side = Math.sign(x - edge); }
    if (x < edge && board === BOARDS.at(-1)) board = b;
  }
  return { near, side, board };
}
function height(x, y, q, high) { return high - 5.5 * (1 - step(0, 5.5, q.near)); }
function table(x, y) {
  const q = seams(x, y), w = wood(q.board, x, y), e = 0.8;
  const qx = seams(x + e, y), qy = seams(x, y + e), here = height(x, y, q, w.high);
  const nx = clamp((here - height(x + e, y, qx, wood(qx.board, x + e, y).high)) / e, -1.6, 1.6), ny = clamp((here - height(x, y + e, qy, wood(qy.board, x, y + e).high)) / e, -1.6, 1.6);
  const facing = 1 - (nx * 0.52 + ny * 0.4) * 0.17; // towards the window, or away from it
  const far = Math.hypot((x - W * 0.3) / W, ((y - H * 0.24) / H) * 1.5), fall = mix(1.48, 0.66, step(0.02, 1.25, far));
  const rim = step(0, 170, Math.min(x, W - x) + 60) * step(-120, 260, Math.min(y, H - y)); // a little darker where the table goes on
  const lit = (fall * mix(0.8, 1, rim) + sun(x, y) * 0.42) * facing, joint = 1 - step(0.5, 2.4, q.near);
  const shine = mirrored(x + nx * 95, y + ny * 95) * (0.028 + 0.022 * clamp(0.5 + w.high * 0.35)) * (1 - joint);
  const lip = (q.side > 0 ? 1 : 0.25) * Math.exp(-(((q.near - 3.6) / 1.5) ** 2)) * 0.035 * fall; // the edge that faces the window
  return [0, 1, 2].map((i) => {
    const day = [1.05, 1, 0.9][i];
    return (w.c[i] * lit * day * (1 - 0.8 * joint) + (shine + lip) * [1, 0.93, 0.82][i]);
  });
}

if (isMainThread) {
  const [where = 'sharp', out = fileURLToPath(new URL('../../assets/bingo/desk.jpg', import.meta.url)), size = '1'] = process.argv.slice(2);
  const sharp = createRequire(import.meta.url)(where), z = Number(size), w = Math.round(W * z), h = Math.round(H * z);
  const began = Date.now(), n = 6, pixels = Buffer.alloc(w * h * 3);
  await Promise.all(Array.from({ length: n }, (_, i) => new Promise((done, failed) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { i, n, w, h, z } });
    worker.on('message', ({ y, row }) => Buffer.from(row).copy(pixels, y * w * 3));
    worker.on('error', failed); worker.on('exit', done);
  })));
  const info = await sharp(pixels, { raw: { width: w, height: h, channels: 3 } }).jpeg({ quality: QUALITY, mozjpeg: true }).toFile(out);
  console.log(out, `${w}x${h}`, `${Math.round(info.size / 1024)} KB`, `${((Date.now() - began) / 1000).toFixed(1)} s`);
} else {
  const { i, n, w, h, z } = workerData, fine = 2;
  for (let y = i; y < h; y += n) {
    const row = new Uint8Array(w * 3);
    for (let x = 0; x < w; x++) {
      const sum = [0, 0, 0];
      for (let a = 0; a < fine; a++) for (let b = 0; b < fine; b++) { const c = table((x + (a + 0.5) / fine) / z, (y + (b + 0.5) / fine) / z); for (let k = 0; k < 3; k++) sum[k] += c[k]; }
      const dust = (chance(x, y + 7) - 0.5) * 2.2;
      for (let k = 0; k < 3; k++) row[x * 3 + k] = clamp(screen(sum[k] / fine / fine) + dust, 0, 255);
    }
    parentPort.postMessage({ y, row }, [row.buffer]);
  }
}
