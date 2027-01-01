import { clamp, ElementStrike, type FireHit, type Pose, rnd, type Sheet, smooth } from "./element-strike";

const SLANT = [-.62, -.35, .30, .55, -.95, 2.6, -2.7, 2.3] as const;
const SLASH_SCALE = [.62, .95, 1.06, 1.12, 1.16, 1.19, 1.2, 1.2, 1.2] as const;
const SLASH_THIN = [1, .92, .74, .56, .42, .30, .20, .12, .06] as const;
const SLASH_ANGLE = [.45, -.6, .2, 1.1, .8, -.3, .15, -.9] as const;
const DISC_SIZE = [2.1, 3.1, 2.6] as const;
const DISC_LIGHT = [.9, 1, .55] as const;
const DISC_FRAME = [3, 7, 11] as const;
const PAIR = [0, 1] as const;
const RING_SIZE = [0, 0, .74, .80, .88] as const;
const BLAST_W = [2.2, 3.6, 4.2, 4.6] as const;
const BLAST_H = [2.4, 3.4, 3.8, 4.0] as const;
const BLAST_LIGHT = [1, .95, .6, .25] as const;
const BLAST_FRAME = [3, 7, 11, 15] as const;

/**
 * Hoả: a struck letter burns (sample r2, 31/12/2026). The blow IS the approved one, measured on Typing Break (soul-motion.ts
 * `strike`, twelve frames): three sizes large, down in 50 ms; long uneven spikes, another set for every key; a white disc that opens
 * to a thick ring and is eaten to a crescent; spikes and ring swap light and dark on every frame, always against each other; then
 * silence. Fire is only its matter: white heat for the light ink, char with a burning edge for the dark one. All shapes come from filmed fire
 * (art-tools/goi-lua.py, luoi.py); code places, times and cools it.
 * Four ways to strike a key: that ring; a fan of tongues; a slash of flame; two crescents that chase each other. Four ways a word
 * ends: it burns where it stands; it blows up; a burning edge eats it from one side; it is drawn up into one pillar.
 */
/** Light (0) or dark (1), frame by frame, as in the reference: against each other while both stand, and the crescent goes out burning. */
const SPIKE_INK = [0, 0, 1, 0, 1, 0] as const, RING_INK = [0, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 0] as const;
const COOL = ["#fffbe9", "#ffe9a6", "#ffc04d", "#ff7d1f", "#e23a0c", "#8c1604"];

