import { describe, expect, it } from "vitest";
import { playBattle } from "../../scripts/balance/bluestone";
import { optionsFromUrl } from "../../src/app/app";
import { passLesson } from "../../src/app/pass-lesson";
import { availableBattle, BATTLES, battleId, BLUESTONE } from "../../src/content/data/bluestone";
import { nextBattle, selectMode, STAGES } from "../../src/content/data/stage-m0a";
import { SIM } from "../../src/content/rules";
import type { Loadout, SimEvent } from "../../src/content/types";
import { runLog } from "../../src/sim/world";
import { hashLocal, hashWorld, hex32 } from "../../src/sim/hash";

const kit: Loadout = { guard: "ward", tamPhap: "kiem-tam",
  skills: ["van-kiem", "lac-kiem-tran", "hoi-kiem-ho-than", "nhat-tuyen-xuyen-van"] };
const origin = { x: 0, z: 0 };
const wave = (n: number): SimEvent => ({ type: "wave-start", wave: n, waves: 5, gates: ["A"], tick: 1000 * n });

const hit = (serial: number): SimEvent => ({ type: "hit", tick: 110, beast: { slot: serial, serial }, bucket: "typed",
      skill: "nhat-tuyen-xuyen-van", seat: 0, source: "slot2", amount: 15, damageType: "typed", grade: null,
      tier: 1, x: 0, z: 0, hpLeft: 10 });
const sweep: SimEvent = { type: "cast", state: "resolved", tick: 102, seat: 0, slot: 5, actionId: 1,
      wordId: "small", skill: "nhat-tuyen-xuyen-van", origin };

const spawn = (serial: number, gate: "A" | "B", summoned = false): SimEvent => ({
  type: "spawn", tick: 80, beast: { slot: serial, serial }, gate, summoned, species: "phong-lang",
  x: 0, z: 0, elite: null, cluster: -1,
});
const death = (serial: number): SimEvent => ({
  type: "death", tick: 113, beast: { slot: serial, serial }, by: "slot2", species: "phong-lang",
  x: 0, z: 0, cluster: -1, clusterDone: false, tier: 1,
});
const howl = { type: "telegraph", shape: "circle", stage: "strike", id: 4, def: "lang-dau-dan-howl",
  tick: 78, strikeTick: 78, x: 0, z: 0, toX: 0, toZ: 0, reachM: 2, widthM: 4, source: null, answers: [] } as const;

