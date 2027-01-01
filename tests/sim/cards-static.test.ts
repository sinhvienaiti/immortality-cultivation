import { setImmediate } from "node:timers/promises";
import { describe, expect, it } from "vitest";
import { CARDS } from "../../src/content/data/cards";
import { CONSUMABLE_DEFS } from "../../src/content/data/consumables";
import { MECHANISM_DEFS } from "../../src/content/data/mechanisms";
import { CHAN_NGUYEN, SURVIVAL, matchMode } from "../../src/content/rules";
import type { CardId, Grade, Preset, ReplayEntry, SlotId, SpeciesId } from "../../src/content/types";
import { createLocal, stepLocal } from "../../src/local/index";
import { damagePlayer } from "../../src/local/zones";
import { effectiveSpeedPm, slowFactorPm, stepBeasts } from "../../src/sim/beasts";
import { applyCard } from "../../src/sim/cards";
import { cardDamagePm, cardStacks } from "../../src/sim/card-effects";
import { addSlow, bucketPm, scaleHit, wHpOf, wordDamage } from "../../src/sim/combat";
import { earn, payWaveEnd, stepEconomy } from "../../src/sim/economy";
import { dist, mToU, msToTicks, mulDiv } from "../../src/sim/fixed";
import { HASH_SKIP, LOCAL_HASH_SKIP, hashedFloats, hashLocalHex, hashWorldHex } from "../../src/sim/hash";
import { holdAllowance, stepMechanisms } from "../../src/sim/mechanisms";
import { stepBeastAttacks } from "../../src/sim/pressure";
import { buy, onBreakStart, place, sell, upgrade, upgradePrice } from "../../src/sim/shop";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { spawnBeast } from "../../src/sim/spawn";
import { prepareSurvivalSeek } from "../../src/sim/survival-seek";
import { survivalDamageTaken, survivalMeleeGap } from "../../src/sim/survival-strike";
import { createWard } from "../../src/sim/wards";
import { runLog, stepMatch } from "../../src/sim/world";
import { advance, castOf, makeWorld, THANH_THACH_AI } from "./combat-fixture";
import { testHeader } from "../local/fakes";

// Field geometry is cached by stage identity. Only share the static definition,
// never a world, deck, event sink or local state.
const realmOne = { ...THANH_THACH_AI, realm: 1 };

function setup(ids: readonly CardId[] = [], options: Parameters<typeof makeWorld>[0] = {}) {
  const match = makeWorld({ mode: "survival", phase: "prep", stage: options.realm === 1 ? realmOne : THANH_THACH_AI, ...options });
  const { world } = match;
  world.cards?.owned.push(...ids);
  const local = createLocal(0, world.stage, world.gPm, matchMode(world.header));
  return { ...match, local };
}
type Match = ReturnType<typeof setup>;

function beast(match: Match, species: SpeciesId = "lang-dau-dan", x = 3, z = 0, hp = 100_000) {
  const row = spawnBeast(match.world, species, "A", { wave: 0, x: match.local.x + mToU(x), z: match.local.z + mToU(z) });
  if (hp > 0) row.hp = row.hpMax = hp;
  return row;
}

function cast(match: Match, slot: SlotId, extra: Partial<Parameters<typeof castOf>[2]> = {}) {
  const origin = { x: match.local.x, z: match.local.z };
  return resolveCast(match.world, castOf(match.world, slot, { origin, ...extra }));
}

function through(match: Match, tick: number) {
  while (match.world.tick <= tick) advance(match.world, 1, [stepSkills]);
}

/** Real C2 selection and event boundary; only the offered identities are fixed by the fixture. */
function pick(match: Match, id: CardId) {
  const { world } = match;
  world.phase = "break";
  const words = world.header.deck.slice(0, 3).map(({ wordId, text }) => ({ wordId, text }));
  world.cardOffer = { seat: 0, pick: ++world.cards!.pick, ids: [id, "calm-mind", "jade-dew"],
    words: [words[0]!, words[1]!, words[2]!], renewsThisBreak: 0 };
  applyCard(world, { type: "card", seat: 0, pick: world.cardOffer.pick, choice: id });
  world.events.endTick?.();
  world.tick += 1;
  stepLocal(match.local, world, []);
}

