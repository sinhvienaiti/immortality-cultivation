/**
 * Bakes the painted damage digits into one atlas and writes their boxes for the view.
 *   node scripts/art/damage-digits-atlas.mjs [--art=<art-src/ui>] [--public=<public/assets/immortality-cultivation>] [--preview=<png>]
 *
 * Sources: art-src/ui/damage-digits-v1/so-kiem-khi.png and so-kim-van.png (owner approved 27/12/2026), art-src/ui/ink-strike-v1,
 * art-src/ui/popup-brush-kit-v1/orn-title-swash-a.v1.png (alpha only) and Kenney's CC0 star_07 (public ui/typing-fx).
 *
 * Texels, straight alpha (the texture premultiplies at upload):
 *   sword set   R tone of the painted face (0 deep facet, 1 white facet), G face mask, A digit with its ink edge
 *   gold set    RGB painted colour, A digit with its edge
 *   mask cells  R, G, B three separate strokes, A = 1
 * Signs are cut from the painted "1": its blade cross-section is laid along each stroke, lit from the same side.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const ART = arg("art", "art-src/ui");
const PUB = arg("public", "public/assets/immortality-cultivation");
const W = 2048, H = 1024, ROW = 254, PAD = 12, SCALE = 230 / 360;

function read(file) {
  const id = spawnSync("magick", ["identify", "-format", "%w %h", file], { encoding: "utf8" });
  if (id.status) throw Error(id.stderr);
  const [w, h] = id.stdout.split(" ").map(Number);
  const r = spawnSync("magick", [file, "-colorspace", "sRGB", "-alpha", "on", "-depth", "8", "rgba:-"], { maxBuffer: 1 << 28 });
  if (r.status) throw Error(String(r.stderr));
  return { w, h, d: Float32Array.from(r.stdout, (v) => v / 255) };
}
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

/** Magenta key. The key's share is min(R,B)-G, which no digit colour reaches. */
function key(img) {
  const { w, h, d } = img, out = new Float32Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
    const k = clamp((Math.min(r, b) - g - 0.06) / 0.86), a = 1 - k;
    out[i * 4 + 3] = a < 0.02 ? 0 : a;
    if (a >= 0.02) { out[i * 4] = clamp((r - k) / a); out[i * 4 + 1] = clamp(g / a); out[i * 4 + 2] = clamp((b - k) / a); }
  }
  return { w, h, d: out };
}
/** Sword digits: navy edge against face by green; tone spread to the painted range. */
function swordChannels(img) {
  const { w, h, d } = img, out = new Float32Array(d.length);
  for (let i = 0; i < w * h; i++) {
    const g = d[i * 4 + 1], a = d[i * 4 + 3], face = smooth(0.17, 0.36, g) * a;
    out[i * 4] = clamp((g - 0.36) / 0.62); out[i * 4 + 1] = face; out[i * 4 + 3] = a;
  }
  // Under the edge the tone takes its neighbours' value, so filtering never drags dark rims into the face.
  for (let pass = 0; pass < 6; pass++) {
    const src = out.slice();
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (src[i * 4 + 1] > 0.85) continue;
      let s = 0, n = 0;
      for (const j of [i - 1, i + 1, i - w, i + w]) { const m = src[j * 4 + 1] + 0.001 * (pass > 0); s += src[j * 4] * m; n += m; }
      if (n > 0.02) out[i * 4] = mix(s / n, src[i * 4], src[i * 4 + 1] ** 2);
    }
  }
  return { w, h, d: out };
}
/** Area resample of premultiplied texels from a source rectangle into a new w × h picture. */
function resample(img, sx, sy, sw, sh, w, h, own = { x: 0, y: 0, w: img.w, h: img.h }) {
  const out = new Float32Array(w * h * 4), nx = Math.max(2, Math.ceil((sw / w) * 2)), ny = Math.max(2, Math.ceil((sh / h) * 2));
  const at = (x, y, c) => (x < own.x || y < own.y || x >= own.x + own.w || y >= own.y + own.h ? 0 : img.d[(y * img.w + x) * 4 + c]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let R = 0, G = 0, B = 0, A = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const u = sx + ((x + (i + 0.5) / nx) * sw) / w - 0.5, v = sy + ((y + (j + 0.5) / ny) * sh) / h - 0.5;
      const x0 = Math.floor(u), y0 = Math.floor(v), fx = u - x0, fy = v - y0;
      for (const [dx, dy, m] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]]) {
        const a = at(x0 + dx, y0 + dy, 3) * m;
        A += a; R += at(x0 + dx, y0 + dy, 0) * a; G += at(x0 + dx, y0 + dy, 1) * a; B += at(x0 + dx, y0 + dy, 2) * a;
      }
    }
    const i = (y * w + x) * 4;
    if (A > 0) { out[i] = R / A; out[i + 1] = G / A; out[i + 2] = B / A; out[i + 3] = A / (nx * ny); }
  }
  return { w, h, d: out };
}
/** Tight box over alpha > 0.2. */
function bounds(img, x0 = 0, x1 = img.w, y0 = 0, y1 = img.h, c = 3) {
  let a = x1, b = x0, t = y1, u = y0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (img.d[(y * img.w + x) * 4 + c] > 0.2) { a = Math.min(a, x); b = Math.max(b, x + 1); t = Math.min(t, y); u = Math.max(u, y + 1); }
  return { x: a, y: t, w: b - a, h: u - t };
}
/** Ten digits of a sheet, rows 01234 and 56789. */
function digits(img) {
  const found = [];
  for (const [y0, y1] of [[0, 370], [370, img.h]]) {
    const cols = [];
    for (let x = 0; x < img.w; x++) { let n = 0; for (let y = y0; y < y1; y++) n += img.d[(y * img.w + x) * 4 + 3] > 0.2; cols.push(n > 0); }
    for (let x = 0; x < img.w; x++) if (cols[x]) { let e = x; while (cols[e]) e++; if (e - x > 60) found.push(bounds(img, x, e, y0, y1)); x = e; }
  }
  if (found.length !== 10) throw Error("expected ten digits, found " + found.length);
  return found;
}

