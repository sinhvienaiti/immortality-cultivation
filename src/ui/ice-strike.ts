import { clamp, ElementStrike, type FireHit, type Pose, rnd, type Sheet, smooth } from "./element-strike";

const SLANT = [-.72, -.38, .34, .66, -1.05, .95, -.2, .5] as const;
const DISC_FRAME = [0, 7] as const;
const LANCE_LENGTH = [3.4, 4.6, 5.0, 5.2, 5.3] as const;
const LANCE_WIDTH = [1.2, .95, .66, .40, .18] as const;
const BREAK_MS = [112, 104, 70, 96] as const;
const SIDES = [-1, 1] as const;
const WIND_CUTS = [-.8, -.30, -.12, .06, .24, .8] as const;
const CRACK_CUTS = [-.8, -.20, .12, .8] as const;

const FALL = 32, FLOOR = .98, AIR = 6.5, GLINT = ["#ffffff", "#dff5ff", "#8fd2ff", "#3f93e6"] as const;
function sparkle(ms: number, at: number, up: number, down: number) {
  const t = ms - at;
  return t <= 0 ? 0 : t < up ? (t / up) ** .6 : Math.max(0, 1 - (t - up) / down) ** 1.7;
}

const slow = (s: number) => (1 - Math.exp(-AIR * s)) / AIR;
/**
 * Băng: brittle. Nothing freezes first (owner, 31/12/2026: "làm luôn bước vỡ băng"): the key IS the break, and what flies is small,
 * no two pieces alike. The blow is the shared one (element-strike.ts `punch`), spikes and ring of crystal. A thin cold breath lies under it. Four ways to strike a key: a star, a slash, a crack over the stones, needles.
 * Four ways a word ends: a crack runs through it; it bursts from its middle; needles rain on it; the cold wind carries it off as dust.
 */
