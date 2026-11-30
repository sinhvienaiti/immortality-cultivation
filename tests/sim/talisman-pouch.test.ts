/** T3: pickup, fixed pouch bindings, HC1, team clocks and backlash; real word router. */
import { describe, expect, it } from "vitest";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import type { TalismanId, World } from "../../src/content/types";
import { addChanNguyen } from "../../src/sim/chan-nguyen";
import { mmToU } from "../../src/sim/fixed";
import { HASH_SKIP, hashWorldHex, hashedFloats } from "../../src/sim/hash";
import { spawnBeast } from "../../src/sim/spawn";
import { stepSkills } from "../../src/sim/skills";
import { applyBacklash, dropTalisman, startRealmCooldown, stepTalismans } from "../../src/sim/talismans";
import { createWorld, step } from "../../src/sim/world";
import { dealSlotWord, liveWords, onSeatDown, releaseWord, shownWord, slotEntry, stepWords, typeKey } from "../../src/sim/words";
import { testHeader } from "../local/fakes";
import { coldDeck } from "../typing/world-fixture";

function setup(seed = 573, seats = 1, preset: World["preset"] = "balanced", talisman = true): World {
  const first = testHeader().seats[0]!;
  const h = testHeader({ seed, preset, mode: "survival", ...(talisman ? { skillMode: "talisman" as const } : {}),
    deck: coldDeck(), newWordAllowance: 8, seats: Array.from({ length: seats }, (_, seat) => ({ ...first, seat })) });
  const w = createWorld(stage, seed, h);
  w.phase = "wave";
  w.heroes!.forEach(hero => Object.assign(hero, { x: 0, z: 0 }));
  stepWords(w);
  return w;
}
function ground(w: World, id: TalismanId = "cloudpiercer", mm = 0): number {
  dropTalisman(w, id, mmToU(mm), 0, "elite");
  return w.talismans!.ground.at(-1)!.uid;
}
function pickup(w: World, id: TalismanId = "cloudpiercer", seat = 0): number {
  w.heroes!.forEach((hero, i) => { hero.x = i === seat ? 0 : mmToU(12000); });
  const uid = ground(w, id);
  stepTalismans(w);
  w.tick += 1; stepWords(w);
  return uid;
}
function type(w: World, seat: number, text: string): void {
  for (const letter of text) {
    typeKey(w, { type: "key", seat, letter: letter.charCodeAt(0) - 97, ms: w.tick * 17, origin: { x: 0, z: 0 }, aim: null });
    w.tick += 6;
  }
}
const pouch = (w: World, seat = 0) => w.talismans!.pouch[seat]!;
const entry = (w: World, uid: number, seat = 0) => w.words.live[pouch(w, seat).find(p => p.uid === uid)!.wordIndex]!;

