import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { createSoundHooks, type AudioPlayback, type AudioPlayOptions, type CardAudio } from "../../src/audio/hooks";
import { ICE_METEOR_SOUNDS, iceMeteorCues } from "../../src/audio/ice-meteor-v13";
import { FROST_LANCE, LOTUS_RAIN } from "../../src/content/data/frost-lance";
import type { FrostFx, FrostStrikeFx, SimEvent, World } from "../../src/content/types";
import { IceMeteorRainAudio } from "../../src/view/skills/ice-meteor-rain-audio";

const fx = FROST_LANCE.effect;
function strikes(cast = 0): FrostStrikeFx[] {
  let extra = 6;
  const rain = fx.rain.map(([launch, flower, col], i) => ({ k: i % 4 === 0 && i < 20 ? i / 4 : extra++, launchTick: cast + launch, hitTick: cast + launch + fx.fallTicks, flower, x: (col - 2.5) * fx.colMm, z: 0, radiusMm: fx.rainRadiusMm }));
  return [...rain, { k: 5, launchTick: cast + fx.finishLaunch, hitTick: cast + fx.finishTick, flower: 0, x: 0, z: 0, radiusMm: fx.finishRadiusMm }];
}
const NAME = "ice-meteor-v13:";
const event = (tick: number, stage: FrostFx["stage"], frost: object, castId = 1, seat = 0): SimEvent => ({
  type: "skill-fx", tick, seat, skill: "frost-lance", stage, x: 0, z: 0, toX: 0, toZ: 0, count: 41, frost: { stage, castId, castTick: tick, ...frost } as unknown as FrostFx,
});
const charge = (tick = 0, castId = 1, seat = 0) => event(tick, "frost-charge", { x: 0, z: 0, centreX: 0, centreZ: 0, strikes: strikes(tick) }, castId, seat);

interface Take { id: string; tick: number; from: number; to: number; options: AudioPlayOptions; stopped: number }
/** One frame per tick; `from`/`to` are the seconds each voice really sounds. A frame shows the last stepped tick. */
function play(events: readonly SimEvent[], { until = 800, voices = 32, reduced = false, clearAt = -1, appWin = -1, phase = (_: number): string => "wave" } = {}) {
  const log: Take[] = []; let tick = 0;
  const audio: CardAudio = { preload() {}, dispose() {}, play(card, options = {}) {
    const from = (tick - 1) / 60 + (options.delaySeconds ?? 0), take: Take = { id: card.id.replace(NAME, ""), tick: tick - 1, from, to: from + Math.min(options.duration ?? Infinity, card.lengthMs / 1000), options, stopped: -1 };
    log.push(take);
    return Object.assign(() => { if ((tick - 1) / 60 < take.to) { take.stopped = tick - 1; take.to = Math.min(take.to, (tick - 1) / 60); } }, { isActive: () => (tick - 1) / 60 < take.to }) as AudioPlayback;
  } };
  const hooks = createSoundHooks({ audio, voices, reduced: () => reduced });
  const world = { tick: 0, phase: "wave", seats: [{}] } as unknown as World & { tick: number; phase: string };
  for (tick = 1; tick <= until; tick++) {
    world.tick = tick; world.phase = phase(tick - 1) as never;
    // app.ts finish(): the hooks are cleared before the victory batch reaches them, naming the tick of the win.
    if (appWin === tick - 1) hooks.clear(world.tick - 1);
    hooks.onEvents(events.filter(e => e.tick === tick - 1), world);
    if (clearAt === tick - 1) hooks.clear();
    hooks.frame(world, { now: tick * 1000 / 60, alpha: 0, dt: 1 / 60, worldDt: 1 / 60 } as unknown as FrameInfo);
  }
  return { log, stats: hooks.mixer.stats };
}
const at = (log: readonly Take[], id: string) => log.filter(t => t.id === id).map(t => t.tick);
const most = (log: readonly Take[]) => Math.max(...log.map(a => log.filter(b => b.from <= a.from + 1e-9 && b.to > a.from + 1e-9).length));