export class IceStrike extends ElementStrike {
  readonly ms = 520; readonly lastMs = 900;
  private readonly marks: Sheet; private readonly burst: Sheet; private readonly breath: Sheet; private readonly hoop: Sheet; private readonly shine: Sheet; private readonly bits: Sheet;
  constructor(doc: Document, g: CanvasRenderingContext2D, font: (em: number) => string) {
    super(doc, g, font, ["rgba(190,234,255,.66)", "rgba(70,160,255,.26)", "rgba(20,60,200,0)"], GLINT, "8,38,96", "120,196,255");
    this.marks = this.sheet("he-bang-gai", 256, 256, 9); this.burst = this.sheet("he-bang-no", 208, 208, 6); this.breath = this.sheet("he-bang-suong", 256, 144, 4); this.bits = this.sheet("he-bang-manh", 96, 96, 8); this.hoop = this.sheet("he-bang-vong", 256, 256, 3); this.shine = this.sheet("he-loe", 256, 256, 3);
  }
  pad(h: FireHit) { return h.power > 1 ? Math.max(3.8, h.wide / 2 + Math.abs(h.offset) + 3.0) : 3.1; }
  private mark(n: number, ink: 0 | 1, w: number, hh = w) { this.stamp(this.marks, (Math.floor(n / 9) * 2 + ink) * 9 + n % 9, -w / 2, -hh / 2, w, hh); }
  /** One of 24 small pieces, `w` long; 0, 4, 8 ... are needles. */
  private bit(n: number, w: number, fat = 1) { this.stamp(this.bits, n % 24, -w / 2, -w / 2 * fat, w, w * fat); }
  /** One piece at time t: thrown, stopped by the air, then only weight, one knock on the ground, and it lies. */
  private readonly coords: [number, number, number] = [0, 0, 0];
  private piece(x0: number, y0: number, vx: number, vy: number, t: number, turn: number, fall = FALL) {
    const down = FLOOR - y0, hit = (-vy + Math.sqrt(Math.max(0, vy * vy + 2 * fall * down))) / fall, p = this.coords;
    if (t <= hit) { p[0] = x0 + vx * slow(t); p[1] = y0 + vy * t + fall * t * t / 2; p[2] = turn * t; return p; }
    const s = t - hit, up = .30 * (vy + fall * hit);
    p[0] = x0 + vx * (slow(hit) + .32 * slow(s)); p[1] = FLOOR - Math.max(0, up * s - fall * s * s / 2); p[2] = turn * (hit + .3 * slow(s)); return p;
  }
  /** Small shards about the angle `aim`, and grit finer than they are. */
  private shatter(em: number, x: number, y: number, t: number, seed: number, n: number, size: number, speed: number, aim = 0, spread = 6.283, lift = 2.0) {
    if (t <= 0) return;
    const { g } = this;
    for (let i = 0; i < n; i++) {
      const own = rnd(seed, i + 3), life = .34 + .34 * rnd(seed, i + 5), k = t / life; if (k >= 1) continue;
      const a = aim + ((i + rnd(seed, i + 11)) / n - .5) * spread, v = speed * (.30 + .95 * rnd(seed, i + 17));
      const [px, py, r] = this.piece(x + (rnd(seed, i + 13) - .5) * .5, y + (rnd(seed, i + 19) - .5) * .5, Math.cos(a) * v * 2.3, Math.sin(a) * v * .6 - lift * (.4 + rnd(seed, i + 29)), t, (rnd(seed, i + 23) - .5) * 22);
      // One in five is worth looking at; the others are only its splinters.
      const w = em * size * (i % 5 === 0 ? .74 + .24 * own : .20 + .26 * own * own), rush = Math.exp(-t / .040), n_ = Math.floor(own * 24);
      g.save(); g.translate(px * em, py * em); if (rush > .08) { g.rotate(a); g.scale(1 + 1.5 * rush, 1 - .4 * rush); g.rotate(-a); }
      g.rotate(own * 6.28 + r); if (i & 1) g.scale(1, -1); g.globalAlpha = 1 - smooth(.30, 1, k);
      // It thins out all the way down, never a cut; and it turns over as it flies: thin, broad, thin.
      const turn = .50 + .50 * Math.abs(Math.cos(own * 9 + t * 13)); this.bit(n_, w, turn); g.globalCompositeOperation = "lighter"; g.globalAlpha *= .30 + .55 * (1 - turn); this.bit(n_, w, turn);
      const s = i % 5 === 0 ? 1 - Math.abs(k - .30 - .25 * own) / .12 : 0; g.restore();
      if (s > 0) { g.save(); g.translate(px * em, py * em); g.rotate(own * 3); g.globalCompositeOperation = "lighter"; this.mark(Math.floor(own * 8), 0, em * .80 * s); g.restore(); }
    }
    this.grit(em, x, y, t, seed, Math.round(n * 1.6), aim - .25, Math.min(6.283, spread * 1.1), speed * 1.25, 15, .036, GLINT, .44, FLOOR);
  }
  /** Thin, and always behind the letters and the glass (owner, 31/12/2026: "hàn khí phải mỏng"). Cold air, t 0..1 of its life: it rolls
   * out low and wide, two pictures blended so that it never steps, and thins to wisps. `drift`: ems a life, for wind. */
  private mist(em: number, x: number, y: number, wide: number, t: number, alpha: number, flip: boolean, drift = 0) {
    if (t <= 0 || t >= 1) return;
    const { g } = this, out = 1 - (1 - t) ** 3, w = em * wide * (.42 + .72 * out), hh = w * .60 * (1.05 - .25 * out), p = t * 10.99, n = Math.floor(p), a = alpha * smooth(0, .07, t) * (1 - smooth(.55, 1, t));
    g.save(); g.translate((x + drift * out) * em, (y - .10 * out) * em); if (flip) g.scale(-1, 1);
    for (let i = n; i <= n + 1; i++) { const k = i === n ? 1 - (p - n) : p - n; g.globalAlpha = a * k; this.stamp(this.breath, i, -w / 2, -hh * .56, w, hh); }
    g.restore();
  }
  /** The ground cracks: thin splinters of ice shoot out over the stones, flat as the ground lies, and thin to nothing. */
  private crack(em: number, x: number, y: number, t: number, seed: number, n: number, reach: number, wide = 0) {
    if (t <= 0 || t >= 1) return;
    const { g } = this, out = 1 - (1 - t) ** 4;
    g.save(); g.translate(x * em, y * em); g.scale(1, .40); g.globalAlpha = 1 - smooth(.25, 1, t);
    for (let i = 0; i < n; i++) {
      const own = rnd(seed, i + 401), a = (i + .7 * own) / n * 6.283 + seed, long = em * reach * (.45 + .75 * own), from = .12 + .5 * out;
      g.save(); g.translate(Math.cos(a) * wide * em, 0); g.rotate(a); g.translate(long * from * .6 + em * .25, 0); const w = long * (.55 + .5 * out); this.stamp(this.bits, i % 6 * 4, -w * .3, -w * .30 * (1 - .75 * t), w, w * .60 * (1 - .75 * t)); g.restore();
    }
    g.restore();
  }
  /** The sun on an edge of glass: one sharp star on the letter's shoulder, turning a little, and two small ones answer from the ice. */
  private glint(h: FireHit, ms: number, seed: number, big: number) {
    const { em } = h, side = h.mirror ? -1 : 1;
    const k = sparkle(ms, 18, 42, 210); this.light(0, em * 6.5 * big, .55 * k);
    this.star(this.shine, 0, em, side * .34, -.40, 4.3 * big * k, .20, .12 * side + .0011 * ms, .4 + .6 * k);
    for (let i = 0; i < 2; i++) { const own = rnd(seed, i + 601), q = sparkle(ms, 92 + i * 58, 34, 130), x = side * (i ? 1.0 : -.85) * (.7 + .6 * own), y = i ? .30 : -.75 + .4 * own; this.star(this.shine, 0, em, x, y, 1.75 * big * q, .15, own * .5, q); }
  }
  paint(h: FireHit, ms: number, a: Pose) {
    const { g } = this, { em } = h, last = h.power > 1, f = Math.floor(ms * .06 + 1e-6), seed = h.id * 7.13 + h.index * 3.7 + h.shape, t = ms / 1000;
    if (last) { this.finish(h, ms, f, seed, a); return; }
    const way = this.way(h), side = h.mirror ? -1 : 1, slant = SLANT[h.shape % 8]! + h.rot * .3;
    this.mist(em, 0, .52, 3.0 + .8 * rnd(seed, 1), ms / (430 + 160 * rnd(seed, 2)), .38, h.mirror);
    this.light(0, em * 4.4, Math.exp(-ms / 70));
    if (f === 0) this.drop(h, a, f, "#ffffff", "#d8f1ff", "#08305e");
    this.punch(h, a, f, this.marks, this.burst, DISC_FRAME, way === 0 ? this.hoop : null, way === 0 ? 1 : .78, .55);
    if (f > 1) this.pool(h.letter, em, .8 * (1 - smooth(6, 10, f)));
    if (way === 0) {
      // The blow alone, and its pieces all round.
      this.shatter(em, 0, 0, t - .012, seed, 13, .60, 6.4);
    } else if (way === 1) {
      // A slash: one long edge of ice through the letter, and everything flies the way it went.
      if (f < 5) {
        g.save(); g.rotate(slant); g.scale(side, 1); const long = em * LANCE_LENGTH[f]!, thin = LANCE_WIDTH[f]!, x = em * (.10 + .22 * f);
        if (f === 1) { g.save(); g.translate(-em * .1, em * .10); this.stamp(this.bits, 4, -long * .5, -em * .9, long, em * 1.8); g.restore(); }
        g.translate(x, 0); this.stamp(this.bits, h.shape % 3 * 8, -long / 2, -em * thin, long, em * thin * 2); g.globalCompositeOperation = "lighter"; this.stamp(this.bits, h.shape % 3 * 8, -long / 2, -em * thin * .7, long, em * thin * 1.4); g.restore();
      }
      const go = side > 0 ? slant : slant + Math.PI; this.shatter(em, side * .2, 0, t - .014, seed, 13, .56, 7.6, go, 1.5, 1.2);
    } else if (way === 2) {
      // The ground under it cracks, and a spray goes straight up.
      this.crack(em, 0, .42, (ms + 14) / 330, seed, 7, 2.6);
      this.shatter(em, 0, .1, t - .012, seed, 13, .52, 5.2, -Math.PI / 2, 1.9, 5.2);
    } else {
      // Needles: already standing in it on the first frame, from three sides of the sky; they snap one after another.
      for (let i = 0; i < 4; i++) {
        const from = -Math.PI / 2 + (i - 1.5) * .46 * (1 + .3 * rnd(seed, i)) + .2 * side, snap = 46 + i * 20, long = em * (1.9 + .8 * rnd(seed, i + 7)), x = (i - 1.5) * .22;
        if (ms < snap) { const deep = f === 0 ? -.32 : 0; g.save(); g.translate(x * em, .22 * em); g.rotate(from); g.translate((long * .5 + deep * em), 0); this.stamp(this.bits, (i * 4 + h.shape) % 6 * 4, -long / 2, -long * .36, long, long * .72); g.restore(); }
        this.shatter(em, x + Math.cos(from) * .6, .1 + Math.sin(from) * .8, (ms - snap) / 1000, seed + i * 5.1, 4, .50, 4.6, from, 2.6, .8);
      }
    }
    if (f > 0) this.drop(h, a, f, "#ffffff", "#d8f1ff", "#08305e");
    if (this.flashes(h)) this.glint(h, ms, seed, 1);
  }
  private finish(h: FireHit, ms: number, f: number, seed: number, a: Pose) {
    const { g } = this, { em } = h, n = h.word.length, mid = -h.offset, end = this.end(h), side = h.mirror ? -1 : 1, broke = BREAK_MS[end]!;
    // The breath pours over the word, behind its letters, before anything gives way.
    this.mist(em, mid, .22, h.wide + 4.0, (ms + 40) / 760, .44, h.mirror, end === 3 ? side * 3.4 : 0);
    if (end !== 3) for (const s of SIDES) this.mist(em, mid + s * (h.wide * .28 + 1.1 * smooth(broke, broke + 260, ms)), .80, h.wide * .8 + 2.6, (ms - broke) / 640, .28, s > 0);
    else for (let i = 0; i < 3; i++) this.mist(em, mid - side * (1.6 - i * 1.3), .1 + .3 * i, h.wide * .7 + 2.2, (ms - broke - i * 46) / 560, .30, i === 1, side * (4.4 - i * .6));
    if (end === 1) this.crack(em, mid, .46, (ms - broke) / 420, seed, 12, 3.4, h.wide * .30);
    // The key's own blow.
    this.light(0, em * 4.6, Math.exp(-ms / 60));
    if (f === 0) this.drop(h, a, f, "#ffffff", "#d8f1ff", "#08305e");
    this.punch(h, a, f, this.marks, this.burst, DISC_FRAME, end === 0 ? this.hoop : null, 1, .55);
    this.shatter(em, 0, 0, (ms - 14) / 1000, seed, 8, .60, 7.4);
    for (let i = 0; i < n; i++) {
      const x = h.offsets[i]! - h.offset, u = x - mid, r0 = rnd(seed, i + 501), at = end === 0 ? broke + Math.abs(x) * 21 : end === 1 ? broke + Math.abs(u) * 6 : end === 2 ? broke + r0 * 150 : broke + (side * u + h.wide / 2) * 34, t = (ms - at) / 1000;
      if (end === 2 && ms > at - 70 && t < .05) {
        // Its needle comes down out of the sky, all of them on one slant.
        const lean = -Math.PI / 2 + side * .42, far = Math.max(0, (at - ms) / 70) * 4.6, long = em * (2.3 + .7 * r0); g.save(); g.translate((x + Math.cos(lean) * far) * em, (.30 + Math.sin(lean) * far) * em); g.rotate(lean); g.translate(long * .5, 0);
        if (far > .1) { g.globalAlpha = .35; this.stamp(this.bits, 16, -long * .1, -long * .22, long * 2, long * .44); g.globalAlpha = 1; } this.stamp(this.bits, i % 6 * 4, -long / 2, -long * .34, long, long * .68); g.restore();
      }
      if (t < 0) {
        if (f === 0 && i === n - 1) continue;   // already under its own burst
        const near = smooth(at - 40, at, ms), s = i === n - 1 ? a.scale : 1;
        g.save(); g.translate(x * em, 0); g.scale(s, s); this.glyph(h.word[i]!, 0, em, near > .3 ? "#ffffff" : "#bfe6ff", near > .3 ? "#1d6fd0" : "#08305e", .12); g.restore(); continue;
      }
      this.light(x * em, em * 3.0, .7 * Math.exp(-t / .055));
      if (t < .034 && end !== 3) { g.save(); g.translate(x * em, 0); g.rotate(i * 2.1 + seed); this.mark((i + h.shape) % 8, 0, em * 2.1); g.restore(); }
      // The letter itself: wind takes it in five thin slices, a blow in three along slanted cuts.
      const cuts = end === 3 ? WIND_CUTS : CRACK_CUTS, m = cuts.length - 1, lean = (end === 3 ? .05 : .13) * (i % 2 ? 1 : -1);
      for (let p = 0; p < m; p++) {
        const r1 = rnd(seed, i * 5 + p), r2 = rnd(seed, i * 5 + p + 40), k = t / (end === 3 ? .30 + .16 * r1 : .36 + .16 * r1); if (k >= 1) continue;
        const y0 = cuts[p]!, y1 = cuts[p + 1]!, mid_ = (Math.max(-.45, y0) + Math.min(.42, y1)) / 2; let px: number, py: number, r: number;
        if (end === 3) { const go = t * t * (26 + 30 * r2) + t * (1 + 2 * r1); px = x + side * go; py = mid_ - .5 * go * (.10 + .22 * r1) + .10 * Math.sin(t * 22 + p * 2 + i); r = side * t * (r1 - .3) * 5; }
        else { const away = end === 1 ? Math.sign(u || r1 - .5) * (1.5 + Math.abs(u) * 2.6) : Math.sign(x || r1 - .5) * (2 + 6 * r2); [px, py, r] = this.piece(x, mid_, away * (end === 1 ? 1.7 : 1) + (r1 - .5) * 5, (end === 1 ? -3.4 : end === 2 ? -.4 : -1.4) - 3.2 * (1 - p / 4) * r2, t, (r1 - .5) * 12); }
        g.save(); g.translate(px * em, py * em); g.rotate(r); g.globalAlpha = 1 - smooth(end === 3 ? .35 : .6, 1, k); g.translate(0, -mid_ * em);
        g.beginPath(); g.moveTo(-em, (y0 - lean) * em); g.lineTo(em, (y0 + lean) * em); g.lineTo(em, (y1 + lean) * em); g.lineTo(-em, (y1 - lean) * em); g.clip(); this.glyph(h.word[i]!, 0, em, "#effaff", "#1a63bd"); g.restore();
      }
      if (end === 3) this.shatter(em, x, 0, t, seed + i * 3.3, 9, .46, 8.4, side > 0 ? -.12 : Math.PI + .12, .7, 1.4);
      else this.shatter(em, x, 0, t, seed + i * 3.3, 9, .56, end === 1 ? 8.6 : 6.4, end === 1 ? Math.atan2(-.5, u || .1) : end === 2 ? Math.PI / 2 - side * .4 : 0, end === 1 ? 1.7 : end === 2 ? 3.4 : 6.283, end === 2 ? 3.0 : 2.0);
    }
    if (clamp(ms / 900) < 1 && end === 1) this.light(mid * em, em * (h.wide + 5), .8 * Math.exp(-Math.max(0, ms - broke) / 55) * (ms >= broke ? 1 : 0));
    if (this.flashes(h)) this.glint(h, ms, seed, 1.3);
  }
}
