/**
 * Ice Meteor Rain v13's sound (owner approved 22/12/2026): the lab's own recorded mix on the sim's clock.
 * scripts/bake-ice-meteor-v13-audio.mjs renders the takes with the lab chain (src/view/skills/ice-meteor-rain-audio.ts)
 * and compares both mixes. Each contact and each launch is one voice, its layers and the lab's soft ceiling baked in.
 * iceMeteorCues() plans one cast from the 41 strikes of `frost-charge`, on the lab's schedule (audioTime() of
 * src/lab/ice-meteor-v13.ts): six launches, 41 contacts, six sweeteners. The lab's voice limits become fixed lengths,
 * so nothing is stolen at run time. The slower lotus rain (v16s1, 22/12/2026) keeps every take: its cues come later with its
 * strikes, each fall's rush waits for the dive, and the wind is a longer take of the same recording. The game's mixer has no pan and no side chain of its own for these buses.
 */
import type { FrostChargeFx, FrostStrikeFx } from "../content/types";
import type { SoundCard } from "./catalog";
import type { CrescentCue } from "./crescent-w1";

export const ICE_METEOR_SOUND_ROOT = "/assets/immortality-cultivation/audio/sfx/ice-meteor-v13/";
/** Take → variants, length (ms), reverb send, free pitch. The files already carry the lab's gain and output level. */
const TAKES = {
  charge: [3, 1092, .151, false], wind: [3, 6802, .064, false], "wind-long": [3, 7969, .064, false],
  release: [6, 326, .11, true], "release-rain": [6, 326, .07, true], travel: [3, 790, .05, true],
  contact: [9, 232, .06, true], finish: [6, 232, .13, true],
  tail: [6, 2402, .077, true], "tail-open": [3, 2402, .077, true], sweetener: [3, 1602, .09, true],
} as const;
type Take = keyof typeof TAKES;

/** The files were rendered at the lab's output level (.92); the game's own ceiling stage multiplies by .94. */
/** The lab level, 3 dB down: the in-game render peaked at +0.9 dBFS and rain sat far above the other skills. */
const LEVEL_DB = 20 * Math.log10(1 / .94) - 3;
export const iceMeteorSoundId = (take: Take): string => "ice-meteor-v13:" + take;
export const ICE_METEOR_SOUNDS: readonly SoundCard[] = (Object.keys(TAKES) as Take[]).map(take => ({
  id: iceMeteorSoundId(take), purpose: "Ice Meteor Rain v13 " + take, milestone: "M0a", silent: false,
  shape: { prepare: "recorded onset", attack: "ice contact", body: "ice mass", tail: "recorded decay" },
  files: Array.from({ length: TAKES[take][0] }, (_, i) => ICE_METEOR_SOUND_ROOT + take + "-" + (i + 1) + ".ogg"),
  size: take === "finish" ? "huge" : "large", lengthMs: TAKES[take][1], gainDb: LEVEL_DB,
  pitch: TAKES[take][3] ? [.985, 1.015] : [1, 1], bus: "self", priority: 4,
}));
export const iceMeteorCard = (id: string): SoundCard | undefined => id.startsWith("ice-meteor-v13:") ? ICE_METEOR_SOUNDS.find(c => c.id === id) : undefined;

/** One planned cue: the sim tick it starts on, plus the lab's layer offset in `delaySeconds`. */
export type IceMeteorCue = CrescentCue & { readonly atTick: number; readonly delaySeconds?: number; readonly duration?: number };
type Strike = Pick<FrostStrikeFx, "k" | "launchTick" | "hitTick">;

const FINISH = 5, RELEASE_TICK = 69, FINISH_CUE = 46;
/** v13's flight. A longer one dives late: the lab's rush waits for what is over and .08 s more, and its wind lasts longer. */
const FLIGHT = 48, DIVE = .08;
/** The rain launches that carry a launch sound, by launch order (the lab's launchCues). */
const HEARD = [0, 8, 17, 29, 39];
/** The lab's aftermath sweetener comes flight + .55 s after its launch on the audio clock, whose launches are .36 s apart. */
const SWEETENER = .78 + .55, STAGGER = .36;
const DUCK = .6, TAIL_CAP = 2, SWEETENER_CAP = 3, FADE = .01;
/** Under the rain the lab's shared ceiling also presses on the layers beside each contact (measured: about 1.5 dB). */
const UNDER = .84;
/** The lab gives an old layer up to a new one of its kind: a voice ends as the `cap`-th after it starts. */
const until = (at: number, next: number | undefined, take: Take): { duration?: number } => {
  const seconds = next === undefined ? Infinity : (next - at) / 60 + FADE;
  return seconds < TAKES[take][1] / 1000 ? { duration: seconds } : {};
};
const db = (gain: number): number => 20 * Math.log10(gain);

