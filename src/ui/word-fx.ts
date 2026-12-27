import { TypingFxSprites } from "./typing-fx-sprites";
import { MotionBlend } from "./typing-hints";
import { TYPING_PALETTE } from "./palette";
import type { TypingFxSetting } from "../app/storage";

/** Presentation clock only: it never schedules, holds or dispatches a Cast. */
export const WORD_FX = { enterMs: 220, promoteMs: 95, earlyMs: 40, staggerMs: 1000 / 60, keyMs: 120, keyPeakMs: 28, keyScale: 1.18, errorMs: 190, flashMs: 40, exitMs: 640, reducedMs: 120, replaceMs: 80, flights: 16, motes: 8, motePx: 36, moteOpacity: .9 } as const;
export type WordPhase = "empty" | "enter" | "steady";
export type WordDirection = "attack" | "defence";
export interface WordParticle { x: number; y: number; turn: number; opacity: number }

const clamp = (n: number): number => Math.max(0, Math.min(1, n));
const GOLD = TYPING_PALETTE["gold-imperial"], RADIANCE = TYPING_PALETTE["gold-radiance"], IVORY = TYPING_PALETTE["paper-ivory"], CINNABAR = TYPING_PALETTE.cinnabar;
function bezier(p: number, x1: number, y1: number, x2: number, y2: number): number {
  if (p <= 0 || p >= 1) return clamp(p);
  const curve = (t: number, a: number, b: number): number => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t * t * b + t ** 3;
  let lo = 0, hi = 1;
  for (let i = 0; i < 24; i += 1) {
    const t = (lo + hi) / 2;
    if (curve(t, x1, x2) < p) lo = t; else hi = t;
  }
  return curve((lo + hi) / 2, y1, y2);
}
function mixColor(from: string, to: string, p: number): string {
  let color = "#";
  for (const at of [1, 3, 5]) {
    const a = parseInt(from.slice(at, at + 2), 16), b = parseInt(to.slice(at, at + 2), 16);
    color += Math.round(a + (b - a) * clamp(p)).toString(16).padStart(2, "0");
  }
  return color.toUpperCase();
}

/** The live channel contains only the word currently supplied by the sim. */
export class WordFx {
  text = "";
  typed = 0;
  locked = false;
  preview = false;
  private identity = "";
  private enteredAt = -Infinity;
  private replacing = false;
  private errorAt = -Infinity;
  private errorIndex = -1;
  readonly sprites = new TypingFxSprites();
  private effects: TypingFxSetting = "full";
  /** A letter strike owns the key: no swell, halo or rays of the old recipe. */
  private struck = false;
  private readonly motion = new MotionBlend();
  private promoted = false;
  private promotionAt = -Infinity;
  private promotionMs: number = WORD_FX.promoteMs;
  private promotionFrom = 0;
  private compressed = false;
  private readonly keys: number[] = [];

  setEffects(effects: TypingFxSetting, struck = false): void {
    this.effects = effects;
    this.struck = struck;
    this.sprites.setEffects(effects);
  }

  phase(now: number): WordPhase {
    if (!this.text) return "empty";
    return (this.promoted ? this.promotion(now) < 1 : now - this.enteredAt < (this.replacing ? WORD_FX.replaceMs : WORD_FX.enterMs)) ? "enter" : "steady";
  }

  show(text: string, identity: string, typed: number, locked: boolean, preview: boolean, now: number, replacing = false): void {
    const promotion = this.preview && !preview && this.text === text && text !== "";
    if (this.identity !== identity || this.text !== text || promotion) {
      this.identity = identity;
      this.text = text;
      this.enteredAt = now;
      this.replacing = replacing;
      this.promoted = promotion;
      this.promotionAt = now;
      this.promotionMs = WORD_FX.promoteMs;
      this.promotionFrom = 0;
      this.compressed = false;
      this.keys.length = 0;
      this.errorAt = -Infinity;
      this.errorIndex = -1;
      this.sprites.clear();
      this.motion.reset();
    }
    this.typed = typed;
    this.locked = locked;
    this.preview = preview;
    if (!locked) this.sprites.clear();
    if (!locked || typed !== this.errorIndex) this.clearError();
    if (typed > 0 && locked) this.compress(now);
    for (let i = typed; i < this.keys.length; i += 1) this.keys[i] = -Infinity;
  }

  private promotion(now: number): number {
    return this.promotionFrom + (1 - this.promotionFrom) * clamp((now - this.promotionAt) / this.promotionMs);
  }

