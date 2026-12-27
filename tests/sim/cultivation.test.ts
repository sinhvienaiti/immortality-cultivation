import { describe, expect, it } from "vitest";
import { optionsFromUrl, pathTrial } from "../../src/app/app";
import { survivalHeader } from "../../scripts/balance/survival-bot";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import type { CultivationPath, SkillSet, SlotId, World } from "../../src/content/types";
import { clearUltimate, stepCasts } from "../../src/sim/cast";
import { pathSummary } from "../../src/sim/cultivation";
import { slotEntry, stepWords, typeKey } from "../../src/sim/words";
import { applyCommand, createWorld, step } from "../../src/sim/world";
import { stepWaves } from "../../src/sim/waves";
import { addBeast, at, testHeader, THANH_THACH_AI } from "./combat-fixture";

const origin = at(0, 0), aim = at(0, -6);
function match(path?: CultivationPath, skills?: SkillSet, seats = 1) {
  const h = testHeader({ skills, seats });
  const w = createWorld(THANH_THACH_AI, h.seed, { ...h, ...(path ? { path } : {}) });
  w.phase = "wave";
  stepWords(w);
  return w;
}
function word(w: World, slot: SlotId, dirty = false, seat = 0) {
  const entry = slotEntry(w, seat, slot)!;
  expect(entry.state).toBe("ready");
  const key = (letter: number) => {
    typeKey(w, { type: "key", seat, letter, ms: w.tick * 16, origin, aim });
    w.tick += 4;
  };
  const text = entry.text;
  for (let i = 0; i < text.length; i++) {
    const n = text.charCodeAt(i) - 97;
    if (dirty && i === 2) key((n + 1) % 26);
    key(n);
  }
}
function prepare(w: World, slot: SlotId = 5) {
  w.seats[0]!.chanNguyenPm = 100_000;
  stepWords(w);
  word(w, slot);
  expect(w.casts.prepared[0]?.slot).toBe(slot);
}
const space = (w: World) => applyCommand(w, { type: "ultimate", seat: 0, origin, aim });
const events = (w: World) => w.events.drain().filter(e => e.type === "path-pattern");

describe("pre-match paths", () => {
  it("offers a temporary kit only for a missing role without editing the loadout", () => {
    const loadout = testHeader({ skills: ["frost-lance", "hoi-kiem-ho-than", "lac-kiem-tran", "nhat-tuyen-xuyen-van"] }).loadout;
    expect(pathTrial("sword", loadout)).toBeUndefined();
    expect(pathTrial("sigil", loadout)).toEqual({ required: "energy", suggested: "van-kiem", four: DEFAULT_SKILLS });
    expect(loadout.skills?.[3]).toBe("nhat-tuyen-xuyen-van");
    expect(pathTrial("sigil", { ...loadout, skills: DEFAULT_SKILLS })).toBeUndefined();
  });

  it("leaves legacy games untouched and records only the current choice", () => {
    const opts = { preset: "balanced", policy: "stand", bot: "standard", seed: 1, arena: "open",
      skills: DEFAULT_SKILLS, iceRain: "lotus" } as const;
    const base = survivalHeader({ ...opts, spacedPractice: false });
    expect(base).not.toHaveProperty("path");
    expect(base.rulesHash).toBe("1e5243ac");
    expect(match()).not.toHaveProperty("cultivation");
    const headers = (["sword", "sigil"] as const).map(path => {
      const selected = optionsFromUrl("?path=" + path, false).path;
      const h = survivalHeader({ ...opts, path: selected });
      expect(h).toEqual({ ...base, path, rulesHash: h.rulesHash });
      return h.rulesHash;
    });
    expect(new Set([...headers, base.rulesHash]).size).toBe(3);
    for (const query of ["", "?path=other", "?path=", "?mode=survival&skills=talisman&path=sigil"]) {
      expect(optionsFromUrl(query, false)).not.toHaveProperty("path");
    }
    expect(survivalHeader({ ...opts, spacedPractice: false })).toEqual(base);
    expect(survivalHeader(opts).spacedPractice).toEqual([]);
  });
});

