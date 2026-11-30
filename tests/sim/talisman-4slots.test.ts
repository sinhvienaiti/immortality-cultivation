/** 598: slot spells and pouch triggers have independent entries and clocks. */
import { describe, expect, it } from "vitest";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { kiemSkill } from "../../src/content/data/school-kiem";
import { SURVIVAL, TALISMAN_RULES } from "../../src/content/rules";
import type { Cast, SlotId, World } from "../../src/content/types";
import { rebuild } from "../../src/app/match";
import { chooseWord, rebuildSurvival, runSurvival } from "../../scripts/balance/survival-bot";
import { resolveCast } from "../../src/sim/skills";
import { msToTicks, mulDiv } from "../../src/sim/fixed";
import { emitCast } from "../../src/sim/cast";
import { spawnBeast } from "../../src/sim/spawn";
import { hashLocalHex, hashWorldHex } from "../../src/sim/hash";
import { createWorld, runLog } from "../../src/sim/world";
import { dropTalisman, stepTalismans, unlockSlot, upgradeSlot } from "../../src/sim/talismans";
import { dealSeal, entryPosition, liveWords, onSeatDown, slotEntry, stepWords, typeKey } from "../../src/sim/words";
import { banQuyetView } from "../../src/ui/ban-quyet";
import { WordFxEvents } from "../../src/ui/word-fx-events";
import { createLocal } from "../../src/local/index";
import { SOURCE, SOURCES } from "../../src/typing/fallback";
import { testHeader } from "../local/fakes";
import { coldDeck } from "../typing/world-fixture";

function setup(seats = 1, seed = 598, mode: "slots" | "talisman" = "talisman", preset: World["preset"] = "balanced"): World {
  const first = testHeader().seats[0]!;
  const header = testHeader({ seed, preset, mode: "survival", skillMode: mode, deck: coldDeck(),
    seats: Array.from({ length: seats }, (_, seat) => ({ ...first, seat, human: true })) });
  const w = createWorld(stage, seed, header); w.phase = "wave";
  w.heroes!.forEach(h => Object.assign(h, { x: 0, z: 0 })); stepWords(w); return w;
}
function cast(w: World, slot: SlotId, extra: Partial<Cast> = {}): Cast {
  return { seat: 0, slot, actionId: w.casts.nextAction[0]!++, wordId: "test", tick: w.tick, channel: "typing",
    quality: "perfect", origin: { x: 0, z: 0 }, aim: { x: 30000, z: 0 }, state: "held", heldUntil: -1, target: null, node: null, ...extra };
}
function pickup(w: World, seat = 0) {
  w.heroes!.forEach((h, i) => { h.x = i === seat ? 0 : 900000; });
  dropTalisman(w, "cloudpiercer", 0, 0, "elite"); stepTalismans(w); stepWords(w);
  return w.words.live[w.talismans!.pouch[seat]!.at(-1)!.wordIndex]!;
}
function type(w: World, text: string, seat = 0) {
  for (const c of text) { typeKey(w, { type: "key", seat, letter: c.charCodeAt(0) - 97, ms: w.tick * 17, origin: { x: 0, z: 0 }, aim: null }); w.tick++; }
}
function target(w: World) {
  const b = spawnBeast(w, "lang-dau-dan", "A", { wave: 1, x: 30000, z: 0 }); b.hp = b.hpMax = 1000000; return b;
}

