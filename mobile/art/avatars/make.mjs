/**
 * The 40 pictures a player can choose, in 3D: every character is modelled here out of soft shapes and rendered on the Mac's
 * graphics chip (studio.metal, render.swift). Own work, so nothing has to be licensed or credited.
 *
 *   node art/avatars/make.mjs <folder of sharp> [--only id,id] [--quick] [--sheet file.jpg]
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const sharp = createRequire(import.meta.url)(path.resolve(args[0]));
const flag = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
const quick = args.includes('--quick');
const OUT = path.join(HERE, '../../assets/avatars');
const SIZE = 320;

// ---- colours
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const rgb = (hex) => [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255));
/** Undoes the film curve of render.swift, for the background: it should be exactly the colour that is written down. */
const film = (x) => { const v = Math.max(0, x * 0.7); return Math.min(1, (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14)); };
const unfilm = (c) => c.map((want) => { let a = 0, b = 12; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (film(m) < want) a = m; else b = m; } return a; });
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const SKIN = { a: '#f4b893', b: '#e9a277', c: '#d38a5c', d: '#b06c40', e: '#8a5133', f: '#6b3f29' };
const HAIR = { black: '#3b2c33', brown: '#6b3f28', auburn: '#a4502b', red: '#cf6a2f', blond: '#e8b45c', grey: '#9d9ba6', white: '#e6e2dc', pink: '#ee6f9b', plum: '#5c2c40' };
const M = { skin: 0, hair: 1, brow: 2, cloth: 3, cloth2: 4, line: 5, eye: 6, white: 7, frame: 8, tongue: 9, lip: 10, gold: 11, tie: 12, scarf: 13, extra: 14, lens: 15 };

// ---- the same shapes as in studio.metal, to know where the surface is
const len = (v) => Math.hypot(...v);
const ell = (p, r) => { const a = len(p.map((v, i) => v / r[i])), b = len(p.map((v, i) => v / (r[i] * r[i]))); return b ? (a * (a - 1)) / b : -Math.min(...r); };
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const sub = (a, b) => a.map((v, i) => v - b[i]);
const add = (a, b, t = 1) => a.map((v, i) => v + b[i] * t);
const norm = (v) => { const l = len(v) || 1; return v.map((x) => x / l); };
const RND = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

/** All of one character. */
class Figure {
  constructor(p, seed) {
    this.p = p; this.shapes = []; this.holes = []; this.rnd = RND(seed + 7);
    const child = p.age === 'child', teen = p.age === 'teen', elder = p.age === 'elder', f = p.sex === 'f';
    this.child = child; this.f = f;
    this.A = child ? [0.98, 0.93, 0.93, 0.18] : [0.93 - (f ? 0.02 : 0), 0.93, 0.92, 0.22];
    this.B = child ? [0.88, 0.62, 0.76, -0.30] : f ? [0.78, 0.68, 0.73, -0.36] : [elder ? 0.84 : 0.83, 0.72, 0.75, -0.38];
    this.eyeY = child ? -0.10 : -0.01; this.eyeX = child ? 0.37 : 0.345; this.my = child ? -0.52 : -0.55;
    this.neck = child ? 0.27 : f ? 0.29 : 0.37;
    this.body = child ? [0.98, 0.80, -2.02] : f ? [teen ? 1.08 : 1.14, 0.84, -2.13] : [teen ? 1.22 : 1.38, 0.88, -2.16];
    this.scene = { hair: [0.16, 0.62, 0.02, -0.62], hair2: [0, 4, 0, 1], beard: [0.1, -0.4, 0, 0], pattern: [0, 1, child ? 0.62 : elder ? 0.42 : 0.40, 0], kind: 0, scarf: 0, open: 0, mw: 0.2, mh: 0.1 };
  }
  head(q) { return smin(ell(sub(q, [0, this.A[3], 0]), this.A.slice(0, 3)), ell(sub(q, [0, this.B[3], 0.06]), this.B.slice(0, 3)), 0.42); }
  torso(q) {
    const [w, h, y] = this.body, m = [Math.abs(q[0]), q[1], q[2]];
    let d = ell(sub(q, [0, y, -0.12]), [w, h, 0.74]);
    d = smin(d, ell(sub(m, [w * 0.86, y - 0.12, -0.12]), [0.42, 0.86, 0.46]), 0.34);
    return smin(d, ell(sub(q, [0, y + h * 0.62, -0.1]), [this.neck * 1.75, 0.42, 0.46]), 0.34);
  }
  static hit(f, o, d) { let t = 0; for (let i = 0; i < 90; i++) { const s = f(add(o, d, t)); if (s < 1e-4) break; t += s * 0.8; if (t > 8) break; } return add(o, d, t); }
  /** On the face, straight in front. */
  face(x, y, lift = 0) { const q = Figure.hit((v) => this.head(v), [x, y, 3], [0, 0, -1]); return [x, y, q[2] + lift]; }
  /** On the head: how high (90 is the top), which way (0 front, 90 their left, 180 back). */
  on(el, az, lift = 0) { const e = (el * Math.PI) / 180, a = (az * Math.PI) / 180, d = [Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)]; const c = [0, 0.12, 0]; const q = Figure.hit((v) => this.head(v), add(c, d, 4), d.map((v) => -v)); return add(q, d, lift); }
  chest(x, y, lift = 0) { const q = Figure.hit((v) => this.torso(v), [x, y, 3], [0, 0, -1]); return [x, y, q[2] + lift]; }

  add(kind, at, o) { const { r = [1, 1, 1], b = 0, m, c = [0, 0, 0], f = 1, r0 = 0, r1 = 0, q = [0, 0, 0, 1], hole } = o; (hole ? this.holes : this.shapes).push({ a: [...at, kind], b: [...r, 0], c: [...c, f], d: [r0, r1, b, m], e: q }); return this; }
  ball(at, r, m, b = 0, q) { return this.add(0, at, { r: typeof r === 'number' ? [r, r, r] : r, m, b, q }); }
  /** A strand from a over b to c. flat: how thin it is towards the head; a tapered one starts thin as well. */
  strand(a, bend, c, r0, r1, m, b = 0.03, flat = 1, towards, taper = 0) { const e = towards ?? norm(bend); return this.add(1, a, { r: bend, c, f: flat, r0, r1, b, m, q: [...e, taper] }); }
  mirror(fn) { fn(-1); fn(1); return this; }
  finish(id, i) {
    const { p, scene: s } = this, col = Array.from({ length: 16 }, () => [0.5, 0.5, 0.5, 0.5]);
    const set = (m, c, rough) => { col[m] = [...(typeof c === 'string' ? rgb(c) : c), rough]; };
    const skin = rgb(SKIN[p.skin]), hair = rgb(HAIR[p.hair]);
    set(M.skin, skin, 0.52); set(M.hair, hair, 0.34); set(M.brow, p.brow ? rgb(HAIR[p.brow]) : mix(hair, [0.05, 0.02, 0.02], ['white', 'grey'].includes(p.hair) ? 0.12 : 0.25), 0.6);
    set(M.cloth, p.colour, 0.75); set(M.cloth2, p.second ?? '#ffffff', 0.75); set(M.line, mix(skin, [0.08, 0.005, 0.01], 0.82), 0.6); set(M.eye, '#17131a', 0.12); set(M.white, '#fbf8f4', 0.28);
    set(M.frame, p.frame ?? '#2a2230', 0.22); set(M.tongue, '#e8536a', 0.4); set(M.lip, mix(skin, rgb('#c22b48'), 0.62), 0.32); set(M.gold, '#f0b03a', 0.18); set(M.tie, p.tie ?? '#ff4f7b', 0.55); set(M.scarf, p.tie ?? '#3aa79a', 0.72); set(M.extra, p.extra ?? '#ffffff', 0.6); set(M.lens, '#1b1722', 0.08);
    const bg = rgb(p.bg);
    const v4 = [[...this.A], [...this.B], s.hair, s.hair2, s.beard, [...this.body, s.kind], s.pattern, [...unfilm(mix(bg, [1, 1, 1], 0.14)), 0], [...unfilm(mix(bg, [0, 0, 0], 0.22)), 0], [-0.20, 9, (p.age === 'child' ? 1.74 : 1.80) + (TALL[p.style] ?? 0), -0.24 + (TALL[p.style] ?? 0) * 0.75], [this.my, s.open, s.mw, s.mh], [0, s.scarf, this.neck, i + 1]];
    const all = [...this.shapes, ...this.holes];
    const balls = all.map((x) => {
      if (x.a[3] === 1) { const pts = [x.a, x.b, x.c].map((v) => v.slice(0, 3)); const c = [0, 1, 2].map((k) => (Math.min(...pts.map((v) => v[k])) + Math.max(...pts.map((v) => v[k]))) / 2); return [...c, Math.max(...pts.map((v) => len(sub(v, c)))) + Math.max(x.d[0], x.d[1])]; }
      return [...x.a.slice(0, 3), Math.max(...x.b.slice(0, 3)) * (x.a[3] === 3 ? 1.75 : 1) + x.d[0]];
    });
    return { id, scene: [...col.flat(), ...v4.flat()], n: [this.shapes.length, this.holes.length, 2, quick ? 200 : 512], prims: all.flatMap((x) => [...x.a, ...x.b, ...x.c, ...x.d, ...x.e]), balls: balls.flat() };
  }
}
const TALL = { bun: 0.22, afro: 0.16, spiky: 0.14, beanie: 0.20, turban: 0.10, quiff: 0.06, set: 0.06, curly: 0.04 }; // hair that needs room above
const spin = (axis, deg) => { const a = (deg * Math.PI) / 360, v = norm(axis); return [...v.map((x) => x * Math.sin(a)), Math.cos(a)]; };
const DOWN = [0, 0, 1, 0]; // upside down