// ── Signs from the painted "1" ──────────────────────────────────────────────
// Points are in digit heights, y up from the foot line. [x, y, half width] per point; every stroke tapers like a blade.
const S = 0.105, T = 0.085;
const arc = (cx, cy, rx, ry, a0, a1, w0, w1 = w0, n = 26) => Array.from({ length: n + 1 }, (_, i) => {
  const t = i / n, a = ((a0 + (a1 - a0) * t) * Math.PI) / 180, k = Math.sin(Math.PI * t);
  return [cx + rx * Math.cos(a), cy + ry * Math.sin(a), mix(mix(w0, w1, t) * 0.55, mix(w0, w1, t), Math.sqrt(k))];
});
const line = (x0, y0, x1, y1, w0, w1 = w0) => [[x0, y0, w0], [x1, y1, w1]];
// "one" stamps the whole painted 1, with its flag and foot, as a stem: [x, y, height].
const dart = (x0, y0, x1, y1, w) => Array.from({ length: 9 }, (_, i) => { const t = i / 8; return [mix(x0, x1, t), mix(y0, y1, t), w * Math.max(0.12, Math.min(1, 2.6 * Math.min(t + 0.02, 1.02 - t))) ]; });
const SIGNS = {
  K: { ones: [[0, 0, 1]], strokes: [[[0.47, 0.4, 0.03], [0.68, 0.66, 0.08], [0.86, 0.88, 0.07], [1.02, 1.1, 0.004]], [[0.55, 0.62, 0.02], [0.7, 0.42, 0.095], [0.9, 0.13, 0.11], [1.04, -0.06, 0.012]]], w: 1.1 },
  M: { ones: [[0, 0, 1], [0.62, 0, 1]], strokes: [[[0.4, 1.02, 0.01], [0.48, 0.84, 0.1], [0.6, 0.56, 0.095], [0.76, 0.16, 0.006]], [[0.74, 0.2, 0.006], [0.88, 0.58, 0.05], [1.0, 0.9, 0.05]]], w: 1.45 },
  "×": { strokes: [dart(-0.02, 0.72, 0.62, 0.06, 0.1), dart(0.04, 0.04, 0.58, 0.72, 0.09)], w: 0.66 },
  "+": { strokes: [dart(-0.06, 0.4, 0.72, 0.4, 0.1), dart(0.33, 0.02, 0.33, 0.8, 0.1)], w: 0.7 },
  "−": { strokes: [dart(-0.04, 0.4, 0.66, 0.4, 0.105)], w: 0.66 },
  ".": { strokes: [line(0.09, 0.04, 0.2, 0.19, 0.105, 0.105)], w: 0.3 },
  Block: {
    strokes: [
      line(0.12, 0.02, 0.12, 0.98, S), arc(0.12, 0.755, 0.42, 0.215, 92, -92, T), arc(0.12, 0.27, 0.5, 0.25, 92, -92, 0.1),
      line(0.86, 0.02, 0.86, 1.02, 0.09),
      arc(1.33, 0.32, 0.235, 0.29, 100, 460, 0.085, 0.085, 48),
      arc(1.98, 0.32, 0.24, 0.29, 48, 318, 0.09),
      line(2.42, 0.02, 2.42, 1.02, 0.09), line(2.48, 0.28, 2.8, 0.62, 0.045, 0.075), line(2.58, 0.38, 2.86, 0.02, 0.075, 0.09),
    ],
    w: 3.0,
  },
};
const LEAN = 0.24;
function hash(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j);
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
/** The blade of the "1": v from −1 (lit side) to 1, u from its head (0) to its foot (1). */
function blade(img, box, gold) {
  // Measured on the two sheets: axis at the head and at the foot, half width of the face.
  const [hx, hy, fx, fy, half] = gold ? [0.665, 0.3, 0.53, 0.8, 0.108] : [0.665, 0.33, 0.46, 0.74, 0.105];
  return (u, v, c) => {
    const x = box.x + (mix(hx, fx, u) + v * half * (gold ? 1.12 : 1.25)) * box.h * 0.78, y = box.y + mix(hy, fy, u) * box.h + v * 6;
    const xi = clamp(Math.floor(x), 0, img.w - 2), yi = clamp(Math.floor(y), 0, img.h - 2), a = x - xi, b = y - yi, g = (i, j) => img.d[(j * img.w + i) * 4 + c];
    return mix(mix(g(xi, yi), g(xi + 1, yi), a), mix(g(xi, yi + 1), g(xi + 1, yi + 1), a), b);
  };
}
function sign(def, tex, gold, px, src, one) {
  const edge = gold ? 0.062 : 0.058, m = 0.13;
  const ss = 2, w = Math.ceil((def.w + LEAN + m * 2) * px), h = Math.ceil((1.06 + m * 2) * px), W2 = w * ss, H2 = h * ss;
  const face = new Float32Array(W2 * H2 * 4);
  const L = [-0.62, 0.78], base = new Float32Array(W2 * H2);
  for (const [ox, oy, tall] of def.ones ?? []) {
    const k = (tall * px * ss) / one.h, img = resample(src, one.x, one.y, one.w, one.h, Math.round(one.w * k), Math.round(one.h * k), one);
    const X = Math.round((ox + m) * px * ss), Y = Math.round((1.03 + m - oy) * px * ss) - img.h;
    for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
      if (x + X < 0 || y + Y < 0 || x + X >= W2 || y + Y >= H2) continue;
      const i = (y * img.w + x) * 4, j = (y + Y) * W2 + x + X, a = img.d[i + 3];
      const f = gold ? smooth(0.36, 0.55, img.d[i]) * a : img.d[i + 1];
      if (f > face[j * 4 + 3]) { for (let c = 0; c < 3; c++) face[j * 4 + c] = img.d[i + c]; face[j * 4 + 3] = f; }
      base[j] = Math.max(base[j], a);
    }
  }
  for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
    const py = 1.03 + m - (y + 0.5) / ss / px, qx = (x + 0.5) / ss / px - m, i = (y * W2 + x) * 4;
    const px0 = qx - LEAN * py;
    for (const s of def.strokes) {
      let best = 1e9, bu = 0, bv = 0, nx = 0, ny = 0, wide = 0, len = 0, total = 0;
      for (let k = 1; k < s.length; k++) total += Math.hypot(s[k][0] - s[k - 1][0], s[k][1] - s[k - 1][1]);
      for (let k = 1; k < s.length; k++) {
        const [ax, ay, aw] = s[k - 1], [bx, by, bw] = s[k], dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy);
        // Straight strokes end on a slant, like the painted blade tips; arcs stay closed.
        const cross = ((px0 - ax) * dy - (py - ay) * dx) / l;
        let t = ((px0 - ax) * dx + (py - ay) * dy) / (l * l);
        const cut = s.length === 2 ? (cross * 0.55) / l : 0; // darts and arcs close in a point
        const inside = t >= -cut - 1e-6 && t <= 1 - cut + 1e-6, tc = clamp(t, -0.2, 1.2);
        if (s.length > 2) t = clamp(t); else if (!inside) { len += l; continue; } else t = tc;
        const d = Math.hypot(px0 - (ax + dx * t), py - (ay + dy * t)), ww = mix(aw, bw, clamp(t));
        if (d / ww < best) { best = d / ww; bu = (len + l * t) / total; bv = cross > 0 ? d / ww : -d / ww; nx = -dy / l; ny = dx / l; wide = ww; }
        len += l;
      }
      if (best >= 1.02 || !wide) continue;
      // cross > 0 is the right side of the direction of travel, so (nx, ny) points to the side v = −1.
      const lit = nx * L[0] + ny * L[1], flip = gold ? 1 : smooth(-0.3, 0.3, lit), steep = Math.abs(ny) < 0.8;
      const u = gold || steep ? clamp(1 - py) : clamp(0.15 + bu * 0.7);
      const cover = smooth(1.02, 0.94, best);
      for (let c = 0; c < 3; c++) {
        const v = mix(tex(u, clamp(-bv, -0.98, 0.98), c), tex(u, clamp(bv, -0.98, 0.98), c), flip);
        face[i + c] = mix(face[i + c], v, cover);
      }
      face[i + 3] = Math.max(face[i + 3], cover);
    }
  }
  // Ink edge: every texel within reach of the face; the reach is torn along the brush hairs (up right).
  const out = new Float32Array(W2 * H2 * 4), R = Math.ceil(edge * 1.9 * px * ss);
  const seeds = [];
  for (let y = 1; y < H2 - 1; y++) for (let x = 1; x < W2 - 1; x++) { const f = (a, b) => face[(b * W2 + a) * 4 + 3] > 0.5; if (f(x, y) && !(f(x - 1, y) && f(x + 1, y) && f(x, y - 1) && f(x, y + 1))) seeds.push(x, y); }
  const near = new Float32Array(W2 * H2).fill(1e9);
  for (let s = 0; s < seeds.length; s += 2) for (let y = Math.max(0, seeds[s + 1] - R); y < Math.min(H2, seeds[s + 1] + R + 1); y++) for (let x = Math.max(0, seeds[s] - R); x < Math.min(W2, seeds[s] + R + 1); x++) { const d = Math.hypot(x - seeds[s], y - seeds[s + 1]); if (d < near[y * W2 + x]) near[y * W2 + x] = d; }
  for (let i = 0; i < W2 * H2; i++) {
    const x = (i % W2) / ss / px, y = Math.floor(i / W2) / ss / px, along = x * 0.86 - y * 0.5, across = x * 0.5 + y * 0.86;
    const tear = gold ? 0.92 + 0.16 * noise(along * 9, across * 40) : 0.72 + 0.75 * noise(along * 6, across * 58) ** 1.6;
    const f = face[i * 4 + 3], ink = Math.max(f, base[i], smooth(1.06, 0.94, near[i] / (edge * tear * px * ss)));
    if (gold) { const E = [0.29, 0.03, 0.025]; for (let c = 0; c < 3; c++) out[i * 4 + c] = mix(E[c], face[i * 4 + c], f); }
    else { out[i * 4] = f > 0 ? face[i * 4] : 0.4; out[i * 4 + 1] = f; }
    out[i * 4 + 3] = ink;
  }
  const small = resample({ w: W2, h: H2, d: out }, 0, 0, W2, H2, w, h);
  return { img: small, foot: (1.03 + m) * px, px };
}