describe("598 four spell slots", () => {
  it("starts each seat with only slots 1 and 2 unlocked at level zero; slot 5 never gets a word", () => {
    const w = setup(2);
    for (let seat = 0; seat < 2; seat++) {
      expect(liveWords(w, seat).map(e => e.slot)).toEqual([1, 2]);
      for (const slot of [1, 2, 3, 4] as const) expect(w.talismans!.slotState[seat]![slot]).toEqual({ unlocked: slot <= 2, level: 0, grades: [] });
      w.seats[seat]!.chanNguyenPm = 100000;
      stepWords(w); expect(slotEntry(w, seat, 5)!.kitSlot).toBe(-1);
    }
  });
  it("rejects locked and ultimate casts without changing the world", () => {
    const w = setup(); target(w);
    for (const slot of [3, 4, 5] as const) {
      const c = cast(w, slot), before = hashWorldHex(w);
      expect(resolveCast(w, c)).toBe(false); expect(hashWorldHex(w)).toBe(before);
    }
    const c = cast(w, 3), before = hashWorldHex(w);
    emitCast(w, c); expect(hashWorldHex(w)).toBe(before);
  });
  it("unlocks slot 3, types it, waits exactly the survival ward cooldown, and emits changes once", () => {
    const w = setup(); w.events.drain();
    expect(unlockSlot(w, 0, 3)).toBe(true); expect(unlockSlot(w, 0, 3)).toBe(false);
    stepWords(w); expect(slotEntry(w, 0, 3)!.kitSlot).toBeGreaterThanOrEqual(0);
    type(w, slotEntry(w, 0, 3)!.text);
    const e = slotEntry(w, 0, 3)!; const until = w.skills.seats[0]!.cooldownUntil[3]!;
    expect(e.state).toBe("cooldown"); expect(e.until).toBe(until);
    expect(until).toBe(w.tick - 1 + msToTicks(mulDiv(SURVIVAL.ward.cooldownMs, TALISMAN_RULES.slotCooldownPm[3], 1000)));
    w.tick = until - 1; stepWords(w); expect(e.kitSlot).toBe(-1);
    w.tick = until; stepWords(w); expect(e.kitSlot).toBeGreaterThanOrEqual(0);
    expect(w.events.drain().filter(e => e.type === "slot-state")).toEqual([{ type: "slot-state", tick: 0, seat: 0, slot: 3, unlocked: true, level: 0, grades: [] }]);
  });
  it.each([2, 4] as const)("slot %i resolves through the normal spell definition and cooldown", slot => {
    const w = setup(); target(w); unlockSlot(w, 0, slot); stepWords(w);
    type(w, slotEntry(w, 0, slot)!.text);
    expect(w.casts.resolved).toBe(1);
    expect(slotEntry(w, 0, slot)!.until).toBe(w.skills.seats[0]!.cooldownUntil[slot]);
    expect(w.skills.seats[0]!.cooldownUntil[slot]).toBe(w.tick - 1 + msToTicks(mulDiv(kiemSkill(slot).cooldownMs, TALISMAN_RULES.slotCooldownPm[slot as 2 | 4], 1000)));
  });
  it.each(["dash", "crescent"] as const)("keeps the existing %s loadout definition and cooldown", variant => {
    const w = setup(); target(w);
    const slot = variant === "dash" ? 3 : 4;
    w.seats[0]!.loadout = { ...w.seats[0]!.loadout, ...(variant === "dash" ? { guard: "dash" } : { slot4: "nguyet-nhan-lien-hoan" }) };
    unlockSlot(w, 0, slot); stepWords(w);
    type(w, slotEntry(w, 0, slot)!.text);
    const def = kiemSkill(slot, w.seats[0]!.loadout.guard, w.seats[0]!.loadout.slot4);
    expect(w.casts.resolved).toBe(1);
    expect(w.skills.seats[0]!.cooldownUntil[slot]).toBe(w.tick - 1 + msToTicks(mulDiv(def.cooldownMs, TALISMAN_RULES.slotCooldownPm[slot as 3 | 4], 1000)));
    expect(slotEntry(w, 0, slot)!.until).toBe(w.skills.seats[0]!.cooldownUntil[slot]);
    if (variant === "crescent") expect(w.skills.crescents).toHaveLength(1);
  });
  it("offers the upgrade API with levels capped at 3 and keeps the authored spell definition immutable", () => {
    const w = setup(); const def = JSON.stringify(kiemSkill(2));
    expect(upgradeSlot(w, 0, 3, "mastery")).toBe(false);
    expect(upgradeSlot(w, 0, 2, "backlash")).toBe(false);
    for (let i = 0; i < 3; i++) expect(upgradeSlot(w, 0, 2, "mastery")).toBe(true);
    expect(upgradeSlot(w, 0, 2, "heaven-sent")).toBe(false);
    expect(w.talismans!.slotState[0]![2]).toEqual({ unlocked: true, level: 3, grades: ["mastery", "mastery", "mastery"] });
    expect(JSON.stringify(kiemSkill(2))).toBe(def);
    expect(w.events.drain().filter(e => e.type === "slot-state").map(e => e.level)).toEqual([1, 2, 3]);
    expect(unlockSlot(w, 0, 5)).toBe(false); expect(unlockSlot(setup(1, 1, "slots"), 0, 3)).toBe(false);
  });
  it("graded talisman casts bypass locks and neither read nor write spell cooldowns", () => {
    const w = setup(); target(w);
    w.skills.seats[0]!.cooldownUntil[4] = 99999; const before = w.skills.seats[0]!.cooldownUntil.slice();
    expect(resolveCast(w, cast(w, 4, { talisman: "crescent-barrage", gradeDamagePm: 1500, gradeSizePm: 1300 }))).toBe(true);
    expect(w.skills.seats[0]!.cooldownUntil).toEqual(before);
    expect(resolveCast(w, cast(w, 3, { talisman: "sword-ward", gradeDamagePm: 1500, gradeSizePm: 1300 }))).toBe(true);
    expect(w.skills.seats[0]!.cooldownUntil).toEqual(before);
  });
});