// ---- faces
function face(F) {
  const { p, eyeX: ex, eyeY: ey, my, child, f } = F, has = (x) => p.more.includes(x), elder = p.age === 'elder';
  const er = child ? [0.105, 0.150, 0.05] : f ? [0.094, 0.138, 0.05] : [0.086, 0.128, 0.05];
  F.mirror((s) => {
    const at = F.face(s * ex, ey, 0.004);
    if (has('happy') || (has('wink') && s > 0)) F.strand(F.face(s * ex - 0.12, ey - 0.03, 0.008), F.face(s * ex, ey + 0.13, 0.03), F.face(s * ex + 0.12, ey - 0.03, 0.008), 0.026, 0.026, M.eye, 0);
    else {
      F.ball(at, er, M.eye, 0, spin([0, 1, 0], s * 16));
      F.ball(F.face(s * ex - 0.032, ey + 0.055, 0.047), [0.026, 0.032, 0.012], M.white);
    }
    if (has('lashes') && !has('shades')) for (const [dx, dy, l] of [[0.075, 0.095, 0.075], [0.098, 0.045, 0.075]]) F.strand(F.face(s * (ex + dx), ey + dy, 0.02), F.face(s * (ex + dx + l * 0.5), ey + dy + 0.018, 0.035), F.face(s * (ex + dx + l), ey + dy + 0.055, 0.04), 0.017, 0.006, M.eye, 0);
    // brows: thick and soft
    const by = ey + (child ? 0.30 : 0.31), t = f ? 0.036 : child ? 0.042 : 0.058, up = p.mouth === 'smirk' && s > 0 ? 0.05 : 0;
    F.strand(F.face(s * (ex - 0.15), by + up, 0.012), F.face(s * ex, by + 0.085 + up, 0.02), F.face(s * (ex + 0.165), by - 0.012 + up, 0.012), t, t * 0.72, M.brow, 0.01, 0.62, [0, 0, 1]);
    // ears
    if (p.style !== 'hijab') { F.ball([s * (F.A[0] + 0.005), ey - 0.09, -0.02], [0.13, 0.20, 0.10], M.skin, 0.07, spin([0, 1, 0], s * -22)); F.add(0, [s * (F.A[0] + 0.055), ey - 0.08, 0.075], { r: [0.055, 0.105, 0.05], b: 0.05, m: 0, hole: true }); }
  });
  // nose
  const nose = F.face(0, ey - 0.19, 0.055);
  F.ball(nose, child ? [0.105, 0.088, 0.11] : f ? [0.105, 0.095, 0.12] : [0.135, 0.115, 0.15], M.skin, 0.13);
  if (!child && !f) F.strand(F.face(0, ey + 0.04, -0.05), F.face(0, ey - 0.06, -0.01), nose, 0.04, 0.07, M.skin, 0.12);
  // mouth
  const w = child ? 0.17 : 0.19;
  if (p.mouth === 'open') {
    Object.assign(F.scene, { open: 1, mw: w + 0.035, mh: 0.155 });
    const z = F.face(0, my, 0)[2];
    F.add(4, [0, my + 0.03, z - 0.02], { r: [w + 0.02, 0.17, 0.20], c: [0, 0.035, 0], b: 0.035, m: 0, hole: true });
    F.add(3, [0, my + 0.045, z - 0.075], { r: [w - 0.035, 0.040, 0.05], r0: 0.03, m: M.white });
    F.ball([0, my - 0.12, z - 0.10], [0.115, 0.07, 0.09], M.tongue);
  } else {
    const k = p.mouth === 'smirk' ? 0.05 : 0, lip = has('lips');
    if (lip) { F.strand(F.face(-w * 0.72, my + 0.03, 0.0), F.face(0, my - 0.075, 0.03), F.face(w * 0.72, my + 0.03, 0.0), 0.03, 0.03, M.lip, 0.03); F.strand(F.face(-w * 0.70, my + 0.035, 0.0), F.face(0, my + 0.055, 0.03), F.face(w * 0.70, my + 0.035, 0.0), 0.022, 0.022, M.lip, 0.03); }
    F.strand(F.face(-w, my + 0.045 - k * 0.6, 0.006), F.face(0, my - 0.10, lip ? 0.055 : 0.012), F.face(w, my + 0.045 + k, 0.006), lip ? 0.010 : 0.0165, lip ? 0.010 : 0.0165, M.line, 0);
  }
  if (elder) F.mirror((s) => { F.strand(F.face(s * 0.20, ey - 0.27, 0.0), F.face(s * 0.30, my + 0.12, 0.004), F.face(s * 0.29, my - 0.02, 0.0), 0.010, 0.006, M.line, 0); F.strand(F.face(s * (ex - 0.10), ey - 0.19, 0), F.face(s * ex, ey - 0.235, 0.002), F.face(s * (ex + 0.11), ey - 0.18, 0), 0.008, 0.005, M.line, 0); });
  if (has('freckles')) for (const [x, y] of [[0.40, -0.21], [0.50, -0.25], [0.58, -0.19], [0.46, -0.31], [0.31, -0.27]]) F.mirror((s) => F.ball(F.face(s * x, ey + y + 0.02, -0.002), [0.016, 0.016, 0.008], M.brow));
  if (has('bindi')) F.ball(F.face(0, ey + 0.30, 0.008), [0.045, 0.045, 0.018], M.tongue);
  if (has('tilak')) F.strand(F.face(0, ey + 0.27, 0.004), F.face(0, ey + 0.35, 0.01), F.face(0, ey + 0.43, 0.004), 0.018, 0.024, M.tongue, 0);
  if (has('earrings')) F.mirror((s) => { F.ball([s * (F.A[0] + 0.05), ey - 0.32, 0.04], 0.052, M.gold); F.add(4, [s * (F.A[0] + 0.05), ey - 0.40, 0.04], { r: [0.085, 0.10, 0.085], c: [0, 0.03, 0], m: M.gold, q: DOWN }); });
  if (has('aid')) F.strand([F.A[0] + 0.02, ey + 0.10, -0.10], [F.A[0] + 0.17, ey + 0.10, -0.06], [F.A[0] + 0.11, ey - 0.12, 0.05], 0.04, 0.03, M.extra, 0);
  const g = has('glasses') ? 0 : has('square') ? 1 : has('shades') ? 2 : -1;
  if (g >= 0) {
    const R = g === 0 ? [0.235, 0.235] : g === 1 ? [0.265, 0.205] : [0.275, 0.205], th = g === 0 ? 0.024 : 0.033, y = ey - (g === 2 ? 0.0 : 0.01), x = g ? 0.355 : 0.345;
    const z = Math.max(F.face(x - 0.2, y, 0)[2], F.face(0.1, y - 0.1)[2]) + 0.055;
    F.mirror((s) => {
      const c = [s * x, y, z - 0.035], q = spin([0, 1, 0], s * 13);
      if (g === 0) F.add(2, c, { r: [R[0], R[1], 1], r0: th, m: M.frame, q: mulq(q, spin([1, 0, 0], 90)) }); else F.add(5, c, { r: [R[0], R[1], 1], r0: th, m: M.frame, q });
      if (g === 2) F.ball(add(c, [0, 0, 0.0]), [R[0], R[1], 0.03], M.lens, 0.0, q);
      F.strand([s * (x + R[0]), y + 0.04, z - 0.10], [s * (F.A[0] + 0.03), y + 0.05, z - 0.25], [s * (F.A[0] + 0.05), y + 0.03, 0.0], 0.022, 0.022, M.frame, 0);
    });
    F.strand([-(x - R[0]) - 0.01, y + 0.03, z], [0, y + 0.08, z + 0.05], [x - R[0] + 0.01, y + 0.03, z], th * 0.85, th * 0.85, M.frame, 0);
  }
  if (has('headphones')) { F.mirror((s) => { F.ball([s * (F.A[0] + 0.17), ey - 0.04, -0.02], [0.13, 0.27, 0.25], M.extra, 0.02); F.ball([s * (F.A[0] + 0.07), ey - 0.04, -0.02], [0.10, 0.24, 0.22], M.frame, 0.02); F.strand([s * (F.A[0] + 0.20), ey + 0.12, -0.05], [s * 1.42, 1.02, -0.05], [s * 0.62, 1.38, -0.05], 0.065, 0.065, M.extra, 0.02); }); F.strand([-0.64, 1.37, -0.05], [0, 1.66, -0.05], [0.64, 1.37, -0.05], 0.065, 0.065, M.extra, 0.02); }
}
function mulq(a, b) { const [x, y, z, w] = a, [X, Y, Z, W] = b; return [w * X + x * W + y * Z - z * Y, w * Y - x * Z + y * W + z * X, w * Z + x * Y - y * X + z * W, w * W - x * X - y * Y - z * Z]; }