/** The approved lab class on v13's audioTime() clock, in its record mode. */
function lab() {
  const audio = new IceMeteorRainAudio(), list = strikes(), lead = [0, 8, 17, 29, 39].map(i => list[i]!.launchTick / 60), cue = fx.finishCue / 60;
  audio.record(); audio.begin();
  for (let f = 1; f <= 700; f++) {
    audio.advance(1 / 60);
    for (const s of list) if (s.hitTick === f) audio.impact(s.k, 0);
    const t = f / 60; let i = 4; while (i > 0 && t < lead[i]!) i--;
    audio.update(t < 1.15 ? t : t >= cue ? 1.15 + .36 * 5 + (t - cue) : 1.15 + .36 * i);
  }
  return audio.takes();
}

describe("Ice Meteor Rain v13 sound", () => {
  it("ships every baked take, made only from the recorded ingredients", () => {
    const root = "public/assets/immortality-cultivation/audio/sfx/";
    const manifest = JSON.parse(readFileSync(root + "ice-meteor-v13/SOURCES.json", "utf8")) as { takes: Record<string, { seconds: number; files: { file: string; truePeakDb: number; sources: { from: string }[] }[] }> };
    for (const card of ICE_METEOR_SOUNDS) {
      const take = manifest.takes[card.id.replace(NAME, "")]!;
      expect(card.files!.map(f => f.split("/").at(-1))).toEqual(take.files.map(f => f.file));
      expect(Math.abs(card.lengthMs - take.seconds * 1000)).toBeLessThanOrEqual(1);
      expect(card.bus).toBe("self");
      for (const file of card.files!) expect(existsSync("public" + file)).toBe(true);
      for (const f of take.files) { expect(f.truePeakDb).toBeLessThanOrEqual(-1); for (const s of f.sources) expect(existsSync(root + s.from)).toBe(true); }
    }
    // The game's one mixer plays it: no context, oscillator or lab module of its own.
    expect(readFileSync("src/audio/ice-meteor-v13.ts", "utf8")).not.toMatch(/new \w*AudioContext|createOscillator|from "[^"]*(view|lab)\//);
  });

  it("follows the lab's own schedule and voice limits", () => {
    const takes = lab(), cues = iceMeteorCues(strikes()), ticks = (role: string) => takes.filter(t => t.role === role).map(t => Math.round((t.at - (t.role === "tail" ? .055 : t.role === "sweetener" ? .01 : 0)) * 60));
    const mine = (pattern: RegExp) => cues.filter(c => pattern.test(c.id)).map(c => c.atTick);
    expect(mine(/:(release|release-rain)$/)).toEqual(ticks("release"));
    expect(mine(/:travel$/)).toEqual(ticks("release"));
    expect(mine(/:(contact|finish)$/)).toEqual(ticks("head"));
    expect(mine(/:(tail|tail-open)$/)).toEqual(ticks("tail"));
    expect(mine(/:sweetener$/)).toEqual([371, 448, 463, 485, 507, 528]); // the approved video's
    ticks("sweetener").forEach((tick, i) => expect(Math.abs(tick - mine(/:sweetener$/)[i]!)).toBeLessThanOrEqual(1));
    expect(mine(/:(release|release-rain)$/)).toEqual([69, 146, 218, 295, 371, 448]);
    expect(mine(/:finish$/)).toEqual([494]);
    for (const [role, pattern, natural] of [["tail", /:tail/, 2.4], ["sweetener", /:sweetener/, 1.6]] as const) {
      const theirs = takes.filter(t => t.role === role);
      cues.filter(c => pattern.test(c.id)).forEach((c, i) => expect(Math.abs((c.duration ?? natural) - Math.min(natural, (theirs[i]!.stopAt ?? Infinity) - theirs[i]!.at))).toBeLessThan(.02));
    }
    // Nothing else is cut short in the lab: no launch or contact hits a limit.
    expect(takes.filter(t => t.role !== "tail" && t.role !== "sweetener" && t.stopAt !== undefined)).toEqual([]);
  });

  it("plays the cast through the mixer: each contact in its impact's frame, at most three at once, nothing dropped", () => {
    const list = strikes(), hits = list.map(s => event(s.hitTick, "frost-impact", { k: s.k, x: 0, z: 0, radiusMm: s.radiusMm }));
    for (const voices of [32, 16]) {
      const { log, stats } = play([charge(), ...hits], { voices });
      expect(stats.dropped).toBe(0);
      expect(log).toHaveLength(iceMeteorCues(list).length);
      expect([...at(log, "contact"), ...at(log, "finish")]).toEqual(list.map(s => s.hitTick).sort((a, b) => a - b));
      expect(most(log.filter(t => t.id === "contact" || t.id === "finish"))).toBeLessThanOrEqual(3);
      expect(log.find(t => t.id === "finish")!.options.major).toBe(true);
    }
  });

  it("keeps two overlapping casts apart, at the shortest recast", () => {
    const { log, stats } = play([charge(0, 1), charge(454, 2)], { until: 1300 });
    expect(stats.dropped).toBe(0);
    expect(at(log, "finish")).toEqual([494, 948]);
    expect(most(log.filter(t => t.id === "contact" || t.id === "finish"))).toBeLessThanOrEqual(3);
  });

  it("is quieter with reduced motion, and silent for another seat", () => {
    const [normal, reduced] = [false, true].map(r => play([charge()], { reduced: r }).log);
    expect(reduced).toHaveLength(normal!.length);
    normal!.forEach((t, i) => { expect(reduced![i]!.options.gainDb).toBeCloseTo(t.options.gainDb! - 5); expect(reduced![i]!.options.send).toBeLessThanOrEqual(.04); });
    expect(play([charge(0, 1, 1)]).log).toEqual([]);
  });

  it("rings out when the app clears the match before the victory event arrives (its real order)", () => {
    const won = (tick: number) => play([charge(), { type: "phase", phase: "victory", wave: 6, tick, endsAtTick: -1 } as SimEvent], { appWin: tick, phase: t => t >= tick ? "victory" : "wave" }).log;
    const ids = (log: readonly Take[]) => log.filter(t => !t.id.startsWith("world") && !t.id.startsWith("reward")).map(t => t.id).sort();
    const whole = play([charge()]).log;
    // The finish's own contact cues are due on the winning tick itself.
    expect(ids(won(500))).toEqual(ids(whole)); expect(won(500).filter(t => t.stopped >= 0)).toEqual([]);
    expect(won(300).every(t => t.to <= 301 / 60 + 1e-6 || t.id.startsWith("world") || t.id.startsWith("reward"))).toBe(true);
  });

  it("rings out when the finishing blow wins, and is cut by any other end", () => {
    const end = (tick: number, phase: "victory" | "defeat"): SimEvent => ({ type: "phase", phase, wave: 6, tick, endsAtTick: -1 }) as SimEvent;
    const run = (tick: number, phase: "victory" | "defeat") => play([charge(), end(tick, phase)], { clearAt: tick, phase: t => t >= tick ? phase : "wave" }).log.filter(t => !t.id.startsWith("world") && !t.id.startsWith("reward"));
    const won = run(494, "victory"), whole = play([charge()]).log;
    expect(won.map(t => t.id).sort()).toEqual(whole.map(t => t.id).sort());
    expect(won.filter(t => t.stopped >= 0)).toEqual([]);
    // The clock stops at the win: later cues keep their place through the delay.
    expect(won.filter(t => t.id === "sweetener").map(t => t.from).slice(-2)).toEqual(whole.filter(t => t.id === "sweetener").map(t => expect.closeTo(t.from, 5)).slice(-2));
    for (const log of [run(300, "victory"), run(494, "defeat"), run(520, "defeat")]) {
      const last = log.filter(t => t.id === "contact" || t.id === "finish").at(-1)!;
      expect(last.tick).toBeLessThan(520);
      expect(log.every(t => t.to <= 520 / 60 + 1e-6)).toBe(true);
    }
    expect(at(run(300, "victory"), "contact").at(-1)).toBeLessThanOrEqual(300);
  });

  describe("under the slower lotus rain", () => {
    const place = strikes().find(s => s.k === 5)!, slow: FrostStrikeFx[] = [...LOTUS_RAIN.rain.map(([launch, flower, , , k]) => ({ ...place, k, flower, launchTick: launch, hitTick: launch + LOTUS_RAIN.fallTicks })), { ...place, launchTick: LOTUS_RAIN.finishLaunch, hitTick: LOTUS_RAIN.finishTick }];
    /** The approved class again, set as the lab sets it: the rush 0.2467 s later, the wind 70 ticks longer. */
    const approved = () => {
      const audio = new IceMeteorRainAudio(), rain = slow.slice(0, 40), lead = [0, 8, 17, 29, 39].map(i => rain[i]!.launchTick / 60), cue = LOTUS_RAIN.finishCue / 60;
      audio.dive = 10 / 60 + .08; audio.hold = 70 / 60; audio.record(); audio.begin();
      for (let f = 1; f <= 760; f++) {
        audio.advance(1 / 60);
        for (const s of slow) if (s.hitTick === f) audio.impact(s.k, 0);
        const t = f / 60; let i = 4; while (i > 0 && t < lead[i]!) i--;
        audio.update(t < 1.15 ? t : t >= cue ? 1.15 + .36 * 5 + (t - cue) : 1.15 + .36 * i);
      }
      return audio.takes();
    };

    it("follows the approved sound: launches, rushes, contacts, sweeteners and the longer wind", () => {
      const takes = approved(), cues = iceMeteorCues(slow), mine = (pattern: RegExp) => cues.filter(c => pattern.test(c.id)), role = (r: string) => takes.filter(t => t.role === r);
      const near = (a: readonly number[], b: readonly number[], by: number) => { expect(a).toHaveLength(b.length); a.forEach((v, i) => expect(Math.abs(v - b[i]!)).toBeLessThanOrEqual(by)); };
      const start = (c: { atTick: number; delaySeconds?: number }) => c.atTick / 60 + (c.delaySeconds ?? 0);
      near(mine(/:(release|release-rain)$/).map(start), role("release").map(t => t.at), 1e-6);
      near(mine(/:travel$/).map(start), role("travel").map(t => t.at), .001);
      near(mine(/:(contact|finish)$/).map(start), role("head").map(t => t.at), 1e-6);
      near(mine(/:(tail|tail-open)$/).map(start), role("tail").map(t => t.at), 1e-6);
      near(mine(/:sweetener$/).map(start), role("sweetener").map(t => t.at), 1.1 / 60);
      expect(mine(/:finish$/).map(c => c.atTick)).toEqual([564]);
      expect(mine(/:wind$/)).toHaveLength(0); expect(mine(/:wind-long$/).map(c => c.atTick)).toEqual([0]);
      expect(ICE_METEOR_SOUNDS.find(c => c.id === NAME + "wind-long")!.lengthMs / 1000).toBeCloseTo(role("wind")[0]!.duration, 2);
    });

    it("is silent before the picture ends, also when the finish wins, and drops nothing", () => {
      const e = event(0, "frost-charge", { x: 0, z: 0, centreX: 0, centreZ: 0, strikes: slow });
      for (const voices of [32, 16]) {
        const { log, stats } = play([e], { voices }); expect(stats.dropped).toBe(0); expect(log).toHaveLength(iceMeteorCues(slow).length);
        expect(Math.max(...log.map(t => t.to))).toBeLessThan(LOTUS_RAIN.endTick / 60); expect(most(log.filter(t => t.id === "contact" || t.id === "finish"))).toBeLessThanOrEqual(3);
      }
      const won = play([e, { type: "phase", phase: "victory", wave: 6, tick: 564, endsAtTick: -1 } as SimEvent], { appWin: 564, phase: t => t >= 564 ? "victory" : "wave" }).log.filter(t => !/^(world|reward)/.test(t.id));
      expect(Math.max(...won.map(t => t.to))).toBeLessThan(LOTUS_RAIN.endTick / 60); expect(won.filter(t => t.stopped >= 0)).toEqual([]);
    });

    it("leaves the older rain its own wind and rush", () => {
      const cues = iceMeteorCues(strikes()); expect(cues.some(c => c.id === NAME + "wind")).toBe(true); expect(cues.some(c => c.id === NAME + "wind-long")).toBe(false);
      expect(cues.filter(c => c.id === NAME + "travel").every(c => c.delaySeconds === .008)).toBe(true);
    });
  });
});
