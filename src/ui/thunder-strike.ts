import { clamp, ElementStrike, type FireHit, type Pose, rnd, type Sheet, smooth } from "./element-strike";

const FOOT = [.24, .42, .50, .44, .46, .36] as const;
const LIGHT_SPAN = [5.4, 4.4, 3.6] as const;
const LIGHT_ALPHA = [1, .7, .5] as const;
const BOLT_H = [2.9, 2.3, 1.9] as const;
const SIDES = [-1, 1] as const;
const BOLT_SHORT = [1.7, 1.3, 1.0] as const;
const BOLT_W = [3.9, 3.0, 2.3] as const;
const DISC_FRAME = [0, 1] as const;
const JERK = [0, .10, -.10, -.16, .08, .05, .10, -.05, 0] as const;
const BLAST_W = [2.6, 5.4, 6.2, 6.6] as const;
const BLAST_LIGHT = [1, .9, .5, .2] as const;
const BLAST_ALPHA = [1, 1, .55, .22] as const;
const CUT_ALPHA = [1, 1, .7, .9, .35, .5, .2] as const;
const CUT_WIDTH = [2.5, 2.1, 1.5, 1.7, 1.0, 1.1, .7] as const;
const HIT_POWER = [1, 1, .62, .34, .16] as const;
const HIT_W = [2.6, 4.0] as const;
const HIT_H = [2.3, 3.3] as const;
const SPLIT = [-1, 0, 1] as const;

const SPARK = ["#ffffff", "#e4d8ff", "#a982ff", "#5a2bd6"] as const;
/**
 * Lôi: it is never continuous: stroke, dark, stroke by another way, dark; the letter jerks aside with each and turns negative between
 * them, and it goes out like a lamp. Short strokes (owner, 31/12/2026), never dark ones: those read as twigs. White sparks fall and
 * hop. The blow is the shared one (element-strike.ts `punch`), spikes and ring of current. Four ways to strike a key: from above; from the side, and out through the other; two that run together along the ground; a web
 * out of the letter itself. Four ways a word ends: one great blow; a bolt that hops home from letter to letter; two rails that close on it;
 * a stroke that cuts the whole word in two.
 */