describe("Clear Edge", () => {
  it("shortens both clocks on a clean pair, including an attack moved to slot 5", () => {
    const skills: SkillSet = ["thien-ha-kiem-vu", "hoi-kiem-ho-than", "van-kiem", "nhat-tuyen-xuyen-van"];
    const clocks = [match(undefined, skills), match("sword", skills)].map(w => {
      addBeast(w, "phong-lang");
      word(w, 1); word(w, 5);
      const until = w.skills.seats[0]!.cooldownUntil;
      expect(slotEntry(w, 0, 5)!.until).toBe(until[5]);
      if (w.header.path) {
        expect(events(w)).toMatchObject([{ state: "start", actionId: 0 }, { state: "success", actionId: 0, rewarded: true }]);
        expect(pathSummary(w, 0)).toEqual({ cleanPairs: 1 });
      }
      return until;
    });
    expect(clocks[1]![5]).toBe(clocks[0]![5]! - 30);
    expect(clocks[1]![1]).toBe(clocks[0]![1]);
  });

  it("requires two clean words in order but still casts corrected words", () => {
    for (const dirty of [1, 2]) {
      const w = match("sword");
      addBeast(w, "phong-lang");
      word(w, 1, dirty === 1); word(w, 2, dirty === 2);
      expect(w.casts.resolved).toBe(2);
      expect(pathSummary(w, 0)).toEqual({ cleanPairs: 0 });
      if (dirty === 2) expect(events(w).at(-1)).toMatchObject({ state: "break", reason: "errors" });
    }
    const w = match("sword");
    addBeast(w, "phong-lang");
    word(w, 1); word(w, 3); word(w, 2);
    expect(events(w).at(-1)).toMatchObject({ state: "break", reason: "wrong-slot" });
    expect(pathSummary(w, 0)).toEqual({ cleanPairs: 0 });
  });

  it("cancels a pending pair at a phase boundary and publishes the final count once", () => {
    const w = match("sword");
    addBeast(w, "phong-lang");
    word(w, 1);
    w.phase = "warning"; w.phaseEndsAt = w.tick;
    stepWaves(w);
    word(w, 2);
    expect(events(w).at(-1)).toMatchObject({ state: "break", reason: "phase" });
    w.formation.heart = 0;
    step(w); step(w);
    expect(w.events.drain().filter(e => e.type === "path-summary")).toMatchObject([{ seat: 0, summary: { cleanPairs: 0 } }]);
  });

  it("waits for both casts and drops fizzles", () => {
    for (const arrive of [true, false]) {
      const w = match("sword");
      word(w, 1); word(w, 2);
      expect(w.casts.held).toHaveLength(2);
      expect(w.cultivation![0]!.paid).toBe(0);
      if (arrive) addBeast(w, "phong-lang");
      else w.tick += 180;
      stepCasts(w); stepCasts(w);
      expect(w.cultivation![0]!.paid).toBe(arrive ? 1 : 0);
      expect(events(w).map(e => e.reason)).toEqual(["clean-opener", arrive ? "clean-pair" : "fizzled"]);
    }
  });

  it("caps rewards per seat, counts all pairs and resets in the next warning", () => {
    const w = match("sword", undefined, 2);
    addBeast(w, "phong-lang");
    for (const seat of [0, 0, 0, 1]) {
      w.tick += 900;
      w.skills.seats[seat]!.bands = 0;
      stepWords(w);
      word(w, 1, false, seat); word(w, 2, false, seat);
    }
    expect(w.cultivation!.map(s => s.paid)).toEqual([2, 1]);
    expect(pathSummary(w, 0)).toEqual({ cleanPairs: 3 });
    expect(events(w).filter(e => e.reason === "cap")).toHaveLength(1);
    w.phase = "break"; w.phaseEndsAt = w.tick;
    stepWaves(w);
    expect(w.cultivation!.map(s => s.paid)).toEqual([0, 0]);
  });
});

describe("Sealed Breath", () => {
  it("refunds exactly 3 on a successful release and ignores repeated Space", () => {
    const energy = [match(), match("sigil")].map(w => {
      prepare(w);
      addBeast(w, "phong-lang");
      word(w, 1, true);
      space(w); space(w);
      if (w.header.path) {
        expect(pathSummary(w, 0)).toEqual({ storedReleases: 1 });
        expect(events(w).map(e => e.reason)).toEqual(["prepared", "stored-release"]);
      }
      return w.seats[0]!.chanNguyenPm;
    });
    expect(energy[1]).toBe(energy[0]! + 3000);
  });

  it("counts all stored releases but refunds only the first two in one wave", () => {
    const balances = [match(), match("sigil")].map(w => {
      addBeast(w, "phong-lang");
      const result: number[] = [];
      for (let i = 0; i < 3; i++) {
        w.tick += 900;
        prepare(w);
        word(w, 2);
        expect(w.casts.held).toHaveLength(0);
        space(w);
        result.push(w.seats[0]!.chanNguyenPm);
      }
      if (w.header.path) {
        expect(pathSummary(w, 0)).toEqual({ storedReleases: 3 });
        expect(events(w).at(-1)).toMatchObject({ state: "success", reason: "cap", rewarded: false });
      }
      return result;
    });
    expect(balances[1]!.map((n, i) => n - balances[0]![i]!)).toEqual([3000, 3000, 0]);
  });

  it("follows a moved energy slot and waits for a successful Space before paying", () => {
    const w = match("sigil", ["thien-ha-kiem-vu", "hoi-kiem-ho-than", "van-kiem", "frost-lance"]);
    prepare(w, 2);
    word(w, 3);
    space(w);
    expect(w.cultivation![0]!.paid).toBe(0);
    expect(w.casts.prepared[0]?.slot).toBe(2);
    addBeast(w, "phong-lang");
    space(w);
    expect(events(w).map(e => e.reason)).toEqual(["prepared", "stored-release"]);
    expect(w.cultivation![0]!.paid).toBe(1);
  });

  it("does not count an older held word, an unresolved word or an early Space", () => {
    for (const earlier of [true, false]) {
      const w = match("sigil");
      if (earlier) word(w, 1);
      prepare(w);
      if (!earlier) word(w, 1);
      space(w);
      expect(w.seats[0]!.chanNguyenPm).toBe(100_000);
      expect(w.casts.prepared[0]).not.toBeNull();
      addBeast(w, "phong-lang");
      if (earlier) stepCasts(w);
      space(w);
      expect(events(w).at(-1)).toMatchObject({ reason: "early-release" });
      expect(w.cultivation![0]!.paid).toBe(0);
    }
  });

  it("cancels a pending pattern on phase change, discard or death", () => {
    for (const reason of ["phase", "down", "discarded"]) {
      const w = match("sigil");
      prepare(w);
      if (reason === "phase") {
        w.waves.index = w.waves.total;
        w.waves.startedAt = 0;
        step(w);
      } else if (reason === "down") applyCommand(w, { type: "down", seat: 0, origin });
      else clearUltimate(w, 0);
      expect(events(w).at(-1)).toMatchObject({ state: "break", reason });
      expect(w.cultivation![0]!.seal).toBeNull();
      expect(w.seats[0]!.chanNguyenPm).toBe(100_000);
    }
  });
});