  private compress(now: number): void {
    if (!this.promoted || this.compressed || this.promotion(now) >= 1) return;
    const remaining = this.promotionAt + this.promotionMs - now;
    this.promotionFrom = this.promotion(now);
    this.promotionAt = now;
    this.promotionMs = Math.min(WORD_FX.earlyMs, remaining);
    this.compressed = true;
  }

  correct(typed: number, now: number): void {
    if (!this.locked) return;
    this.clearError();
    this.compress(now);
    this.keys[typed - 1] = now;
    if (!this.struck) this.sprites.correct(typed - 1, now);
  }

  wrong(now: number, index = this.typed, letter = ""): void {
    if (!this.locked || index < 0 || index >= this.text.length) return;
    this.errorAt = now; this.errorIndex = index;
    this.sprites.wrong(index, letter, now);
  }

  private clearError(): void {
    this.errorAt = -Infinity; this.errorIndex = -1; this.sprites.clearError();
  }

  error(now: number): number {
    return this.locked ? 1 - clamp((now - this.errorAt) / WORD_FX.errorMs) : 0;
  }

  letterOffset(index: number, now: number, reduced: boolean): number {
    const motion = this.motion.sample(reduced || this.effects === "off", now);
    return motion === 0 ? 0 : this.recoil(index, now) * motion;
  }

  private recoil(index: number, now: number): number {
    if (!this.locked || index !== this.errorIndex) return 0;
    const age = now - this.errorAt;
    const ease = (p: number): number => { const t = clamp(p); return t * t * (3 - 2 * t); };
    return age <= 45 ? -4 * ease(age / 45) : age <= 105 ? -4 + 6.5 * ease((age - 45) / 60) :
      2.5 * (1 - ease((age - 105) / 85));
  }

  private keyEmphasis(index: number, now: number): number {
    if (!this.locked || this.struck) return 0;
    const age = now - (this.keys[index] ?? -Infinity);
    if (age < 0 || age >= WORD_FX.keyMs) return 0;
    return age <= WORD_FX.keyPeakMs ? bezier(age / WORD_FX.keyPeakMs, .16, 1, .3, 1) :
      1 - bezier((age - WORD_FX.keyPeakMs) / (WORD_FX.keyMs - WORD_FX.keyPeakMs), .34, 1.35, .64, 1);
  }

  letterColor(index: number, now: number, hint = 0): string {
    if (index === this.errorIndex && this.error(now) > 0) return mixColor(CINNABAR, IVORY, (now - this.errorAt) / WORD_FX.errorMs);
    return index < this.typed ? mixColor(GOLD, RADIANCE, this.keyEmphasis(index, now)) :
      this.locked && this.typed > 0 && !this.preview && index === this.typed ? mixColor(IVORY, TYPING_PALETTE["amber-hint"], hint) : IVORY;
  }

  letter(index: number, now: number, reduced: boolean): { opacity: number; transform: string } {
    const motion = this.motion.sample(reduced || this.effects === "off", now);
    if (motion === 0) return { opacity: 1, transform: "scale(1)" };
    const bounce = (WORD_FX.keyScale - 1) * this.keyEmphasis(index, now) * motion;
    const offset = this.recoil(index, now) * motion;
    const recoil = offset === 0 ? "" : `translateX(${offset}px) `;
    if (this.promoted && this.promotion(now) < 1) {
      const p = 1 - (1 - this.promotion(now)) ** 3;
      return { opacity: 1 - .5 * (1 - p) * motion, transform: `${recoil}translateY(${6 * (1 - p) * motion}px) scale(${1 - .06 * (1 - p) * motion + bounce})` };
    }
    const stagger = this.replacing ? 0 : Math.min(WORD_FX.staggerMs, 120 / Math.max(1, this.text.length - 1));
    const duration = (this.replacing ? WORD_FX.replaceMs : WORD_FX.enterMs) - stagger * Math.max(0, this.text.length - 1);
    const appear = this.promoted ? 1 : clamp((now - this.enteredAt - index * stagger) / duration);
    const emphasis = index === 0 && !this.preview && !this.locked ? 0.035 * (1 - appear) : 0;
    // Keep the live word visible even on the first arrival frame.
    const opacity = this.locked ? 1 : this.preview ? appear : .15 + .85 * appear;
    return { opacity: motion === 1 ? opacity : 1 + (opacity - 1) * motion, transform: `${recoil}scale(${1 + bounce + emphasis * motion})` };
  }
}