describe("T3 pickup and swap", () => {
  it("picks up at 2.2 m and emits pickup once", () => {
    const w = setup(); const uid = ground(w, "cloudpiercer", 2200);
    stepTalismans(w); stepTalismans(w);
    expect(pouch(w).map(p => p.uid)).toEqual([uid]);
    expect(w.events.drain().filter(e => e.type === "talisman-pickup")).toHaveLength(1);
  });
  it("attracts at 3.5 m for exactly 15 ticks, with integer positions", () => {
    const w = setup(); const uid = ground(w, "cloudpiercer", 3500);
    stepTalismans(w);
    expect(w.talismans!.ground[0]).toMatchObject({ magnetSeat: 0, magnetStartTick: 0 });
    for (w.tick = 1; w.tick < 15; w.tick += 1) {
      stepTalismans(w); expect(pouch(w)).toHaveLength(0);
      expect(hashedFloats(w, HASH_SKIP, "world")).toEqual([]);
    }
    stepTalismans(w);
    expect(pouch(w)[0]!.uid).toBe(uid);
    expect(w.events.drain().filter(e => e.type === "talisman-magnet")).toHaveLength(1);
  });
  it("does not attract outside the radius", () => {
    const w = setup(); ground(w, "cloudpiercer", 3600); stepTalismans(w);
    expect(w.talismans!.ground[0]!.magnetSeat).toBeUndefined(); expect(pouch(w)).toHaveLength(0);
  });
  it("nearest seat wins; ties use the smaller seat", () => {
    const w = setup(573, 2); w.heroes![0]!.x = mmToU(3000);
    let uid = ground(w); stepTalismans(w); expect(pouch(w, 1)[0]!.uid).toBe(uid);
    w.heroes![0]!.x = 0; uid = ground(w); stepTalismans(w); expect(pouch(w)[0]!.uid).toBe(uid);
  });
  it("down seats do not pick up", () => {
    const w = setup(); w.seats[0]!.downUntil = 600; ground(w); stepTalismans(w); expect(pouch(w)).toHaveLength(0);
  });
  it("swaps only for a higher tier, preserves the pouch place, and prevents immediate re-pickup", () => {
    const w = setup(); const out = pickup(w); pickup(w, "sword-ward"); pickup(w, "radiant-step");
    const wordIndex = entry(w, out).index;
    const uid = ground(w, "swordfall-formation"); stepTalismans(w);
    expect(pouch(w).map(p => p.uid)).not.toContain(out); expect(entry(w, uid).index).toBe(wordIndex);
    const old = w.talismans!.ground.find(p => p.uid === out)!;
    expect(old).toMatchObject({ x: 0, z: 0, leaveSeat: 0 }); expect(old.expiresTick - w.tick).toBeGreaterThanOrEqual(600);
    stepTalismans(w); expect(w.talismans!.ground.some(p => p.uid === out)).toBe(true);
    expect(w.events.drain()).toContainEqual({ type: "talisman-swap", tick: w.tick, seat: 0, inUid: uid, outUid: out });
  });
  it("blocks equal/lower tiers and only emits when blocked changes", () => {
    const w = setup(); pickup(w, "swordfall-formation"); pickup(w, "crescent-barrage"); pickup(w, "swordfall-formation");
    const uid = ground(w); stepTalismans(w); stepTalismans(w);
    expect(w.talismans!.ground[0]).toMatchObject({ uid, blocked: true });
    expect(w.events.drain().filter(e => e.type === "talisman-blocked")).toHaveLength(1);
    w.talismans!.ground.length = 0; ground(w, "crescent-barrage"); stepTalismans(w); expect(pouch(w)).toHaveLength(3);
  });
  it("allows at most one heaven even with a free place", () => {
    const w = setup(); pickup(w, "celestial-sword-rain"); ground(w, "celestial-sword-rain"); stepTalismans(w);
    expect(pouch(w)).toHaveLength(1); expect(w.talismans!.ground[0]!.blocked).toBe(true);
  });
  it("cancels attraction in place if the bag fills during flight", () => {
    const w = setup(); pickup(w); pickup(w, "sword-ward"); ground(w, "cloudpiercer", 3500); stepTalismans(w);
    w.tick += 5; stepTalismans(w); const at = { x: w.talismans!.ground[0]!.x, z: w.talismans!.ground[0]!.z };
    pickup(w, "radiant-step"); stepTalismans(w);
    expect(w.talismans!.ground[0]).toMatchObject({ ...at, blocked: true });
    expect(w.talismans!.ground[0]!.magnetSeat).toBeUndefined();
  });
  it("supports pouchSize 4 and leaves holes fixed until a new uid fills them", () => {
    const w = setup(); w.talismans!.pouchSize[0] = 4;
    const a = pickup(w); const b = pickup(w, "sword-ward"); const c = pickup(w, "radiant-step"); const d = pickup(w);
    expect(entry(w, d)).toMatchObject({ kind: "talisman", slot: null, index: 11 }); const cIndex = entry(w, c).index;
    applyBacklash(w, 0, b); applyBacklash(w, 0, b);
    expect(entry(w, c).index).toBe(cIndex); const e = pickup(w); expect(entry(w, e).index).toBe(9);
    expect(entry(w, a).index).toBe(8);
  });
  it("keeps at least 10s and backlash history on a swapped uid, then permits pickup after leaving", () => {
    const w = setup(); const out = pickup(w); pickup(w, "sword-ward"); const other = pickup(w, "radiant-step");
    applyBacklash(w, 0, out); w.tick = 2000; stepWords(w);
    ground(w, "swordfall-formation"); stepTalismans(w);
    const old = w.talismans!.ground.find(p => p.uid === out)!;
    expect(old.expiresTick).toBe(2600); expect(old.backlashes).toBe(1);
    applyBacklash(w, 0, other); applyBacklash(w, 0, other);
    stepTalismans(w); expect(pouch(w).some(p => p.uid === out)).toBe(false);
    w.heroes![0]!.x = mmToU(4000); stepTalismans(w); expect(old.leaveSeat).toBeUndefined();
    w.heroes![0]!.x = 0; stepTalismans(w); expect(pouch(w).find(p => p.uid === out)!.backlashes).toBe(1);
    applyBacklash(w, 0, out); expect(pouch(w).some(p => p.uid === out)).toBe(false);
  });
});

