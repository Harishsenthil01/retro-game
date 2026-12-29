// Cuts the drawn players of Cricket Cards out of their paper. They are drawn on pure green (docs/cricket-players-art.md):
// how far the green of a point is above its red and blue says how see-through it is, and the green is taken back out of
// the edges, so they are clean on every colour.
//
//   node players.mjs <path to the sharp package> <folder with name.png …>      writes assets/cricketers/drawn/<name>.webp
//
// It prints the size of each picture for `w` and `h` in src/games/cricket/Drawn.js. A `doodles.png`, black ink on white,
// becomes the layer behind the players instead.
import { createRequire } from 'node:module';
import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [lib, from] = process.argv.slice(2);
if (!lib || !from) throw new Error('node players.mjs <path to the sharp package> <folder with name.png …>');
const sharp = createRequire(import.meta.url)(resolve(lib));
const OUT = fileURLToPath(new URL('../../assets/cricketers/drawn/', import.meta.url));
const byte = (v) => Math.max(0, Math.min(255, Math.round(v)));

async function player(name) {
  const { data: d, info } = await sharp(join(from, `${name}.png`)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(info.width * info.height * 4);
  const paper = [d[0], d[1], d[2]];
  const full = paper[1] - Math.max(paper[0], paper[2]);
  if (full < 150) throw new Error(`${name}: the paper isn't pure green`);
  for (let p = 0; p < info.width * info.height; p++) {
    const c = [d[p * 3], d[p * 3 + 1], d[p * 3 + 2]];
    const extra = c[1] - Math.max(c[0], c[2]);
    const a = 1 - Math.min(1, Math.max(0, (extra - full * 0.1) / (full * 0.82)));
    const own = a > 0 && a < 1 ? c.map((v, i) => (v - (1 - a) * paper[i]) / a) : c;
    if (extra > full * 0.1 || (a < 1 && extra > 0)) own[1] = Math.min(own[1], Math.max(own[0], own[2])); // no green light on the edge
    out.set([...own.map(byte), byte(a * 255)], p * 4);
  }
  const whole = await sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
  const trimmed = await sharp(whole).trim({ threshold: 8 }).png().toBuffer();
  return sharp(trimmed).resize({ width: 760, height: 760, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82, alphaQuality: 88, effort: 6 }).toFile(join(OUT, `${name}.webp`));
}

async function doodles() {
  const { data, info } = await sharp(join(from, 'doodles.png')).flatten({ background: '#fff' }).resize(900).greyscale().raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(info.width * info.height * 4, 255);
  for (let p = 0; p < info.width * info.height; p++) out[p * 4 + 3] = 255 - data[p * info.channels];
  return sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } }).webp({ quality: 70, alphaQuality: 80, effort: 6 }).toFile(join(OUT, 'doodles.webp'));
}

for (const name of readdirSync(from).filter((f) => f.endsWith('.png')).map((f) => f.slice(0, -4))) {
  const r = await (name === 'doodles' ? doodles() : player(name));
  console.log(`${name}: w: ${r.width}, h: ${r.height}, ${Math.round(r.size / 1024)} KB`);
}
