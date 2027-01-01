/**
 * Crescent Barrage w1's recorded sounds (owner 16/12/2026), on the approved lab's marks. Takes are the lab's Firefly
 * files, trimmed and levelled by scripts/copy-crescent-w1-assets.mjs. The sim's events say what happened; the marks in
 * between (wind-up, fly-by, fire) follow the world's clock, so a pause or a hit stop holds them with the picture.
 * Source: games/.wt-ic-lab-all/src/lab/crescent-barrage-v7.ts, cv=w1 (adapted: no stereo pan, the game's mixer has none).
 */
import type { SimEvent } from "../content/types";
import type { SoundCard } from "./catalog";

export const CRESCENT_SOUND_ROOT = "/assets/immortality-cultivation/audio/sfx/crescent-w1/";
/** Take → length (ms) and reverb send. */
const TAKES = {
  "hum": [810, .2], "preverb": [720, .3], "launch": [1000, .3],
  "whoosh-1": [1500, .25], "whoosh-2": [1500, .25], "whoosh-3": [1500, .25], "whoosh-4": [1500, .25],
  "qislash-1": [1500, .2], "qislash-2": [1500, .2], "qislash-3": [1500, .2], "qislash-4": [1500, .2],
  "flyby-2": [1200, .2], "flyby-3": [1200, .2], "flyby-4": [1200, .2],
  "flesh-1": [1500, .15], "flesh-2": [1500, .15], "flesh-3": [1500, .15], "flesh-4": [1500, .15],
  "fire-whoosh": [2000, .3], "fire-breath": [3000, .3], "shimmer": [2860, .3], "close-tail": [4800, .3],
} as const satisfies Record<string, readonly [number, number]>;
export type CrescentTake = keyof typeof TAKES;
/** The lab's mix, set so the giant's launch sits level with Frost Lance's last impact (−15 LUFS-M). */
const MIX_DB = -2;

export const crescentSoundId = (take: CrescentTake): string => "crescent-w1:" + take;
export const CRESCENT_SOUNDS: readonly SoundCard[] = (Object.keys(TAKES) as CrescentTake[]).map(take => ({
  id: crescentSoundId(take), purpose: "Crescent Barrage " + take,
  shape: { prepare: "recorded onset", attack: "blade or fire contact", body: "qi and metal texture", tail: "recorded decay" },
  size: take === "launch" ? "huge" : "large", lengthMs: TAKES[take][0], bus: "self", priority: 4, milestone: "M0a", silent: false,
  gainDb: MIX_DB, pitch: [.985, 1.015], files: [CRESCENT_SOUND_ROOT + take + ".ogg"],
}));
export const crescentCard = (id: string): SoundCard | undefined => id.startsWith("crescent-w1:") ? CRESCENT_SOUNDS.find(c => c.id === id) : undefined;

export interface CrescentCue { readonly id: string; readonly gainDb: number; readonly rate: number; readonly send: number; readonly major?: boolean }
const cue = (take: CrescentTake, gain: number, rate = 1, major = false): CrescentCue =>
  ({ id: crescentSoundId(take), gainDb: 20 * Math.log10(gain), rate, send: TAKES[take][1], ...(major ? { major } : {}) });
const take = (kind: "whoosh" | "qislash" | "flyby" | "flesh", n: number): CrescentTake => `${kind}-${n}` as CrescentTake;

/** Seconds after the cast, the sweep they belong to, the sounds. Sweep k leaves at 0.85 (k + 1). */
type CrescentMark = { readonly at: number; readonly shot: number; readonly cues: readonly CrescentCue[] };
const GIANT = 5, launchAt = (shot: number): number => .85 * (shot + 1);
export const CRESCENT_MARKS: readonly CrescentMark[] = [
  ...[0, 1, 2, 3, 4].map(shot => ({ at: launchAt(shot) + .1, shot, cues: [cue(take("flyby", shot % 3 + 2), .42)] })),
  { at: launchAt(GIANT) - .5, shot: GIANT, cues: [cue("hum", .72, .92), cue("preverb", .63, 1.24)] },
  { at: launchAt(GIANT) + .1, shot: GIANT, cues: [cue("flyby-4", .76, .81)] },
  { at: launchAt(GIANT) + .3, shot: GIANT, cues: [cue("fire-whoosh", .42, .86)] },
  { at: launchAt(GIANT) + .44, shot: GIANT, cues: [cue("flyby-2", .48, .93)] },
  { at: launchAt(GIANT) + .52, shot: GIANT, cues: [cue("fire-breath", .6, .82)] },
  { at: 6.2, shot: GIANT, cues: [cue("shimmer", .3)] },
  { at: launchAt(GIANT) + 1.35, shot: GIANT, cues: [cue("fire-breath", .34, .7)] },
  { at: 6.7, shot: GIANT, cues: [cue("close-tail", .5)] },
].sort((a, b) => a.at - b.at);

