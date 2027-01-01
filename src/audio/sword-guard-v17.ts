// Source: captures/tu-tien/sword-guard-v17/APPROVED-r1/sword-guard-v17.ts sha256 972fc52bc329 @22/12/2026 (its sound calls) and .wt-ic-lab-all/src/lab/sound.ts (levels, sends).
/**
 * Sword Ward v17's recorded sounds on the approved lab's marks, timed on the sim's clock from aegis-open. The picture
 * runs four ticks behind the sim (view/skills/sword-guard-v17.ts), so every mark does too: contact sounds on the tick
 * the sim lands its blast. Four takes are new (scripts/bake-sword-guard-v17-audio.mjs); the rest ship with Swordfall
 * v3, Sword Ward r16 and the crescents. A cancel drops the marks of the swords that will never fire. No stereo pan:
 * the game's mixer has none.
 */
import type { SimEvent } from "../content/types";
import type { SoundCard } from "./catalog";
import { CRESCENT_SOUNDS, type CrescentCue } from "./crescent-w1";
import { ARRAY_SOUNDS } from "./sword-array-v3";
import { GUARD_SOUNDS } from "./sword-guard-r16";

export const GUARD_V17_SOUND_ROOT = "/assets/immortality-cultivation/audio/sfx/sword-guard-v17/";
/** New take → length (ms), and dB its file was written below the lab's level to stay under −1 dBTP (SOURCES.json). */
const TAKES = {
  "twin-fire-whoosh-b": [2006, 0], "twin-ember-crackle": [4006, 2.5], "twin-deep-boom": [4006, 0], "cutin-power-burst": [2006, 0],
} as const;
type NewTake = keyof typeof TAKES;
/** Takes the game already ships → card and reverb send. */
const REUSED = {
  "fs-hum": ["sword-array-v3:fs-hum", .2], "ult-preverb-swell": ["sword-array-v3:ult-preverb-swell", .3], "guard-body": ["sword-array-v3:guard-body", 0],
  "ult-release-instant": ["sword-array-v3:ult-release-instant", .3], "fs-launch": ["sword-array-v3:fs-launch", .3], "fs-whoosh-4": ["sword-array-v3:fs-whoosh-4", .25],
  "fs-stake-1": ["sword-array-v3:fs-stake-1", .3], "fs-stake-2": ["sword-array-v3:fs-stake-2", .3], "fs-stake-4": ["sword-array-v3:fs-stake-4", .3],
  "ult-climax-boom": ["sword-array-v3:ult-climax-boom", .3], "boss-phase-shockwave": ["sword-array-v3:boss-phase-shockwave", .1], "ult-close-tail": ["sword-array-v3:ult-close-tail", .3],
  "fs-flyby-3": ["sword-guard-r16:fs-flyby-3", .2], "twin-glint-shimmer": ["sword-guard-r16:twin-glint-shimmer", .3], "confirm-stone": ["sword-guard-r16:confirm-stone", 0],
  "twin-fire-whoosh-a": ["crescent-w1:fire-whoosh", .3], "twin-fire-breath": ["crescent-w1:fire-breath", .3],
} as const;
export type GuardV17Take = NewTake | keyof typeof REUSED;

const isNew = (take: GuardV17Take): take is NewTake => take in TAKES;
export const guardV17SoundId = (take: GuardV17Take): string => isNew(take) ? "sword-guard-v17:" + take : REUSED[take][0];
const NEW_SOUNDS: readonly SoundCard[] = (Object.keys(TAKES) as NewTake[]).map(take => ({
  id: guardV17SoundId(take), purpose: "Sword Ward v17 " + take, milestone: "M0a", silent: false,
  shape: { prepare: "recorded onset", attack: "molten blade", body: "fire and low blast", tail: "recorded decay" },
  files: [GUARD_V17_SOUND_ROOT + take + ".ogg"], size: "large", lengthMs: TAKES[take][0],
  gainDb: -2 + TAKES[take][1], pitch: [1, 1], bus: "self", priority: 4,
}));
const REUSED_IDS = new Set<string>(Object.values(REUSED).map(row => row[0]));
/** Everything this skill plays, whether or not the skills it borrows from are equipped. */
export const GUARD_V17_SOUNDS: readonly SoundCard[] = [...NEW_SOUNDS, ...[...ARRAY_SOUNDS, ...GUARD_SOUNDS, ...CRESCENT_SOUNDS].filter(card => REUSED_IDS.has(card.id))];
export const guardV17Card = (id: string): SoundCard | undefined => GUARD_V17_SOUNDS.find(card => card.id === id);

