import type { LetterEffectSetting } from "../app/storage";
import type { FlightEffect } from "./letter-strike";
import type { WordParticle } from "./word-fx";
import type { WordDeparture } from "./word-flight";
import { FLY_UP } from "./word-fx-fly-up";
import { FADE } from "./word-fx-fade";
import { EMBER_BURN } from "./word-fx-ember-burn";
import { STAR_BURST } from "./word-fx-star-burst";

import { BUTTERFLIES } from "./word-fx-butterfly";
import { PETALS } from "./word-fx-petals";

export type LetterSprite = "glint" | "ember" | "spark" | "star" | "sparkles" | "butterfly-A" | "butterfly-B" | "butterfly-C" | "butterfly-half" | "petal-D" | "petal-E" | "petal-F";
export interface LetterMote extends WordParticle { scale: number; sprite: LetterSprite; frame?: number; scaleX?: number; alternate?: LetterSprite; mix?: number }
export interface LetterEffect {
  readonly id: LetterEffectSetting;
  readonly duration: number;
  readonly count: number;
  glyph(clock: WordDeparture, index: number, now: number, maxDrop: number): WordParticle;
  mote(clock: WordDeparture, index: number, now: number, maxDrop: number): LetterMote;
}
export const LETTER_EFFECT_NAMES: Record<LetterEffectSetting, string> = { "fly-up": "Fly up", fade: "Fade", "ember-burn": "Ember burn", "star-burst": "Star burst", butterflies: "Butterflies", petals: "Petals",
  "ink-strike": "Ink Strike", "golden-strike": "Golden Strike", "sword-flash": "Sword Flash", "jade-ripple": "Jade Ripple" };
/** Effects whose letter leaves the word. The four strikes keep it (letter-strike.ts). */
export const LETTER_EFFECT_MODULES: Record<FlightEffect, LetterEffect> = { "fly-up": FLY_UP, fade: FADE, "ember-burn": EMBER_BURN, "star-burst": STAR_BURST, butterflies: BUTTERFLIES, petals: PETALS };
export const progress = (now: number, start: number, duration: number): number => Math.max(0, Math.min(1,(now-start)/duration));