/** x1 (23/12/2026): the giant comes .75 s later and its moon swells three times first. */
const LATE = .75, SWELL = 1.35;
export const FULLMOON_MARKS: readonly CrescentMark[] = [
  ...CRESCENT_MARKS.filter(m => m.at !== launchAt(GIANT) - .5).map(m => m.shot === GIANT ? { ...m, at: m.at + LATE } : m),
  { at: launchAt(GIANT) + LATE - SWELL, shot: GIANT, cues: [cue("hum", .72, .92), cue("preverb", .63, .86), cue("fire-breath", .7, .8)] },
  ...[.30, .58, .84].map((k, i) => ({ at: launchAt(GIANT) + LATE - SWELL + k * (SWELL - 8 / 60), shot: GIANT, cues: [cue("fire-whoosh", .42 + .12 * i, .92 + .16 * i)] })),
  { at: launchAt(GIANT) + LATE, shot: GIANT, cues: [cue("whoosh-4", .95, .62)] },
].sort((a, b) => a.at - b.at);

const CHARGE = [cue("preverb", .45), cue("hum", .5, 1.15)];
const launchCues = (shot: number): readonly CrescentCue[] => shot === GIANT
  ? [cue("whoosh-2", .91, .78), cue("qislash-2", .78, .87), cue("launch", .97, .84, true)]
  : [cue(take("whoosh", shot % 4 + 1), .55), cue(take("qislash", shot % 4 + 1), .42)];
/** Flesh cuts of one cast, at least this far apart (ticks: the lab's 0.04 s). */
const FLESH_GAP_TICKS = 3;

interface CastSound { readonly castId: number; readonly castTick: number; next: number; hits: number; fleshTick: number; readonly cancelled: Set<number> }

/** Follows this seat's casts and says what to play; the hooks own the mixer and the stops. */
export class CrescentCues {
  private casts: CastSound[] = [];
  constructor(private readonly marks: readonly CrescentMark[] = CRESCENT_MARKS) {}
  onEvent(e: Extract<SimEvent, { type: "skill-fx" }>): readonly CrescentCue[] {
    const c = e.crescent;
    if (!c) return [];
    if (e.stage === "crescent-charge") {
      this.casts.push({ castId: c.castId, castTick: c.castTick, next: 0, hits: 0, fleshTick: -Infinity, cancelled: new Set() });
      return CHARGE;
    }
    const cast = this.casts.find(s => s.castId === c.castId);
    if (!cast) return [];
    if (e.stage === "crescent-launch") return launchCues(c.shot);
    if (e.stage === "crescent-end") { if (c.cancelled) cast.cancelled.add(c.shot); return []; }
    if (e.stage !== "crescent-hit") return [];
    cast.hits += 1;
    if (e.tick - cast.fleshTick < FLESH_GAP_TICKS) return [];
    cast.fleshTick = e.tick;
    const giant = c.shot === GIANT;
    return [cue(take("flesh", cast.hits % 4 + 1), giant ? .46 : .35, giant ? .86 : 1)];
  }
  /** The marks the world's clock passed since the last frame. */
  advance(tick: number): CrescentCue[] {
    const due: CrescentCue[] = [];
    for (const cast of this.casts) {
      const t = (tick - cast.castTick) / 60;
      for (let mark = this.marks[cast.next]; mark !== undefined && t >= mark.at; mark = this.marks[++cast.next])
        if (!cast.cancelled.has(mark.shot)) due.push(...mark.cues);
    }
    this.casts = this.casts.filter(cast => cast.next < this.marks.length && tick >= cast.castTick);
    return due;
  }
  clear(): void { this.casts = []; }
}
