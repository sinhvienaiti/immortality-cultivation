/**
 * Letter strikes: a right key hits the letter in place and the letter stays (settings `letterEffect`:
 * ink-strike, golden-strike, sword-flash, jade-ripple). Twelve frames, measured in
 * .agents/skills/game-living-text/references/recipes.md §2.
 * Source: games/.wt-ic-hoang-kim-ui/src/ui/{soul-motion,soul-strike}.ts (adapted: screen space only, the
 * chosen face and size, four looks, one canvas under the bar).
 * All contours come from the painted gai-*, vong-*, manh-* stills; code places, times, tints and cuts them.
 */
import type { LetterEffectSetting, TypingFxSetting } from "../app/storage";

export type StrikeEffect = Extract<LetterEffectSetting, "ink-strike" | "golden-strike" | "sword-flash" | "jade-ripple">;
export type FlightEffect = Exclude<LetterEffectSetting, StrikeEffect>;

export const STRIKE = { pool: 12, frames: 12, calmMs: 120 } as const;
/** A struck letter's lasting colour. */
export const TYPED_INK = "#FFE3A0";
const OUTLINE = "#0B1322";
export const STRIKE_ART = (import.meta.env?.BASE_URL ?? "/") + "assets/immortality-cultivation/ui/souls/";

interface Look { readonly inks: readonly [string, string]; readonly spikes: readonly number[]; readonly rings: boolean; readonly shards: boolean }
export const STRIKE_LOOKS: Readonly<Record<StrikeEffect, Look>> = {
  "ink-strike": { inks: ["#F2FFFB", "#101B33"], spikes: [1, 2, 3, 4, 5, 6, 7, 8], rings: true, shards: true },
  "golden-strike": { inks: ["#FFE3A0", "#4A2A0A"], spikes: [1, 2, 3, 4, 5, 6, 7, 8], rings: true, shards: true },
  "sword-flash": { inks: ["#F7FCFF", "#8FCBFF"], spikes: [5, 7, 8], rings: false, shards: false },
  "jade-ripple": { inks: ["#C9FFEC", "#4FD3AE"], spikes: [], rings: true, shards: false },
};
export const isStrike = (effect: LetterEffectSetting): effect is StrikeEffect => effect in STRIKE_LOOKS;

const TAU = Math.PI * 2;
const clamp = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const out3 = (t: number): number => 1 - (1 - clamp(t)) ** 3;
function rnd(seed: number, k: number): number {
  let n = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(k + 1, 0xc2b2ae35);
  n = Math.imul(n ^ (n >>> 13), 0x27d4eb2f);
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296;
}

/** Sizes in letters. `cut` values run 0–1 as the brushwork is eaten; `gone` fades a letter whose word has left. */
export interface StrikePose {
  on: boolean; scale: number; flash: number; flip: number; spikes: number; spikeCut: number;
  ring: number; ringWidth: number; ringCut: number; ring2: number; ring2Width: number; ring2Cut: number; gone: number;
}
export const strikePose = (): StrikePose => ({ on: false, scale: 1, flash: 0, flip: 0, spikes: 0, spikeCut: 0, ring: 0, ringWidth: 0, ringCut: 0, ring2: 0, ring2Width: 0, ring2Cut: 0, gone: 0 });