// ---- beards
function beard(F) {
  const { p, my } = F, s = F.scene, z = (x, y, l) => F.face(x, y, l);
  const closed = p.mouth !== 'open' && ['short', 'full', 'long'].includes(p.beard), up = ['full', 'long', 'short'].includes(p.beard) ? 0.085 : 0;
  if (closed) Object.assign(s, { mw: 0.10, mh: 0.0 });
  const tash = (t, w = 0.27, drop = 0.10) => F.mirror((k) => F.strand(z(k * 0.02, my + 0.145, 0.05 + up), z(k * w * 0.62, my + 0.19, 0.10 + up), z(k * w, my + 0.13 - drop, 0.03 + up * 1.4), t, t * 0.42, M.hair, up ? 0.008 : 0.025, 0.8, [0, 0, 1]));
  if (p.beard === 'moustache') tash(0.078, 0.30, 0.09);
  if (p.beard === 'short') { s.beard = [0.05, -0.36, 1, 0]; tash(0.055, 0.26, 0.10); }
  if (p.beard === 'full' || p.beard === 'long') {
    s.beard = [0.125, -0.33, 1, 0]; tash(0.074, 0.29, 0.12);
    for (const [x, r] of [[0, 0.20], [0.25, 0.19], [0.47, 0.17]]) for (const k of x ? [-1, 1] : [1]) { const long = p.beard === 'long' ? 0.36 - x * 0.42 : 0.02; F.strand(z(k * x, my - 0.24, 0.02), [k * x * 1.02, my - 0.46, z(x, my - 0.2)[2] + 0.02], [k * x * 0.72, my - 0.58 - long, 0.52 - x * 0.2], r, p.beard === 'long' ? 0.085 : 0.06, M.hair, 0.022); }
  }
  if (p.beard === 'goatee') { tash(0.05, 0.22, 0.13); F.ball(z(0, my - 0.27, 0.0), [0.17, 0.15, 0.09], M.hair, 0.05); F.mirror((k) => F.strand(z(k * 0.225, my + 0.03, 0.0), z(k * 0.26, my - 0.10, 0.02), z(k * 0.12, my - 0.25, 0.02), 0.035, 0.05, M.hair, 0.04)); }
}

