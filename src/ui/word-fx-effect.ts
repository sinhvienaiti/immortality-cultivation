import type { LetterEffectSetting } from "../app/storage";
import type { WordParticle } from "./word-fx";
import type { WordDeparture } from "./word-flight";
import { FLY_UP } from "./word-fx-fly-up";
import { FADE } from "./word-fx-fade";
import { EMBER_BURN } from "./word-fx-ember-burn";
import { STAR_BURST } from "./word-fx-star-burst";

export type LetterSprite = "glint" | "ember" | "spark" | "star" | "sparkles";
export interface LetterMote extends WordParticle { scale: number; sprite: LetterSprite; frame?: number }
export interface LetterEffect {
  readonly id: LetterEffectSetting;
  readonly duration: number;
  readonly count: number;
  glyph(clock: WordDeparture, index: number, now: number, maxDrop: number): WordParticle;
  mote(clock: WordDeparture, index: number, now: number, maxDrop: number): LetterMote;
}
export const LETTER_EFFECT_NAMES: Record<LetterEffectSetting, string> = { "fly-up": "Fly Up", fade: "Fade", "ember-burn": "Ember Burn", "star-burst": "Star Burst" };
export const LETTER_EFFECT_MODULES: Record<LetterEffectSetting, LetterEffect> = { "fly-up": FLY_UP, fade: FADE, "ember-burn": EMBER_BURN, "star-burst": STAR_BURST };
/** Future art-approved xm19 modules plug into the same pool and capture contract. */
export const PENDING_LETTER_EFFECTS = ["butterflies", "petals"] as const;
export const progress = (now: number, start: number, duration: number): number => Math.max(0, Math.min(1,(now-start)/duration));
