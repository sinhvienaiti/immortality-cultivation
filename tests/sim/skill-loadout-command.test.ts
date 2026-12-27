// Four-slot matches (owner 22/12/2026): the header and the prep command carry `loadout.skills`; replays stay exact.
import { describe, expect, it } from "vitest";
import { createReplayHeader, matchRulesHash, type MatchRequest } from "../../src/app/app";
import { createMatchRunner, replayCheck } from "../../src/app/match";
import { DEFAULT_SKILLS, SKILL_REGISTRY } from "../../src/content/data/skill-registry";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import type { Loadout, MatchMode, SkillSet } from "../../src/content/types";
import { HASH_SKIP, hashedFloats } from "../../src/sim/hash";
import { applyCommand, createWorld } from "../../src/sim/world";
import { coldDeck } from "../typing/world-fixture";

const BASE = { guard: "ward", tamPhap: "kiem-tam" } as const;
const OTHER: SkillSet = ["thien-ha-kiem-vu", "nhat-tuyen-xuyen-van", "nguyet-nhan-lien-hoan", "hoi-kiem-ho-than"];
const request = (loadout: Loadout, mode?: MatchMode): MatchRequest => ({
  seed: 7, stage: THANH_THACH_AI, preset: "balanced", pacing: true, loadout, ...(mode ? { mode } : {}),
  profile: { e: 35, a: 950, cv: 250 }, records: [], level: 1, dueCount: 0, nowMs: 10_000_000,
});
const header = (loadout: Loadout, mode?: MatchMode) =>
  createReplayHeader(request(loadout, mode), coldDeck(), 8, 1000, matchRulesHash(THANH_THACH_AI, { mode, ...(loadout.skills ? { fourSkills: true } : {}) }));
const world = (loadout: Loadout) => { const h = header(loadout); return createWorld(THANH_THACH_AI, h.seed, h); };
const command = (w: ReturnType<typeof world>, over: object) => { w.events.drain(); applyCommand(w, { type: "loadout", seat: 0, ...BASE, ...over }); return w.events.drain().filter((e) => e.type === "rejected"); };

describe("loadout.skills in the header", () => {
  it("reaches the seat; an older header leaves no key behind", () => {
    expect(world({ ...BASE, skills: DEFAULT_SKILLS }).seats[0]!.loadout).toEqual({ ...BASE, skills: [...DEFAULT_SKILLS] });
    expect(Object.keys(world(BASE).seats[0]!.loadout)).toEqual(["guard", "tamPhap"]);
    expect(Object.keys(world({ ...BASE, skills: undefined }).seats[0]!.loadout)).toEqual(["guard", "tamPhap"]);
  });

  it("refuses a bad set, a set beside slot4, talismans and the twin-pearl trial", () => {
    const h = header({ ...BASE, skills: DEFAULT_SKILLS });
    const make = (over: object) => () => createWorld(THANH_THACH_AI, 7, { ...h, ...over } as typeof h);
    expect(make({ loadout: { ...BASE, skills: ["frost-lance", "frost-lance", "van-kiem", "hoi-kiem-ho-than"] } })).toThrow(/four different/);
    expect(make({ loadout: { ...BASE, skills: ["frost-lance"] } })).toThrow(/four different/);
    expect(make({ loadout: { ...BASE, slot4: "frost-lance", skills: DEFAULT_SKILLS } })).toThrow(/slot4/);
    expect(make({ mode: "survival", skillMode: "talisman" })).toThrow(/talisman/);
    expect(make({ swordKey2: "twin-pearl" })).toThrow(/swordKey2/);
  });

  it("plays a hidden skill from a header (an old choice stays replayable)", () => {
    expect(world({ ...BASE, skills: ["luu-quang-bo", "frost-lance", "van-kiem", "lac-kiem-tran"] }).seats[0]!.loadout.skills![0]).toBe("luu-quang-bo");
  });
});

describe("the prep loadout command", () => {
  it("changes the skills in prep, keeps them when none are sent, refuses outside prep", () => {
    const w = world({ ...BASE, skills: DEFAULT_SKILLS });
    expect(command(w, { skills: OTHER })).toEqual([]);
    expect(w.seats[0]!.loadout.skills).toEqual(OTHER);
    expect(command(w, { tamPhap: "tich-kiem" })).toEqual([]);
    expect(w.seats[0]!.loadout).toEqual({ guard: "ward", tamPhap: "tich-kiem", skills: OTHER });
    applyCommand(w, { type: "start" });
    expect(command(w, { skills: DEFAULT_SKILLS })).toMatchObject([{ command: "loadout", reason: "phase" }]);
    expect(w.seats[0]!.loadout.skills).toEqual(OTHER);
  });

  it("never mixes the two kinds of match, and refuses bad sets whole", () => {
    const four = world({ ...BASE, skills: DEFAULT_SKILLS }), old = world(BASE);
    expect(command(four, { slot4: "frost-lance" })).toMatchObject([{ reason: "skills" }]);
    expect(command(old, { skills: DEFAULT_SKILLS })).toMatchObject([{ reason: "skills" }]);
    expect(Object.keys(old.seats[0]!.loadout)).toEqual(["guard", "tamPhap"]);
    for (const skills of [[], ["frost-lance"], ["frost-lance", "frost-lance", "van-kiem", "hoi-kiem-ho-than"], ["x", "frost-lance", "van-kiem", "hoi-kiem-ho-than"]])
      expect(command(four, { tamPhap: "tich-kiem", skills })).toMatchObject([{ reason: "skills" }]);
    expect(four.seats[0]!.loadout).toEqual({ ...BASE, skills: [...DEFAULT_SKILLS] });
  });

  it("replays: skills changed in prep, played 900 ticks, same bytes and hashes", () => {
    for (const mode of [undefined, "survival"] as const) {
      const runner = createMatchRunner(header({ ...BASE, skills: DEFAULT_SKILLS }, mode));
      runner.send({ type: "loadout", seat: 0, ...BASE, skills: OTHER });
      runner.send({ type: "start" });
      while (runner.world.tick < 900) {
        // Any live letter: words, casts and cooldowns of the picked skills run.
        const word = runner.world.words.live.find((w) => (w.state === "ready" || w.state === "typing") && w.text.length > w.typed);
        if (word && runner.world.tick % 6 === 0) runner.send({ type: "key", seat: 0, letter: word.text.charCodeAt(word.typed) - 97, ms: runner.world.tick * 16, origin: { x: 0, z: 0 }, aim: null });
        runner.tick();
      }
      runner.stop();
      expect(runner.world.seats[0]!.loadout.skills).toEqual(OTHER);
      expect(hashedFloats(runner.world, HASH_SKIP)).toEqual([]);
      expect(replayCheck(runner).same).toBe(true);
    }
  });
});

it("registry ids and the SkillId type stay the ids of the defs", () => {
  for (const s of SKILL_REGISTRY) expect(s.def.id).toBe(s.id);
});