// ---- hair
const LONG = { long: -1.62, wavy: -1.5, bob: -0.72 };
function hair(F) {
  const { p, rnd } = F, s = F.scene, H = M.hair, st = p.style, on = (...a) => F.on(...a);
  const lock = (a, b, c, r0, r1, o = {}) => F.strand(a, b, c, r0, r1, o.m ?? H, o.b ?? 0.035, o.flat ?? 0.6, o.to ?? norm(sub(b, [0, 0.1, 0])), o.taper ?? 1);
  const fringe = (from, to, n, r, y0 = 74, y1 = 24, sway = 0) => { for (let i = 0; i < n; i++) { const t = i / (n - 1), az = from + (to - from) * t; lock(on(y0, az * 0.8 - sway * 0.4, 0.12), on((y0 + y1) / 2 + 8, az * 0.95, 0.27), on(y1 + 2 * Math.sin(i * 2.2), az + sway, 0.05), r, r * 0.62, { taper: 0, b: 0.02, flat: 0.62 }); } };
  const curls = (n, r, lift, low = 8, lowBack = -25) => { // round curls, evenly spread
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, el = (Math.asin(1 - t * 1.35) * 180) / Math.PI, az = ((i * 137.508) % 360) - 180, front = Math.abs(az) < 62; if (el < (front ? 38 : Math.abs(az) < 105 ? low : lowBack)) continue; const k = 0.82 + 0.36 * rnd(); F.ball(on(el, az, lift), [r * k, r * k * 0.92, r * k], H, 0.05); }
  };
  const back = (y, w = 1.0, d = 0.55) => F.ball([0, (0.75 + y) / 2, -0.38], [w, (0.95 - y) / 2 + 0.1, d], H, 0.15);
  const none = () => { s.hair2[3] = 0; };
  switch (st) {
    case 'long': case 'wavy': case 'bob': {
      const y = LONG[st], kid = F.child ? 0.04 : 0; s.hair = [0.08, 0.68, -0.30, -1.0]; back(y + 0.1, 1.04);
      const wave = st === 'wavy' ? 0.17 : 0;
      F.mirror((k) => {
        for (let i = 0; i < 4; i++) { const t = i / 3; lock([k * (0.10 + 0.24 * t), 1.08 - 0.05 * t, 0.42 - 0.36 * t], [k * (1.20 + 0.10 * t + wave), 0.62 - 0.1 * t, 0.62 - 0.55 * t], [k * (0.97 + 0.08 * t), st === 'bob' ? -0.12 : -0.35, 0.42 - 0.40 * t], 0.24, 0.20, { taper: 0, flat: 0.72, b: 0.014 }); }
        for (let i = 0; i < 4; i++) { const t = i / 3, x = 0.97 + 0.08 * t, z = 0.42 - 0.40 * t, end = st === 'bob' ? [k * (0.84 + 0.06 * t), y - 0.02, z + 0.06] : [k * (0.86 + 0.16 * t), y + 0.1 * t, z - 0.02]; lock([k * x, st === 'bob' ? -0.02 : -0.2, z], [k * (x + 0.12 + wave * 1.5), (y - 0.3) / 2, z + 0.04 + kid], end, 0.20, st === 'bob' ? 0.13 : 0.09, { taper: 0, flat: 0.75 }); }
      });
      if (st === 'bob' || p.fringe) fringe(-46, 44, 5, 0.25, 76, 28, 9);
      break;
    }
    case 'pigtails': case 'braids': {
      s.hair = [0.06, 0.66, 0.06, -0.55]; F.ball([0, 0.76, -0.34], [0.90, 0.42, 0.68], H, 0.08);
      F.mirror((k) => { for (let i = 0; i < 3; i++) lock(on(80 - i * 2, k * (12 + 50 * i), 0.12), on(56 - i * 6, k * (52 + 26 * i), 0.24), on(20 - i * 6, k * (80 + 18 * i), 0.10), 0.22, 0.15, { taper: 0, b: 0.012 }); });
      if (st === 'pigtails') F.mirror((k) => { const o = [k * 1.12, 0.42, -0.14]; F.ball(o, [0.13, 0.13, 0.13], M.tie, 0.02); for (const [dx, dy, dz, r] of [[0.30, 0.12, 0.05, 0.20], [0.34, -0.22, 0.10, 0.18], [0.26, -0.40, -0.05, 0.15]]) lock(o, [k * (1.12 + dx * 1.25), 0.55 + dy * 0.6, -0.1 + dz], [k * (1.14 + dx * 0.7), -0.30 + dy * 0.8, -0.05 + dz], r, 0.04, { flat: 0.85, taper: 0 }); });
      else F.mirror((k) => { for (let i = 0; i < 7; i++) { const t = i / 6, r = 0.185 - 0.05 * t; for (const u of [-1, 1]) F.ball([k * (0.99 - 0.12 * t) + u * r * 0.42, -0.42 - 1.02 * t + (u > 0 ? 0.05 : 0), 0.16 + 0.30 * t], [r * 0.80, r * 0.98, r * 0.85], H, 0.02, spin([0, 0, 1], u * 34)); } F.ball([k * 0.86, -1.55, 0.50], [0.10, 0.08, 0.10], M.tie, 0.01); F.strand([k * 0.86, -1.58, 0.5], [k * 0.86, -1.7, 0.52], [k * 0.85, -1.84, 0.50], 0.10, 0.03, H, 0); });
      fringe(-42, 40, 5, 0.235, 78, 29, 8);
      break;
    }
    case 'bun': case 'jasmine': case 'ponytail': {
      s.hair = [0.06, 0.70, 0.08, -0.60]; F.ball([0, 0.76, -0.34], [0.88, 0.42, 0.68], H, 0.08);
      const part = F.child ? 6 : 0;
      F.mirror((k) => { for (let i = 0; i < 4; i++) lock(on(60 - i * 7, k * (part + 3 + 21 * i), 0.055), on(70 - i * 12, k * (40 + 24 * i), 0.22), on(46 - i * 17, k * (118 + 14 * i), 0.10), 0.19, 0.16, { taper: 0, b: 0.012 }); });
      if (st === 'bun') { const o = F.child ? [0, 1.32, -0.22] : [0, 1.36, -0.28], r = F.child ? 0.34 : 0.40; F.ball(o, [r, r * 0.86, r], H, 0.02); F.strand([-r * 0.86, o[1] - 0.06, o[2] + 0.18], [0, o[1] + r * 1.25, o[2] + 0.42], [r * 0.86, o[1] + 0.05, o[2] + 0.12], 0.10, 0.08, H, 0.02); F.add(2, [0, o[1] - r * 0.72, o[2] + 0.02], { r: [r * 0.62, r * 0.62, 1], r0: 0.055, m: M.tie }); }
      if (st === 'jasmine') { const o = [0, 0.95, -0.62]; F.ball(o, [0.52, 0.48, 0.38], H, 0.02); for (let i = 0; i < 19; i++) { const a = (-18 + (216 * i) / 18) * (Math.PI / 180); F.ball([Math.cos(a) * 0.60, 0.88 + Math.sin(a) * 0.56, -0.50 + 0.03 * (i % 2)], [0.085, 0.085, 0.085], M.white, 0.015); F.ball([Math.cos(a + 0.08) * 0.70, 0.86 + Math.sin(a + 0.08) * 0.65, -0.56], 0.07, M.white, 0.01); } }
      if (st === 'ponytail') { F.ball([0.42, 1.18, -0.42], [0.15, 0.15, 0.15], M.tie, 0.02); for (const [x, y, z, r] of [[1.22, -0.35, -0.22, 0.23], [1.30, -0.05, -0.30, 0.19], [1.05, -0.62, -0.28, 0.17]]) lock([0.46, 1.22, -0.42], [1.42 + (x - 1.2), 1.62, -0.42], [x, y, z], r, 0.05, { flat: 0.85, taper: 0 }); fringe(-38, 40, 4, 0.25, 78, 31, 14); }
      break;
    }
    case 'curly': s.hair = [0.17, 0.60, 0.05, -0.55]; curls(F.f ? 88 : 74, F.f ? 0.235 : 0.215, 0.14, 4, -28); if (F.f) F.mirror((k) => { for (const [y, z, r] of [[0.10, 0.10, 0.24], [-0.2, 0.0, 0.23], [-0.48, -0.10, 0.22], [-0.30, -0.35, 0.26]]) F.ball([k * 1.10, y, z], r, H, 0.05); }); break;
    case 'afro': s.hair = [0.20, 0.64, 0.02, -0.5]; F.ball([0, 0.52, -0.22], [1.12, 0.92, 0.95], H, 0.1); curls(150, 0.205, 0.30, 2, -30); F.mirror((k) => { for (const [x, y, z] of [[1.18, 0.45, 0.10], [1.24, 0.22, 0.0], [1.24, -0.02, -0.08], [1.14, -0.24, -0.14], [1.06, 0.62, 0.32]]) F.ball([k * x, y, z], 0.21, H, 0.05); }); break;
    case 'set': s.hair = [0.20, 0.62, 0.10, -0.45]; curls(70, 0.24, 0.18, 10, -18); break;
    case 'crop': s.hair = [0.085, 0.60, 0.10, -0.48]; s.hair2 = [0.035, 11, 0, 1]; break;
    case 'shaved': s.hair = [0.032, 0.58, 0.12, -0.46]; break;
    case 'spiky': s.hair = [0.12, 0.62, 0.10, -0.50]; for (let i = 0; i < 46; i++) { const t = (i + 0.5) / 46, el = (Math.asin(1 - t * 1.05) * 180) / Math.PI, az = ((i * 137.508) % 360) - 180; if (el < (Math.abs(az) < 60 ? 42 : 10)) continue; const d = norm(on(el, az)); lock(on(el, az, 0.0), on(el + 4, az * 0.97, 0.18), add(on(el + 6, az * 0.94, 0.33 + 0.10 * rnd()), [0, 0.08, 0.02]), 0.19, 0.02, { flat: 0.85, taper: 0, b: 0.05, to: d }); } break;
    case 'quiff': { // pushed up and over, like clay
      s.hair = [0.05, 0.78, 0.10, -0.50];
      F.mirror((k) => { for (let i = 0; i < 4; i++) lock(on(58 - i * 3, k * (44 + 30 * i), 0.10), on(34, k * (60 + 28 * i), 0.20), on(3 - i * 5, k * (74 + 28 * i), 0.05), 0.20, 0.12, { taper: 0, flat: 0.7 }); });
      F.ball([0, 0.86, -0.36], [0.80, 0.42, 0.66], H, 0.08);
      for (let i = 0; i < 4; i++) { const t = i / 3; lock(on(38 + 9 * t, 44 - 24 * t, 0.06), add(on(68, 8 - 24 * t, 0.44), [0, 0.04, 0.20]), on(40 + 10 * t, -58 - 24 * t, 0.17), 0.25, 0.17, { flat: 0.9, taper: 0, b: 0.015 }); }
      lock(on(37, 47, 0.07), add(on(56, 76, 0.30), [0.06, 0.05, 0]), on(12, 88, 0.08), 0.22, 0.10, { flat: 0.8, taper: 0, b: 0.015 });
      break;
    }
    case 'side': { // a parting on one side, and everything falls from there
      s.hair = [0.05, 0.80, 0.12, -0.52]; const x = -34;
      F.ball([0.02, 0.80, -0.36], [0.86, 0.44, 0.68], H, 0.08);
      for (let i = 0; i < 5; i++) { const t = i / 4; lock(on(62 + 9 * t, x + 4 * t, 0.12), on(72 - 8 * t, 20 + 34 * t, 0.42 - 0.08 * t), on(29 - 14 * t, 44 + 58 * t, 0.06), 0.25, 0.07, { taper: 0, flat: 0.72, b: 0.012 }); }
      for (let i = 0; i < 5; i++) lock(on(58 + 4 * i, x + 2 - 4 * i, 0.09), on(48, x - 26 - 22 * i, 0.25), on(18 - 7 * i, x - 30 - 24 * i, 0.05), 0.22, 0.05, { taper: 0, flat: 0.72, b: 0.012 });
      break;
    }
    case 'messy': s.hair = [0.08, 0.66, 0.08, -0.52]; for (let i = 0; i < 40; i++) { const t = (i + 0.5) / 40, el = (Math.asin(1 - t * 0.98) * 180) / Math.PI, az = ((i * 137.508) % 360) - 180; if (el < (Math.abs(az) < 60 ? 44 : 8)) continue; const w = 30 + 24 * rnd(), k = az < 0 ? 1 : 0.8; lock(on(el, az - w * 0.6, 0.08), on(el + 9, az + w * 0.1, 0.42 + 0.1 * rnd()), on(el - 7, az + w * k, 0.12), 0.19, 0.04, { flat: 0.8, taper: 0, b: 0.012 }); } break;
    case 'bald': none(); F.mirror((k) => { for (let i = 0; i < 8; i++) F.ball(on(9 - i * 1.6 + 6 * (i % 2), k * (80 + 14 * i), 0.03), [0.19, 0.21, 0.19], H, 0.05); for (let i = 0; i < 6; i++) F.ball(on(-12, k * (96 + 15 * i), 0.02), [0.18, 0.2, 0.18], H, 0.05); }); break;
    case 'cap': case 'beanie': {
      s.hair = [0.10, 0.50, 0.02, -0.52]; F.mirror((k) => { for (let i = 0; i < 4; i++) lock(on(24, k * (62 + 22 * i), 0.07), on(10, k * (66 + 22 * i), 0.16), on(-9, k * (72 + 22 * i), 0.04), 0.16, 0.05, { taper: 0, b: 0.012 }); });
      const y = 0.42;
      if (st === 'cap') { F.add(4, [0, 0.30, -0.03], { r: [1.05, 1.02, 1.05], c: [0, -0.13, 0], m: M.tie, q: DOWN }); F.ball([0, 0.49, 0.98], [0.70, 0.055, 0.56], M.tie, 0.05, spin([1, 0, 0], 12)); F.ball([0, 1.33, -0.03], [0.09, 0.05, 0.09], M.tie, 0.01); F.ball([0, 0.83, 0.86], [0.19, 0.19, 0.08], M.white, 0.01, spin([1, 0, 0], -28)); F.ball([0, 0.835, 0.925], [0.10, 0.10, 0.04], M.cloth, 0, spin([1, 0, 0], -28)); } else {
        F.add(4, [0, 0.36, -0.04], { r: [1.01, 1.05, 1.01], c: [0, 0, 0], m: M.tie, q: DOWN }); F.add(2, [0, y + 0.03, -0.02], { r: [1.0, 1.0, 2.0], r0: 0.085, m: M.tie, b: 0.02 }); F.ball([0, 1.50, -0.04], 0.19, M.white, 0.02); for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.283; F.strand([Math.sin(a) * 1.10, y - 0.10, Math.cos(a) * 1.09 - 0.02], [Math.sin(a) * 1.15, y + 0.03, Math.cos(a) * 1.14 - 0.02], [Math.sin(a) * 1.10, y + 0.17, Math.cos(a) * 1.09 - 0.02], 0.035, 0.035, M.tie, 0.03); }
      }
      break;
    }
    case 'turban': {
      none(); const W = M.scarf; F.add(4, [0, 0.36, -0.06], { r: [1.09, 0.93, 1.06], c: [0, -0.02, 0], m: W, q: DOWN });
      for (let i = 0; i < 5; i++) { const t = i / 4, wide = 1.10 - 0.16 * t * t; for (const k of i % 2 ? [1, -1] : [-1, 1]) F.strand([k * wide, 0.13 + 0.15 * i, -0.10 - 0.05 * i], [k * wide * 0.86, 0.40 + 0.19 * i, 1.30 - 0.42 * t], [k * -0.13, 0.66 + 0.155 * i, 1.00 - 0.52 * t * t], 0.155 - 0.01 * i, 0.125, W, 0.010, 0.75, norm([k * 0.5, 0.2 + t * 0.7, 0.8 - 0.4 * t]), 0); }
      F.ball([0, 1.12, -0.10], [0.74, 0.26, 0.72], W, 0.03);
      if (p.beard) F.mirror((k) => F.ball([k * 0.88, 0.02, 0.18], [0.10, 0.22, 0.14], H, 0.06));
      break;
    }
    case 'hijab': none(); s.scarf = 1; break;
  }
  if (p.more.includes('flower')) { const c = add(on(40, 58, 0.30), [0.05, 0, 0.1]); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; F.ball(add(c, [Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0.02]), [0.095, 0.095, 0.05], M.tie, 0.01); } F.ball(add(c, [0, 0, 0.05]), 0.065, M.gold); }
}