describe("598 separate talisman entries", () => {
  it("uses 12 entries per talisman seat and 8 otherwise, including session capacity and base-use counters", () => {
    for (const mode of ["slots", "talisman"] as const) {
      const w = setup(2, 598, mode), stride = mode === "talisman" ? 12 : 8;
      expect(w.words.live).toHaveLength(2 * stride); expect(w.stats.baseWordUses).toHaveLength(mode === "talisman" ? 9 : 8);
      for (const e of w.words.live) expect(entryPosition(w, e)).toBe(e.index % stride);
      expect(w.words.sessions[1]!.words.owner).toHaveLength(stride);
      expect(w.words.ledgers[0]!.sources).toHaveLength(mode === "talisman" ? 4 : 3);
      if (mode === "talisman") expect(w.words.ledgers[0]!.sources[SOURCE.talisman]!.cap).toBe(4);
      expect(slotEntry(w, 1, 1)!.index).toBe(stride);
      const b = target(w); const index = dealSeal(w, 1, { slot: b.slot, serial: b.serial }); expect(index).toBe(stride + 5);
    }
  });
  it("keeps four fixed pouch places independent of spell slots on both seats", () => {
    const w = setup(2); w.talismans!.pouchSize.fill(4);
    for (let seat = 0; seat < 2; seat++) for (let i = 0; i < 4; i++) {
      const e = pickup(w, seat); expect(e).toMatchObject({ kind: "talisman", slot: null, index: seat * 12 + 8 + i });
    }
    expect(slotEntry(w, 0, 5)!.deck).toBe(-1);
    for (let seat = 0; seat < 2; seat++) {
      onSeatDown(w, seat); expect(liveWords(w, seat)).toHaveLength(0);
      stepWords(w); expect(liveWords(w, seat).some(e => e.kind === "slot" && e.slot === 2)).toBe(true);
    }
  });
  it("keeps all live initials distinct from opened spells over 40 seeds and uses a separate ledger source", () => {
    expect(SOURCES).toHaveLength(3); expect(SOURCE.talisman).toBe(3);
    for (let seed = 1; seed <= 40; seed++) {
      const w = setup(1, seed); unlockSlot(w, 0, 3); unlockSlot(w, 0, 4); stepWords(w);
      const e = pickup(w); const words = liveWords(w, 0);
      expect(e.kind).toBe("talisman"); expect(e.kitSlot).toBeGreaterThanOrEqual(0);
      expect(new Set(words.map(e => e.text[0])).size).toBe(words.length);
      expect(words.filter(e => e.kind === "slot").map(e => e.slot)).toEqual([1, 2, 3, 4]);
    }
  });
  it("retains first-Seal priority when opened spells and pouch triggers fill the live cap", () => {
    const w = setup(1, 598, "talisman", "learn");
    unlockSlot(w, 0, 3); unlockSlot(w, 0, 4); stepWords(w);
    for (let i = 0; i < 3; i++) pickup(w);
    expect(liveWords(w, 0)).toHaveLength(5);
    const b = target(w); const index = dealSeal(w, 0, { slot: b.slot, serial: b.serial });
    expect(w.words.live[index]!.kitSlot).toBeGreaterThanOrEqual(0);
    expect(liveWords(w, 0)).toHaveLength(5);
    expect(liveWords(w, 0).filter(e => e.kind === "slot")).toHaveLength(4);
  });
  it("accounts base talisman words separately from cleanse and tolerates the new kind in unchanged UI readers", () => {
    const w = setup(); const fx = new WordFxEvents(0); const e = pickup(w);
    expect(w.stats.baseWordUses[8]).toBe(1); expect(w.stats.baseWordUses[7]).toBe(0);
    expect(() => fx.remember(w, banQuyetView(w, 0))).not.toThrow();
    expect(() => fx.read(w.events.drain(), w)).not.toThrow();
    type(w, e.text);
    const events = w.events.drain();
    expect(events.find(e => e.type === "word-complete")).toMatchObject({ activity: "typing-skill", slot: null });
    expect(events.some(e => e.type === "talisman-ready")).toBe(true);
    expect(() => fx.read(events, w)).not.toThrow();
  });
  it("bot ranks an opened defensive spell before ordinary spells and ignores a locked one", () => {
    const w = setup(); const local = createLocal(0, stage, w.gPm, "survival");
    for (let i = 0; i < 4; i++) target(w);
    expect(chooseWord(w, 0, undefined, local)!.slot).toBe(2);
    unlockSlot(w, 0, 3); stepWords(w); expect(chooseWord(w, 0, undefined, local)!.slot).toBe(3);
    type(w, slotEntry(w, 0, 3)!.text); expect(chooseWord(w, 0, undefined, local)!.slot).toBe(2);
    unlockSlot(w, 0, 4); stepWords(w);
    type(w, slotEntry(w, 0, 2)!.text); expect(chooseWord(w, 0, undefined, local)!.slot).toBe(4);
    type(w, slotEntry(w, 0, 4)!.text); expect(chooseWord(w, 0, undefined, local)!.slot).toBe(1);
  });
  it("bot leaves an opened ward idle without crowd or a useful telegraph, as in slots mode", () => {
    const w = setup(); const local = createLocal(0, stage, w.gPm, "survival");
    unlockSlot(w, 0, 3); stepWords(w);
    slotEntry(w, 0, 1)!.state = "held"; slotEntry(w, 0, 2)!.state = "cooldown";
    expect(chooseWord(w, 0, undefined, local)).toBeUndefined();
  });
});

it("598 live, runLog and both rebuild paths preserve the same hashes with slot spells and pouch triggers", () => {
  const run = runSurvival({ seed: 10, preset: "balanced", bot: "standard", policy: "stand", skillMode: "talisman", recordLog: true });
  expect(run.trials!.length).toBeGreaterThan(0);
  expect(rebuildSurvival(run)).toEqual(run.checkpoints.at(-1));
  const logged = runLog(run.header, run.log!, run.endTick);
  const hashes = { world: hashWorldHex(logged.world), local: hashLocalHex(logged.local) };
  expect(hashes).toEqual({ world: run.checkpoints.at(-1)!.world, local: run.checkpoints.at(-1)!.local });
  expect(rebuild(run.header, run.log!, run.endTick, false).hashes()).toEqual(hashes);
});