/** One strike at `ms` after its first drawn frame, on the recipe's 60 Hz frames. Soft halves how far it goes beyond the letter. */
export function strike(look: StrikeEffect, ms: number, power: number, soft: boolean, out: StrikePose): StrikePose {
  const f = Math.floor(ms * .06 + 1e-6), reach = soft ? .5 : 1;
  const frames = look === "sword-flash" ? 8 : STRIKE.frames;
  out.on = ms >= 0 && f < frames;
  out.flash = clamp(1 - f / 4);
  out.spikes = out.spikeCut = out.ring = out.ringWidth = out.ringCut = out.ring2 = out.ring2Width = out.ring2Cut = out.flip = 0;
  if (look === "jade-ripple") {
    out.scale = 1 + .35 * reach * (1 - out3(f / 5));
    out.ring = jadeRing(f, power, reach); out.ringWidth = jadeWidth(f); out.ringCut = clamp((f - 4) / 5);
    out.ring2 = jadeRing(f - 3, power, reach); out.ring2Width = jadeWidth(f - 3); out.ring2Cut = clamp((f - 7) / 5);
    out.gone = clamp((f - 5) / 6);
    return out;
  }
  const sword = look === "sword-flash", settled = sword ? 8 : 9;
  const bump = f > 3 && f < settled ? Math.sin((f - 3) / (settled - 3) * Math.PI) * .12 : 0;
  out.scale = 1 + power * reach * (2 * (1 - out3(f / 3)) + bump);
  out.flip = f >= 1 && f < 5 ? f % 2 : 0;
  if (sword) {
    out.spikes = f < 8 ? beyond(2.5 * power, reach) : 0;
    out.spikeCut = clamp((f - 2) / 6);
    out.gone = clamp((f - 3) / 5);
    return out;
  }
  out.spikes = f < 6 ? beyond(2.5 * (.8 + .2 * out3(f / 3)) * power, reach) : 0;
  out.spikeCut = clamp((f - 3) / 3);
  out.ring = f >= 1 ? beyond((.9 + 1.1 * out3((f - 1) / 6)) * power, reach) : 0;
  out.ringWidth = .22 * (1 - clamp((f - 2) / 7)) + .03;
  out.ringCut = out.gone = clamp((f - 6) / 6);
  return out;
}
const beyond = (size: number, reach: number): number => size <= 1 ? size : 1 + (size - 1) * reach;
const jadeRing = (f: number, power: number, reach: number): number => f < 0 || f >= 9 ? 0 : beyond((1 + 1.1 * out3(f / 7)) * power, reach);
const jadeWidth = (f: number): number => .16 * (1 - clamp(f / 8)) + .03;

/** Off and Reduced: no shape, no size, only the letter's own light for 120 ms. Built once. */
const CALM = Array.from({ length: 9 }, (_, i) => "#FF" + [0xE3, 0xA0].map(c => Math.round(c + (255 - c) * i / 8).toString(16).padStart(2, "0")).join("").toUpperCase());
export const calmInk = (age: number): string => age < 0 || age >= STRIKE.calmMs ? TYPED_INK : CALM[Math.ceil((1 - age / STRIKE.calmMs) * 8)]!;

type Inks = readonly [HTMLCanvasElement, HTMLCanvasElement];
interface Paint { readonly spikes: (Inks | undefined)[]; readonly rings: (Inks | undefined)[]; readonly shards: (Inks | undefined)[] }
const paints = new WeakMap<Document, Map<StrikeEffect, Paint>>();

/** Decode and tint a look once per document, when it is chosen; never on a key. */
function loadPaint(doc: Document, effect: StrikeEffect): Paint {
  let cache = paints.get(doc);
  if (!cache) paints.set(doc, cache = new Map());
  let paint = cache.get(effect);
  if (paint) return paint;
  const look = STRIKE_LOOKS[effect];
  cache.set(effect, paint = { spikes: [], rings: [], shards: [] });
  const load = (into: (Inks | undefined)[], at: number, name: string): void => {
    into[at] = undefined;
    const image = doc.createElement("img");
    image.onload = () => {
      const tinted = look.inks.map(ink => {
        const tile = doc.createElement("canvas"); tile.width = tile.height = 256;
        const g = tile.getContext("2d");
        if (!g) return tile;
        g.drawImage(image, 0, 0, 256, 256);
        g.globalCompositeOperation = "source-in"; g.fillStyle = ink; g.fillRect(0, 0, 256, 256);
        return tile;
      });
      into[at] = [tinted[0]!, tinted[1]!];
    };
    image.src = STRIKE_ART + name + ".webp";
  };
  look.spikes.forEach((n, i) => load(paint!.spikes, i, "gai-" + n));
  if (look.rings) for (let i = 0; i < 3; i += 1) load(paint.rings, i, "vong-" + (i + 1));
  if (look.shards) for (let i = 0; i < 6; i += 1) load(paint.shards, i, "manh-" + (i + 1));
  return paint;
}

/** The face a struck letter is drawn in: the bar's own, so canvas and DOM letters coincide. */
export interface StrikeFace { font: string; em: number; /** Baseline below the letter box's middle, px. */ base: number; /** Letter spacing, px. */ spacing: number; /** Outline width, px. */ outline: number }

export interface Hit {
  key: string; generation: number; index: number; letter: string; effect: StrikeEffect;
  start: number; power: number; calm: boolean; readonly pose: StrikePose;
  shape: number; rot: number; mirror: boolean; x: number; y: number; font: string; em: number; base: number; outline: number;
  /** The word still shows this letter, so the DOM letter takes over once the size has settled. */
  shown: boolean; placed: boolean;
}