// ---- clothes
function clothes(F) {
  const { p, neck: n } = F, s = F.scene, [w, h, y] = F.body, top = y + h * 0.62 + 0.36, c = (...a) => F.chest(...a), C = M.cloth, D = M.cloth2;
  F.strand([0, -0.75, -0.06], [0, -1.1, -0.08], [0, top - 0.12, -0.10], n, n * 1.12, M.skin, 0.12);
  const ring = (r, yy, th, m, tall = 1) => F.add(2, [0, yy, -0.08], { r: [r, r * 0.98, tall], r0: th, m, b: 0.03 });
  const button = (yy, m = M.white) => F.ball(c(0, yy, 0.02), [0.042, 0.042, 0.022], m);
  const collar = (m, k = 1) => F.mirror((q) => { F.strand([q * n * 0.95, top + 0.02, 0.02], [q * n * 0.9, top - 0.02, 0.36], c(q * 0.06, top - 0.22, 0.05), 0.085, 0.05, m, 0.02, 0.55, [q * 0.5, 0.3, 0.8]); F.strand([q * n * 1.0, top - 0.02, 0.16], c(q * 0.44, top - 0.13, 0.09), c(q * 0.41 * k, top - 0.42, 0.04), 0.135, 0.04, m, 0.03, 0.40, [0, 0.35, 0.93]); });
  switch (p.wear) {
    case 'tee': ring(n * 1.32, top - 0.05, 0.055, C); break;
    case 'stripes': s.pattern[0] = 1; s.pattern[1] = 3.4; ring(n * 1.32, top - 0.05, 0.055, D); break;
    case 'flowers': s.pattern[0] = 3; collar(C); button(top - 0.42, M.extra); button(top - 0.70, M.extra); break;
    case 'shirt': collar(C); F.strand(c(0, top - 0.2, 0.0), c(0, top - 0.5, 0.012), c(0, y - 0.1, 0.0), 0.065, 0.065, C, 0.02, 0.35, [0, 0, 1]); button(top - 0.40); button(top - 0.66); break;
    case 'kurta': ring(n * 1.18, top + 0.03, 0.05, C, 2.4); F.strand(c(0, top - 0.12, 0.0), c(0, top - 0.4, 0.012), c(0, y - 0.1, 0.0), 0.085, 0.085, M.extra, 0, 0.35, [0, 0, 1]); ring(n * 1.18, top + 0.075, 0.03, M.extra); button(top - 0.24, M.gold); button(top - 0.44, M.gold); button(top - 0.64, M.gold); break;
    case 'knit': s.pattern[0] = 4; ring(n * 1.24, top + 0.05, 0.105, C, 1.6); ring(n * 1.32, top - 0.06, 0.10, C); break;
    case 'jacket': s.kind = 1; F.mirror((q) => { F.strand([q * n * 1.1, top + 0.03, -0.12], [q * n * 1.35, top + 0.02, 0.30], c(q * 0.24, top - 0.42, 0.05), 0.12, 0.07, C, 0.03, 0.6, [q * 0.35, 0.2, 0.9]); F.strand(c(q * 0.25, top - 0.40, 0.03), c(q * 0.31, top - 0.6, 0.04), c(q * 0.42, y - 0.2, 0.03), 0.065, 0.065, C, 0.03, 0.6, [0, 0, 1]); }); ring(n * 1.24, top - 0.06, 0.05, D); break;
    case 'hoodie': F.mirror((q) => { F.strand([q * 0.10, top + 0.02, -0.58], [q * 1.02, top + 0.22, -0.42], [q * 0.58, top - 0.04, 0.28], 0.21, 0.17, C, 0.06); F.strand([q * 0.60, top - 0.02, 0.24], [q * 0.44, top - 0.10, 0.52], c(q * 0.05, top - 0.34, 0.05), 0.165, 0.09, C, 0.05); F.strand(c(q * 0.17, top - 0.30, 0.09), c(q * 0.19, top - 0.5, 0.08), c(q * 0.17, top - 0.72, 0.05), 0.022, 0.022, M.white, 0); F.ball(c(q * 0.17, top - 0.74, 0.05), 0.034, M.white); }); ring(n * 1.22, top - 0.06, 0.05, M.white); break;
    case 'dungarees': ring(n * 1.32, top - 0.05, 0.055, C); F.mirror((q) => { F.strand([q * 0.50, top - 0.18, -0.15], c(q * 0.52, top - 0.26, 0.10), c(q * 0.40, top - 0.66, 0.05), 0.105, 0.105, M.extra, 0.02, 0.4, [0, 0.4, 0.9]); F.ball(c(q * 0.40, top - 0.62, 0.09), [0.055, 0.055, 0.03], M.gold); }); F.add(3, [0, top - 1.02, c(0, top - 0.8)[2] - 0.05], { r: [0.52, 0.42, 0.14], r0: 0.08, m: M.extra, b: 0.02, q: spin([1, 0, 0], -8) }); break;
    case 'saree': s.kind = 2; s.pattern[0] = 2; ring(n * 1.55, top - 0.12, 0.045, C); for (let i = 0; i < 9; i++) { const a = -1.15 + (2.3 * i) / 8; F.ball([Math.sin(a) * n * 1.32, top - 0.10 - 0.10 * Math.cos(a), -0.06 + Math.cos(a) * (n * 1.32 + 0.10)], 0.042, M.gold, 0.005); } break;
  }
}