// ── Packing ─────────────────────────────────────────────────────────────────
const atlas = new Float32Array(W * H * 4), glyphs = {};
// First fit; the strokes own the head of the last row.
const pens = [0, 0, 0, 1168];
function put(name, img, box, foot, unit) {
  // box: the digit's own tight box inside img; the cell keeps PAD texels around it.
  const w = Math.ceil(box.w) + PAD * 2, h = ROW;
  const row = pens.findIndex((x) => x + w <= W);
  if (row < 0) throw Error("no room for " + name);
  const x0 = pens[row], y0 = row * ROW, line = 230 - 6 + PAD; // the foot line of every row
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    const X = x - box.x + PAD, Y = Math.round(y - foot + line);
    if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
    const i = (y * img.w + x) * 4, j = ((y0 + Y) * W + x0 + X) * 4;
    for (let c = 0; c < 4; c++) atlas[j + c] = img.d[i + c];
  }
  // Boxes in digit heights: x from the digit's left, y from the middle of the line, upwards negative.
  glyphs[name] = { u: x0, v: y0, w, h, ink: box.w / unit };
  pens[row] += w;
}
const UNIT = 350 * SCALE; // one digit with its edge
for (const [set, file, gold] of [["s", "so-kiem-khi.png", false], ["g", "so-kim-van.png", true]]) {
  const raw = key(read(join(ART, "damage-digits-v1", file))), src = gold ? raw : swordChannels(raw), boxes = digits(raw);
  // The gold sheet is drawn a little smaller; both sets stand equally tall.
  const zero = boxes[0], k = (336 / zero.h) * SCALE;
  boxes.forEach((b, i) => {
    const feet = i < 5 ? boxes[0].y + boxes[0].h : boxes[8].y + boxes[8].h, m = 14;
    const w = Math.ceil((b.w + m * 2) * k), h = Math.ceil((b.h + m * 2) * k);
    const img = resample(src, b.x - m, b.y - m, w / k, h / k, w, h, b);
    put(set + i, img, { x: m * k | 0, w: b.w * k }, (feet - b.y + m) * k, UNIT);
  });
  const tex = blade(src, boxes[1], gold);
  for (const name of gold ? ["K", "M", "×", "."] : ["K", "M", "×", ".", "+", "−", "Block"]) {
    // Painted height of each sign in texels: units stand a little lower than the digits.
    const px = name === "K" ? 170 : name === "M" ? 150 : name === "Block" ? 118 : name === "." ? 210 : name === "×" ? 165 : 140, s = sign(SIGNS[name], tex, gold, px, src, boxes[1]);
    put(set + name, s.img, bounds(s.img), s.foot, UNIT);
  }
}