/** The whole cast's sound from its strikes (absolute ticks in, absolute ticks out), in playing order. */
export function iceMeteorCues(strikes: readonly Strike[]): IceMeteorCue[] {
  const finish = strikes.find(s => s.k === FINISH), first = strikes.find(s => s.k === 0);
  if (!finish || !first) return [];
  const list: IceMeteorCue[] = [];
  const add = (atTick: number, take: Take, gain = 1, more: Partial<IceMeteorCue> = {}): void => {
    list.push({ atTick, id: iceMeteorSoundId(take), gainDb: db(gain), rate: 1, send: TAKES[take][2], ...more });
  };
  const cast = first.launchTick - RELEASE_TICK, finishCue = finish.hitTick - FINISH_CUE;
  add(cast, "charge");
  const slow = first.hitTick - first.launchTick - FLIGHT, dive = slow > 0 ? slow / 60 + DIVE : 0;
  add(cast, slow > 0 ? "wind-long" : "wind");
  const rain = strikes.filter(s => s.k !== FINISH).sort((a, b) => a.launchTick - b.launchTick);
  const launches = [...HEARD.flatMap(i => rain[i] ? [rain[i].launchTick] : []), finishCue];
  const hits = [...strikes].sort((a, b) => a.hitTick - b.hitTick || a.k - b.k);
  // The lab's launch and flight bus slides from full to .6 between the release and the finishing blow.
  const slide = (at: number): number => (at > hits[0]!.hitTick && at < finishCue ? UNDER : 1) * (1 - (1 - DUCK) * Math.max(0, Math.min(1, (at - first.launchTick) / (finish.hitTick - first.launchTick))));
  launches.forEach((at, i) => {
    // A contact holds the low launch layer down for .3 s: those launches use the take baked that way.
    add(at, hits.some(h => h.hitTick > at - 18 && h.hitTick <= at) ? "release-rain" : "release", (i ? .8 : 1) * slide(at));
    add(at, "travel", (i ? 1 : 1 / .82) * slide(at), { delaySeconds: .008 + dive });
  });
  const sweeteners = launches.map((_, i) => {
    // The audio clock waits at each rain launch, so an early sweetener falls on the next launch it has passed.
    const due = i * STAGGER + SWEETENER, step = launches.findIndex((__, j) => j < launches.length - 1 && j * STAGGER >= due);
    return step >= 0 ? launches[step]! : finishCue + Math.max(0, Math.ceil((due - FINISH * STAGGER) * 60 - 1e-6));
  });
  sweeteners.forEach((at, i) => add(at, "sweetener", (i ? .65 : 1) * (at < finishCue ? DUCK : 1), { delaySeconds: .01, ...until(at, sweeteners[i + SWEETENER_CAP], "sweetener") }));
  hits.forEach((hit, i) => {
    const last = hit.k === FINISH;
    add(hit.hitTick, last ? "finish" : "contact", 1, last ? { major: true } : {});
    const open = !last && i >= hits.length - 1 - TAIL_CAP;
    add(hit.hitTick, open ? "tail-open" : "tail", last ? 1.12 / (.9 * DUCK) : UNDER,
      { delaySeconds: .055, ...until(hit.hitTick, hits[i + TAIL_CAP]?.hitTick, "tail") });
  });
  return list.sort((a, b) => a.atTick - b.atTick);
}

interface Cast { readonly id: number; readonly finishTick: number; readonly cues: readonly IceMeteorCue[]; next: number }
/** Casts in flight. `tick` is the last stepped tick plus alpha, the clock the picture runs on. */
export class IceMeteorCues {
  private casts: Cast[] = [];
  open(charge: Pick<FrostChargeFx, "castId" | "strikes">): void {
    const finish = charge.strikes.find(s => s.k === FINISH);
    if (finish) this.casts.push({ id: charge.castId, finishTick: finish.hitTick, cues: iceMeteorCues(charge.strikes), next: 0 });
  }
  advance(tick: number): { castId: number; cue: IceMeteorCue }[] {
    const due: { castId: number; cue: IceMeteorCue }[] = [];
    for (const cast of this.casts) while (cast.next < cast.cues.length && tick >= cast.cues[cast.next]!.atTick) due.push({ castId: cast.id, cue: cast.cues[cast.next++]! });
    this.casts = this.casts.filter(c => c.next < c.cues.length || tick < c.finishTick + 180);
    return due;
  }
  /**
   * The match was won at `tick` and the sim's clock stops. Casts whose finishing blow has landed play their rest on the
   * audio clock, as the picture does; the others are dropped.
   */
  win(tick: number): { castId: number; cue: IceMeteorCue }[] {
    const rest = this.casts.filter(c => tick >= c.finishTick).flatMap(c => c.cues.slice(c.next).map(cue =>
      ({ castId: c.id, cue: { ...cue, delaySeconds: Math.max(0, cue.atTick - tick) / 60 + (cue.delaySeconds ?? 0) } })));
    this.landed = this.casts.filter(c => tick >= c.finishTick).map(c => c.id);
    this.casts = [];
    return rest;
  }
  /** The casts the last win() let ring. */
  landed: readonly number[] = [];
  clear(): void { this.casts = []; this.landed = []; }
}