const P = (age, skin, hair, style, wear, colour, bg, rest = {}) => ({ age, skin, hair, style, wear, colour, bg, more: [], ...rest });
export const PEOPLE = {
  'child-f1': P('child', 'c', 'black', 'pigtails', 'dungarees', '#ffe27a', '#ff9e3d', { extra: '#3a7bd5', tie: '#ff4f7b', mouth: 'open', more: ['lashes'] }),
  'child-f2': P('child', 'e', 'black', 'curly', 'stripes', '#e2466f', '#35b5a7', { more: ['flower', 'happy'], tie: '#ff8fb3', mouth: 'open' }),
  'child-f3': P('child', 'a', 'auburn', 'braids', 'tee', '#7a57d1', '#ffc83d', { tie: '#35c5b5', more: ['freckles', 'lashes'] }),
  'child-f4': P('child', 'b', 'brown', 'bob', 'hoodie', '#1fae8f', '#f0668a', { more: ['glasses', 'lashes'], frame: '#c2375c' }),
  'child-f5': P('child', 'd', 'black', 'bun', 'kurta', '#ff7b2e', '#5a7be0', { tie: '#fffdf2', extra: '#ffd98a', more: ['bindi', 'lashes'], mouth: 'open' }),
  'child-m1': P('child', 'c', 'black', 'spiky', 'stripes', '#2f8de4', '#ffb52e', { mouth: 'open' }),
  'child-m2': P('child', 'e', 'black', 'crop', 'hoodie', '#f0533a', '#3dbd8b', { more: ['happy'], mouth: 'open' }),
  'child-m3': P('child', 'a', 'blond', 'curly', 'dungarees', '#fff1c9', '#ff7f6b', { extra: '#28809e', more: ['freckles'] }),
  'child-m4': P('child', 'b', 'brown', 'cap', 'tee', '#ffb01f', '#4a8fe8', { tie: '#e23d4b', mouth: 'smirk', more: ['wink'] }),
  'child-m5': P('child', 'd', 'black', 'side', 'shirt', '#3f9e5a', '#b06be0', { more: ['square'], frame: '#24304a' }),
  'teen-f1': P('teen', 'c', 'black', 'long', 'hoodie', '#ef5d8f', '#2fa8a0', { more: ['lashes'] }),
  'teen-f2': P('teen', 'b', 'pink', 'bob', 'jacket', '#2b2f45', '#ffb03a', { more: ['lashes', 'wink'], mouth: 'smirk', brow: 'brown' }),
  'teen-f3': P('teen', 'e', 'black', 'afro', 'tee', '#ffc02e', '#d6456f', { more: ['lashes', 'earrings'], mouth: 'open' }),
  'teen-f4': P('teen', 'd', 'black', 'ponytail', 'stripes', '#e8493f', '#4f7fe6', { tie: '#ffd34d', more: ['lashes'], mouth: 'open' }),
  'teen-f5': P('teen', 'a', 'black', 'hijab', 'tee', '#25758c', '#ff9a55', { tie: '#3aa79a', more: ['lashes'] }),
  'teen-m1': P('teen', 'c', 'black', 'quiff', 'jacket', '#a8323a', '#38a5c9', { second: '#f7f3e8', mouth: 'smirk' }),
  'teen-m2': P('teen', 'e', 'black', 'curly', 'hoodie', '#5b4fd6', '#ffb330', { more: ['headphones'], extra: '#ff5d3a' }),
  'teen-m3': P('teen', 'a', 'red', 'beanie', 'tee', '#3c4a63', '#46b98a', { tie: '#ef7a2f', more: ['freckles'] }),
  'teen-m4': P('teen', 'b', 'brown', 'messy', 'shirt', '#2f79d0', '#f26d6d', { more: ['glasses'], mouth: 'open' }),
  'teen-m5': P('teen', 'd', 'black', 'cap', 'stripes', '#1f9d7a', '#8a63d8', { tie: '#2b3048', mouth: 'open' }),
  'adult-f1': P('adult', 'd', 'black', 'jasmine', 'saree', '#c2264f', '#2c9c94', { second: '#f0a72e', more: ['bindi', 'earrings', 'lashes', 'lips'] }),
  'adult-f2': P('adult', 'a', 'auburn', 'wavy', 'shirt', '#2d8f86', '#ff9b52', { more: ['lashes', 'lips'] }),
  'adult-f3': P('adult', 'f', 'black', 'bun', 'jacket', '#d9902a', '#5c6fdd', { second: '#fff3dc', tie: '#d9902a', more: ['earrings', 'lashes'], mouth: 'open' }),
  'adult-f4': P('adult', 'c', 'brown', 'hijab', 'knit', '#8e3b68', '#ffc24a', { tie: '#b5446e', more: ['lashes', 'lips', 'square'] }),
  'adult-f5': P('adult', 'b', 'black', 'long', 'knit', '#384a7d', '#e8607d', { more: ['shades', 'lips'], mouth: 'smirk' }),
  'adult-m1': P('adult', 'd', 'black', 'side', 'shirt', '#f3ecd9', '#2f8fae', { beard: 'moustache', more: ['tilak'] }),
  'adult-m2': P('adult', 'c', 'black', 'turban', 'kurta', '#37587f', '#ff9a3f', { tie: '#d1383f', extra: '#e8c884', beard: 'full' }),
  'adult-m3': P('adult', 'a', 'auburn', 'side', 'flowers', '#22b8c4', '#4a90e2', { second: '#ef3f86', extra: '#a77be0', beard: 'full' }),
  'adult-m4': P('adult', 'f', 'black', 'shaved', 'tee', '#f0b32c', '#7a5bd3', { beard: 'goatee', mouth: 'open' }),
  'adult-m5': P('adult', 'b', 'plum', 'quiff', 'jacket', '#4a4350', '#ef8a7a', { second: '#8b6a66', beard: 'short', more: ['glasses'], frame: '#7a3a50', mouth: 'open' }),
  'elder-f1': P('elder', 'd', 'grey', 'bun', 'saree', '#7a3fa0', '#ffb84a', { second: '#e8c46b', tie: '#7a3fa0', more: ['bindi', 'earrings', 'glasses'] }),
  'elder-f2': P('elder', 'a', 'white', 'set', 'knit', '#d5627f', '#4aa3b8', { more: ['earrings'], mouth: 'open' }),
  'elder-f3': P('elder', 'e', 'grey', 'afro', 'shirt', '#ff8f3a', '#4f8fd9', { more: ['glasses'] }),
  'elder-f4': P('elder', 'c', 'white', 'jasmine', 'saree', '#1f8f6f', '#e96a6a', { second: '#f3d9a4', more: ['bindi', 'happy'] }),
  'elder-f5': P('elder', 'b', 'grey', 'bob', 'jacket', '#4a4f73', '#6cc0a2', { second: '#ffe6ea', extra: '#4fc3f7', more: ['aid', 'lashes'] }),
  'elder-m1': P('elder', 'd', 'white', 'bald', 'shirt', '#f2efe4', '#3d9a8f', { beard: 'moustache', more: ['glasses'] }),
  'elder-m2': P('elder', 'c', 'white', 'turban', 'kurta', '#e9ddc0', '#5a86d8', { tie: '#ef9a2d', extra: '#b5793a', beard: 'long' }),
  'elder-m3': P('elder', 'a', 'grey', 'side', 'knit', '#3c6b54', '#ff9f5a', { more: ['square'] }),
  'elder-m4': P('elder', 'f', 'grey', 'crop', 'jacket', '#7d2f3a', '#ffc857', { second: '#f4f0e4', beard: 'short', more: ['happy'], mouth: 'open' }),
  'elder-m5': P('elder', 'b', 'white', 'cap', 'stripes', '#2f6fb3', '#e2607a', { tie: '#4b5a6d', beard: 'long' }),
};