// Three strokes to a texel in the last row.
const cells = {};
let maskX = 0;
const maskY = 3 * ROW + 4;
function mask(names, w, h, load, x = maskX, y = maskY) {
  names.forEach((name, c) => {
    if (!name) return;
    const img = load(name);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) atlas[((y + j) * W + x + i) * 4 + c] = img.d[(j * w + i) * 4 + 3];
    cells[name] = { u: x, v: y, w, h, c };
  });
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) atlas[((y + j) * W + x + i) * 4 + 3] = 1;
  if (x === maskX) maskX += w + 4;
}
/** A stroke's silhouette, trimmed, optionally turned so its length lies along x, fitted with a 4 texel margin. */
function fit(file, w, h, turn = 0, luma = false) {
  const a = read(file), rad = (turn * Math.PI) / 180, d = new Float32Array(a.w * a.h * 4);
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
    const dx = x - a.w / 2, dy = y - a.h / 2, sx = Math.round(a.w / 2 + dx * Math.cos(rad) - dy * Math.sin(rad)), sy = Math.round(a.h / 2 + dx * Math.sin(rad) + dy * Math.cos(rad));
    if (sx < 0 || sy < 0 || sx >= a.w || sy >= a.h) continue;
    const i = (sy * a.w + sx) * 4;
    d[(y * a.w + x) * 4 + 3] = luma ? a.d[i + 3] * Math.max(a.d[i], a.d[i + 1], a.d[i + 2]) : a.d[i + 3];
  }
  return { w: a.w, h: a.h, d };
}
const centred = (img, w, h) => resample(img, 0, 0, img.w, img.h, w, h);
const trimmed = (img, w, h) => { const b = bounds(img), k = 4; return resample(img, b.x - (b.w * k) / w, b.y - (b.h * k) / h, b.w * (1 + (2 * k) / w), b.h * (1 + (2 * k) / h), w, h); };
const ink = (n) => join(ART, "ink-strike-v1", n + ".png");
mask(["gai-1", "gai-2", "gai-3"], 250, 250, (n) => centred(fit(ink(n)), 250, 250));
mask(["gai-4", "gai-5", "gai-6"], 250, 250, (n) => centred(fit(ink(n)), 250, 250));
mask(["star"], 124, 124, (n) => centred(fit(join(PUB, "ui/typing-fx/star_07.png"), 0, 0, 0, true), 124, 124));
mask(["stroke", "cut"], 512, 124, (n) => n === "stroke" ? trimmed(fit(join(ART, "popup-brush-kit-v1/orn-title-swash-a.v1.png")), 512, 124) : trimmed(fit(ink("manh-2"), 0, 0, -46), 512, 124));