describe("Bluestone Pass", () => {
  it("registers 34 waves, two species per battle and only one king", () => {
    const roster = [
      ["thach-thu", "phong-lang"], ["nham-vien", "phong-lang"], ["hoa-nha", "phong-lang"],
      ["thach-thu", "thiet-giap-tru"], ["lang-dau-dan", "phong-lang"], ["thach-thu", "phong-lang"],
    ];
    expect(selectMode(BLUESTONE, true).stage).toBe(STAGES[battleId(1)]);
    expect(BATTLES.map(b => b.waves)).toEqual([5, 5, 5, 6, 6, 7]);
    for (const [i, battle] of BATTLES.entries()) {
      const n = i + 1;
      const opts = optionsFromUrl("?mode=chapter-1&battle=" + n + "&spawn=ring&skills=talisman&arena=fan&path=sigil", true);
      expect(opts).toMatchObject({ mode: BLUESTONE, arena: "open", spawn: "front", battle: n, path: "sword" });
      expect(opts.skillMode).toBeUndefined();
      const stage = STAGES[battleId(n)]!;
      expect(stage.waves).toHaveLength(battle.waves);
      expect(stage.boss).toBe(n === 6 ? "thiet-boi-lang-vuong" : null);
      expect(nextBattle(stage)).toBe(STAGES[battleId(n + 1)]);
      for (const w of stage.waves) {
        expect(new Set(w.groups.map(g => g.species))).toEqual(new Set(roster[i]));
        expect(w.groups.some(g => g.elite === "cuong" && g.species === "phong-lang")).toBe(n === 3);
        if (n === 4) expect(new Set(w.gates)).toEqual(new Set(["A", "B"]));
      }
    }
    expect(optionsFromUrl("?mode=chapter-1&battle=7", true).battle).toBeUndefined();
    expect(availableBattle([], 6)).toBe(1);
    expect(nextBattle(selectMode("survival").stage)).toBeUndefined();
  });

  it("follows equipped roles, caps hints and goes quiet after a clean pair", () => {
    const lesson = passLesson(1);
    expect(lesson.observe([wave(1)], origin, kit)).toMatch(/slot 1.*slot 3.*slot 4/);
    expect(lesson.observe([wave(2)], origin, kit)).toBeTruthy();
    expect(lesson.observe([wave(3)], origin, kit)).toBeTruthy();
    expect(lesson.observe([wave(4)], origin, kit)).toBeUndefined();
    const early = passLesson(1);
    early.observe([{ type: "path-pattern", path: "sword", state: "success", reason: "clean-pair",
      seat: 0, actionId: 1, tick: 12, rewarded: true }], origin, kit);
    expect(early.observe([wave(2)], origin, kit)).toBeUndefined();
    expect(early.hints).toBe(0);
  });

  it("suggests a missing ultimate only in prep without replacing a pick", () => {
    const skills = ["nhat-tuyen-xuyen-van", "hoi-kiem-ho-than", "frost-lance", "lac-kiem-tran"] as const;
    const lesson = passLesson(3);
    expect(lesson.observe([{ type: "phase", phase: "prep", wave: 0, endsAtTick: 1200, tick: 0 }],
      origin, { ...kit, skills })).toContain("Equip an ultimate");
    expect(lesson.hints).toBe(1);
    expect(skills[3]).toBe("lac-kiem-tran");
  });

  it("requires an actual dodge and two distinct targets", () => {
    const lesson = passLesson(2);
    const circle = { type: "telegraph", shape: "circle", stage: "start", id: 3, def: "nham-vien-throw-heart",
      tick: 2, strikeTick: 98, x: 0, z: 0, toX: 0, toZ: 0, reachM: 2, widthM: 4, source: null, answers: [] } as const;
    expect(lesson.observe([circle], origin, kit)).toContain("slot 5");
    lesson.observe([{ ...circle, stage: "strike", tick: 98 }, sweep, hit(1), hit(2)], origin, kit);
    expect(lesson.count).toBe(0);
    lesson.observe([circle], origin, kit);
    lesson.observe([{ ...circle, stage: "strike", tick: 98 }, sweep, hit(1), hit(1)], { x: 3 * SIM.uPerM, z: 0 }, kit);
    expect(lesson.count).toBe(0);
    lesson.observe([hit(2)], origin, kit);
    expect(lesson.count).toBe(1);
  });

  it("rejects a different wolf, a second seal and a late Space", () => {
    const posture = { type: "posture", stage: "change", tick: 30, beast: { slot: 2, serial: 3 },
      source: "seal", value: 5, max: 40 } as const;
    const down = { ...posture, stage: "break", source: "slot1", tick: 80, value: 0 } as const;
    const space = { type: "cast", state: "resolved", tick: 90, seat: 0, slot: 2, actionId: 2,
      wordId: "small", skill: "van-kiem", origin } as const;
    for (const events of [[posture, { ...down, beast: { slot: 2, serial: 4 } }, space],
      [posture, { ...down, source: "seal" }, space], [posture, down, { ...space, tick: 500 }],
      [posture, { ...down, brokenUntil: 89 }, space], [posture, down, death(3), { ...space, tick: 114 }]] as const) {
      const lesson = passLesson(3);
      lesson.observe(events, origin, kit);
      expect(lesson.count).toBe(0);
    }
  });

  it("needs both gates in one wave and counts each wave just once", () => {
    const lesson = passLesson(4);
    lesson.observe([spawn(1, "A"), hit(1), wave(2), spawn(2, "B"), hit(2), hit(2)], origin, kit);
    expect(lesson.count).toBe(0);
    lesson.observe([spawn(3, "A"), hit(3), hit(2), hit(3)], origin, kit);
    expect(lesson.count).toBe(1);
    expect(lesson.observe([wave(3)], origin, kit)).toBeUndefined();
  });

  it("requires two wolves summoned by the current howl with a single sweep", () => {
    const lesson = passLesson(5);
    lesson.observe([{ ...howl, stage: "cancel" }, spawn(1, "A", true), spawn(2, "A", true),
      sweep, hit(1), hit(2)], origin, kit);
    expect(lesson.count).toBe(0);
    lesson.observe([howl, spawn(3, "A"), spawn(4, "A", true), spawn(5, "A", true),
      sweep, hit(1), hit(3), hit(4), hit(4)], origin, kit);
    expect(lesson.count).toBe(0);
    lesson.observe([hit(5)], origin, kit);
    expect(lesson.count).toBe(1);
  });

  it("needs a sidestep, a typed hit on the pack and its last death", () => {
    const charge = { ...howl, shape: "line", def: "vuong-thiet-boi-xung", x: -1, toX: 1 } as const;
    const outside = { x: 0, z: 3 * SIM.uPerM };
    for (const dodge of [false, true]) {
      const lesson = passLesson(6);
      lesson.observe([{ ...charge, stage: "start", tick: 1 }], origin, kit);
      lesson.observe([charge, spawn(1, "A", true), spawn(2, "A", true), hit(1), death(1)], dodge ? outside : origin, kit);
      expect(lesson.count).toBe(0);
      lesson.observe([death(2)], outside, kit);
      expect(lesson.count).toBe(Number(dodge));
    }
  });

  it.each([1, 2, 3, 4, 5, 6])("wins and performs lesson %i with real input and replays both hashes", n => {
    const { run, lesson } = playBattle(n, "standard", n === 1 || n === 5 ? 2 : n === 6 ? 5 : 1, true);
    expect(run.outcome).toBe("victory");
    expect(run.header.stageId).toBe(battleId(n));
    expect(run.header.deck.map(w => w.text)).toEqual(expect.arrayContaining(["big", "small", "hot", "cold", "easy", "hard"]));
    expect(lesson.count).toBeGreaterThan(0);
    expect(lesson.hints).toBeLessThanOrEqual(3);
    const { world, local } = runLog(run.header, run.log!, run.endTick);
    expect(world.beasts.live).toBe(0);
    expect(world.waves.endedThrough).toBe(BATTLES[n - 1]!.waves);
    expect(world.stage.boss).toBe(n === 6 ? "thiet-boi-lang-vuong" : null);
    expect(run.checkpoints.at(-1)).toEqual({ tick: run.endTick, world: hex32(hashWorld(world)), local: hex32(hashLocal(local)) });
  });
});
