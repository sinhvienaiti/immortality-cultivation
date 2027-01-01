import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { SkillSound } from "../../src/audio/skill-sounds";
import { GUARD_V17_SOUNDS, guardV17Card, GuardV17Cues, guardV17Marks, guardV17SoundId, type GuardV17Cue } from "../../src/audio/sword-guard-v17";
import type { SimEvent } from "../../src/content/types";

type Fx = Extract<SimEvent, { type: "skill-fx" }>;
/** The row package P7 puts into SKILL_AUDIO. */
const ROW = { sounds: GUARD_V17_SOUNDS, card: guardV17Card, create: () => new GuardV17Cues() } satisfies SkillSound;
const aegis = (tick: number, stage: Fx["stage"], k = 0, castId = 1, castTick = 0): Fx => ({
  type: "skill-fx", tick, seat: 0, skill: "hoi-kiem-ho-than", stage, x: 0, z: 0, toX: 0, toZ: -11, count: 1, aegis: { castId, castTick, k },
});
/** Frames at the last stepped tick; `held` ticks draw 30 frames without a step. */
function play(events: readonly Fx[], until = 1100, held: readonly number[] = [], run = ROW.create()) {
  const log: [number, string, GuardV17Cue][] = [];
  const say = (tick: number) => { for (const cue of run.advance(tick)) log.push([tick, cue.id.split(":")[1]!, cue as GuardV17Cue]); };
  for (let tick = 0; tick <= until; tick += 1) {
    for (const e of events) if (e.tick === tick) expect(run.onEvent(e)).toEqual([]);
    for (let i = 0; i < (held.includes(tick) ? 30 : 1); i += 1) say(tick);
  }
  return { log, run };
}
const at = (log: ReturnType<typeof play>["log"], name: string) => log.filter(([, n]) => n === name).map(([t]) => t);

describe("Sword Ward v17 sound", () => {
  it("has every take on disk, under −1 dBTP, and a card for every mark", () => {
    const made = JSON.parse(readFileSync(new URL("../../public/assets/immortality-cultivation/audio/sfx/sword-guard-v17/SOURCES.json", import.meta.url), "utf8")) as Record<string, { truePeakDb: number; downDb: number; seconds: number }>;
    expect(GUARD_V17_SOUNDS).toHaveLength(21);
    for (const card of ROW.sounds) for (const file of card.files!) expect(existsSync(new URL("../../public" + file, import.meta.url)), file).toBe(true);
    for (const take of ["twin-fire-whoosh-b", "twin-ember-crackle", "twin-deep-boom", "cutin-power-burst"] as const) {
      const card = ROW.card(guardV17SoundId(take))!, row = made[take]!;
      expect(row.truePeakDb).toBeLessThanOrEqual(-1); expect(card.gainDb).toBe(-2 + row.downDb); expect(card.lengthMs).toBeCloseTo(row.seconds * 1000, 6);
    }
    for (const mark of guardV17Marks()) expect(ROW.card(mark.id), mark.id).toBeDefined();
    expect(ROW.card("sword-array-v3:twin-pearl-shimmer")).toBeUndefined();
  });

  it("plays all 52 marks of the lab four ticks late, each blast on the sim's contact tick", () => {
    const { log } = play([aegis(0, "aegis-open")]);
    expect(log).toHaveLength(52);
    expect([at(log, "fire-breath"), at(log, "fs-flyby-3"), at(log, "guard-body")]).toEqual([[4], [42], [42]]);
    expect(at(log, "ult-preverb-swell")).toEqual([4, 90, 390, 690]);
    expect(at(log, "fs-hum")).toEqual([64, 90, 364, 390, 664, 690]);
    expect(at(log, "fire-whoosh")).toEqual([90, 390, 690]);
    expect(at(log, "twin-glint-shimmer")).toEqual([174, 474, 774]);
    for (const name of ["fs-launch", "ult-release-instant", "fs-whoosh-4"]) expect(at(log, name)).toEqual([184, 484, 784]);
    for (const name of ["ult-climax-boom", "boss-phase-shockwave"]) expect(at(log, name)).toEqual([192, 492, 792]);
    expect([at(log, "fs-stake-1"), at(log, "fs-stake-2"), at(log, "fs-stake-4"), at(log, "twin-deep-boom")]).toEqual([[192], [492], [792], [792]]);
    expect([at(log, "cutin-power-burst"), at(log, "twin-fire-whoosh-b")]).toEqual([[784], [784]]);
    expect(at(log, "confirm-stone")).toEqual([206, 506, 806]);
    expect(at(log, "ult-close-tail")).toEqual([216, 516, 816]);
    expect(at(log, "twin-ember-crackle")).toEqual([117, 216, 417, 516, 717, 816]);
    const gains = (name: string) => log.filter(([, n]) => n === name).map(([, , c]) => [+(10 ** (c.gainDb / 20)).toFixed(3), c.rate]);
    expect(gains("ult-climax-boom")).toEqual([[.75, 1], [.75, 1], [1, 1]]);
    expect(gains("fs-hum")).toEqual([[.5, 1.2], [.55, 1.5], [.5, 1.2], [.55, 1.5], [.5, 1.2], [.55, 1.5]]);
    expect([...gains("fs-stake-1"), ...gains("fs-stake-2"), ...gains("fs-stake-4")]).toEqual([[.86, 1], [.86, 1.04], [.86, 1.08]]);
  });

  it("a pause neither drifts nor repeats a sound", () => {
    const open = [aegis(0, "aegis-open")], row = (log: ReturnType<typeof play>["log"]) => log.map(([t, n]) => [t, n]);
    expect(row(play(open, 1100, [64, 100, 184, 192, 700]).log)).toEqual(row(play(open).log));
  });

  it.each([[60, 0, 4], [170, 0, 9], [181, 1, 19]])("a cancel at tick %i keeps %i swords' marks", (tick, k, total) => {
    const { log } = play([aegis(0, "aegis-open"), aegis(tick, "aegis-cancel", k)]);
    expect(log).toHaveLength(total);
    expect(at(log, "ult-climax-boom")).toEqual(k ? [192] : []);
  });

  it("two casts sound side by side, a third as well", () => {
    const { log } = play([aegis(0, "aegis-open"), aegis(300, "aegis-cancel", 1), aegis(300, "aegis-open", 0, 2, 300), aegis(420, "aegis-cancel", 0, 2, 300), aegis(420, "aegis-open", 0, 3, 420)], 1600);
    expect(at(log, "ult-climax-boom")).toEqual([192, 612, 912, 1212]);
    expect(new Set(log.map(([, , cue]) => cue.cast))).toEqual(new Set([1, 2, 3]));
  });

  it("a win lets the landed swords ring on the audio clock, and drops a cast with none", () => {
    const { run } = play([aegis(0, "aegis-open")], 192), rest = run.win(192) as readonly GuardV17Cue[];
    expect(run.landed).toEqual([1]);
    expect(rest.map(c => [c.id.split(":")[1], +c.delaySeconds!.toFixed(4)])).toEqual([["confirm-stone", .2333], ["ult-close-tail", .4], ["twin-ember-crackle", .4]]);
    const early = play([aegis(0, "aegis-open")], 150).run;
    expect([early.win(150), early.landed]).toEqual([[], []]);
  });
});