/** Twelve reusable hits. A thirteenth takes the oldest at once. */
export class StrikePool {
  readonly hits: readonly Hit[] = Array.from({ length: STRIKE.pool }, () => ({
    key: "", generation: -1, index: -1, letter: "", effect: "ink-strike" as StrikeEffect, start: -1, power: 1, calm: false, pose: strikePose(),
    shape: 0, rot: 0, mirror: false, x: 0, y: 0, font: "", em: 30, base: 0, outline: 4, shown: false, placed: false,
  }));
  private serial = 0;
  private last = -1;

  trigger(key: string, generation: number, index: number, letter: string, effect: StrikeEffect, last: boolean, now: number, soft: boolean, calm: boolean): Hit {
    const h = this.hits[this.serial % this.hits.length]!;
    this.serial += 1;
    const count = Math.max(1, STRIKE_LOOKS[effect].spikes.length);
    // Never the same burst twice running, and never at the same turn.
    const next = this.last < 0 || count < 2 ? Math.floor(rnd(this.serial, 9) * count) : (this.last + 1 + Math.floor(rnd(this.serial, 9) * (count - 1))) % count;
    this.last = next;
    h.key = key; h.generation = generation; h.index = index; h.letter = letter; h.effect = effect;
    h.start = now; h.power = last ? 1.35 : 1; h.calm = calm; h.shown = false; h.placed = false;
    h.shape = next; h.rot = rnd(this.serial, 8) * TAU; h.mirror = rnd(this.serial, 7) > .5;
    strike(effect, 0, h.power, soft, h.pose);
    return h;
  }
  at(key: string, generation: number, index: number): Hit | undefined {
    for (const h of this.hits) if (h.index === index && h.generation === generation && h.key === key) return h;
    return undefined;
  }
  cancel(key: string, generation: number, from: number): void {
    for (const h of this.hits) if (h.key === key && h.generation === generation && h.index >= from) { h.key = ""; h.index = -1; }
  }
  /** Move every hit to this frame and retire the finished ones. A key read later this frame starts at frame 0. */
  advance(now: number, soft: boolean, calm: boolean): void {
    for (const h of this.hits) if (h.index >= 0) {
      h.calm ||= calm;
      if (h.calm ? now - h.start >= STRIKE.calmMs : !strike(h.effect, now - h.start, h.power, soft, h.pose).on) { h.key = ""; h.index = -1; }
    }
  }
}

/** Does the canvas own this letter now? Then the DOM letter hides, or both would show. */
export const strikeOwns = (h: Hit | undefined): boolean => h !== undefined && !h.calm && (h.pose.scale !== 1 || h.pose.flash > 0);

/**
 * One canvas in `parent` just before `under`, so every DOM letter lies above it.
 * `begin` (after the frame's keys, before letters are drawn) → place letters → `paint`.
 */