export class ThunderStrike extends ElementStrike {
  readonly ms = 230; readonly lastMs = 460;
  private readonly sky: Sheet; private readonly arcs: Sheet; private readonly burst: Sheet; private readonly marks: Sheet; private readonly hoop: Sheet; private readonly shine: Sheet;
  constructor(doc: Document, g: CanvasRenderingContext2D, font: (em: number) => string) {
    super(doc, g, font, ["rgba(214,196,255,.75)", "rgba(126,84,255,.32)", "rgba(60,20,220,0)"], SPARK, "20,8,52", "150,110,255");
    this.sky = this.sheet("he-loi-troi", 192, 448, 6); this.arcs = this.sheet("he-loi-cung", 320, 144, 4); this.burst = this.sheet("he-loi-no", 208, 208, 6); this.marks = this.sheet("he-loi-gai", 256, 256, 9); this.hoop = this.sheet("he-loi-vong", 256, 256, 3); this.shine = this.sheet("he-loe", 256, 256, 3);
  }
  pad(h: FireHit) { return h.power > 1 ? Math.max(5.0, h.wide / 2 + Math.abs(h.offset) + 3.4) : 3.6; }
  /** The struck letter's own size on this frame, while its word ends. */
  private size = 1;
  /** A stroke whose foot is on (x, y) ems. `left` below 1: only what the eye keeps of it. Never a dark one: those read as twigs. */
  private bolt(n: number, x: number, y: number, em: number, tall: number, flip: boolean, lean = 0, left = 1) {
    const { g } = this, foot = FOOT[n % 6]!, h = em * tall, w = h * .70;   // short and stout: the pictures are tall ones
    g.save(); g.translate(x * em, y * em); g.rotate(lean); if (flip) g.scale(-1, 1); g.globalAlpha = left; if (left < 1) g.globalCompositeOperation = "lighter"; this.stamp(this.sky, n % 6, -w * foot, -h, w, h);
    if (left === 1) { g.globalCompositeOperation = "lighter"; g.globalAlpha = .55; this.stamp(this.sky, n % 6, -w * foot * 1.05, -h, w * 1.05, h); }
    g.restore();
  }
  /** An arc from x0 to x1 (ems) on the line y. */
  private arc(n: number, x0: number, x1: number, y: number, em: number, fat: number, flip: boolean, alpha = 1) {
    const { g } = this, w = (x1 - x0) * em;
    g.save(); g.translate(x0 * em, y * em); g.scale(1, flip ? -1 : 1); if (w < 0) g.scale(-1, 1); g.globalAlpha = alpha; if (alpha < 1) g.globalCompositeOperation = "lighter";
    // A short one is a piece of the picture, not the whole of it squeezed: squeezed it turns into teeth.
    const { image, w: sw, h: sh, cols } = this.arcs, part = Math.min(sw, Math.abs(w) / (em * fat) * sh), at = n % 4;
    if (image.complete && image.naturalWidth) g.drawImage(image, at % cols * sw + (sw - part) * (n * .37 % 1), Math.floor(at / cols) * sh, part, sh, 0, -em * fat / 2, Math.abs(w), em * fat);
    g.restore();
  }
  /** The sky lights up: twice, the second time weaker, dark between; a long flat flare through the letter each time. */
  private blink(h: FireHit, ms: number, big: number) {
    // By the clock, not by the picture: at any frame rate each of the two is seen.
    const first = ms < 58, b = first ? 1 - .35 * ms / 58 : ms > 82 && ms < 168 ? .78 * (1 - (ms - 82) / 86) ** .8 : 0; if (b <= .02) return;
    const { em } = h, side = h.mirror ? -1 : 1;
    for (let i = 0; i < 2; i++) this.light(0, em * 6.6 * big, b); this.light(side * 1.4 * em, em * 5.4 * big, .6 * b);
    const size = (first ? 6.4 : 5.0) * big * (.8 + .2 * b), rot = (first ? -.10 : .16) * side, x = first ? 0 : side * .22, y = first ? .02 : -.10;
    this.star(this.shine, 1, em, x, y, size, .26, rot, b); this.star(this.shine, 1, em, x, y, size * .8, .12, rot, b);
  }
  paint(h: FireHit, ms: number, a: Pose) {
    const { g } = this, { em } = h, last = h.power > 1, f = Math.floor(ms * .06 + 1e-6), seed = h.id * 7.13 + h.index * 3.7 + h.shape;
    if (last) { this.finish(h, ms, f, seed, a); return; }
    if (f === 0) this.drop(h, a, f, "#ffffff", "#efe6ff", "#2a1070");
    // Strokes on frames 0-1, 3 and 6; between them only what the eye keeps of them.
    const way = this.way(h), side = h.mirror ? -1 : 1, on = f < 2 ? 0 : f === 3 ? 1 : f === 6 ? 2 : -1, was = f === 2 ? 0 : f === 4 || f === 5 ? 1 : f === 7 ? 2 : -1, n = on >= 0 ? on : was, left = on >= 0 ? 1 : .24, lean = (rnd(seed, n + 60) - .5) * .5, k = h.shape + n * 2 + 1, wild = rnd(seed, n) < .5;
    if (on !== -1) this.light(0, em * LIGHT_SPAN[on]!, LIGHT_ALPHA[on]!);
    if (n !== -1) {
      const tall = BOLT_H[n]!;
      if (way === 0) { this.bolt(k, 0, .30, em, tall, wild, lean, left); }
      else if (way === 1) {
        // In from one side, lower each time, and out along the stones on the other.
        const slope = side * (1.05 + .16 * n + lean * .4); this.bolt(k, 0, .12, em, tall * 1.02, wild, slope, left);
        this.arc(k, -side * .10, -side * (2.5 - n * .55), .24 + .10 * n, em, .92, wild, left);
      } else if (way === 2) {
        // Two run in along the ground and meet under it; what is too much leaps up.
        for (const s_ of SIDES) this.arc(k + (s_ > 0 ? 2 : 0), s_ * (2.7 - n * .5), s_ * .02, .36 + (rnd(seed, n + s_ + 9) - .5) * .16, em, 1.05 - .12 * n, wild === s_ > 0, left);
        this.bolt(k, 0, .26, em, BOLT_SHORT[n]!, wild, lean * 1.6, left);
      } else {
        // Nothing comes: it was in the letter all the time.
        const w = em * BOLT_W[n]!; g.save(); g.rotate(h.rot + n * 1.1); g.globalAlpha = left; g.globalCompositeOperation = "lighter"; this.stamp(this.burst, n ? 1 : 0, -w / 2, -w / 2, w, w); g.restore();
        if (n) for (let i = 0; i < 2; i++) { g.save(); g.rotate(h.rot + n * .8 + i * 3.14 + rnd(seed, i + n * 3) * .7); this.arc(k + i, .55, 1.8 - n * .3, 0, em, .62, i % 2 === 0, left); g.restore(); }
      }
    }
    this.punch(h, a, f, this.marks, this.burst, DISC_FRAME, way === 0 ? this.hoop : null, way === 0 ? .86 : .66, 1, .42);
    if (f > 1) this.pool(h.letter, em, .95 * (1 - smooth(6, 10, f)));
    // It creeps out along the line, another way every second frame.
    if (f > 5 && f < 11 && way !== 2) for (const s_ of SIDES) { const q = Math.floor(f / 2) * 3 + s_, far = (.7 + 1.0 * rnd(seed, q + 9)) * (1 - clamp((f - 6) / 6)); if (far > .25) this.arc(Math.floor(rnd(seed, q) * 4), s_ * .12, s_ * far, .34, em, .66, rnd(seed, q + 4) < .5, f % 2 ? .45 : 1); }
    // And leaps back to the letter before.
    if (h.index > 0 && f > 6 && f < 12 && f % 4 < 2) this.arc(f + h.shape, -.05, -.80, -.12, em, .70, f % 8 < 4);
    this.grit(em, 0, .15, (ms - 8) / 1000, seed, 11, way === 1 ? (side > 0 ? Math.PI * .92 : .08 * Math.PI) - .4 * side : -Math.PI / 2, way === 1 ? 1.5 : 2.6, 9.5, 26, .06, SPARK, .40, .92);
    this.grit(em, 0, .15, (ms - 52) / 1000, seed + 5, 6, -Math.PI / 2, 3.0, 7.5, 26, .05, SPARK, .34, .92);
    if (this.flashes(h)) { this.blink(h, ms, 1); if (f === 0) this.drop(h, a, f, "#ffffff", "#efe6ff", "#2a1070"); }
    if (f > 0) {
      const jerk = JERK[Math.min(8, f)]!, neg = f === 2 || f === 4 || f === 7;
      g.save(); g.translate(jerk * em, 0); g.transform(1, 0, jerk * .9, 1, 0, 0); this.drop(h, a, f, neg ? "#180838" : "#ffffff", neg ? "#180838" : "#efe6ff", neg ? "#e9deff" : "#2a1070"); g.restore();
    }
  }
  /** The letters of a dying word: `hit(i)` says how the current holds each: 0 not yet, 1 white, 2 negative. */
  private word(h: FireHit, f: number, seed: number, negative: boolean, wild: number) {
    const { g } = this, { em } = h, n = h.word.length;
    for (let i = 0; i < n; i++) {
      const how = negative ? ((i + (f >> 1)) % 3 === 0 ? 2 : 1) : (i > n - 1 - f * 1.4 ? 1 : 0), x = h.offsets[i]! - h.offset, jerk = how ? (rnd(seed + f, i) - .5) * wild : 0;
      if (i === n - 1 && f === 0) continue;
      if (i === n - 1 && f < 5) { g.save(); g.scale(this.size, this.size); this.glyph(h.letter, 0, em, f === 2 ? "#180838" : "#ffffff", f === 2 ? "#e9deff" : "#2a1070", .10); g.restore(); continue; }
      g.save(); g.translate(jerk * em, jerk * .6 * em); this.glyph(h.word[i]!, x, em, how === 2 ? "#180838" : how ? "#ffffff" : "#d3c2ff", how === 2 ? "#e9deff" : "#2a1070", how === 2 ? .15 : .12); g.restore();
    }
  }
  /** Out, like a lamp: the word shuts to one bright line, the line to a point. */
  private out(h: FireHit, ms: number) {
    const { g } = this, { em } = h, mid = -h.offset, k = clamp(ms / 130), tall = Math.max(.02, 1 - k * 2.6), wide = k < .4 ? 1 + k * .25 : Math.max(.01, 1.1 * (1 - (k - .4) / .6));
    this.light(mid * em, em * (h.wide * wide + 2.4), 1 - k * .5);
    g.save(); g.translate(mid * em, .1 * em); g.scale(wide, tall); g.translate(-mid * em, -.1 * em);
    for (let i = 0; i < h.word.length; i++) this.glyph(h.word[i]!, h.offsets[i]! - h.offset, em, "#ffffff", "#b79bff", .16); g.restore();
    if (k > .25) this.arc(1, mid - h.wide * .5 * wide, mid + h.wide * .5 * wide, .1, em, .42 * (1 - k) + .12, false);
  }
  /** Ending 1: one bolt goes home letter by letter, and every letter it leaves goes dark behind it. */
  private hops(h: FireHit, ms: number, f: number, seed: number) {
    const { g } = this, { em } = h, n = h.word.length, step = Math.max(1.6, 13 / n), at = Math.min(n - 1, Math.floor(f / step)), i0 = n - 1 - at, x = h.offsets[i0]! - h.offset, fresh = f - Math.floor(at * step + .999) < 1 || f === 0, over = f >= n * step + 1;
    if (!over) {
      this.light(x * em, em * 4.6, fresh ? 1 : .5); this.bolt(h.shape + at, x, .32, em, 2.9 + .5 * (at & 1), at % 2 === 0, (at % 2 ? .22 : -.22) + (rnd(seed, at) - .5) * .2, fresh ? 1 : .5); if (fresh) this.bolt(h.shape + at + 3, x, .32, em, 2.1, at % 2 === 1, at % 2 ? -.35 : .35);
      const w = em * (fresh ? 2.8 : 2.2); g.save(); g.translate(x * em, 0); g.rotate(at * 1.7); g.globalCompositeOperation = "lighter"; g.globalAlpha = fresh ? 1 : .4; this.stamp(this.burst, at % 2, -w / 2, -w / 2, w, w); g.restore();
      if (i0 < n - 1) this.arc(f + at, h.offsets[i0 + 1]! - h.offset, x, -.05, em, 1.0, f % 2 === 0);
    }
    for (let i = 0; i < n; i++) this.grit(em, h.offsets[i]! - h.offset, .1, (ms - (n - 1 - i) * step * 16.67 - 10) / 1000, seed + i * 5, 8, -Math.PI / 2, 2.8, 9, 26, .06, SPARK, .38, .92);
    for (let i = 0; i < n; i++) {
      const age = ms - (n - 1 - i) * step * 16.67, u = h.offsets[i]! - h.offset; if (age > 170 || (i === n - 1 && f === 0)) continue;
      const big = age < 0 ? 1 : i === n - 1 && f < 5 ? this.size : 1 + .38 * Math.exp(-age / 34), neg = age > 16 && age < 50, off = clamp((age - 90) / 80);
      g.save(); g.translate(u * em, (age > 0 ? -.12 * Math.exp(-age / 40) : 0) * em); g.scale(big * (1 + .2 * off), big * (1 - .96 * off)); this.glyph(h.word[i]!, 0, em, age < 0 ? "#d3c2ff" : neg ? "#180838" : "#ffffff", age < 0 ? "#2a1070" : neg ? "#e9deff" : off ? "#b79bff" : "#2a1070", neg ? .15 : .12); g.restore();
    }
  }
  /** Ending 2: two rails of current, one over the word and one under it, close on it until it is one white line, and it bursts. */
  private cage(h: FireHit, ms: number, f: number, seed: number) {
    const { g } = this, { em } = h, mid = -h.offset, k = clamp((f - 1) / 15), shut = 1 - k * k * .94, half = h.wide * .5 + .9 - .5 * k;
    if (f < 18) {
      this.light(mid * em, em * (h.wide + 5), .35 + .55 * k);
      for (const up of SIDES) {
        const y = up * 1.15 * shut + .04, slide = ((f >> 1) * .37 * up) % 1; this.arc((f >> 1) + up + 1, mid - half + slide * .3, mid + half + slide * .3, y, em, .78, (f >> 1) % 2 === 0);
        // Now and then it leaps across, through the letters.
        if ((f + (up > 0 ? 2 : 0)) % 5 === 0) { const x = mid + (rnd(seed, f + up) - .5) * h.wide; g.save(); g.translate(x * em, y * em); g.rotate(-up * Math.PI / 2 + (rnd(seed, f + 9) - .5) * .7); this.arc(f, 0, 1.15 * shut * 1.1, 0, em, .55, f % 2 === 0, .75); g.restore(); }
      }
      g.save(); g.translate(mid * em, .04 * em); g.scale(1 + .10 * k * k, 1 - .80 * k * k * k); g.translate(-mid * em, -.04 * em); this.word(h, f, seed, true, .08 + .16 * k); g.restore(); return;
    }
    const b = f - 18, t = (ms - 300) / 1000;
    if (b < 4) { const w = em * BLAST_W[b]!; this.light(mid * em, em * 8, BLAST_LIGHT[b]!); g.save(); g.translate(mid * em, 0); g.globalAlpha = BLAST_ALPHA[b]!; g.globalCompositeOperation = "lighter"; g.rotate(h.rot); this.stamp(this.burst, b ? 1 : 0, -w / 2, -w / 2 * .7, w, w * .7); g.restore(); }
    this.grit(em, mid, 0, t, seed, 30, -Math.PI / 2, 6.283, 17, 22, .07, SPARK, .40, .95);
  }
  /** Ending 3: one stroke runs slantwise through the whole word, and its two halves slide apart along the cut. */
  private cut(h: FireHit, ms: number, f: number, seed: number) {
    const { g } = this, { em } = h, mid = -h.offset, side = h.mirror ? -1 : 1, slope = .26 * side, reach = h.wide * .5 + 2.2, on = f - 5, t = (ms - 84) / 1000, len = reach * 2;
    if (on < 0) { if (f < 2) { this.light(0, em * 5, .9); this.bolt(3, 0, .34, em, 3.0, f === 1); } this.word(h, f, seed, false, .16); return; }
    g.save(); g.translate(mid * em, .02 * em); g.rotate(slope);
    if (on < 7) { const a = CUT_ALPHA[on]!, fat = CUT_WIDTH[on]!; this.light(0, em * (h.wide + 7), a); for (let i = 2; i >= 0; i -= 2) this.arc(i + (on >> 1), -side * len * .5, side * len * .5, 0, em, fat * (i ? 1 : .72), i === 0, a); }
    g.restore();
    const k = clamp(t / .27), go = .16 * Math.min(1, t * 40) + 1.7 * k * k, dark = on === 1 || on === 2 || on === 4;
    if (k < 1) for (const half of SIDES) {
      g.save(); g.translate(mid * em, 0); g.translate(half * -side * go * Math.cos(slope) * em * -1, half * (.10 * Math.min(1, t * 40) + .55 * k * k) * em); g.globalAlpha = 1 - clamp((k - .55) / .45);
      const y = Math.tan(slope) * 9; g.beginPath(); g.moveTo(-9 * em, -y * em); g.lineTo(9 * em, y * em); g.lineTo(9 * em, half * 9 * em); g.lineTo(-9 * em, half * 9 * em); g.clip();
      for (let i = 0; i < h.word.length; i++) this.glyph(h.word[i]!, h.offsets[i]! - h.offset - mid, em, dark ? "#180838" : "#ffffff", dark ? "#e9deff" : "#2a1070", dark ? .15 : .12); g.restore();
    }
    for (let i = 0; i < 5; i++) { const x = (i / 4 - .5) * h.wide; this.grit(em, mid + x, x * Math.tan(slope), t - i * .008, seed + i * 5, 8, slope + (side > 0 ? 0 : Math.PI), 1.7, 12, 24, .065, SPARK, .42, .95); }
  }
  private finish(h: FireHit, ms: number, f: number, seed: number, a: Pose) {
    const kind = this.end(h); this.size = f < 9 ? a.scale : 1;
    if (this.flashes(h)) this.blink(h, ms, 1.25);
    if (f === 0) this.drop(h, a, f, "#ffffff", "#efe6ff", "#2a1070");
    this.punch(h, a, f, this.marks, this.burst, DISC_FRAME, kind === 1 ? this.hoop : null, .85, 1, .42);
    if (kind === 1) return this.hops(h, ms, f, seed); if (kind === 2) return this.cage(h, ms, f, seed); if (kind === 3) return this.cut(h, ms, f, seed);
    const { g } = this, { em } = h, n = h.word.length, from = h.offsets[0]! - h.offset, end = h.offset - h.offset, mid = -h.offset, cut = 17;
    if (f < cut) {
      const lit = f % 3 === 0 || f === 1, BLOW = 6, blow = f - BLOW;
      // The key's own stroke; the current runs home through the word; and then the sky answers with all it has, once.
      if (f < 2) { this.light(0, em * 5, .9); this.bolt(3, 0, .34, em, 3.0, f === 1); this.bolt(h.shape, .06, .34, em, 2.5, f === 0, .5); }
      else if (f === 2) this.bolt(3, 0, .34, em, 3.0, false, 0, .32);
      if (blow >= 0 && blow < 5) {
        const hard = HIT_POWER[blow]!, reach = h.wide * .5;
        this.light(mid * em, em * (h.wide + 9), hard * .85);
        if (blow < 2) {
          g.save(); g.translate(mid * em, 0); g.globalCompositeOperation = "lighter"; const w = em * (h.wide + HIT_W[blow]!), hh = em * HIT_H[blow]!; this.stamp(this.burst, blow, -w / 2, -hh / 2, w, hh); g.restore();
          this.bolt(3, mid, .36, em, 4.3, blow === 1); this.bolt(1, mid - reach * .72, .36, em, 3.3, false, -.20); this.bolt(4, mid + reach * .72, .36, em, 3.3, true, .20);
        } else if (blow === 2) { this.bolt(3, mid, .36, em, 4.3, true, 0, .42); this.bolt(1, mid - reach * .72, .36, em, 3.3, false, -.20, .3); this.bolt(4, mid + reach * .72, .36, em, 3.3, true, .20, .3); }
        if (blow === 0 || blow === 1) for (let i = 0; i < n; i++) this.light((h.offsets[i]! - h.offset) * em, em * 2, .3);
        // It spills away along the ground to both sides.
        for (const side of SIDES) this.arc(blow + side + 2, mid + side * reach * .7, mid + side * (reach + .8 + .42 * blow), .42, em, .95, blow % 2 === 0, 1 - blow * .17);
      }
      for (const q of SPLIT) this.grit(em, mid + q * h.wide * .36, .2, (ms - BLOW * 16.67) / 1000, seed + q * 7, 12, -Math.PI / 2, 2.9, 13, 26, .07, SPARK, .44, .95);
      // The current runs from letter to letter, back to the first.
      const reach = n - 1 - Math.floor(f / 6 * n);
      for (let i = n - 1; i > 0; i--) if (i > reach) this.arc(i + (f >> 1), h.offsets[i]! - h.offset, h.offsets[i - 1]! - h.offset - .2, (i % 2 ? -.22 : .24) + .1 * Math.sin(f + i), em, .95, (f + i) % 2 === 0);
      for (let i = 0; i < n; i++) {
        const hit = i > reach, x = h.offsets[i]! - h.offset, blown = blow === 0 || blow === 1, jerk = hit ? (rnd(seed + f, i) - .5) * (blown ? .34 : .18) : 0, neg = blown ? blow === 1 : hit && blow > 1 && (lit ? i % 2 === 0 : i % 2 === 1);
        if (i === n - 1 && f === 0) continue;
      if (i === n - 1 && f < 5) { g.save(); g.scale(this.size, this.size); this.glyph(h.letter, 0, em, f === 2 ? "#180838" : "#ffffff", f === 2 ? "#e9deff" : "#2a1070", .10); g.restore(); continue; }
        g.save(); g.translate(jerk * em, jerk * .6 * em); this.glyph(h.word[i]!, x, em, neg ? "#180838" : hit ? "#ffffff" : "#d3c2ff", neg ? "#e9deff" : "#2a1070", neg ? .15 : .12); g.restore();
      }
      return;
    }
    this.out(h, ms - cut * 16.67);
  }
}
