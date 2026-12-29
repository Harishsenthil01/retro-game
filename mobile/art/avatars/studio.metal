// The studio: shapes that melt into each other like clay, and light that bounces between them (a small path tracer).
#include <metal_stdlib>
using namespace metal;

struct Prim { float4 a, b, c, d, e; }; // a: centre or start, kind | b: size or bend | c: end, flatness | d: r0, r1, blend, material | e: turn (quaternion) or flat side
struct Scene {
  float4 colour[16];   // rgb, roughness, by material
  float4 headA, headB; // half width, height, depth of skull and jaw; w: how high they sit
  float4 hair;         // thickness, front line, side line, back line
  float4 hair2;        // bumps: height, how many | side parting | on
  float4 beard;        // thickness, line, on, length
  float4 body;         // shoulders: half width, height, y | kind of clothes
  float4 pattern;      // kind, scale | cheeks | wrinkles
  float4 bg0, bg1;     // the background, light and dark | bg0.w: only where something is, white on black, to cut the figure out
  float4 cam;          // y, distance, half height of the picture, look
  float4 mouth;        // y, open?, half width, height
  float4 more;         // second colour from here, scarf on, neck, seed
  int4 n;              // shapes, holes, samples, size
};

constant int SKIN = 0, HAIR = 1, CLOTH = 3, CLOTH2 = 4, MOUTH = 5, SCARF = 13;

