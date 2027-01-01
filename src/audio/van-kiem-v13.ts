// Source: captures/tu-tien/sword-galaxy-v13/APPROVED-r1/src/sword-galaxy-v13.ts sha256 45b60602b55e @22/12/2026 (every `h.sound` call, same gain and rate).
/**
 * Myriad Swords v13's sound (owner approved 22/12/2026): the film's marks, all
 * planned from van-charge on the sim's clock. Volleys and contacts take their
 * ticks from the sim's table (content/data/van-kiem.ts), so a contact sounds
 * on the tick that hurts. Seven takes are its own (scripts/
 * bake-van-kiem-v13-audio.mjs); the rest are the banks of Swordfall v3, Sword
 * Ward r16 and the crescents: same source, level, lead and fade. The lab's
 * voice limits (six blows, two big ones at once) become fixed lengths. No
 * stereo pan and no shout: the game's mixer has none, and E4 names no callout.
 */
import { VAN_KIEM } from "../content/data/van-kiem";
import type { VanFx } from "../content/types";
import type { SoundCard } from "./catalog";
import type { CrescentCue } from "./crescent-w1";

export const VAN_SOUND_ROOT = "/assets/immortality-cultivation/audio/sfx/van-kiem-v13/";
/** Own takes: length (ms), and how much lower than its level the file was written (dB, given back by the card). */
const OWN = {
  "cutin-sword-swarm": [2737, 0], "twin-bronze-bell-high": [2992, 1], "twin-bell-giant": [5992, 0], "twin-fire-whoosh-b": [2006, 0],
  "twin-deep-boom": [4006, 0], "cutin-power-burst": [2006, 0], "twin-ember-crackle": [4006, 2.5],
} as const;
/** Every take the film plays → card, length (ms), reverb send, voice group (lab sound.ts SPRINT_TAKES). */
const TAKES = {
  "ult-preverb-swell": ["sword-array-v3:", 1412, .3, "blow"], "fs-hum": ["sword-array-v3:", 6000, .2, ""], "twin-pearl-shimmer": ["sword-array-v3:", 3000, .3, "blow"],
  "cutin-sword-swarm": ["van-kiem-v13:", 2737, .3, "blow"], "twin-fire-whoosh-a": ["crescent-w1:fire-whoosh", 1994, .3, "blow"],
  "twin-bronze-bell-high": ["van-kiem-v13:", 2992, .3, "blow"], "ult-release-instant": ["sword-array-v3:", 4800, .3, "big"], "twin-glint-shimmer": ["sword-guard-r16:", 2865, .3, "blow"],
  "fs-whoosh-1": ["crescent-w1:whoosh-1", 1500, .25, "blow"], "fs-whoosh-2": ["sword-array-v3:", 1500, .25, "blow"], "fs-whoosh-3": ["crescent-w1:whoosh-3", 1500, .25, "blow"], "fs-whoosh-4": ["sword-array-v3:", 1500, .25, "blow"],
  "fs-launch": ["sword-array-v3:", 1000, .3, "big"], "fs-stake-1": ["sword-array-v3:", 2000, .3, "blow"], "fs-stake-2": ["sword-array-v3:", 2000, .3, "blow"], "fs-stake-4": ["sword-array-v3:", 2000, .3, "blow"],
  "ult-climax-boom": ["sword-array-v3:", 4800, .3, "big"], "confirm-stone": ["sword-guard-r16:", 985, 0, "blow"], "fs-flyby-3": ["sword-guard-r16:", 1200, .2, "blow"],
  "twin-fire-whoosh-b": ["van-kiem-v13:", 2006, .3, "blow"], "boss-phase-shockwave": ["sword-array-v3:", 2986, .1, "blow"], "twin-deep-boom": ["van-kiem-v13:", 4006, .3, "blow"],
  "cutin-power-burst": ["van-kiem-v13:", 2006, .3, "blow"], "twin-bell-giant": ["van-kiem-v13:", 5992, .3, "big"], "ult-close-tail": ["sword-array-v3:", 4800, .3, "blow"], "twin-ember-crackle": ["van-kiem-v13:", 4006, .3, "blow"],
} as const satisfies Record<string, readonly [card: string, ms: number, send: number, group: "" | "blow" | "big"]>;
export type VanTake = keyof typeof TAKES;
export const vanSoundId = (take: VanTake): string => { const card = TAKES[take][0]; return card.endsWith(":") ? card + take : card; };

export const VAN_SOUNDS: readonly SoundCard[] = (Object.keys(OWN) as (keyof typeof OWN)[]).map(take => ({
  id: vanSoundId(take), purpose: "Myriad Swords v13 " + take, milestone: "M0a", silent: false,
  shape: { prepare: "recorded onset", attack: "sword contact", body: "metal resonance", tail: "recorded decay" },
  files: [VAN_SOUND_ROOT + take + ".ogg"], size: take === "twin-bell-giant" ? "huge" : "large", lengthMs: OWN[take][0],
  gainDb: -2 + OWN[take][1], pitch: [1, 1], bus: "self", priority: 4,
}));
export const vanCard = (id: string): SoundCard | undefined => id.startsWith("van-kiem-v13:") ? VAN_SOUNDS.find(c => c.id === id) : undefined;

/** A cue: ticks after the cast, the lab's take, and where the lab's voice limit ends it (seconds of the file). */
export type VanMark = CrescentCue & { readonly atTick: number; readonly take: VanTake; readonly duration?: number };