describe("static survival cards (553)", () => {
  it("caps the card bucket at 400 and the combined Tâm nhãn/Tích Kiếm bucket at 500; slot 1 gets none", () => {
    const match = setup(["piercing-thread", "piercing-thread", "tide-crescent", "tide-crescent", "heaven-seal", "heaven-seal", "glass-meridian", "array-resonance"], { tamPhap: "tich-kiem" });
    match.world.skills.seats[0]!.tichKiemPm = 240;
    for (const slot of match.world.mechanisms.slots) { slot.mech = "kiem-thung"; slot.level = 1; }
    const total = wordDamage(match.world, 0, "ok");
    for (const source of ["slot2", "slot4", "slot5"] as const) {
      expect(cardDamagePm(match.world, 0, source)).toBe(400);
      expect(bucketPm(match.world, 0, source)).toBe(500);
      expect(cardDamagePm(match.world, 1, source)).toBe(0);
    }
    expect(bucketPm(match.world, 0, "slot1")).toBe(320);
    expect(cardDamagePm(match.world, 0, "slot1")).toBe(0);
    for (const source of ["auto", "mechanism", "consumable", "formation", "seal", "cleanse"] as const) expect(bucketPm(match.world, 0, source)).toBe(0);
    match.world.cards!.owned.length = 0;
    expect(wordDamage(match.world, 0, "ok")).toBe(total);
  });

  it("#1 widens only the hit band to 3.1 m and adds 2 m length, with five unchanged sword shares", () => {
    const plain = setup();
    const wide = setup(["wide-sky-volley"]);
    for (const match of [plain, wide]) {
      const target = beast(match, "lang-dau-dan", 5);
      match.world.seats[0]!.softTarget = { slot: target.slot, serial: target.serial };
      beast(match, "lang-dau-dan", 15, 1.5);
      beast(match, "lang-dau-dan", 15, 1.56);
      expect(cast(match, 1)).toBe(true);
    }
    expect(wide.world.skills.strikes.map((s) => s.amount)).toEqual(plain.world.skills.strikes.map((s) => s.amount));
    expect(wide.world.skills.strikes).toHaveLength(5);
    const p = plain.world.skills.strikes[0]!;
    const w = wide.world.skills.strikes[0]!;
    expect(dist(w.at.x, w.at.z, w.to.x, w.to.z) - dist(p.at.x, p.at.z, p.to.x, p.to.z)).toBe(mToU(2));
    through(plain, 30); through(wide, 30);
    expect(plain.world.beasts.list[1]!.hp).toBe(100_000);
    expect(wide.world.beasts.list[1]!.hp).toBeLessThan(100_000);
    expect(wide.world.beasts.list[2]!.hp).toBe(100_000);
  });

  it.each([1, 2])("#2 adds 150 permille and 2 m range per stack (%i)", (stacks) => {
    const match = setup(Array<CardId>(stacks).fill("piercing-thread"));
    beast(match, "lang-dau-dan", 14 + 2 * stacks);
    expect(cast(match, 2)).toBe(true);
    expect(cardDamagePm(match.world, 0, "slot2")).toBe(150 * stacks);
    const line = match.world.skills.strikes[0]!;
    expect(dist(line.at.x, line.at.z, line.to.x, line.to.z)).toBe(mToU(14 + 2 * stacks));
    through(match, line.tick);
    expect(match.of("hit")[0]!.amount).toBe(scaleHit(match.world, 0, line.amount, "ok", "slot2", null));
    const far = setup(Array<CardId>(stacks).fill("piercing-thread"));
    beast(far, "lang-dau-dan", 14 + 2 * stacks + 0.01);
    expect(cast(far, 2)).toBe(false);
  });

  it.each([1, 2])("#3 adds blocks up to 6 and pushes another 0.5 m per stack (%i)", (stacks) => {
    const match = setup(Array<CardId>(stacks).fill("lotus-ward"));
    const foe = beast(match, "phong-lang", 1);
    const ward = createWard(match.world, 0, match.local);
    expect(ward.charges).toBe(4 + stacks);
    expect(dist(foe.x, foe.z, match.local.x, match.local.z)).toBe(mToU(2.5 + 0.5 * stacks));
    expect(ward.radiusU).toBe(mToU(2.5));
  });

  it.each([1, 2])("#4 adds 120 permille per stack before the unchanged zone cap (%i)", (stacks) => {
    const match = setup(Array<CardId>(stacks).fill("tide-crescent"));
    for (let i = 0; i < 20; i += 1) beast(match, "lang-dau-dan", 3, i / 100);
    expect(cast(match, 4)).toBe(true);
    expect(match.world.skills.seats[0]!.cooldownUntil[4]).toBe(msToTicks(12_000 - 1000 * stacks));
    expect(cardDamagePm(match.world, 0, "slot4")).toBe(120 * stacks);
    through(match, 320);
    expect(match.of("hit").reduce((sum, hit) => sum + hit.amount, 0)).toBe(mulDiv(wHpOf(match.world, 1600), SURVIVAL.skillDamagePm.slot4, 1000));
  });

  it("#4 also affects Crescent Barrage damage and reaches its 9 s cooldown floor", () => {
    const match = setup(["tide-crescent", "tide-crescent"]);
    const seat = match.world.seats[0]!;
    (seat.loadout as { slot4?: string }).slot4 = "nguyet-nhan-lien-hoan";
    beast(match, "lang-dau-dan", 5);
    expect(cast(match, 4)).toBe(true);
    expect(match.world.skills.seats[0]!.cooldownUntil[4]).toBe(msToTicks(9000));
    through(match, 150);
    expect(match.of("hit").some((hit) => hit.source === "slot4")).toBe(true);
  });

  it.each([1, 2])("#5 adds 150 permille and 1 m radius per stack, before the unchanged per-beast cap (%i)", (stacks) => {
    const match = setup(Array<CardId>(stacks).fill("heaven-seal"));
    const target = beast(match, "lang-dau-dan", (11 + stacks) * 1.5);
    const outside = beast(match, "lang-dau-dan", (11 + stacks) * 1.5 + 0.01);
    match.world.seats[0]!.chanNguyenPm = CHAN_NGUYEN.full * 1000;
    expect(cast(match, 5, { aim: match.local })).toBe(true);
    expect(cardDamagePm(match.world, 0, "slot5")).toBe(150 * stacks);
    through(match, 120);
    const hits = match.of("hit").filter((hit) => hit.beast.serial === target.serial);
    const ceiling = scaleHit(match.world, 0, 75, "ok", "slot1", null);
    expect(hits.map((hit) => hit.amount)).toEqual([ceiling, ceiling, ceiling]);
    expect(outside.hp).toBe(100_000);
  });

  it("#5 raises an uncapped shared ultimate hit rather than raising the cap", () => {
    const totals: number[] = [];
    for (const ids of [[], ["heaven-seal"]] as CardId[][]) {
      const match = setup(ids);
      for (let i = 0; i < 12; i += 1) beast(match, "lang-dau-dan", 3, i / 100);
      match.world.seats[0]!.chanNguyenPm = CHAN_NGUYEN.full * 1000;
      expect(cast(match, 5, { aim: match.local })).toBe(true);
      through(match, 30);
      totals.push(match.of("hit").reduce((sum, hit) => sum + hit.amount, 0));
    }
    expect(totals[1]).toBeGreaterThan(totals[0]!);
  });

  it.each([1, 2])("#24 reduces melee and telegraph damage by 8%% per stack and uses one 0.38 s gap (%i)", (stacks) => {
    const match = setup(Array<CardId>(stacks).fill("iron-skin"));
    expect(survivalDamageTaken(match.world, 0, 100)).toBe(100 - 8 * stacks);
    expect(survivalMeleeGap(match.world, 0)).toBe(msToTicks(380));
    match.local.shield = 20;
    damagePlayer(match.local, 100, match.world);
    expect(match.local.hp).toBe(1000 - (100 - 8 * stacks - 20));
    const wolf = beast(match, "phong-lang", 1.4);
    prepareSurvivalSeek(match.world);
    wolf.mode = "bite";
    const state = match.world.survival!;
    const slot = state.claims[wolf.slot]!.slot;
    state.lastMeleeTick[0] = 0;
    for (const tick of [18, 22, 23]) {
      match.world.tick = tick;
      state.biteAt[0]![slot] = tick;
      stepBeastAttacks(match.world);
    }
    expect(match.of("hero-strike").map((e) => e.tick)).toEqual([23]);
    const before = match.local.hp;
    match.sink.endTick(); match.world.tick += 1;
    stepLocal(match.local, match.world, []);
    expect(match.local.hp).toBe(before - mulDiv(SURVIVAL.beasts.phongLang.biteHp, 1000 - 80 * stacks, 1000));
    const beforeTelegraph = match.local.hp;
    match.sink.push({ type: "telegraph", tick: match.world.tick, stage: "strike", id: 99, def: "hoa-nha-dive-heart", shape: "circle",
      x: 0, z: 0, toX: match.local.x / 60_000, toZ: match.local.z / 60_000, reachM: 2, widthM: 4, strikeTick: match.world.tick, answers: [], source: null });
    match.sink.endTick(); match.world.tick += 1;
    stepLocal(match.local, match.world, []);
    expect(match.local.hp).toBe(beforeTelegraph - mulDiv(SURVIVAL.beasts.hoaNha.hp, 1000 - 80 * stacks, 1000));
    expect(survivalMeleeGap(setup().world, 0)).toBe(18);
  });

  it("#27 sets 250 permille after selection, paid within the shared 200 permille card cap", () => {
    const match = setup();
    match.local.hp = 300;
    pick(match, "rest-pavilion");
    expect(match.local.survival!.breakHealPm).toBe(250);
    expect(match.local.hp).toBe(300);
    match.sink.push({ type: "phase", tick: match.world.tick, phase: "break", wave: 1, endsAtTick: -1 });
    match.sink.endTick(); match.world.tick += 1;
    stepLocal(match.local, match.world, []);
    expect(match.local.hp).toBe(500);
    stepLocal(match.local, match.world, []);
    expect(match.local.hp).toBe(500);
  });

  it("#29 boosts only kill drops and discounts build, upgrades and consumables; refunds use paid prices", () => {
    const match = setup(["merchants-seal"]);
    const wallet = match.world.economy.wallets[0]!;
    wallet.linhSa = 10_000;
    earn(match.world, 0, 100, "kill"); expect(wallet.linhSa).toBe(10_115);
    earn(match.world, 0, 100, "card"); expect(wallet.linhSa).toBe(10_215);
    const slot = match.world.mechanisms.slots[0]!;
    place(match.world, { type: "place", seat: 0, slot: slot.index, mech: "kiem-thung" });
    expect(slot.paid).toBe(135);
    const price = mulDiv(upgradePrice(slot), 900, 1000);
    upgrade(match.world, { type: "upgrade", seat: 0, slot: slot.index });
    expect(slot.paid).toBe(135 + price);
    sell(match.world, { type: "sell", seat: 0, slot: slot.index });
    expect(wallet.linhSa).toBe(10_215);
    const item = Object.values(CONSUMABLE_DEFS)[0]!;
    buy(match.world, { type: "buy", seat: 0, item: item.id });
    expect(wallet.linhSa).toBe(10_215 - mulDiv(item.price, 900, 1000));
  });

  it.each([[0, 0], [239, 23], [399, 39], [400, 40], [5000, 40]])("#30 pays interest on %i unspent Linh Sa once on break entry (%i)", (balance, interest) => {
    const match = setup(["spirit-reserve"]);
    const wallet = match.world.economy.wallets[0]!;
    wallet.linhSa = balance!;
    onBreakStart(match.world);
    for (let i = 0; i < 100; i += 1) stepEconomy(match.world);
    expect(wallet.linhSa).toBe(balance! + interest!);
  });

  it("#30 includes this wave's reward before interest and never pays retroactively when picked", () => {
    const match = setup();
    match.world.economy.wallets[0]!.linhSa = 100;
    pick(match, "spirit-reserve");
    expect(match.world.economy.wallets[0]!.linhSa).toBe(100);
    payWaveEnd(match.world, 1);
    const balance = match.world.economy.wallets[0]!.linhSa;
    onBreakStart(match.world);
    expect(match.world.economy.wallets[0]!.linhSa).toBe(balance + Math.min(40, Math.floor(balance / 10)));
  });

  it("#31 reads currently built mechanisms, up to 180 permille, without boosting their damage", () => {
    const match = setup(["array-resonance"]);
    for (let count = 0; count <= 3; count += 1) {
      if (count > 0) { const slot = match.world.mechanisms.slots[count - 1]!; slot.mech = "kiem-thung"; slot.level = 1; }
      expect(cardDamagePm(match.world, 0, "slot2")).toBe(Math.min(count * 60, 180));
      expect(cardDamagePm(match.world, 0, "slot1")).toBe(0);
      expect(bucketPm(match.world, 0, "mechanism")).toBe(0);
    }
    match.world.mechanisms.slots[0]!.mech = null;
    expect(cardDamagePm(match.world, 0, "slot4")).toBe(120);
  });

  it("#32 upgrades the lowest level then smallest slot id, books no refund and leaves its firing tick", () => {
    const match = setup();
    const slots = match.world.mechanisms.slots;
    for (const slot of slots) { slot.mech = "kiem-thung"; slot.level = 1; slot.nextFire = 123; }
    slots[0]!.level = 2;
    const chosen = [...slots].filter((s) => s.level === 1).sort((a, b) => a.index - b.index)[0]!;
    const before = match.world.economy.wallets[0]!.linhSa;
    pick(match, "formation-gift");
    expect(chosen.level).toBe(2);
    expect(chosen.paid).toBe(0);
    expect(chosen.nextFire).toBe(123);
    expect(match.world.economy.wallets[0]!.linhSa).toBe(before);
    expect(match.of("mechanism").filter((e) => e.stage === "upgraded")).toHaveLength(1);
    const empty = setup();
    const balance = empty.world.economy.wallets[0]!.linhSa;
    pick(empty, "formation-gift");
    expect(empty.world.economy.wallets[0]!.linhSa).toBe(balance + 120);
  });

  it("#33 adds 1 m to Sword Stakes and a second to Binding Net while retaining control ceilings", () => {
    for (const has of [false, true]) {
      const match = setup(has ? ["binding-lattice"] : []);
      const slots = match.world.mechanisms.slots;
      slots[0]!.mech = "kiem-thung"; slots[0]!.level = 1;
      const edge = beast(match, "phong-lang", SURVIVAL.escort.kiemThung.radiusMm / 1000 + 0.5);
      stepMechanisms(match.world);
      expect(edge.slows.length > 0).toBe(has);
      slots[0]!.mech = "phong-an-vong";
      slots[0]!.nextFire = 0;
      match.world.tick = 1000;
      stepMechanisms(match.world);
      expect(edge.hardUntil - match.world.tick - 1).toBe(msToTicks(has ? 4000 : 3000));
      edge.hardTicks = 340;
      expect(holdAllowance(match.world, edge, 240)).toBeLessThan(240);
      addSlow(match.world, edge, "other", 95);
      expect(slowFactorPm(match.world, edge)).toBeGreaterThanOrEqual(400);
    }
  });

  it("#34 grants 220 permille to slots 2–5 and reduces local max HP once, clamping current HP", () => {
    const match = setup();
    pick(match, "glass-meridian");
    expect(match.local.hpMax).toBe(800);
    expect(match.local.hp).toBe(800);
    stepLocal(match.local, match.world, []);
    expect(match.local.hpMax).toBe(800);
    expect(cardDamagePm(match.world, 0, "slot2")).toBe(220);
    expect(cardDamagePm(match.world, 0, "slot1")).toBe(0);
    expect(hashedFloats(match.local, LOCAL_HASH_SKIP)).toEqual([]);
    const injured = setup([], { realm: 1 });
    const hpMax = injured.local.hpMax;
    injured.local.hp = 100;
    pick(injured, "glass-meridian");
    expect(injured.local.hpMax).toBe(mulDiv(hpMax, 800, 1000));
    expect(injured.local.hp).toBe(100);
  });

  it("#35b adds 40% kill drops, stacks additively with #29, and speeds beasts and boss below 5 m/s", () => {
    const match = setup(["avarice-incense", "merchants-seal"]);
    const before = match.world.economy.wallets[0]!.linhSa;
    earn(match.world, 0, 100, "kill");
    expect(match.world.economy.wallets[0]!.linhSa).toBe(before + 155);
    const wolf = beast(match, "phong-lang", 8);
    expect(effectiveSpeedPm(match.world, wolf)).toBe(3_520_000);
    wolf.elite = "cuong";
    expect(effectiveSpeedPm(match.world, wolf)).toBeLessThan(5_000_000);
    const boss = beast(match, "thiet-boi-lang-vuong", 10);
    stepBeasts(match.world);
    expect(boss.speedPm).toBe(4_400_000);
    expect(hashedFloats(match.world, HASH_SKIP)).toEqual([]);
    const only = setup(["avarice-incense"]);
    const balance = only.world.economy.wallets[0]!.linhSa;
    earn(only.world, 0, 100, "kill");
    expect(only.world.economy.wallets[0]!.linhSa).toBe(balance + 140);
  });

  it("cards never alter mechanism damage or fire cadence, including their combined static set", () => {
    const results = [];
    for (const ids of [[], Object.keys(CARDS)] as CardId[][]) {
      const match = setup(ids);
      const slot = match.world.mechanisms.slots[0]!;
      slot.mech = "loi-phu-tru"; slot.level = 1;
      beast(match, "lang-dau-dan", 3);
      stepMechanisms(match.world);
      results.push({ damage: match.of("hit").map((h) => h.amount), next: slot.nextFire });
    }
    expect(results[1]).toEqual(results[0]);
    expect(MECHANISM_DEFS["loi-phu-tru"].effect).toMatchObject({ everyMs: 4000, w100: 25 });
  });

  it.each(Object.values(CARDS))("keeps swarm/two-sword and small/whole-word kill invariants with $id at max stacks", async (card) => {
    for (const preset of ["relax", "balanced", "challenge", "learn"] as Preset[]) {
      for (const realm of [0, 1]) for (const quality of ["flash", "perfect", "good", "ok"] as Grade[]) {
        for (const species of ["thach-thu", "phong-lang"] as const) {
          const match = setup(Array<CardId>(card.max).fill(card.id), { preset, realm });
          const foe = beast(match, species, 6, 0, 0);
          const hp = foe.hpMax;
          match.world.cards!.owned.length = 0;
          const same = beast(match, species, 6, 0, 0);
          expect(same.hpMax).toBe(hp); same.alive = false;
          match.world.cards!.owned.push(...Array<CardId>(card.max).fill(card.id));
          expect(cast(match, 1, { quality })).toBe(true);
          const first = match.world.skills.strikes[0]!.tick;
          through(match, first + (species === "thach-thu" ? 1 : 4));
          expect(foe.alive, `${card.id} ${preset} K${realm} ${quality} ${species}`).toBe(false);
        }
      }
      // Let Vitest receive worker replies between presets, including the last preset of each card.
      await setImmediate();
    }
  });

  it.each([undefined, "heart"] as const)("preserves heart hashes and omits card state in mode %s", (mode) => {
    const header = testHeader({ mode });
    const { world, local } = runLog(header, [], 0);
    expect(hashWorldHex(world)).toBe("643efb57");
    expect(hashLocalHex(local)).toBe("41985141");
    const log: ReplayEntry[] = [];
    for (let tick = 0; tick < 300; tick += 1) stepMatch(world, local,
      tick === 10 ? [{ type: "arrows", mask: 8 }] : tick === 200 ? [{ type: "arrows", mask: 0 }] : [],
      tick === 0 ? [{ type: "start" }] : [], log);
    expect(hashWorldHex(world)).toBe("168f1f6e");
    expect(hashLocalHex(local)).toBe("f6e272f8");
    const replay = runLog(header, log, 300);
    expect(hashWorldHex(replay.world)).toBe("168f1f6e");
    expect(hashLocalHex(replay.local)).toBe("f6e272f8");
    expect("cards" in replay.world).toBe(false);
    expect("cardOffer" in replay.world).toBe(false);
    expect("survival" in replay.local).toBe(false);
    expect(cardStacks(replay.world, "glass-meridian")).toBe(0);
  });
});
