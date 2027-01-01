import type { strike } from "./soul-motion";
import { SOUL_ART } from "./styles/souls";

const DISC_SIZE = [1.9, 2.4] as const;
const DISC_LIGHT = [.9, 1] as const;
const EDGE = [[.58, .28], [.42, .34], [.28, .5]] as const;

export type Pose = ReturnType<typeof strike>;
export interface Sheet { readonly image: HTMLImageElement; readonly w: number; readonly h: number; readonly cols: number }
export const clamp = (v: number) => Math.min(1, Math.max(0, v));
export const smooth = (a: number, b: number, v: number) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
export const rnd = (seed: number, k: number) => { const v = Math.sin(seed * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
export interface FireHit { letter: string; em: number; power: number; rot: number; shape: number; mirror: boolean; index: number; id: number; wide: number; offset: number; word: string; offsets: ArrayLike<number> }

/**
 * What every element shares, and no more: full size on the first frame, two inks against each other, short, then silence.
 * Shape, how the letter moves, what stays, and how the word ends belong to each element (owner, 31/12/2026: "mỗi hệ cần có 1 style riêng").
 */
const SPIKE_INK = [0, 0, 1, 0, 1, 0] as const;

/** Draws numbers 0..n-1 in a new order each round, and never one that came just before: two words in a row never look alike. */
export class Turns {
  private readonly bag = new Uint8Array(4);
  private readonly keys = new Float64Array(48).fill(NaN);
  private readonly values = new Uint8Array(48);
  private next = 0;
  private count = 0;
  private last = -1;

  of(key: number): number {
    const known = this.keys.indexOf(key);
    if (known >= 0) return this.values[known]!;
    if (!this.count) {
      for (let i = 0; i < this.bag.length; ++i) {
        const j = Math.floor(Math.random() * (i + 1));
        this.bag[i] = this.bag[j]!;
        this.bag[j] = i;
      }
      this.count = this.bag.length;
      if (this.bag[this.count - 1] === this.last) this.bag.reverse();
    }
    this.keys[this.next] = key;
    this.last = this.values[this.next] = this.bag[--this.count]!;
    this.next = (this.next + 1) % this.keys.length;
    return this.last;
  }
}

export abstract class ElementStrike {
  /** Four ways to strike a key and four ways a word ends (owner, 31/12/2026: "có vài hướng để random mỗi từ"). */
  private readonly ways = new Turns(); private readonly ends = new Turns();
  // One draw per hit, stable across overlapping frames. A flash skips the next key.
  private readonly litKeys = new Float64Array(48).fill(NaN);
  private readonly lit = new Uint8Array(48);
  private cursor = 0;
  private since = 1;
  protected flashes(h: FireHit): boolean {
    const key = h.id * 32 + h.index, at = this.litKeys.indexOf(key);
    if (at >= 0) return this.lit[at] === 1;
    const fire = this.since > 0 && (this.since >= 6 || Math.random() < .10 + .09 * this.since);
    this.since = fire ? 0 : this.since + 1;
    this.litKeys[this.cursor] = key;
    this.lit[this.cursor] = Number(fire);
    this.cursor = (this.cursor + 1) % this.lit.length;
    return fire;
  }
  /** A star of light with four thin points, `size` ems from tip to tip: needles drawn out two ways over a small heart. `row`: 0 ice, 1 thunder. */
  protected star(s: Sheet, row: number, em: number, x: number, y: number, size: number, thin: number, rot: number, alpha: number) {
    if (size <= .02 || alpha <= .01) return;
    const { g } = this, w = em * size, n = row * 3;
    g.save(); g.translate(x * em, y * em); g.rotate(rot); g.globalCompositeOperation = "lighter"; g.globalAlpha = Math.min(1, alpha);
    this.stamp(s, n + 2, -w / 2, -w * thin / 2, w, w * thin); this.stamp(s, n + 1, -w * thin / 2, -w * .40, w * thin, w * .80); this.stamp(s, n, -w * .17, -w * .17, w * .34, w * .34); g.restore();
  }
  protected way(h: FireHit) { return this.ways.of(h.id * 32 + h.index); }
  protected end(h: FireHit) { return this.ends.of(h.id); }
  protected readonly glow: HTMLCanvasElement;
  private readonly sheets: HTMLImageElement[] = [];
  /** How long a hit is drawn, and the last one of a word. */
  abstract readonly ms: number;
  abstract readonly lastMs: number;
  private readonly edge: string;
  private readonly streaks: HTMLCanvasElement;
  constructor(private readonly doc: Document, protected readonly g: CanvasRenderingContext2D, protected readonly font: (em: number) => string, glow: readonly [string, string, string],
      colours: readonly string[], rgb: string, soft?: string) {
    this.edge = "rgb(" + rgb + ")";
    // Atlas of round-ended streaks at eight aspect ratios, one row per cooling colour.
    this.streaks = doc.createElement("canvas");
    this.streaks.width = 8 * 80;
    this.streaks.height = colours.length * 12;
    const ctx = this.streaks.getContext("2d")!;
    ctx.lineCap = "round";
    ctx.lineWidth = 8;
    for (let row = 0; row < colours.length; row++) {
      ctx.strokeStyle = colours[row]!;
      for (let col = 0; col < 8; col++) {
        const x = col * 80 + 6, y = row * 12 + 6;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 8 * col, y); ctx.stroke();
      }
    }
    this.glow = doc.createElement("canvas"); this.glow.width = this.glow.height = 128;
    const c = this.glow.getContext("2d")!, r = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    if (soft) for (let i = 0; i <= 10; i++) r.addColorStop(i / 10, `rgba(${soft},${(.62 * (1 - i / 10) ** 3.2).toFixed(4)})`);   // a light with no rim
    else { r.addColorStop(0, glow[0]); r.addColorStop(.35, glow[1]); r.addColorStop(1, glow[2]); }
    c.fillStyle = r; c.fillRect(0, 0, 128, 128);
  }
  dispose() {
    // Chrome keeps detached image nodes alive after removeAttribute("src").
    // An empty source drops both the decoded sheet and its pending load.
    for (const image of this.sheets) image.src = "";
    this.sheets.length = 0;
    this.glow.width = this.streaks.width = 0;
  }
  get ready(): Promise<void> {
    return Promise.all(this.sheets.map(async image => {
      try {
        await image.decode();
        if (!image.getAttribute("src") || typeof OffscreenCanvas === "undefined") return;
        // WebP decode alone leaves the first downsized draws on the typing path.
        // Warm the four sampling scales during prep. Keep drawing the original
        // image: using an intermediate bitmap changes subpixel edges.
        const scratch = new OffscreenCanvas(256, 256);
        const ctx = scratch.getContext("2d");
        if (!ctx || !scratch.transferToImageBitmap) return;
        ctx.imageSmoothingQuality = "high";
        for (let scale = 1; scale <= 8; scale *= 2) {
          ctx.drawImage(image, 0, 0, image.naturalWidth / scale, image.naturalHeight / scale);
          scratch.transferToImageBitmap().close();
        }
      } catch (error) {
        if (image.getAttribute("src")) console.warn("Soul sheet unavailable", image.src, error);
      }
    })).then(() => {});
  }
  protected sheet(name: string, w: number, h: number, cols: number): Sheet { const image = this.doc.createElement("img"); image.src = SOUL_ART + name + ".webp"; this.sheets.push(image); return { image, w, h, cols }; }
  protected stamp(s: Sheet, n: number, x: number, y: number, w: number, h: number) {
    this.g.imageSmoothingQuality = "high";
    if (s.image.complete && s.image.naturalWidth) this.g.drawImage(s.image, n % s.cols * s.w, Math.floor(n / s.cols) * s.h, s.w, s.h, x, y, w, h);
  }
  protected light(x: number, span: number, alpha: number) {
    if (alpha <= .01) return;
    const { g } = this; g.save(); g.globalCompositeOperation = "lighter"; g.globalAlpha = Math.min(1, alpha); g.drawImage(this.glow, x - span / 2, -span * .44, span, span * .84); g.restore();
  }
  protected glyph(text: string, x: number, em: number, fill: string, line: string, width = .12) {
    const { g } = this; g.font = this.font(em); g.textAlign = "center"; g.lineJoin = "round"; g.lineWidth = em * width; g.strokeStyle = line; g.strokeText(text, x * em, em * .36); g.fillStyle = fill; g.fillText(text, x * em, em * .36);
  }
  /** Bright grit: thrown from (x, y) about the angle `aim`, pulled down (or up: negative `pull`), each a short streak along its way. `floor`: it knocks there once. */
  protected grit(em: number, x: number, y: number, t: number, seed: number, n: number, aim: number, spread: number, speed: number, pull: number, size: number, colours: readonly string[], life = .34, floor = 9) {
    if (t <= 0) return;
    const { g } = this; g.save(); g.lineCap = "round"; g.globalCompositeOperation = "lighter";
    for (let i = 0; i < n; i++) {
      const own = rnd(seed, i + 201), end = life * (.55 + .8 * rnd(seed, i + 231)), k = t / end; if (k >= 1) continue;
      const a = aim + (rnd(seed, i + 261) - .5) * spread, v = speed * (.3 + .95 * own), vx = Math.cos(a) * v, vy = Math.sin(a) * v;
      const before = Math.max(0, t - .022 - .012 * own);
      const d = (1 - Math.exp(-4.4 * t)) / 4.4, prev = (1 - Math.exp(-4.4 * before)) / 4.4;
      let py = y + vy * d + pull * t * t / 2, qy = y + vy * prev + pull * before * before / 2;
      if (py > floor) py = floor - Math.min(.35, (py - floor) * .45);
      if (qy > floor) qy = floor - Math.min(.35, (qy - floor) * .45);
      const width = Math.max(1, em * size * (.5 + .7 * rnd(seed, i + 291)) * (1 - .6 * k));
      g.globalAlpha = 1 - k * k;
      this.streak(Math.floor(k * colours.length), (x + vx * prev) * em, qy * em,
        vx * (d - prev) * em, (py - qy) * em, width);
    }
    g.restore();
  }
  protected streak(row: number, x: number, y: number, dx: number, dy: number, width: number) {
    const g = this.g, length = Math.sqrt(dx * dx + dy * dy);
    const col = Math.min(7, Math.round(length / width));
    g.save(); g.translate(x, y); g.rotate(Math.atan2(dy, dx));
    g.drawImage(this.streaks, col * 80 + 2, row * 12 + 2, 8 * (1 + col), 8,
      -width / 2, -width / 2, length + width, width);
    g.restore();
  }
  private hole(w: number, x: number, r: number) {
    const g = this.g;
    g.beginPath(); g.rect(-w, -w, w * 2, w * 2); g.moveTo(x + r, 0);
    g.arc(x, 0, r, 0, Math.PI * 2); g.clip("evenodd");
  }
  private masked(marks: Sheet, n: number, ink: number, w: number, cut: number, dark: number) {
    const g = this.g;
    g.save();
    if (ink) g.globalAlpha = dark;
    if (cut) this.hole(w, 0, w * .52 * cut);
    this.stamp(marks, ink * 9 + n, -w / 2, -w / 2, w, w);
    g.restore();
  }
  /**
   * The blow ice and thunder share with fire, measured on Typing Break: long uneven spikes in two sets, light and dark in turn, and a
   * white heart for two frames, then silence. The reference's ring is one slim line for a sixth of a second; a thick one on every key
   * reads as circles and nothing else (owner, 31/12/2026: "lạm dụng vòng tròn… dày và rối"). So: `hoop` only where it is asked for,
   * never whole, never doubled. `marks`: spikes 0-7 in two inks; `hoop`: three slim brush rings.
   */
  protected punch(h: FireHit, a: Pose, f: number, marks: Sheet, burst: Sheet, disc: readonly [number, number], hoop: Sheet | null, big = 1, glare = 1, dark = 1) {
    if (f > 9) return;
    const { g } = this, { em } = h, last = h.power > 1, light = SPIKE_INK[Math.min(5, f)]!;
    g.save(); g.rotate(h.rot); if (h.mirror) g.scale(-1, 1);
    if (a.spikes) {
      const w = (last ? 3.5 : 4.4) * a.spikes * em * big;
      if (f < 3) { g.save(); g.rotate(1.75 + h.shape * .23); this.masked(marks, (h.shape + 3) % 8, 1 - light, w * .72, a.spikeCut, dark); g.restore(); }
      this.masked(marks, h.shape, light, w, a.spikeCut, dark);
    }
    if (f < 2) {
      const w = em * h.power * DISC_SIZE[f]!; g.save(); g.globalAlpha = DISC_LIGHT[f]!; this.stamp(burst, disc[f]!, -w / 2, -w / 2, w, w);
      g.globalAlpha *= glare; g.globalCompositeOperation = "lighter"; this.stamp(burst, disc[f]!, -w / 2, -w / 2, w, w); g.restore();
    }
    if (hoop && f > 2 && f < 9) {
      const k = (f - 3) / 5.5, w = em * (1.75 + .55 * (1 - (1 - k) ** 2)) * (last ? 1.1 : 1), moon = .085 * (1 - k);
      g.save(); g.rotate(h.shape * 1.3 + f * .22); this.hole(w, w * moon, w * .462); this.stamp(hoop, h.shape % 3, -w / 2, -w / 2, w, w); g.restore();
    }
    g.restore();
  }
  /** A soft dark edge in the letter's own shape, so that it is read through everything round it. Never a disc: that is one more circle. */
  protected pool(letter: string, em: number, alpha: number) {
    if (alpha <= .01) return;
    const { g } = this; g.save(); g.font = this.font(em); g.textAlign = "center"; g.lineJoin = "round"; g.strokeStyle = this.edge;
    for (const [w, k] of EDGE) { g.globalAlpha = alpha * k; g.lineWidth = em * w; g.strokeText(letter, 0, em * .36); }
    g.restore();
  }
  /** The letter comes down from above, three sizes large and a little askew, and is stamped into its place. */
  protected drop(h: FireHit, a: Pose, f: number, hot: string, warm: string, line: string) {
    if (f > 11 || !(a.scale !== 1 || a.flash > 0)) return;
    const { g } = this, { em } = h, high = clamp((a.scale - 1.13 * h.power) / 2);
    g.save(); g.translate(-.10 * em * high, -.55 * em * high); g.rotate(-.13 * high); g.scale(a.scale, a.scale); this.glyph(h.letter, 0, em, f < 5 ? hot : warm, line, a.scale > 2 ? .07 : .12); g.restore();
  }
  abstract pad(h: FireHit): number;
  abstract paint(h: FireHit, ms: number, a: Pose): void;
}