/** Voices the lab lets sound at once, and how long the oldest takes to leave (sound-tiers.ts VOICE_CAP). */
const CAP = { blow: [6, .04], big: [2, .3] } as const;
const { effect } = VAN_KIEM;
const hash = (i: number): number => { const n = Math.sin(i * 51.37 + 1.7) * 43758.5453; return n - Math.floor(n); };
const SHOT = ["fs-whoosh-1", "fs-whoosh-4", "fs-launch", "fs-whoosh-2", "fs-whoosh-3"] as const, STAKE = ["fs-stake-1", "fs-stake-2", "fs-stake-4"] as const;

/** One cast's sound, in playing order. */
export function vanMarks(): VanMark[] {
  const list: { atTick: number; take: VanTake; gain: number; rate: number; major: boolean }[] = [];
  const add = (atTick: number, take: VanTake, gain: number, rate = 1, major = false): void => { list.push({ atTick, take, gain, rate, major }); };
  add(0, "ult-preverb-swell", .7); add(0, "fs-hum", .5, .9); add(0, "twin-pearl-shimmer", .5);
  add(18, "cutin-sword-swarm", .75); add(18, "twin-fire-whoosh-a", .4, 1.2);
  add(effect.fullTick, "twin-bronze-bell-high", .55); add(effect.fullTick, "ult-release-instant", .5); add(effect.fullTick, "twin-glint-shimmer", .5);
  effect.swords.forEach(([, fire, hit], k) => {
    add(fire, SHOT[k % 5]!, k < 3 ? .8 : .5, .95 + .22 * hash(k));
    if (k === 0) add(fire, "ult-release-instant", .55);
    add(hit, STAKE[k % 3]!, .55, .96 + .16 * hash(k + 4));
    if (k % 3 === 0) add(hit, "ult-climax-boom", .34, 1.25);
    if (k % 4 === 1) add(hit, "confirm-stone", .4);
  });
  add(effect.mergeTick, "cutin-sword-swarm", .85, 1.1); add(effect.mergeTick, "ult-preverb-swell", .85, 1.1); add(effect.mergeTick, "fs-flyby-3", .6);
  add(effect.hushTick - 3, "twin-glint-shimmer", .6, 1.1); add(effect.hushTick - 3, "fs-hum", .5, 1.4);
  add(effect.dropTick, "fs-launch", 1); add(effect.dropTick, "twin-fire-whoosh-b", .8); add(effect.dropTick, "ult-release-instant", .8);
  const at = effect.hitTick;
  add(at, "ult-climax-boom", 1, 1, true); add(at, "boss-phase-shockwave", .9); add(at, "twin-deep-boom", .9); add(at, "cutin-power-burst", .8); add(at, "fs-stake-4", .9, .86); add(at, "twin-bell-giant", .5, 1, true);
  add(at + 15, "confirm-stone", .6);
  add(at + 27, "ult-close-tail", .9); add(at + 27, "twin-ember-crackle", .7);
  list.sort((a, b) => a.atTick - b.atTick);
  // The lab's limit: a new voice over its group's number ends the oldest of it.
  const ends = list.map(m => m.atTick / 60 + TAKES[m.take][1] / 1000 / m.rate), sounding = { blow: [] as number[], big: [] as number[] };
  list.forEach((m, i) => {
    const group = TAKES[m.take][3], now = m.atTick / 60;
    if (!group) return;
    const live = sounding[group] = sounding[group].filter(j => ends[j]! > now);
    while (live.length >= CAP[group][0]) { const old = live.shift()!; ends[old] = Math.min(ends[old]!, now + CAP[group][1]); }
    live.push(i);
  });
  return list.map(({ atTick, take, gain, rate, major }, i) => {
    const seconds = (ends[i]! - atTick / 60) * rate;
    return { atTick, take, id: vanSoundId(take), gainDb: 20 * Math.log10(gain), rate, send: TAKES[take][2], ...(major ? { major } : {}), ...(seconds < TAKES[take][1] / 1000 - 1e-6 ? { duration: seconds } : {}) };
  });
}
const MARKS = vanMarks();

export type VanCue = Omit<VanMark, "atTick" | "take"> & { readonly cast: number; readonly delaySeconds?: number };
/** Casts in flight. `tick` is the last stepped tick plus alpha, the picture's clock. */
export class VanKiemCues {
  private casts: { readonly id: number; readonly tick: number; next: number }[] = [];
  onEvent(van: VanFx): void {
    if (van.stage === "van-charge") this.casts.push({ id: van.castId, tick: van.castTick, next: 0 });
    // Cancelled: what has not landed never sounds. A normal end comes long after the last mark.
    else if (van.stage === "van-end" && van.cancelled) this.casts = this.casts.filter(c => c.id !== van.castId);
  }
  advance(tick: number): VanCue[] {
    const due: VanCue[] = [];
    for (const cast of this.casts) while (cast.next < MARKS.length && tick >= cast.tick + MARKS[cast.next]!.atTick) due.push(this.cue(cast.id, MARKS[cast.next++]!));
    this.casts = this.casts.filter(c => tick < c.tick + effect.endTick);
    return due;
  }
  /** The match is won at `tick`: a cast whose great sword has landed rings to its end on the audio clock, the others stop. */
  win(tick: number): VanCue[] {
    const rest = this.casts.filter(c => tick >= c.tick + effect.hitTick);
    this.landed = rest.map(c => c.id); this.casts = [];
    return rest.flatMap(c => MARKS.slice(c.next).map(mark => ({ ...this.cue(c.id, mark), delaySeconds: Math.max(0, c.tick + mark.atTick - tick) / 60 })));
  }
  private cue(cast: number, { atTick: _, take: __, ...mark }: VanMark): VanCue { return { ...mark, cast }; }
  /** The casts the last win() let ring. */
  landed: readonly number[] = [];
  clear(): void { this.casts = []; this.landed = []; }
}