const only = flag('--only')?.split(',');
const jobs = Object.entries(PEOPLE).map(([id, p], i) => {
  if (only && !only.includes(id)) return null;
  const F = new Figure({ ...p, sex: id.split('-')[1][0] }, i);
  face(F); clothes(F); hair(F); if (p.beard) beard(F);
  return F.finish(id, i);
}).filter(Boolean);
const N = quick ? 200 : 512, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'avatars-'));
fs.writeFileSync(path.join(tmp, 'jobs.json'), JSON.stringify({ size: N, passes: quick ? 14 : 44, jobs }));
execFileSync('swift', [path.join(HERE, 'render.swift'), path.join(tmp, 'jobs.json'), tmp], { stdio: 'inherit' });
const made = [];
if (!quick) fs.mkdirSync(OUT, { recursive: true });
for (const { id } of jobs) {
  const raw = sharp(fs.readFileSync(path.join(tmp, `${id}.rgb`)), { raw: { width: N, height: N, channels: 3 } });
  const pic = quick ? await raw.median(3).webp({ quality: 90 }).toBuffer() : await raw.resize(SIZE, SIZE, { kernel: 'lanczos3' }).webp({ quality: 86, effort: 6, smartSubsample: true }).toBuffer();
  if (!quick) fs.writeFileSync(path.join(OUT, `${id}.webp`), pic);
  made.push(pic);
}
fs.rmSync(tmp, { recursive: true });
console.log(`${made.length} portraits, ${Math.round(made.reduce((n, m) => n + m.length, 0) / 1024)} KB`);
const sheet = flag('--sheet');
if (sheet) {
  const cols = Math.min(made.length, Number(flag('--cols') ?? 5)), w = Number(flag('--width') ?? 260), rows = Math.ceil(made.length / cols);
  await sharp({ create: { width: cols * (w + 8) + 8, height: rows * (w + 8) + 8, channels: 3, background: '#0b1f24' } })
    .composite(await Promise.all(made.map(async (m, i) => ({ input: await sharp(m).resize(w, w).toBuffer(), left: 8 + (i % cols) * (w + 8), top: 8 + Math.floor(i / cols) * (w + 8) })))).jpeg({ quality: 90 }).toFile(sheet);
}