const out = Buffer.alloc(W * H * 4);
for (let i = 0; i < W * H * 4; i++) out[i] = Math.round(clamp(atlas[i]) * 255);
const file = join(PUB, "ui/damage-digits/atlas.v1.webp");
mkdirSync(dirname(file), { recursive: true });
const enc = spawnSync("magick", ["-size", `${W}x${H}`, "-depth", "8", "rgba:-", "-define", "webp:lossless=true", "-define", "webp:method=6", file], { input: out, maxBuffer: 1 << 28 });
if (enc.status) throw Error(String(enc.stderr));
const preview = arg("preview", "");
if (preview) spawnSync("magick", ["-size", `${W}x${H}`, "-depth", "8", "rgba:-", "-background", "#6B716B", "-flatten", preview], { input: out, maxBuffer: 1 << 28 });

const order = [..."0123456789", ".", "K", "M", "×", "−", "+", "Block"];
const rowOf = (name) => { const g = glyphs[name]; return `[${[g.u, g.v, g.w, +g.ink.toFixed(3)].join(", ")}]`; };
const cellOf = (name) => { const g = cells[name]; return `[${[g.u, g.v, g.w, g.h, g.c].join(", ")}]`; };
writeFileSync("src/view/damage-glyphs.ts", `// Generated by scripts/art/damage-digits-atlas.mjs. Texel boxes of ui/damage-digits/atlas.v1.webp.
export const ATLAS_W = ${W}, ATLAS_H = ${H};
/** Texels of one digit height, of a row, of the margin round every digit, and from a row's top to the middle of the line. */
export const UNIT = ${+UNIT.toFixed(2)}, ROW = ${ROW}, PAD = ${PAD}, MIDDLE = ${+(230 - 6 + PAD - UNIT * 0.48).toFixed(2)};
type Glyph = readonly [u: number, v: number, w: number, ink: number];
type Mask = readonly [u: number, v: number, w: number, h: number, channel: number];
/** Digits 0–9, then . K M × − + Block. */
export const SWORD: readonly Glyph[] = [
${order.map((n) => "  " + rowOf("s" + n) + ",").join("\n")}
];
/** The gold set has no − + Block: only blows on foes and totals wear it. */
export const GOLD: readonly Glyph[] = [
${order.slice(0, 14).map((n) => "  " + rowOf("g" + n) + ",").join("\n")}
];
export const BURSTS: readonly Mask[] = [${["gai-1", "gai-2", "gai-3", "gai-4", "gai-5", "gai-6"].map(cellOf).join(", ")}];
export const STAR: Mask = ${cellOf("star")}, STROKE: Mask = ${cellOf("stroke")}, CUT: Mask = ${cellOf("cut")};
`);
console.log("atlas", file, "pens", pens.join(" "), "strokes", maskX);
