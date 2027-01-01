/** Myriad Swords v13's sound: the film's marks from one charge, contacts on the sim's ticks, nothing lost in the mixer. */
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { createSoundHooks, type AudioPlayback, type AudioPlayOptions, type CardAudio } from "../../src/audio/hooks";
import { SKILL_AUDIO, skillCard } from "../../src/audio/skill-sounds";
import { VAN_SOUND_ROOT, VAN_SOUNDS, vanMarks, vanSoundId, type VanTake } from "../../src/audio/van-kiem-v13";
import { VAN_KIEM } from "../../src/content/data/van-kiem";
import type { SimEvent, VanFx, World } from "../../src/content/types";

const E = VAN_KIEM.effect;
const event = (tick: number, van: object, seat = 0): SimEvent => ({ type: "skill-fx", tick, seat, skill: "van-kiem", stage: (van as VanFx).stage, x: 0, z: 0, toX: 0, toZ: 0, count: 26, van } as unknown as SimEvent);
const charge = (tick = 0, castId = 1, seat = 0) => event(tick, { stage: "van-charge", castId, castTick: tick, x: 0, z: 0 }, seat);
const impacts = (tick = 0) => [...E.swords.map((s, k) => event(tick + s[2], { stage: "van-impact", castId: 1, castTick: tick, k, x: 0, z: 0, radiusMm: 3000 })), event(tick + 315, { stage: "van-impact", castId: 1, castTick: tick, k: 26, x: 0, z: 0, radiusMm: 11_000 })];

interface Take { id: string; tick: number; from: number; to: number; options: AudioPlayOptions }
function play(events: readonly SimEvent[], { until = 700, voices = 32, reduced = false, winAt = -1, clearAt = -1 } = {}) {
  const log: Take[] = []; let tick = 0;
  const audio: CardAudio = { preload() {}, dispose() {}, play(card, options = {}) {
    const from = (tick - 1) / 60 + (options.delaySeconds ?? 0), take: Take = { id: card.id, tick: tick - 1, from, to: from + Math.min(options.duration ?? Infinity, card.lengthMs / 1000) / (options.rate ?? 1), options };
    log.push(take);
    return Object.assign(() => { take.to = Math.min(take.to, Math.max(take.from, (tick - 1) / 60)); }, { isActive: () => (tick - 1) / 60 < take.to }) as AudioPlayback;
  } };
  const hooks = createSoundHooks({ audio, voices, reduced: () => reduced }), world = { tick: 0, phase: "wave", seats: [{}] } as unknown as World & { tick: number; phase: string };
  for (tick = 1; tick <= until; tick++) {
    world.tick = tick; if (winAt >= 0 && tick - 1 >= winAt) world.phase = "victory";
    if (winAt === tick - 1) hooks.clear(world.tick - 1);
    hooks.onEvents(events.filter(e => e.tick === tick - 1), world);
    if (clearAt === tick - 1) hooks.clear();
    hooks.frame(world, { now: tick * 1000 / 60, alpha: 0, dt: 1 / 60, worldDt: 1 / 60 } as unknown as FrameInfo);
  }
  return { log: log.filter(t => !t.id.startsWith("reward") && !t.id.startsWith("world")), stats: hooks.mixer.stats };
}