export class FireStrike extends ElementStrike {
  readonly ms = 270; readonly lastMs = 560;
  private kind = 0;
  private readonly burst: Sheet; private readonly marks: Sheet; private readonly tongue: Sheet;
  constructor(doc: Document, g: CanvasRenderingContext2D, font: (em: number) => string) {
    super(doc, g, font, ["rgba(255,150,40,.62)", "rgba(255,92,14,.30)", "rgba(200,30,0,0)"], COOL, "36,8,2");
    this.burst = this.sheet("he-hoa-no", 208, 208, 6); this.marks = this.sheet("he-hoa-gai", 256, 256, 9); this.tongue = this.sheet("he-hoa-luoi", 112, 176, 12);
  }
  /** One tongue with its foot on (x, y): its picture runs at 24 a second, but it is never the same as its neighbour's. */
  private flame(x: number, y: number, w: number, h: number, ms: number, seed: number, alpha: number, lean = 0) {
    if (alpha <= .01) return;
    const { g } = this, kind = Math.floor(rnd(seed, 1) * 4), f = (Math.floor(ms * .034 + rnd(seed, 2) * 24)) % 24;
    g.save(); g.translate(x, y); if (lean) g.rotate(lean); if (rnd(seed, 3) < .5) g.scale(-1, 1);
    g.globalAlpha = alpha; this.stamp(this.tongue, kind * 24 + f, -w / 2, -h, w, h);
    g.restore();
  }
  /** Small sparks: thrown out, held by the air, carried up; white, gold, orange, red. */
  private sparks(em: number, ms: number, seed: number, count: number, reach: number, spread: number, h_ = 0) {
    const { g } = this;
    g.lineCap = "round";
    for (let i = 0; i < count; i++) {
      const life = 130 + 190 * rnd(seed, i + 20), k = ms / life;
      if (k >= 1 || ms < 34) continue;
      const a = -Math.PI * (.06 + .88 * rnd(seed, i + 40)) + (i % 4 === 0 ? Math.PI * .9 : 0), v = reach * (.35 + .75 * rnd(seed, i + 60)), x0 = spread * (rnd(seed, i + 80) - .5);
      const x = x0 - h_, y = .5 * (rnd(seed, i + 100) - .3);
      const t = ms / 420, b = Math.max(0, t - .030), vx = Math.cos(a) * v, vy = Math.sin(a) * v;
      const d = 1 - Math.exp(-t * 4.2), prev = 1 - Math.exp(-b * 4.2);
      const pull = .42 * (.5 + rnd(seed, i + 90)) * (i % 3 ? 1 : -1.1);
      const px = x + vx * prev + .07 * Math.sin(b * 9 + i), py = y + vy * prev - pull * b * b;
      g.globalAlpha = (1 - k * k) * .95;
      this.streak(Math.min(5, 1 + Math.floor(k * 5)), px * em, py * em,
        (x + vx * d + .07 * Math.sin(t * 9 + i) - px) * em,
        (y + vy * d - pull * t * t - py) * em, Math.max(1.3, em * (.050 - .022 * k)));
    }
    g.globalAlpha = 1;
  }
  /** The finished word's own strokes: white, gold, orange, dark red, going up in the fire letter by letter. */
  private embers(h: FireHit, ms: number) {
    const { g } = this, { em } = h, n = h.word.length;
    g.save(); g.font = this.font(em); g.textAlign = "center"; g.lineJoin = "round";
    for (let i = 0; i < n - 1; i++) {
      const x = h.offsets[i]! - h.offset, age = ms - Math.abs(x) * 26, k = clamp(age / 430);
      if (k >= 1) continue;
      const tall = 1 + .55 * k * k, a = 1 - smooth(.55, 1, k);
      g.save(); g.translate(x * em, em * .36); g.transform(1, 0, .10 * k * Math.sin(ms * .02 + i * 2), tall, 0, 0); g.globalAlpha = a;
      g.lineWidth = em * .12 * (1 - .8 * k); g.strokeStyle = "#240802"; g.globalAlpha = a * (1 - .7 * k); g.strokeText(h.word[i]!, 0, 0); g.globalAlpha = a;
      g.fillStyle = age < 0 ? "#fffbe9" : COOL[Math.min(5, Math.floor(k * 6.2))]!; g.fillText(h.word[i]!, 0, 0);
      g.restore();
    }
    g.restore();
  }
  /** How far it may draw from the letter's middle, ems. */
  pad(h: FireHit) { return h.power > 1 ? Math.max(4.6, h.wide / 2 + Math.abs(h.offset) + 3.0) : 3.0; }
  /** ink 0: white heat, 1: char. n: 0-7 spikes, 8-10 rings, 11-16 shards. */
  private mark(n: number, ink: 0 | 1, w: number) { this.stamp(this.marks, (Math.floor(n / 9) * 2 + ink) * 9 + n % 9, -w / 2, -w / 2, w, w); }
  private spikes(n: number, ink: 0 | 1, w: number, cut: number) {
    const { g } = this;
    g.save();
    // Eaten from the middle outwards, never faded.
    if (cut) { g.beginPath(); g.rect(-w, -w, w * 2, w * 2); g.moveTo(w * .52 * cut, 0); g.arc(0, 0, w * .52 * cut, 0, Math.PI * 2); g.clip("evenodd"); }
    this.mark(n, ink, w); g.restore();
  }
  /** `moon` 0: the whole ring. Else a crescent, that much (of its width) thick in the middle, with two fine tips: a second circle a little aside eats the rest. */
  private circle(n: number, ink: 0 | 1, w: number, moon: number) {
    const { g } = this;
    g.save();
    if (moon) { g.beginPath(); g.rect(-w, -w, w * 2, w * 2); g.moveTo(w * (moon + .475), 0); g.arc(w * moon, 0, w * .475, 0, Math.PI * 2); g.clip("evenodd"); }
    this.mark(8 + n, ink, w); g.restore();
  }
  private slant(h: FireHit) { return SLANT[h.shape % 8]!; }
  /** A fan of tongues out of the letter's foot, upwards: one breath from below. */
  private fan(h: FireHit, ms: number, f: number, seed: number, em: number) {
    if (f > 9) return;
    const k = 1 - (1 - clamp((f + 1) / 4)) ** 2, out = smooth(3, 10, f);
    for (let i = 0; i < 6; i++) { const own = rnd(seed, i + 7), lean = (i - 2.5) * .44 + (own - .5) * .3 - h.rot * (h.mirror ? -1 : 1); this.flame(Math.sin(lean) * em * .3, em * .42, em * (1.25 - .4 * out) * (.8 + .4 * own), em * (2.7 + 1.1 * own - Math.abs(i - 2.5) * .28) * k * (1 - .35 * out), ms * 1.3 + i * 70, seed + i * 2.1, 1 - out, lean); }
  }
  /** A slash: flame drawn out along one line, and thrown the way it went. */
  private slash(h: FireHit, ms: number, f: number, seed: number, em: number) {
    if (f > 8) return;
    const { g } = this, along = this.slant(h) - h.rot * (h.mirror ? -1 : 1), k = SLASH_SCALE[f]!, thin = SLASH_THIN[f]!;
    g.save(); if (h.mirror) g.scale(-1, 1); g.rotate(along);
    for (let pass = 0; pass < 2; pass++) {
      const n = pass ? (h.shape + 3) % 8 : h.shape, w = pass ? 4.4 : 5.4, t = pass ? .95 : 1.30;
      const ink = pass ? (f === 1 || f === 3 ? 1 : 0) : (f === 2 || f === 4 ? 1 : 0); g.save(); g.translate(em * .16 * f, 0); g.scale(k * w / 4, thin * t * .62); g.rotate(SLASH_ANGLE[n]!); this.mark(n, ink as 0 | 1, em * 4); g.restore(); }
    this.flame(-em * 1.2 * k, 0, em * 1.5 * thin, em * 3.9 * k, ms * 1.4, seed, .95 * (1 - smooth(4, 9, f)), Math.PI / 2);
    g.restore();
  }
  /** What a struck letter leaves: small coals at its foot for a moment. */
  private embersUnder(em: number, ms: number, seed: number, flip: boolean) {
    const k = clamp(ms / 260); for (let i = 0; i < 3; i++) this.flame((i - 1 + rnd(seed, i + 77) * .5 * (flip ? -1 : 1)) * em * .5, em * .58, em * .62, em * (.62 + .4 * rnd(seed, i + 70)) * (1 - .4 * k), ms + i * 60, seed + i * 3.7, .7 * (1 - smooth(.35, 1, k)));
  }
  private big(h: FireHit, a: Pose, f: number) {
    const g = this.g, em = h.em, on = f < 12, last = h.power > 1;
      if (!on || !(a.scale !== 1 || a.flash > 0 || last)) return;
      // It comes down from above and a little askew, and is stamped into its place.
      const high = clamp((a.scale - 1.13 * h.power) / 2), gone = last ? this.kind ? smooth(2, 4, f) : smooth(5, 11, f) : 0;
      if (gone >= 1) return;
      g.save(); g.translate(-.10 * em * high, -.55 * em * high); g.rotate(-.13 * high); g.scale(a.scale, a.scale); g.font = this.font(em); g.textAlign = "center"; g.lineJoin = "round"; g.globalAlpha = 1 - gone;
      g.lineWidth = em * (a.scale > 2 ? .07 : .12); g.strokeStyle = "#2a0a02"; g.strokeText(h.letter, 0, em * .36);
      g.fillStyle = f < 5 ? "#fffaf0" : "#ffe7a0"; g.fillText(h.letter, 0, em * .36); g.restore();
  }
  /** The canvas is already moved to the letter's middle. Everything here lies under the page's own letters. */
  paint(h: FireHit, ms: number, a: Pose) {
    const { g } = this, { em } = h, last = h.power > 1, f = Math.floor(ms * .06 + 1e-6), seed = h.id * 7.13 + h.index * 3.7 + h.shape, end = last ? this.lastMs : this.ms, on = f < 12;
    const way = this.way(h); this.kind = last ? this.end(h) : -1;
    const lit = Math.exp(-ms / (last ? 170 : 85)), span = em * (last ? 4.2 + h.wide * .8 : 4.6), mid = last ? -h.offset * em : 0;
    g.save(); g.globalCompositeOperation = "lighter"; g.globalAlpha = lit; g.drawImage(this.glow, mid - span / 2, -span * .44, span, span * .84); g.restore();
    if (last) { if (this.kind === 1) this.blast(h, ms, seed); else if (this.kind === 2) this.eaten(h, ms, seed); else if (this.kind === 3) this.pillar(h, ms, seed); else this.finish(h, ms, seed, end); }
    // First frame: the letter is huge and the burst is already white over it. From the second on the letter lies on top.
    if (f === 0) this.big(h,a,f);
    if (on) {
      const light = SPIKE_INK[Math.min(5, f)]!, dark = (1 - light) as 0 | 1;
      g.save(); g.rotate(h.rot); if (h.mirror) g.scale(-1, 1);
      if (way === 1) this.fan(h, ms, f, seed, em); else if (way === 2) this.slash(h, ms, f, seed, em);
      if (a.spikes && way !== 2 && (way !== 1 || f < 3)) {
        const w = (last ? 3.15 : 4.0) * a.spikes * em;
        // Two sets of the drawn spikes, seven to nine points in all, no two hits alike.
        g.save(); g.rotate(1.75 + h.shape * .23); this.spikes((h.shape + 3) % 8, last ? dark : light, w * .86, a.spikeCut); g.restore();
        this.spikes(h.shape, light, w, a.spikeCut);
      }
      if (f < 3) {
        // The white disc: hottest on the second frame, then it opens.
        const w = em * h.power * DISC_SIZE[f]!;
        g.save(); g.globalAlpha = DISC_LIGHT[f]!; this.stamp(this.burst, DISC_FRAME[f]!, -w / 2, -w / 2, w, w);
        g.globalCompositeOperation = "lighter"; this.stamp(this.burst, DISC_FRAME[f]!, -w / 2, -w / 2, w, w); g.restore();
        if (f === 1) { g.save(); g.rotate(2.2); this.mark(13, 0, em * h.power * 2.0); g.rotate(2.6); g.globalCompositeOperation = "lighter"; g.globalAlpha = .75; this.mark(13, 0, em * h.power * 1.9); g.restore(); }
      }
      if (way === 3 && f > 0) {
        // Two crescents, one bright and one char, chase each other round the letter and close on it.
        const w = em * (1.9 + 1.5 * (1 - (1 - f / 11) ** 2)) * (last ? .9 : 1), n = h.shape % 3, thick = .17 * (1 - f / 12.5);
        for (const i of PAIR) { g.save(); g.rotate(f * .52 + i * Math.PI); g.scale(1, .86); this.circle(n + i * (n ? -1 : 1), ((f + i) % 2) as 0 | 1, w * (i ? .86 : 1), thick); g.restore(); }
      }
      if (a.ring && f > 1 && way === 0) {
        // Thick when it opens; from the sixth frame on a crescent that thins to a hair, turning a little.
        const w = em * a.ring * (last ? .98 : 1.22), n = h.shape % 3;
        g.save(); g.rotate(f * .16);
        if (f < 5) this.circle(n, RING_INK[f]!, w * RING_SIZE[f]!, 0);
        this.circle(n, RING_INK[f]!, w, f < 5 ? 0 : .115 * (1 - (f - 5) / 7.5)); g.restore();
      }
      if (last) {
        const k = 1 - (1 - clamp(ms / 200)) ** 2;
        for (let i = 0; i < 6; i++) { g.save(); g.rotate(i * Math.PI / 3 + .4); g.translate(em * (.45 + k * (1.25 + i % 3 * .34)), 0); g.rotate(-.75 + k * .5); this.mark(11 + i, (i + light) % 2 as 0 | 1, em * (.80 - .72 * a.ringCut)); g.restore(); }
      }
      g.restore();
    }
    this.sparks(em, ms, seed, last ? 26 : 8, last ? 2.6 : 1.9, last ? h.wide : .3, last ? h.offset : 0);
    this.grit(em, 0, .1, (ms - 12) / 1000, seed, last ? 16 : 10, way === 2 ? this.slant(h) : -Math.PI / 2, way === 2 ? 1.1 : way === 1 ? 2.4 : 6.283, last ? 12 : 9.5, way === 1 ? -6 : 9, .055, COOL, .32);
    if (!last && f > 1) this.embersUnder(em, ms, seed, h.mirror);
    // The word's own letters stand in front of the blow, as they do while it is typed.
    if (last && f < 9 && !this.kind) this.embers(h, ms - 80);
    if (f > 0) this.big(h,a,f);
  }
  /** Ending 1: the word is a charge. Two frames gold, then a ball of fire out of its middle, and the letters fly as coals. */
  private blast(h: FireHit, ms: number, seed: number) {
    const { g } = this, { em } = h, n = h.word.length, mid = -h.offset, t = (ms - 66) / 1000, f = Math.floor((ms - 66) * .06);
    if (t < 0) { this.gold(h, ms, 1); this.plain(h, 1); return; }
    this.light(mid * em, em * (h.wide + 6.5), 1.1 * Math.exp(-t / .07));
    for (let i = 0; i < 13; i++) {
      const own = rnd(seed, i + 7), lean = (i / 13) * 6.283 + own * .4, k = 1 - (1 - clamp(t / .13)) ** 3, out = smooth(.10 + .10 * own, .30 + .14 * own, t), rx = h.wide * .30 + .9 * k;
      this.flame((mid + Math.sin(lean) * rx) * em, (-Math.cos(lean) * .62 * k + .1) * em, em * (1.7 - .7 * out), em * (1.3 + 1.9 * own) * k * (.8 + .3 * Math.abs(Math.sin(lean))), ms * 1.2 + i * 60, seed + i * 1.9, 1 - out, lean);
    }
    if (f < 4) { const w = em * (h.wide + BLAST_W[f]!), hh = em * BLAST_H[f]!; g.save(); g.translate(mid * em, 0); g.globalAlpha = BLAST_LIGHT[f]!; this.stamp(this.burst, BLAST_FRAME[f]!, -w / 2, -hh / 2, w, hh); g.globalCompositeOperation = "lighter"; this.stamp(this.burst, BLAST_FRAME[f]!, -w / 2, -hh / 2, w, hh); g.restore(); }
    g.save(); g.font = this.font(em); g.textAlign = "center"; g.lineJoin = "round";
    for (let i = 0; i < n; i++) {
      const x = h.offsets[i]! - h.offset, u = x - mid, own = rnd(seed, i + 91), k = clamp(t / (.34 + .10 * own)); if (k >= 1) continue;
      const d = (1 - Math.exp(-7 * t)) / 7, px = x + (u * 5.5 + (own - .5) * 6) * d, py = (-9 - 7 * own) * d + 9 * t * t, s = 1 + .5 * (1 - k) * Math.min(1, t * 20);
      g.save(); g.translate(px * em, py * em); g.rotate((own - .5) * 9 * t); g.scale(s, s); g.globalAlpha = 1 - smooth(.55, 1, k); g.lineWidth = em * .13; g.strokeStyle = "#3a0d02"; g.strokeText(h.word[i]!, 0, em * .36); g.fillStyle = COOL[Math.min(5, Math.floor(k * 6))]!; g.fillText(h.word[i]!, 0, em * .36); g.restore();
    }
    g.restore();
    this.grit(em, mid, 0, t, seed + 3, 34, -Math.PI / 2, 6.283, 17, 10, .07, COOL, .46);
  }
  /** Ending 2: a burning edge goes through the word from one side; before it the letters stand, behind it only ash goes up. */
  private eaten(h: FireHit, ms: number, seed: number) {
    const { g } = this, { em } = h, side = h.mirror ? -1 : 1, from = h.offsets[0]! - .5 - h.offset, to = .5, wide = to - from, go = smooth(50, 330, ms) * 1.06, edge = side > 0 ? from + wide * go : to - wide * go;
    if (go < 1) { g.save(); g.beginPath(); if (side > 0) g.rect(edge * em, -em * 2, (to - edge + 3) * em, em * 4); else g.rect((from - 3) * em, -em * 2, (edge - from + 3) * em, em * 4); g.clip(); this.gold(h, ms, .6); this.plain(h, 1); g.restore(); }
    // Behind the edge its strokes still glow, and cool from white to dark red.
    g.save(); g.font = this.font(em); g.textAlign = "center";
    for (let i = 0; i < h.word.length; i++) { const x = h.offsets[i]! - h.offset, share = (side > 0 ? x - from : to - x) / wide, age = ms - 50 - share * 262, k = clamp((age - 20) / 210); if (age < 20 || k >= 1) continue; g.save(); g.translate(x * em, (.36 - .35 * k * k) * em); g.transform(1, 0, .12 * k * Math.sin(ms * .02 + i), 1 + .35 * k, 0, 0); g.globalAlpha = .9 * (1 - k); g.fillStyle = COOL[Math.min(5, 1 + Math.floor(k * 5))]!; g.fillText(h.word[i]!, 0, 0); g.restore(); }
    g.restore();
    const on = smooth(20, 70, ms) * (1 - smooth(320, 430, ms));
    for (let i = 0; i < 7; i++) { const own = rnd(seed, i + 7), lag = i * .20 * (.6 + own); this.flame((edge - side * lag) * em, em * (.62 - .05 * i), em * (1.35 - .07 * i), em * (2.7 - .28 * i) * (.75 + .5 * own), ms * 1.2 + i * 80, seed + i * 1.7, on * (1 - .09 * i), -side * .22); }
    this.light(edge * em, em * 4.4, .8 * on);
    for (let i = 0; i < 6; i++) { const at = 60 + i * 45, x = side > 0 ? from + wide * i / 5 : to - wide * i / 5; this.grit(em, x, -.1, (ms - at) / 1000, seed + i * 7, 7, -Math.PI / 2 - side * .3, 1.3, 8, -9, .055, COOL, .42);
      const t = (ms - at) / 1000, k = t / .44; if (k > 0 && k < 1) { g.save(); g.translate((x - side * (.9 * t + .25 * Math.sin(t * 14 + i))) * em, (-.2 - 4.2 * t) * em); g.rotate(t * 7 + i); g.globalAlpha = 1 - k * k; this.mark(11 + i, 1, em * (.62 - .3 * k)); g.restore(); } }
  }
  private pillarLayer(front: boolean, ms: number, seed: number, mid: number, em: number, up: number, out: number) {
    for (let i = 0; i < 9; i++) { const own = rnd(seed, i + 7), turn = ms * .017 + i * 2.4; if ((Math.cos(turn) > 0) !== front) continue; const high = (i % 3) * .75; this.flame((mid + Math.sin(turn) * (1.15 - .28 * (i % 3)) * (1 - .4 * out)) * em, (.62 - high * up) * em, em * (1.9 - .3 * (i % 3)) * (1 - .45 * out), em * (2.1 + 1.6 * own) * up * (1 - .3 * out), ms * 1.3 + i * 70, seed + i * 1.3, (1 - out) * Math.min(1, up * 1.6), -Math.sin(turn) * .16); }
  }
  /** Ending 3: the fire stands up in one pillar and draws the letters into it. */
  private pillar(h: FireHit, ms: number, seed: number) {
    const { g } = this, { em } = h, n = h.word.length, mid = -h.offset, up = smooth(40, 170, ms), out = smooth(300, 520, ms);
    if (ms < 90) this.gold(h, ms, 1 - ms / 90);
    this.light(mid * em, em * (h.wide * (1 - .5 * up) + 4.5), .9 * (1 - out));
    this.pillarLayer(false,ms,seed,mid,em,up,out);
    g.save(); g.font = this.font(em); g.textAlign = "center"; g.lineJoin = "round";
    for (let i = 0; i < n; i++) {
      const x = h.offsets[i]! - h.offset, u = x - mid, own = rnd(seed, i + 91), k = clamp((ms - 60 - Math.abs(u) * 26) / 320), p = k * k * (3 - 2 * k); if (k >= 1) continue;
      const turn = p * 5.5 * (u < 0 ? -1 : 1), px = mid + u * (1 - p) * Math.cos(turn * .7) + Math.sin(turn) * .5 * p, py = -4.0 * p * p - .3 * own * p, s = 1 - .62 * p;
      g.save(); g.translate(px * em, py * em); g.rotate(turn * .35); g.scale(s * (.35 + .65 * Math.abs(Math.cos(turn))), s); g.globalAlpha = 1 - smooth(.68, 1, k); g.lineWidth = em * .12; g.strokeStyle = "#3a0d02"; g.strokeText(h.word[i]!, 0, em * .36); g.fillStyle = COOL[Math.min(5, Math.floor(k * 5.5))]!; g.fillText(h.word[i]!, 0, em * .36); g.restore();
    }
    g.restore(); this.pillarLayer(true,ms,seed,mid,em,up,out);
    for (let i = 0; i < 4; i++) this.grit(em, mid, .4, (ms - 60 - i * 70) / 1000, seed + i * 9, 9, -Math.PI / 2, .9, 13, -12, .06, COOL, .44);
  }
  /** The whole word in a thick gold line, `k` of its full width. */
  private gold(h: FireHit, ms: number, k: number) {
    const { g } = this, { em } = h; g.save(); g.font = this.font(em); g.textAlign = "center"; g.lineJoin = "round"; g.translate(0, em * .36);
    for (let pass = 0; pass < 2; pass++) {
      const width = pass ? .44 * k + .06 : .62 * k + .10, colour = pass ? "#ffd873" : "#ff7a14"; g.lineWidth = em * width; g.strokeStyle = colour; for (let i = 0; i < h.word.length; i++) g.strokeText(h.word[i]!, (h.offsets[i]! - h.offset) * em, 0); }
    g.restore();
  }
  private plain(h: FireHit, alpha: number) { const { g } = this; g.save(); g.globalAlpha = alpha; for (let i = 0; i < h.word.length; i++) this.glyph(h.word[i]!, h.offsets[i]! - h.offset, h.em, "#fffbe9", "#2a0a02", .12); g.restore(); }
  private tongues(h: FireHit, ms: number, seed: number, from: number, wide: number, gone: number,
      n: number, w: number, tall: number, foot: number, salt: number, alpha: number) {
    const em = h.em, start = 80;
      for (let i = 0; i < n; i++) {
        const own = rnd(seed, i + salt), x = from + wide * (i + .5) / n + (own - .5) * .34, u = Math.abs((x - from) / wide * 2 - 1), far = start + Math.abs(x - h.offset) * 24;
        const k = smooth(far, far + 70, ms) * (1 - smooth(.10 + .30 * (1 - u) * own, .62 + .38 * own, gone));
        this.flame((x - h.offset) * em, em * (foot + .16 * rnd(seed, i + salt + 30)), em * w * (.85 + .3 * own), em * tall * (.72 + .46 * own) * (1.06 - .42 * u * u) * (.60 + .40 * k), ms + i * 90, seed + salt + i * 1.7, Math.min(1, k * 1.7) * alpha);
      }
  }
  /** The last letter: the whole word flashes in a thick gold line for two frames (the reference's frame), and only then burns away. */
  private finish(h: FireHit, ms: number, seed: number, end: number) {
    const { g } = this, { em } = h, f = Math.floor(ms * .06 + 1e-6), from = h.offsets[0]! - .35, to = h.offset + .45, wide = to - from, gone = smooth(250, end, ms), start = 80;
    this.tongues(h,ms,seed,from,wide,gone,Math.max(2, Math.round(wide / .85)), 2.0, 2.65, .44, 5, .94);
    if (ms < 330) {
      const k = f < 2 ? 1 : Math.exp(-(ms - 33) / 42);
      g.save(); g.font = this.font(em); g.textAlign = "center"; g.lineJoin = "round"; g.translate(0, em * .36);
      g.globalAlpha = 1 - smooth(150, 330, ms);
      for (let pass = 0; pass < 2; pass++) {
      const width = pass ? .44 * k + .10 : .62 * k + .16, colour = pass ? "#ffd873" : "#ff7a14";
        g.lineWidth = em * width; g.strokeStyle = colour; if (width > .5) g.globalAlpha *= .75;
        for (let i = 0; i < h.word.length - 1; i++) g.strokeText(h.word[i]!, (h.offsets[i]! - h.offset) * em, 0);
        g.globalAlpha = 1 - smooth(150, 330, ms);
      }
      g.restore();
    }
    this.embers(h, ms - start);
    this.tongues(h,ms,seed,from,wide,gone,Math.max(3, Math.round(wide / .60)), 1.65, .72, .56, 60, .82);
  }
}