describe("T3 word authority", () => {
  it("opens spell slots 1–2 only in talisman; full energy cannot open slot 5", () => {
    const w = setup(); w.seats[0]!.chanNguyenPm = 100000;
    for (const slot of [3, 4, 5] as const) { dealSlotWord(w, 0, slot); expect(slotEntry(w, 0, slot)!.state).toBe("dim"); }
    stepWords(w); expect(liveWords(w, 0).map(e => e.slot)).toEqual([1, 2]);
    const old = setup(573, 1, "balanced", false); expect(liveWords(old, 0).some(e => e.slot === 2)).toBe(true);
    expect(Object.hasOwn(old, "talismans")).toBe(false);
  });
  it("deals three known short words in learn, distinct from all live initials over 40 seeds", () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const w = setup(seed, 1, "learn"); pickup(w); pickup(w, "sword-ward"); pickup(w, "radiant-step");
      const lives = liveWords(w, 0);
      expect(lives).toHaveLength(5); expect(new Set(lives.map(e => e.text[0])).size).toBe(lives.length);
      for (const p of pouch(w)) { const e = entry(w, p.uid); expect(e.text.length).toBeGreaterThanOrEqual(3); expect(e.text.length).toBeLessThanOrEqual(5); expect(e.group).not.toBe("new"); }
    }
  });
  it("HC1 never deals an unmet new word", () => {
    const w = setup(); pickup(w); const uid = pouch(w)[0]!.uid;
    for (const p of pouch(w)) expect(w.header.deck[entry(w, p.uid).deck]!.group).not.toBe("new");
    expect(w.words.newUsed).toBe(0); expect(entry(w, uid).kitSlot).toBeGreaterThanOrEqual(0);
  });
  it("HC1 permits a previously met short new word through the same bag", () => {
    let found = false;
    for (let seed = 1; seed <= 40; seed += 1) {
      const first = testHeader().seats[0]!;
      const deck = [...coldDeck().filter(word => !word.text.startsWith("a")), { wordId: "azure", text: "azure", group: "new" as const, mastery: 0, recalls: 0, assumed: false }];
      const header = testHeader({ seed, mode: "survival", skillMode: "talisman", deck, seats: [first] });
      const w = createWorld(stage, seed, header); w.phase = "wave"; Object.assign(w.heroes![0]!, { x: 0, z: 0 }); stepWords(w);
      w.words.deckUse[deck.length - 1]!.meetings = 1;
      const uid = pickup(w); if (entry(w, uid).text === "azure") { found = true; expect(entry(w, uid).group).toBe("learning"); }
    }
    expect(found).toBe(true);
  });
  it("finishing a talisman keeps grades/cards/streak, emits ready once, never casts or changes action ids", () => {
    const w = setup(); const uid = pickup(w);
    w.cards!.owned.push("flowing-qi");
    const before = { next: w.casts.nextAction.slice(), last: w.casts.lastAction.slice() };
    w.events.drain(); type(w, 0, entry(w, uid).text);
    const events = w.events.drain();
    expect(events.filter(e => e.type === "talisman-ready")).toHaveLength(1);
    expect(events.some(e => e.type === "cast")).toBe(false); expect(events.some(e => e.type === "word-complete")).toBe(true);
    expect(w.stats.words).toBe(1); expect(w.cards!.counters.streak).toBe(1);
    expect(w.casts.nextAction).toEqual(before.next); expect(w.casts.lastAction).toEqual(before.last); expect(w.seats[0]!.chanNguyenPm).toBe(0);
    for (let i = 0; i < 100; i += 1) { w.tick += 1; stepWords(w); }
    expect(entry(w, uid).state).toBe("dim"); expect(w.events.drain().some(e => e.type === "talisman-ready")).toBe(false);
  });
  it("retains pouch through wave rest and down, redealing its pouch places on wake", () => {
    const w = setup(); const uid = pickup(w); const index = entry(w, uid).index;
    w.phase = "break"; stepWords(w); expect(entry(w, uid).kitSlot).toBe(-1);
    w.tick += 60; w.phase = "warning"; stepWords(w); expect(entry(w, uid).kitSlot).toBeGreaterThanOrEqual(0);
    w.seats[0]!.downUntil = w.tick + 100; onSeatDown(w, 0); expect(entry(w, uid).kitSlot).toBe(-1);
    w.tick += 100; stepWords(w); expect(entry(w, uid).index).toBe(index); expect(entry(w, uid).kitSlot).toBeGreaterThanOrEqual(0);
  });
  it("never adds Chan Nguyen in talisman after many resolved slot-1 words", () => {
    const w = setup(); for (let i = 0; i < 20; i += 1) addChanNguyen(w, 0, "perfect", false);
    const beast = spawnBeast(w, "lang-dau-dan", "A", { wave: 1, x: mmToU(3000), z: 0 });
    beast.hp = beast.hpMax = 1000000;
    for (let i = 0; i < 8; i += 1) { type(w, 0, slotEntry(w, 0, 1)!.text); w.tick += 120; stepSkills(w); stepWords(w); }
    expect(w.stats.words).toBe(8); expect(w.stats.castsResolved).toBeGreaterThan(0);
    expect(w.seats[0]!.chanNguyenPm).toBe(0);
  });
});