static float3 turn(float4 q, float3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
static float smin(float a, float b, float k) { if (k <= 0.0) return min(a, b); float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
static float smax(float a, float b, float k) { return -smin(-a, -b, k); }
static float ell(float3 p, float3 r) { float k0 = length(p / r), k1 = length(p / (r * r)); return k1 > 0 ? k0 * (k0 - 1.0) / k1 : -min(r.x, min(r.y, r.z)); }
static float3 bez(float3 a, float3 b, float3 c, float t) { float u = 1 - t; return u * u * a + 2 * u * t * b + t * t * c; }

/** A strand: thick at the start, thin at the end, bent, and flat if it should be. */
static float strand(float3 p, thread const Prim& s) {
  float3 A = s.a.xyz, B = s.b.xyz, C = s.c.xyz;
  float best = 1e9, t = 0;
  for (int i = 0; i <= 6; i++) { float u = i / 6.0; float3 v = p - bez(A, B, C, u); float d = dot(v, v); if (d < best) { best = d; t = u; } }
  float3 ab = B - A, bc = C - B, dd = bc - ab;
  for (int i = 0; i < 3; i++) { float3 q = bez(A, B, C, t) - p, v = 2 * (ab + t * dd), w = 2 * dd; float g = dot(q, v), h = dot(v, v) + dot(q, w); t = clamp(t - g / max(h, 1e-4), 0.0, 1.0); }
  float3 v = p - bez(A, B, C, t);
  float f = s.c.w; // 1: round; smaller: flat towards e
  if (f < 0.999) { float x = dot(v, s.e.xyz); v += s.e.xyz * x * (1.0 / f - 1.0); }
  float r = mix(s.d.x, s.d.y, t * t * (3 - 2 * t)) * (s.e.w > 0.5 ? sqrt(max(0.02, min(1.0, 4.0 * (t * 0.92 + 0.06)))) : 1.0);
  return (length(v) - r) * (f < 0.999 ? max(f, 0.45) : 1.0);
}
static float shape(float3 p, thread const Prim& s) {
  int kind = int(s.a.w);
  if (kind == 1) return strand(p, s);
  float3 q = turn(float4(-s.e.xyz, s.e.w), p - s.a.xyz);
  if (kind == 0) return ell(q, s.b.xyz);
  if (kind == 2) { q.xz /= s.b.xy; float2 w = float2(length(q.xz) - 1.0, 0); w.x *= min(s.b.x, s.b.y); return length(float2(w.x, q.y / s.b.z)) * min(1.0, s.b.z) - s.d.x; } // ring in the xz plane
  if (kind == 3) { float3 d = abs(q) - s.b.xyz + s.d.x; return length(max(d, 0.0)) + min(max(d.x, max(d.y, d.z)), 0.0) - s.d.x; }
  if (kind == 4) { float d = ell(q, s.b.xyz); return smax(d, q.y - s.c.y, 0.03); } // cut off above
  if (kind == 5) { float2 e = s.b.xy; float2 w = abs(q.xy); float sq = pow(pow(w.x / e.x, 3.2) + pow(w.y / e.y, 3.2), 1.0 / 3.2) - 1.0; return length(float2(sq * min(e.x, e.y), q.z)) - s.d.x; } // frame of glasses
  return 1e5;
}

static float head(float3 p, constant Scene& s) {
  float a = ell(p - float3(0, s.headA.w, 0), s.headA.xyz), b = ell(p - float3(0, s.headB.w, 0.06), s.headB.xyz);
  return smin(a, b, 0.42);
}
static float hash(float3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
static float bumps(float3 p) { float3 i = floor(p), f = fract(p); f = f * f * (3 - 2 * f); float r = 0; for (int k = 0; k < 8; k++) { float3 o = float3(k & 1, (k >> 1) & 1, k >> 2); r += hash(i + o) * mix(1 - f.x, f.x, o.x) * mix(1 - f.y, f.y, o.y) * mix(1 - f.z, f.z, o.z); } return r; }

/** The hair on the scalp: a shell of the head, above a line that goes from the forehead over the ears to the neck. */
static float scalp(float3 p, float h, constant Scene& s) {
  float phi = atan2(abs(p.x), p.z) / M_PI_F; // 0 front, 1 back
  float line = mix(s.hair.y, s.hair.z, smoothstep(0.2, 0.40, phi));
  line = mix(line, s.hair.w, smoothstep(0.46, 0.66, phi));
  line += 0.09 * cos(p.x * 5.0 + s.hair2.z * 2.0) * (1 - smoothstep(0.1, 0.3, phi)) * s.hair2.z;
  float d = h - s.hair.x * mix(0.55, 1.0, smoothstep(-0.1, 0.7, p.y));
  if (s.hair2.x > 0 && d < 0.3) d -= s.hair2.x * (bumps(p * s.hair2.y) - 0.35);
  return smax(d, (line - p.y) * 0.85, 0.09);
}
/** A beard: the same for the lower half of the face, with room for the mouth. */
static float beardOf(float3 p, float h, constant Scene& s) {
  float x = abs(p.x);
  float line = s.beard.y + 0.72 * smoothstep(0.56, 0.93, x) + 0.06 * smoothstep(0.25, 0.6, x) - 0.05 * (1 - smoothstep(0.0, 0.3, x));
  float d = h - s.beard.x * (0.55 + 0.75 * smoothstep(0.0, -1.0, p.y));
  d = smax(d, (p.y - line) * 0.8, 0.07);
  d = smax(d, -(p.z + 0.12), 0.1);
  float m = ell(p - float3(0, s.mouth.x - 0.01, 0.95), float3(s.mouth.z + 0.06, s.mouth.w + 0.075, 0.5));
  return smax(d, -m, 0.05);
}
static float bodyOf(float3 p, constant Scene& s) {
  float w = s.body.x, y = s.body.z;
  float d = ell(p - float3(0, y, -0.12), float3(w, s.body.y, 0.74));
  float3 q = p; q.x = abs(q.x);
  d = smin(d, ell(q - float3(w * 0.86, y - 0.12, -0.12), float3(0.42, 0.86, 0.46)), 0.34);
  return smin(d, ell(p - float3(0, y + s.body.y * 0.62, -0.1), float3(s.more.z * 1.75, 0.42, 0.46)), 0.34);
}

struct Hit { float d; int m; };
static Hit world(float3 p, constant Scene& s, device const Prim* prims, device const float4* balls) {
  float dm[16]; for (int i = 0; i < 16; i++) dm[i] = 1e4;
  float h = head(p, s);
  dm[SKIN] = h;
  if (s.hair2.w > 0.5) dm[HAIR] = scalp(p, h, s);
  if (s.beard.z > 0.5) dm[HAIR] = smin(dm[HAIR], beardOf(p, h, s), 0.05);
  float body = bodyOf(p, s);
  dm[CLOTH] = body;
  int kind = int(s.body.w);
  if (kind == 1) { float v = abs(p.x) - 0.10 - max(0.0, -1.42 - p.y) * 0.30; dm[CLOTH2] = body + 0.03; dm[CLOTH] = smax(body, -min(v, p.z > 0 ? 1e3 : -1e3) * 0.9 * (p.z > 0 ? 1.0 : -1.0), 0.04); if (p.z > 0) dm[CLOTH] = smax(body, -v * 0.9, 0.04); else dm[CLOTH] = body; } // open in front
  if (kind == 2) { float g = (p.x * 0.72 + (p.y + 2.02) * 0.70); dm[CLOTH2] = smax(body - 0.055, -g * 0.9 - 0.02, 0.05); } // laid over one shoulder
  if (s.more.y > 0.5) { // a scarf round head and neck
    float open = ell(p - float3(0, s.headA.w - 0.20, 0.9), float3(0.76, 0.96, 0.95));
    float wrap = smin(h - 0.15, ell(p - float3(0, -1.25, -0.02), float3(0.86, 0.62, 0.72)), 0.45);
    wrap = smin(wrap, ell(p - float3(0, -1.95, -0.05), float3(1.32, 0.56, 0.84)), 0.40);
    wrap -= 0.018 * sin(p.y * 9.0 + p.x * 7.0 + sin(p.x * 3.0) * 1.5) * smoothstep(-0.55, -1.1, p.y);
    dm[SCARF] = smax(wrap, -open, 0.09);
  }
  for (int i = 0; i < s.n.x; i++) {
    Prim q = prims[i]; int m = int(q.d.w);
    if (length(p - balls[i].xyz) - balls[i].w > dm[m] + q.d.z + 0.05) continue; // too far away to matter
    dm[m] = smin(dm[m], shape(p, q), q.d.z);
  }
  for (int i = 0; i < s.n.y; i++) { Prim q = prims[s.n.x + i]; float c = shape(p, q); dm[SKIN] = smax(dm[SKIN], -c, q.d.z); dm[HAIR] = q.d.w > 0.5 ? smax(dm[HAIR], -c, 0.03) : dm[HAIR]; }
  Hit r = { 1e4, 0 };
  for (int i = 0; i < 16; i++) if (dm[i] < r.d) { r.d = dm[i]; r.m = i; }
  return r;
}

static uint next(thread uint& x) { x ^= x << 13; x ^= x >> 17; x ^= x << 5; return x; }
static float rnd(thread uint& x) { return float(next(x) & 0xffffff) / 16777216.0; }
static bool march(float3 o, float3 d, float far, constant Scene& s, device const Prim* a, device const float4* b, thread float3& p, thread int& m, int steps) {
  float t = 0; Hit h = { 1e4, 0 };
  for (int i = 0; i < steps; i++) { p = o + d * t; h = world(p, s, a, b); if (h.d < 0.0012 * (1 + t * 0.05)) { m = h.m; return true; } t += h.d * 0.82; if (t > far) return false; }
  m = h.m; return h.d < 0.03; // out of steps close to something: it is there
}
static float3 normalAt(float3 p, constant Scene& s, device const Prim* a, device const float4* b) {
  const float e = 0.0035; const float3 k0 = float3(1, -1, -1), k1 = float3(-1, -1, 1), k2 = float3(-1, 1, -1), k3 = float3(1, 1, 1);
  return normalize(k0 * world(p + k0 * e, s, a, b).d + k1 * world(p + k1 * e, s, a, b).d + k2 * world(p + k2 * e, s, a, b).d + k3 * world(p + k3 * e, s, a, b).d);
}
static float3 dome(float3 d, constant Scene& s) { float3 c = mix(float3(0.50, 0.46, 0.50), float3(1.0, 1.0, 1.04), smoothstep(-0.5, 0.85, d.y)); c += 1.3 * smoothstep(0.80, 0.97, dot(d, normalize(float3(-0.62, 0.52, 0.58)))); return c * 0.66 + min(s.bg0.rgb, float3(0.8)) * 0.07; }

/** What colour a spot has: patterns on clothes, red cheeks and nose, dark inside the mouth. */
static float4 paint(float3 p, int m, constant Scene& s) {
  float4 c = s.colour[m];
  if (m == SKIN) {
    float red = 0;
    for (int i = -1; i <= 1; i += 2) red += exp(-dot(p - float3(i * 0.55, -0.26, 0.72), p - float3(i * 0.55, -0.26, 0.72)) * 11.0);
    red = red * s.pattern.z + 0.45 * s.pattern.z * exp(-dot(p - float3(0, -0.14, 1.02), p - float3(0, -0.14, 1.02)) * 40.0);
    c.rgb = mix(c.rgb, c.rgb * float3(1.02, 0.55, 0.52) + float3(0.10, 0, 0.005), clamp(red, 0.0, 0.8));
    if (s.mouth.y > 0.5 && ell(p - float3(0, s.mouth.x, 0.9), float3(s.mouth.z + 0.012, s.mouth.w + 0.012, 0.6)) < 0 && p.z < 1.0) { float f = head(p, s); if (f < -0.018) c = float4(0.26, 0.035, 0.05, 0.5); }
  }
  if (m == CLOTH || (m == CLOTH2 && int(s.body.w) == 2)) {
    int k = int(s.pattern.x);
    if (k == 1 && m == CLOTH) { if (fract(p.y * s.pattern.y) < 0.42) c.rgb = s.colour[CLOTH2].rgb; }
    if (k == 2 && m == CLOTH2) { float g = p.x * 0.72 + (p.y + 2.02) * 0.70; if (g < 0.10) c = float4(0.86, 0.60, 0.16, 0.32); else { float2 q = fract(float2(p.x + p.y, p.y - p.x) * 2.6) - 0.5; if (length(q) < 0.10) c.rgb = float3(0.95, 0.76, 0.34); } }
    if (k == 3 && m == CLOTH) { // flowers
      float2 q = p.xy * 2.1; float2 id = floor(q); float2 f = fract(q) - 0.5; float r1 = hash(float3(id, 3)), r2 = hash(float3(id, 7)); f -= (float2(r1, r2) - 0.5) * 0.35; float an = atan2(f.y, f.x) + r1 * 6.28; float l = length(f); float petal = 0.24 + 0.10 * cos(an * 5.0);
      if (l < petal) c.rgb = r2 < 0.4 ? float3(1.0, 0.97, 0.92) : s.colour[CLOTH2].rgb; if (l < 0.07) c.rgb = float3(1.0, 0.78, 0.2);
    }
    if (k == 4 && m == CLOTH) c.rgb *= 0.90 + 0.12 * smoothstep(-0.4, 0.6, sin(p.x * 26.0));
  }
  return c;
}

kernel void render(texture2d<float, access::read_write> out [[texture(0)]], constant Scene& s [[buffer(0)]], device const Prim* prims [[buffer(1)]], device const float4* balls [[buffer(2)]], constant uint& pass [[buffer(3)]], uint2 id [[thread_position_in_grid]]) {
  uint seed = (id.x * 1973 + id.y * 9277 + pass * 26699 + uint(s.more.w) * 7919) | 1; for (int i = 0; i < 4; i++) next(seed);
  float N = float(s.n.w);
  float3 sum = 0;
  for (int k = 0; k < s.n.z; k++) {
    float2 uv = (float2(id) + float2(rnd(seed), rnd(seed))) / N * 2 - 1; uv.y = -uv.y;
    float3 eye = float3(0, s.cam.x + 0.35, s.cam.y), aim = float3(0, s.cam.w, 0);
    float3 f = normalize(aim - eye), r = normalize(cross(f, float3(0, 1, 0))), u = cross(r, f);
    float3 o = eye, d = normalize(f * s.cam.y + (r * uv.x + u * uv.y) * s.cam.z);
    float3 light = 0, thr = 1;
    for (int b = 0; b < 4; b++) {
      float3 p; int m = 0;
      bool hit = march(o, d, 14.0, s, prims, balls, p, m, b == 0 ? 160 : 90);
      if (s.bg0.w > 0.5) { light = float3(hit ? 1 : 0); break; }
      if (!hit) {
        if (b == 0) { float g = length(uv - float2(-0.1, 0.25)); light += mix(s.bg0.rgb, s.bg1.rgb, smoothstep(0.1, 1.45, g)); } else light += thr * dome(d, s);
        break;
      }
      float3 n = normalAt(p, s, prims, balls);
      if (dot(n, d) > 0) n = -n;
      float4 c = paint(p, m, s);
      float3 q = p + n * 0.006;
      // Two lamps with soft edges, in front; and two behind, which draw a bright rim.
      const float4 lamp[4] = { float4(-3.4, 4.4, 5.6, 1.9), float4(4.6, 1.2, 5.2, 1.6), float4(3.9, 3.2, -3.4, 1.2), float4(-4.2, 2.2, -3.2, 1.2) };
      const float3 shine[4] = { float3(2.35, 2.22, 2.08), float3(0.42, 0.46, 0.56), float3(1.55, 1.45, 1.42), float3(1.0, 1.08, 1.3) };
      float fres = 0.04 + 0.96 * pow(1 - max(0.0, dot(n, -d)), 5.0); float gloss = 1 - c.w;
      for (int i = 0; i < 4; i++) {
        if (b > 0 && i > 0) break; // one lamp is enough for light that has bounced
        float3 j = float3(rnd(seed), rnd(seed), rnd(seed)) * 2 - 1; float3 to = lamp[i].xyz + normalize(j + 1e-4) * lamp[i].w * pow(length(j) / 1.733, 0.5) - q; float far = length(to); to /= far;
        float nl = dot(n, to); float wrap = m == SKIN ? 0.28 : 0.0;
        if (nl <= -wrap) continue;
        float3 pp; int mm; bool shade = march(q + n * 0.01, to, far, s, prims, balls, pp, mm, 56);
        float3 lit = shade ? float3(0) : float3(max(nl, 0.0));
        if (m == SKIN) { float w = clamp((nl + wrap) / (1 + wrap), 0.0, 1.0); lit = mix(lit, float3(w) * float3(1.0, 0.62, 0.50) * (shade ? 0.35 : 1.0), 0.34); } // light goes a little way under the skin
        light += thr * c.rgb * shine[i] * lit * 0.78;
        if (!shade && nl > 0) { float3 hv = normalize(to - d); float e = mix(12.0, 520.0, gloss * gloss); light += thr * shine[i] * pow(max(dot(n, hv), 0.0), e) * (e + 8) * 0.0115 * (0.10 + 0.9 * fres) * nl * (0.35 + gloss); }
      }
      // And onwards: once off the surface like a mirror, otherwise in any direction.
      float z = rnd(seed) * 2 - 1, an = rnd(seed) * 2 * M_PI_F; float3 any = normalize(n + float3(sqrt(1 - z * z) * float2(cos(an), sin(an)), z) * 0.999);
      float mirror = clamp(fres * (0.25 + gloss), 0.0, 0.9) * (m == SKIN ? 0.25 : 1.0); // skin hardly mirrors
      if (rnd(seed) < mirror) { d = normalize(mix(reflect(d, n), any, c.w * c.w)); if (dot(d, n) < 0) d = any; } else { thr *= c.rgb; d = any; }
      o = p + n * 0.012;
    }
    sum += min(light, 5.0);
  }
  float4 was = pass == 0 ? float4(0) : out.read(id);
  out.write(was + float4(sum, float(s.n.z)), id);
}