/** `at`: the lab's seconds; `atTick`: the sim tick it plays on; `k`: its sword (−1: the whole cast). */
export type GuardV17Mark = CrescentCue & { readonly at: number; readonly atTick: number; readonly k: number };
const LAG = 4, ARRIVE = .62, CHARGE = 2, DETACH = .42, QUIET = 10 / 60, FLIGHT = 8 / 60;
const releaseTick = (k: number): number => (1 + 5 * k + CHARGE) * 60 + LAG;
export function guardV17Marks(): GuardV17Mark[] {
  const list: GuardV17Mark[] = [];
  const add = (at: number, k: number, take: GuardV17Take, gain = 1, rate = 1, major = false): void => {
    list.push({ at, atTick: Math.ceil(at * 60 - 1e-6) + LAG, k, id: guardV17SoundId(take), gainDb: 20 * Math.log10(gain), rate, send: isNew(take) ? .3 : REUSED[take][1], ...(major ? { major } : {}) });
  };
  add(0, -1, "ult-preverb-swell", .5);
  add(0, -1, "twin-fire-breath", .5);
  add(ARRIVE, -1, "guard-body", .7);
  add(ARRIVE, -1, "fs-flyby-3", .45);
  for (let k = 0; k < 3; k++) {
    const c = 1 + 5 * k, r = c + CHARGE, im = r + FLIGHT, last = k === 2;
    add(c, k, "fs-hum", .5, 1.2);
    add(c + DETACH, k, "twin-fire-whoosh-a", last ? .7 : .5, 1.1);
    add(c + DETACH, k, "ult-preverb-swell", last ? .6 : .4, last ? .95 : 1.15);
    add(c + DETACH, k, "fs-hum", .55, 1.5);
    add(c + DETACH + .45, k, "twin-ember-crackle", .5, 1.25);
    add(r - QUIET, k, "twin-glint-shimmer", .4, 1.3);
    add(r, k, "ult-release-instant", last ? .85 : .6);
    add(r, k, "fs-launch", .9, 1, true);
    add(r, k, "fs-whoosh-4", .7);
    if (last) { add(r, k, "cutin-power-burst", .7); add(r, k, "twin-fire-whoosh-b", .7); }
    add(im, k, (["fs-stake-1", "fs-stake-2", "fs-stake-4"] as const)[k]!, .86, 1 + .04 * k);
    add(im, k, "ult-climax-boom", last ? 1 : .75, 1, true);
    add(im, k, "boss-phase-shockwave", last ? .85 : .7);
    if (last) add(im, k, "twin-deep-boom", .8);
    add(im + .22, k, "confirm-stone", .5);
    add(im + .4, k, "ult-close-tail", last ? .9 : .55);
    add(im + .4, k, "twin-ember-crackle", last ? .7 : .45);
  }
  return list.sort((a, b) => a.at - b.at);
}
const MARKS = guardV17Marks();

interface Cast { readonly id: number; readonly tick: number; next: number; limit: number }
export type GuardV17Cue = CrescentCue & { readonly cast: number; readonly delaySeconds?: number };

/** The casts in flight; it is the skill's whole `SkillSoundRun`. `tick`: the last stepped tick plus alpha. */
export class GuardV17Cues {
  private casts: Cast[] = [];
  /** The casts the last win() let ring. */
  landed: readonly number[] = [];
  /** Null: not a ward event. */
  onEvent(e: Extract<SimEvent, { type: "skill-fx" }>): readonly GuardV17Cue[] | null {
    const a = e.aegis;
    if (!a) return null;
    if (e.stage === "aegis-open") this.casts.push({ id: a.castId, tick: a.castTick, next: 0, limit: 3 });
    else if (e.stage === "aegis-cancel") {
      const cast = this.casts.find(c => c.id === a.castId);
      // A sword already in the air flies on in the picture, and sounds.
      if (cast) cast.limit = Math.min(cast.limit, Math.max(a.k, this.launched(cast, e.tick)));
    }
    return [];
  }
  private launched(cast: Cast, tick: number): number {
    let k = 0;
    while (k < cast.limit && tick - cast.tick >= releaseTick(k)) k += 1;
    return k;
  }
  /** The whole-cast marks of the rise stop with a cancel that leaves no sword. */
  private heard(cast: Cast, mark: GuardV17Mark): boolean { return mark.k < cast.limit && (mark.k >= 0 || cast.limit > 0); }
  advance(tick: number): readonly GuardV17Cue[] {
    const due: GuardV17Cue[] = [];
    for (const cast of this.casts) {
      while (cast.next < MARKS.length && tick - cast.tick >= MARKS[cast.next]!.atTick) {
        const mark = MARKS[cast.next++]!;
        if (this.heard(cast, mark)) due.push({ ...mark, cast: cast.id });
      }
    }
    // Frames read the last stepped tick, one behind the cast tick on the frame the cast arrives.
    this.casts = this.casts.filter(c => (c.next < MARKS.length || tick - c.tick < releaseTick(3)) && tick >= c.tick - 1);
    return due;
  }
  /**
   * The match was won at `tick` and the sim's clock stops. A cast with a blast on the ground plays the rest of the
   * swords it had already loosed on the audio clock, as the picture does; the others are dropped.
   */
  win(tick: number): readonly GuardV17Cue[] {
    const landed = this.casts.filter(c => c.limit > 0 && tick - c.tick >= 192);
    const rest = landed.flatMap(c => {
      const limit = this.launched(c, tick);
      return MARKS.slice(c.next).filter(mark => mark.k < limit).map(mark => ({ ...mark, cast: c.id, delaySeconds: Math.max(0, c.tick + mark.atTick - tick) / 60 }));
    });
    this.landed = landed.map(c => c.id);
    this.casts = [];
    return rest;
  }
  clear(): void { this.casts = []; this.landed = []; }
}