describe("T3 team cooldown and backlash", () => {
  it("a new pickup during cooldown has a readable dim preview and rejects its keys", () => {
    const w = setup(); startRealmCooldown(w, false); const uid = pickup(w);
    const e = entry(w, uid); expect(e).toMatchObject({ state: "dim", kitSlot: -1 });
    const text = shownWord(w, e)!.text; expect(text.length).toBeGreaterThanOrEqual(3);
    type(w, 0, text); expect(w.stats.words).toBe(0); expect(e.kitSlot).toBe(-1);
  });
  it("restores via a different word if slot 1 claimed the old first letter", () => {
    const w = setup(); const uid = pickup(w); const e = entry(w, uid); const old = e.text; const deck = e.deck;
    startRealmCooldown(w, false); w.tick += 60;
    const base = slotEntry(w, 0, 1)!; base.next = deck; releaseWord(w, base.index, "released");
    expect(base.text).toBe(old);
    w.tick = w.talismans!.realmCooldownUntil; stepWords(w);
    expect(e.kitSlot).toBeGreaterThanOrEqual(0); expect(e.text[0]).not.toBe(old[0]);
  });
  it("does not redeal in the one-second letter rest even if the clock is opened early", () => {
    const w = setup(); const uid = pickup(w); startRealmCooldown(w, false); const tick = w.tick;
    w.talismans!.realmCooldownUntil = tick;
    w.tick = tick + 59; stepWords(w); expect(entry(w, uid).kitSlot).toBe(-1);
    w.tick += 1; stepWords(w); expect(entry(w, uid).kitSlot).toBeGreaterThanOrEqual(0);
  });
  it("realm clock dims attacks on both seats, releases partial typing/lock and restores the exact word", () => {
    const w = setup(573, 2); const a = pickup(w); const b = pickup(w, "crescent-barrage", 1);
    const words = [entry(w, a).text, entry(w, b, 1).text]; type(w, 0, words[0]!.slice(0, 1));
    startRealmCooldown(w, false);
    for (const [seat, uid] of [[0, a], [1, b]] as const) {
      expect(entry(w, uid, seat)).toMatchObject({ state: "dim", kitSlot: -1, typed: 0 }); expect(shownWord(w, entry(w, uid, seat))!.text).toBe(words[seat]);
      expect(w.words.seats[seat]!.locked).toBe(-1);
    }
    const count = w.stats.words; type(w, 0, words[0]!); expect(w.stats.words).toBe(count);
    w.tick = w.talismans!.realmCooldownUntil; stepWords(w);
    expect(entry(w, a).text).toBe(words[0]); expect(entry(w, b, 1).text).toBe(words[1]); expect(entry(w, a).kitSlot).toBeGreaterThanOrEqual(0);
  });
  it("quick guards use only the separate 12s clock", () => {
    const w = setup(); const a = pickup(w); const q = pickup(w, "sword-ward");
    startRealmCooldown(w, false); expect(entry(w, q).kitSlot).toBeGreaterThanOrEqual(0);
    startRealmCooldown(w, true); expect(entry(w, q).kitSlot).toBe(-1);
    w.tick = w.talismans!.quickCooldownUntil; stepWords(w);
    expect(entry(w, q).kitSlot).toBeGreaterThanOrEqual(0); expect(entry(w, a).kitSlot).toBe(-1);
  });
  it("first backlash seals for 30s, second burns and releases its word", () => {
    const w = setup(); const uid = pickup(w, "sword-ward"); const index = entry(w, uid).index;
    applyBacklash(w, 0, uid); expect(pouch(w)[0]).toMatchObject({ sealed: true, backlashes: 1 }); expect(entry(w, uid).kitSlot).toBe(-1);
    w.tick = w.talismans!.realmCooldownUntil - 1; stepWords(w); expect(pouch(w)[0]!.sealed).toBe(true);
    w.tick += 1; stepWords(w); expect(pouch(w)[0]!.sealed).toBe(false); expect(entry(w, uid).kitSlot).toBeGreaterThanOrEqual(0);
    applyBacklash(w, 0, uid); expect(pouch(w)).toHaveLength(0); expect(w.words.live[index]!.kitSlot).toBe(-1);
    const events = w.events.drain(); expect(events.some(e => e.type === "talisman-seal")).toBe(true); expect(events.some(e => e.type === "talisman-burn")).toBe(true);
  });
  it("599 backlash extends a running realm deadline to a full thirty seconds", () => {
    const w = setup(); const uid = pickup(w); startRealmCooldown(w, false);
    const until = w.talismans!.realmCooldownUntil; w.tick += 120;
    applyBacklash(w, 0, uid); expect(w.talismans!.realmCooldownUntil).toBe(until + 120);
    expect(pouch(w)[0]).toMatchObject({ sealed: true, sealedUntil: until + 120 });
  });
  it("unseals at the deadline during a wave break while its word stays asleep", () => {
    const w = setup(); const uid = pickup(w); applyBacklash(w, 0, uid);
    w.phase = "break"; stepWords(w); w.tick = w.talismans!.realmCooldownUntil;
    stepTalismans(w); expect(pouch(w)[0]!.sealed).toBe(false); expect(entry(w, uid).kitSlot).toBe(-1);
  });
  it("is deterministic through pickup/swap and includes pouch state in the hash", () => {
    const run = () => { const w = setup(); pickup(w); pickup(w, "sword-ward"); pickup(w, "radiant-step"); pickup(w, "swordfall-formation"); for (let i = 0; i < 15; i += 1) step(w); return w; };
    const a = run(), b = run(); expect(hashWorldHex(a)).toBe(hashWorldHex(b)); expect(hashedFloats(a, HASH_SKIP, "world")).toEqual([]);
    b.talismans!.pouch[0]![0]!.backlashes += 1; expect(hashWorldHex(a)).not.toBe(hashWorldHex(b));
  });
});
