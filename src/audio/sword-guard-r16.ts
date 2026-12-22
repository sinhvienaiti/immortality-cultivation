// Source: games/.wt-ic-lab-all/src/lab/{sword-guard-claude,sound}.ts @deb5902.
/**
 * Sword Ward r16's recorded sounds (owner 13/12/2026, in game 20/12/2026) on the lab's 50 marks, timed on the sim's
 * clock from aegis-open. Fourteen takes are the ones Swordfall v3 already ships (same source, level, lead and fade:
 * scripts/copy-sword-array-v3-assets.mjs); the three new takes are made by scripts/copy-sword-guard-r16-assets.mjs.
 * A cancel (recast, fall, match end) drops the marks of the swords that will never fire. No stereo pan: the game's
 * mixer has none.
 */
import type { SimEvent } from "../content/types";
import type { SoundCard } from "./catalog";
import type { CrescentCue } from "./crescent-w1";

export const GUARD_SOUND_ROOT = "/assets/immortality-cultivation/audio/sfx/sword-guard-r16/";
/** New takes → length (ms) and reverb send (lab sound.ts options). */
const TAKES = { "fs-flyby-3": [1200, .2], "twin-glint-shimmer": [3000, .3], "confirm-stone": [1000, 0] } as const;
type NewTake = keyof typeof TAKES;
/** Swordfall v3's takes reused here → reverb send (src/audio/sword-array-v3.ts). */
const SHARED = {
  "fs-hum": .2, "ult-preverb-swell": .3, "guard-body": 0, "ult-release-instant": .3, "fs-launch": .3,
  "fs-whoosh-2": .25, "fs-whoosh-4": .25, "fs-stake-1": .3, "fs-stake-2": .3, "fs-stake-4": .3,
  "ult-climax-boom": .3, "boss-phase-shockwave": .1, "ult-close-tail": .3, "twin-pearl-shimmer": .3,
} as const;
type Take = NewTake | keyof typeof SHARED;

export const guardSoundId = (take: Take): string => take in TAKES ? "sword-guard-r16:" + take : "sword-array-v3:" + take;
export const GUARD_SOUNDS: readonly SoundCard[] = (Object.keys(TAKES) as NewTake[]).map(take => ({
  id: guardSoundId(take), purpose: "Sword Ward r16 " + take, milestone: "M0a", silent: false,
  shape: { prepare: "recorded onset", attack: "sword contact", body: "metal resonance", tail: "recorded decay" },
  files: [GUARD_SOUND_ROOT + take + ".ogg"], size: "large", lengthMs: TAKES[take][0],
  gainDb: -2, pitch: [1, 1], bus: "self", priority: 4,
}));
export const guardCard = (key: string): SoundCard | undefined => key.startsWith("sword-guard-r16:") ? GUARD_SOUNDS.find(c => c.id === key) : undefined;

/** A mark: seconds and the first tick at or after them, the sword it belongs to (−1: the whole cast, 3: the dissolve), the cue. */
export type GuardMark = CrescentCue & { readonly at: number; readonly atTick: number; readonly k: number };
const ARRIVE = .62, DISSOLVE = 1 + 10 + 2 + .2 + 2.8;
export function guardMarks(): GuardMark[] {
  const list: GuardMark[] = [];
  const add = (at: number, k: number, take: Take, gain = 1, rate = 1, major = false) =>
    list.push({ at, atTick: Math.ceil(at * 60 - 1e-6), k, id: guardSoundId(take), gainDb: 20 * Math.log10(gain), rate, send: take in TAKES ? TAKES[take as NewTake][1] : SHARED[take as keyof typeof SHARED], ...(major ? { major } : {}) });
  add(0, -1, "ult-preverb-swell", .5);
  add(0, -1, "fs-hum", .45, 1.1);
  add(ARRIVE, -1, "guard-body", .8);
  add(ARRIVE, -1, "fs-flyby-3", .45);
  const stakes = ["fs-stake-1", "fs-stake-2", "fs-stake-4"] as const;
  for (let k = 0; k < 3; k++) {
    const c = 1 + 5 * k, r = c + 2, im = r + .2, last = k === 2;
    add(c, k, "fs-hum", .5, 1.2);
    add(c, k, "ult-preverb-swell", .3, 1.15);
    add(c + .45, k, "fs-hum", .65, 1.5);
    add(c + 1.05, k, "guard-body", .45, 1.3);
    add(r - .1, k, "twin-glint-shimmer", .5, 1.2);
    add(r, k, "ult-release-instant", .6);
    add(r, k, "fs-launch", .88, 1, true);
    add(r, k, "fs-whoosh-4", .7);
    add(r, k, "guard-body", .4);
    add(r + .02, k, "fs-whoosh-2", .84, 1.1);
    add(im, k, stakes[k]!, .86, 1 + .04 * k);
    add(im, k, "ult-climax-boom", last ? 1 : .8, 1, true);
    add(im, k, "boss-phase-shockwave", last ? .8 : .75);
    add(im + .25, k, "confirm-stone", .5);
    add(im + .4, k, "ult-close-tail", last ? .9 : .6);
  }
  add(DISSOLVE, 3, "twin-pearl-shimmer", .35);
  return list.sort((a, b) => a.at - b.at);
}
const MARKS = guardMarks();

export class GuardCues {
  private casts: { id: number; tick: number; next: number; limit: number }[] = [];
  onEvent(e: Extract<SimEvent, { type: "skill-fx" }>): void {
    const a = e.aegis;
    if (!a) return;
    if (e.stage === "aegis-open") this.casts.push({ id: a.castId, tick: a.castTick, next: 0, limit: 3 });
    else if (e.stage === "aegis-cancel") {
      const cast = this.casts.find(c => c.id === a.castId);
      // The dissolve shimmer (k = 3) belongs to planted swords: it stays while one landed.
      if (cast) cast.limit = Math.min(cast.limit, a.k === 0 ? -1 : a.k);
    }
  }
  /** `tick`: the last stepped tick plus alpha. */
  advance(tick: number): CrescentCue[] {
    const due: CrescentCue[] = [];
    for (const cast of this.casts) {
      while (cast.next < MARKS.length && tick - cast.tick >= MARKS[cast.next]!.atTick) {
        const mark = MARKS[cast.next++]!;
        if (mark.k < cast.limit || mark.k === 3 && cast.limit >= 1) due.push(mark);
      }
    }
    // Frames read the last stepped tick, one behind the cast tick on the frame the cast arrives.
    this.casts = this.casts.filter(c => c.next < MARKS.length && tick >= c.tick - 1);
    return due;
  }
  clear(): void { this.casts.length = 0; }
}