export function createLetterStrikes(parent: HTMLElement, under: HTMLElement | null) {
  const doc = parent.ownerDocument;
  const canvas = doc.createElement("canvas");
  canvas.className = "ic-letter-strike";
  canvas.setAttribute("aria-hidden", "true");
  canvas.hidden = true;
  if (under && parent.insertBefore) parent.insertBefore(canvas, under); else parent.append(canvas);
  const g = canvas.getContext("2d");
  const pool = new StrikePool();
  let width = 0, height = 0, density = 0;

  function stamp(inks: Inks | undefined, ink: number, w: number): void {
    if (inks) g!.drawImage(inks[ink]!, -w / 2, -w / 2, w, w);
  }
  function hole(w: number, radius: number): void {
    g!.beginPath(); g!.rect(-w, -w, w * 2, w * 2);
    g!.moveTo(radius, 0); g!.arc(0, 0, radius, 0, TAU); g!.clip("evenodd");
  }
  /** A brush ring thins from inside and is eaten round to a crescent. The still's own edge is never redrawn. */
  function ring(inks: Inks | undefined, ink: number, w: number, thick: number, cut: number, turn: number): void {
    if (w <= 0 || cut >= 1) return;
    g!.save(); g!.rotate(turn);
    if (cut > 0) { g!.beginPath(); g!.moveTo(0, 0); g!.arc(0, 0, w, TAU * cut, TAU); g!.closePath(); g!.clip(); }
    if (thick < .2) hole(w, w * (.45 - thick));
    stamp(inks, ink, w);
    g!.restore();
  }
  function draw(h: Hit, left: number, top: number, age: number): void {
    const a = h.pose, em = h.em, look = STRIKE_LOOKS[h.effect], art = loadPaint(doc, h.effect);
    g!.save();
    g!.translate(h.x - left, h.y - top);
    g!.save();
    g!.rotate(h.rot);
    if (h.mirror) g!.scale(-1, 1);
    if (a.spikes > 0) {
      const w = a.spikes * em;
      g!.save();
      if (a.spikeCut > 0) hole(w, w * .52 * a.spikeCut);
      stamp(art.spikes[h.shape], a.flip, w);
      g!.restore();
    }
    if (look.rings) {
      const jade = h.effect === "jade-ripple";
      ring(art.rings[h.shape % 3], jade ? 0 : 1 - a.flip, a.ring * em, a.ringWidth, a.ringCut, 0);
      if (a.ring2 > 0) ring(art.rings[(h.shape + 1) % 3], 1, a.ring2 * em, a.ring2Width, a.ring2Cut, 2.1);
    }
    if (look.shards && h.power > 1) {
      const k = 1 - (1 - Math.min(1, age / 200)) ** 2;
      for (let i = 0; i < 6; i += 1) {
        g!.rotate(Math.PI / 3); g!.save();
        g!.translate(em * (.32 + k * (1 + i % 3 * .19)), 0); g!.rotate(k * 1.8);
        stamp(art.shards[i], i % 2, em * (.38 - .32 * a.ringCut)); g!.restore();
      }
    }
    g!.restore();
    // The enlarged letter, or the whole hit when its word has already left the slot.
    if (!h.shown || strikeOwns(h)) {
      g!.scale(a.scale, a.scale);
      g!.font = h.font;
      g!.textAlign = "center"; g!.textBaseline = "alphabetic"; g!.lineJoin = "miter"; g!.miterLimit = 4;
      g!.lineWidth = h.outline / Math.sqrt(a.scale);
      g!.strokeStyle = OUTLINE; g!.fillStyle = a.flash > 0 ? look.inks[0] : TYPED_INK;
      g!.globalAlpha = h.shown ? 1 : 1 - a.gone;
      g!.strokeText(h.letter, 0, h.base); g!.fillText(h.letter, 0, h.base);
    }
    g!.restore();
  }

  return {
    pool, canvas,
    /** Decode the chosen look ahead of the first key. */
    prepare(effect: LetterEffectSetting): void { if (g && isStrike(effect)) loadPaint(doc, effect); },
    begin(now: number, effects: TypingFxSetting, reduced: boolean): void {
      for (const h of pool.hits) h.shown = false;
      pool.advance(now, effects === "soft", reduced || effects === "off");
    },
    /** `originX/Y`: where the canvas' own (0, 0) lies on screen; 0 for a fixed canvas. */
    paint(now: number, originX = 0, originY = 0): void {
      if (!g) return;
      let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
      for (const h of pool.hits) if (h.index >= 0 && !h.calm) {
        const pad = h.em * (h.power > 1 ? 2.7 : 2);
        l = Math.min(l, h.x - pad); r = Math.max(r, h.x + pad); t = Math.min(t, h.y - pad); b = Math.max(b, h.y + pad);
      }
      if (r < l) { if (!canvas.hidden) canvas.hidden = true; return; }
      const dpr = Math.min(2, doc.defaultView!.devicePixelRatio || 1);
      l = Math.floor(l); t = Math.floor(t);
      // Grow in tiles only when strikes lie further apart; never shrink while typing.
      if (dpr !== density || r - l > width || b - t > height) {
        width = Math.max(width, Math.ceil((r - l) / 128) * 128); height = Math.max(height, Math.ceil((b - t) / 128) * 128); density = dpr;
        canvas.width = Math.ceil(width * dpr); canvas.height = Math.ceil(height * dpr);
        canvas.style.setProperty("width", width + "px"); canvas.style.setProperty("height", height + "px");
      }
      canvas.style.setProperty("transform", "translate(" + (l - originX) + "px, " + (t - originY) + "px)");
      canvas.hidden = false;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (const h of pool.hits) if (h.index >= 0 && !h.calm) draw(h, l, t, now - h.start);
    },
    dispose(): void { canvas.remove(); },
  };
}
export type LetterStrikes = ReturnType<typeof createLetterStrikes>;