describe("Myriad Swords v13 sound", () => {
  it("ships its seven takes at the lab's levels; the rest are cards the game already has", () => {
    const { reused, ...takes } = JSON.parse(readFileSync("public" + VAN_SOUND_ROOT + "SOURCES.json", "utf8")) as Record<string, { downDb: number; truePeakDb: number; seconds: number }>;
    expect(reused).toBeDefined();
    expect(VAN_SOUNDS.map(c => c.id.split(":")[1]).sort()).toEqual(Object.keys(takes).sort());
    for (const card of VAN_SOUNDS) {
      const take = takes[card.id.split(":")[1]!]!;
      expect(existsSync("public" + card.files![0]!)).toBe(true); expect(card.gainDb).toBe(-2 + take.downDb); expect(take.truePeakDb).toBeLessThanOrEqual(-1);
      expect(Math.abs(card.lengthMs - take.seconds * 1000)).toBeLessThanOrEqual(1);
    }
    for (const mark of vanMarks()) expect(skillCard(mark.id) ?? SKILL_AUDIO["van-kiem"].sounds.find(c => c.id === mark.id), mark.id).toBeDefined();
    expect(SKILL_AUDIO["van-kiem"].callout).toBeUndefined();
  });

  it("takes every shot and contact from the sim's table, the rest from the film", () => {
    const marks = vanMarks(), at = (take: VanTake) => marks.filter(m => m.take === take).map(m => m.atTick);
    const launch: VanTake[] = ["fs-whoosh-1", "fs-whoosh-4", "fs-launch", "fs-whoosh-2", "fs-whoosh-3"], stake: VanTake[] = ["fs-stake-1", "fs-stake-2", "fs-stake-4"];
    expect(launch.flatMap(at).sort((a, b) => a - b)).toEqual([...E.swords.map(s => s[1]), E.dropTick].sort((a, b) => a - b));
    expect(stake.flatMap(at).sort((a, b) => a - b)).toEqual([...E.swords.map(s => s[2]), E.hitTick].sort((a, b) => a - b));
    expect(at("ult-release-instant")).toEqual([78, 108, 308]); expect(at("cutin-sword-swarm")).toEqual([18, 251]); expect(at("twin-glint-shimmer")).toEqual([78, 293]);
    expect(at("twin-bell-giant")).toEqual([315]); expect(at("twin-ember-crackle")).toEqual([342]); expect(at("ult-climax-boom").at(-1)).toBe(315);
    expect(marks.filter(m => m.major).map(m => [m.take, m.atTick])).toEqual([["ult-climax-boom", 315], ["twin-bell-giant", 315]]);
  });

  const LAB = "/Volumes/SS990TPRO/htdocs/typing-game-review/captures/tu-tien/sword-galaxy-v13/APPROVED-r1/src/sword-galaxy-v13.ts";
  it.skipIf(!existsSync(LAB))("plays every sound call of the locked film, no other, at its gain", () => {
    const calls = [...readFileSync(LAB, "utf8").matchAll(/h\.sound\?\.\("([\w-]+)", [^{]*\{ gain: ([\d.]+)(?:, rate: ([\d.]+))? \}/g)].map(m => `${m[1]} ${Number(m[2])} ${Number(m[3] ?? 1)}`).sort();
    // The arrays (whooshes, stakes) and the two sounds of every third and fourth contact are pinned above; here the single calls.
    const table = new Set(vanMarks().map(m => `${m.take} ${+(10 ** (m.gainDb! / 20)).toFixed(3)} ${m.rate ?? 1}`));
    expect(calls.length).toBeGreaterThan(24); for (const call of calls) expect(table, call).toContain(call);
  });

  it("goes through the mixer whole: every sound starts, contacts in their frames, the lab's voice limits", () => {
    for (const voices of [32, 16]) {
      const { log, stats } = play([charge(), ...impacts()], { voices });
      // On Low the great sword's bell may end one old voice early; no sound of the cast stays silent.
      expect(stats.dropped, String(voices)).toBeLessThanOrEqual(voices === 32 ? 0 : 1); expect(log).toHaveLength(vanMarks().length);
      expect(log.map(t => [t.id, t.tick])).toEqual(vanMarks().map(m => [m.id, m.atTick]));
      const big = new Set((["ult-release-instant", "fs-launch", "ult-climax-boom", "twin-bell-giant"] as VanTake[]).map(vanSoundId)), loud = log.filter(t => big.has(t.id));
      for (const a of loud) expect(loud.filter(b => b.from <= a.from && b.to > a.from + .3 + 1e-6).length).toBeLessThanOrEqual(2);
    }
  });

  it("sounds only for its caster, once a cast, quieter with reduced motion", () => {
    expect(play([charge(0, 1, 1)]).log).toEqual([]);
    const [normal, quiet] = [false, true].map(reduced => play([charge()], { reduced }).log);
    normal!.forEach((t, i) => { expect(quiet![i]!.options.gainDb).toBeCloseTo(t.options.gainDb! - 5); });
  });

  it("stops when the cast is cut short, rings out when the great sword wins", () => {
    const cut = play([charge(), event(200, { stage: "van-end", castId: 1, castTick: 0, cancelled: true })]).log;
    expect(Math.max(...cut.map(t => t.tick))).toBeLessThanOrEqual(200); expect(cut.some(t => t.id === vanSoundId("twin-bell-giant"))).toBe(false);
    const whole = play([charge()]).log, won = play([charge()], { winAt: 320 }).log, early = play([charge()], { winAt: 200 }).log;
    expect(won.map(t => t.id).sort()).toEqual(whole.map(t => t.id).sort());
    const crackle = (log: readonly Take[]) => log.find(t => t.id === vanSoundId("twin-ember-crackle"))!.from;
    expect(crackle(won)).toBeCloseTo(crackle(whole), 2);
    expect(early.every(t => t.to <= 201 / 60 + 1e-6)).toBe(true);
    expect(play([charge()], { clearAt: 200 }).log.every(t => t.to <= 201 / 60 + 1e-6)).toBe(true);
  });
});
