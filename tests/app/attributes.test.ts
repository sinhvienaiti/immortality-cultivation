import { describe, expect, it } from "vitest";
import { compareAttributes, readAttributes, type Attributes } from "../../src/app/attributes";
import { cultivationStatus } from "../../src/app/cultivation-progress";
import { freshProgress } from "../../src/app/progress";
import { PaceMeter } from "../../src/app/typing-pace";
import { DEFAULT_SKILLS, skillCooldownMs, skillIn } from "../../src/content/data/skill-registry";
import { soulCost, soulSwordPm } from "../../src/content/data/souls";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { matchRulesHash } from "../../src/content/match-rules";
import { STRENGTH } from "../../src/content/rules";
import type { CardId, ReplayHeader } from "../../src/content/types";
import { RngStream } from "../../src/kit/platform/rng";
import { shieldCard } from "../../src/local/cards";
import { onConsumable } from "../../src/local/consumables";
import { createLocal, stepLocal } from "../../src/local";
import { barrierReductionPm } from "../../src/local/zones";
import { cardParam, cardStacks } from "../../src/sim/card-effects";
import { grantCard } from "../../src/sim/cards";
import { bucketPm, pRefOf, wordDamage } from "../../src/sim/combat";
import { useConsumable } from "../../src/sim/consumables";
import { hashLocal, hashWorld } from "../../src/sim/hash";
import { buy, place, sellRefund } from "../../src/sim/shop";
import { stepSkills } from "../../src/sim/skills";
import { survivalDamageTaken, survivalMeleeGap } from "../../src/sim/survival-strike";
import { applyBacklash, grantTalisman, slotUpgradeFactors, unlockSlot, upgradeSlot } from "../../src/sim/talismans";
import { createWard, wardAt } from "../../src/sim/wards";
import { advanceChain } from "../../src/sim/word-chain";
import { createWorld } from "../../src/sim/world";
import { testHeader } from "../local/fakes";

const stages = STRENGTH.gPmByRealm.map((_, realm) => ({ ...THANH_THACH_AI, realm }));

function setup(seed: number, extra: Partial<ReplayHeader> = {}) {
  const rng = new RngStream(seed);
  const stage = stages[rng.int(0, stages.length - 1)]!;
  const header = testHeader({ seed, mode: "survival", seats: [{ seat: 0,
    profile: { e: rng.int(12, 95), a: rng.int(800, 1000), cv: 250 }, kPm: rng.int(750, 1300) }], ...extra });
  const w = createWorld(stage, seed, header.souls
    ? { ...header, rulesHash: matchRulesHash(THANH_THACH_AI, { ...header, fourSkills: true }) } : header);
  const l = createLocal(0, stage, w.gPm, header.mode);
  return { w, l, rng };
}

function checkSums(view: Attributes) {
  for (const rows of [view.stats, view.saved, view.typing, ...view.slots.map(s => s.rows)]) {
    for (const [id, stat] of Object.entries(rows)) {
      if (!Number.isFinite(stat.total) || !stat.parts.length ||
          stat.total !== stat.parts.reduce((sum, part) => sum + part.value, 0)) throw Error(id + " " + JSON.stringify(stat));
    }
  }
}

describe("character attributes", () => {
  it("agrees with the live simulation in 256 seeded states across four rulesets", () => {
    for (let seed = 1; seed <= 256; seed++) {
      const kind = seed % 4;
      const { w, l, rng } = setup(seed, {
        mode: !kind ? "heart" : "survival",
        ...(kind === 2 ? { skillMode: "talisman" } : {}),
        ...(kind === 3 ? { souls: 1, wordChain: 1, arena: "open" } : {}),
        loadout: { guard: "ward", tamPhap: seed % 3 ? "tich-kiem" : "kiem-tam",
          ...(kind === 3 ? { skills: DEFAULT_SKILLS } : {}) },
      });
      const seat = w.seats[0]!;
      if (w.cards) {
        const ids: CardId[] = ["glass-meridian", "tide-crescent", "piercing-thread", "piercing-thread",
          "iron-skin", "iron-skin", "array-resonance", "flowing-qi", "jade-dew", "rest-pavilion", "heaven-seal"];
        for (const id of ids) if (rng.int(0, 1)) grantCard(w, 0, id, 1);
        w.cards.counters.streak = rng.int(0, 20);
        if (rng.int(0, 1)) place(w, { type: "place", seat: 0, mech: "kiem-thung", slot: 0 });
      } else w.formation.nodes[0]!.on = !!rng.int(0, 1);
      w.phase = "wave";
      w.waves.endedThrough = rng.int(0, 10);
      w.tick = rng.int(5, 800);
      if (w.talismans) {
        unlockSlot(w, 0, 3);
        if (rng.int(0, 1)) unlockSlot(w, 0, 4);
        for (const id of [2, 3, 4] as const) {
          const n = rng.int(0, 3);
          for (let j = 0; j < n; j++) upgradeSlot(w, 0, id, rng.int(0, 1) ? "mastery" : "heaven-sent");
        }
        w.stillMind![0]!.layers = rng.int(0, 3);
        w.talismans.slowUntilTick = w.tick + rng.int(0, 4);
      } else if (w.souls) {
        for (let j = rng.int(0, 55); j > 0; j--) advanceChain(w, 0, "word");
      } else seat.chanNguyenPm = rng.int(0, 100000);
      stepSkills(w);
      w.events.endTick!();
      w.tick++;
      const origin = l.x;
      stepLocal(l, w, [{ type: "arrows", mask: 8 }]);
      l.hp = rng.int(1, l.hpMax);
      const keys = w.words.sessions[0]!.stats;
      keys.keys = rng.int(1, 100);
      keys.errors = rng.int(0, keys.keys);
      keys.strays = rng.int(0, keys.keys - keys.errors);
      const before = [hashWorld(w), hashLocal(l), w.events.length, l.outbox.length];
      const view = readAttributes(w, l);
      const a = view.stats;
      expect(view.typing.accuracy!.total).toBeCloseTo(100 * (keys.keys - keys.errors - keys.strays) / keys.keys);
      expect(view.typing.profileWpm!.total).toBe(seat.profile.e);
      expect(a.linhSa!.total).toBe(w.economy.wallets[0]!.linhSa);
      expect(a.ironSkin?.total ?? 0).toBe(cardParam(w, "iron-skin", "damageReductionPm"));
      for (const id of w.cards?.owned ?? [])
        expect(a["card." + id]!.total).toBe(cardStacks(w, id));
      for (const m of w.mechanisms.slots) if (m.mech)
        expect(a["mechanism." + m.index + "." + m.mech + ".refund"]!.total).toBe(sellRefund(w, m));
      expect([a.hp!.total, a.hpMax!.total, a.shield!.total, a.speed!.total]).toEqual([l.hp, l.hpMax, l.shield, l.x - origin]);
      expect([a.power!.total, a.reference!.total, a.word!.total, view.typing.pace!.total])
        .toEqual([w.gPm, pRefOf(w), wordDamage(w, 0, "good"), seat.kPm]);
      if (l.survival) expect([a.taken!.total, a.meleeGap!.total, a.cleanHeal!.total, a.breakHeal!.total])
        .toEqual([survivalDamageTaken(w, 0, 1000), survivalMeleeGap(w, 0), l.survival.healPerCleanWordPm, l.survival.breakHealPm]);
      else expect(a.barrier!.total).toBe(barrierReductionPm(l));
      if (w.souls) {
        const s = w.souls[0]!;
        expect([a.souls!.total, a.sword!.total, view.typing.chain!.total, view.typing.chainDamage!.total])
          .toEqual([s.balance, soulSwordPm(seat.profile.e), s.chain!.count, s.chain!.damagePm]);
      } else if (!w.talismans) expect(a.energy!.total).toBe(seat.chanNguyenPm);
      expect(view.slots).toHaveLength(5);
      for (const { slot, id, open, rows } of view.slots) {
        const skill = skillIn(seat.loadout, slot);
        expect([id, open, rows.bonus!.total, rows.readyAt!.total]).toEqual([skill.id,
          w.talismans?.slotState[0]![slot]!.unlocked ?? true, bucketPm(w, 0, skill.source), w.skills.seats[0]!.cooldownUntil[slot]]);
        if (!w.souls) expect(rows.baseCooldown!.total).toBe(skillCooldownMs(skill, !!w.survival));
        else if (skill.role !== "basic") expect(rows.cost!.total).toBe(soulCost(skill));
        if (w.talismans) {
          const f = slotUpgradeFactors(w, 0, slot);
          expect([rows.damage!.total, rows.size!.total, rows.cooldown!.total]).toEqual([f.damagePm, f.sizePm, f.cooldownPm]);
        }
      }
      checkSums(view);
      expect(readAttributes(w, l)).toBe(view);
      expect([hashWorld(w), hashLocal(l), w.events.length, l.outbox.length]).toEqual(before);
    }
  });

  it("keeps prior snapshots intact through capped cards, purchases, use and layered shields", () => {
    const { w, l } = setup(3);
    const start = readAttributes(w, l);
    grantCard(w, 0, "glass-meridian", 1);
    grantCard(w, 0, "piercing-thread", 2);
    grantCard(w, 0, "piercing-thread", 3);
    grantCard(w, 0, "rhythm-step", 4);
    const pending = readAttributes(w, l);
    expect(pending.stats.hpMax).toEqual(start.stats.hpMax);
    expect(pending.slots[1]!.rows.bonus!.parts.slice(-3)).toEqual([
      { source: "glass-meridian", value: 220 }, { source: "piercing-thread", value: 150 }, { source: "piercing-thread", value: 30 },
    ]);
    w.events.endTick!(); w.tick++;
    stepLocal(l, w, []);
    const before = readAttributes(w, l);
    expect(compareAttributes(start, before)).toContainEqual(expect.objectContaining({
      key: "stats.hpMax", delta: l.hpMax - start.stats.hpMax!.total }));
    expect(before.stats.hpMax!.total).toBeLessThan(start.stats.hpMax!.total);
    buy(w, { type: "buy", seat: 0, item: "kim-than-phu" });
    const bought = readAttributes(w, l);
    const changes = compareAttributes(before, bought);
    expect(changes.map(c => c.key)).toEqual(expect.arrayContaining(["stats.item.kim-than-phu", "stats.linhSa"]));
    expect(bought.stats.shield!.total).toBe(0);
    useConsumable(w, { type: "consumable", seat: 0, slot: 0, origin: l, aim: null });
    w.events.endTick!(); w.tick++;
    stepLocal(l, w, []);
    const shop = l.shield;
    expect(shop).toBeGreaterThan(0);
    shieldCard(l, w, 5, 30, "rhythm-step");
    const used = readAttributes(w, l);
    expect(used.stats.shield!.parts).toEqual([{ source: "rhythm-step", value: 5 }, { source: "shop", value: shop }]);
    expect(compareAttributes(bought, used).find(c => c.key === "stats.item.kim-than-phu")?.delta).toBe(-1);
    expect(compareAttributes(used, used)).toEqual([]);
    checkSums(used);
  });

  it("observes same-tick changes and expiry, and reuses the snapshot as idle ticks advance", () => {
    const { w, l } = setup(18, { skillMode: "talisman" });
    const buff = { damagePm: 180, sizePm: 1200, critPm: 1400, untilTick: 30, critUntilTick: 20 };
    w.cards!.slotBuffs = { 0: { 2: buff } };
    const a = readAttributes(w, l);
    for (w.tick = 1; w.tick < 20; w.tick++) expect(readAttributes(w, l)).toBe(a);
    const b = readAttributes(w, l);
    expect(b.slots[1]!.rows.crit).toBeUndefined();
    expect(b.slots[1]!.rows.trialDamage!.total).toBe(180);
    upgradeSlot(w, 0, 2, "mastery");
    const c = readAttributes(w, l);
    expect(c.slots[1]!.rows.damage!.total).toBeGreaterThan(b.slots[1]!.rows.damage!.total);
    w.tick = 30;
    expect(readAttributes(w, l).slots[1]!.rows.trialDamage).toBeUndefined();
    onConsumable(l, { tick: 30, type: "consumable", seat: 0, kind: "hoi-xuan-dan", rank: "Epic", x: 0, z: 0 });
    expect(readAttributes(w, l).stats.healLeft!.total).toBe(l.healLeft);
  });

  it("distinguishes saved progress and per-seat measurements from the stage and profile", () => {
    const seats = [0, 1].map(seat => ({ ...testHeader().seats[0]!, seat, human: true }));
    const { w, l } = setup(12, { seats, skillMode: "talisman" });
    const other = createLocal(1, w.stage, w.gPm, "survival");
    grantCard(w, 0, "iron-skin", 1);
    const a = readAttributes(w, l);
    const meter = new PaceMeter();
    const save = { ...freshProgress(), tuVi: 110 };
    expect(readAttributes(w, other, meter, save).typing.accuracy).toBeUndefined();
    Object.assign(w.words.sessions[1]!.stats, { keys: 10, errors: 1, strays: 2 });
    meter.onEvents([{ type: "word-complete", seat: 1, word: 1, wordId: "word", tick: 21, text: "word",
      grade: "good", errors: 0, keyTicks: 20, responseMs: 800, activity: "typing-skill", scored: true, hintUsed: false, channel: "typing" }]);
    const b = readAttributes(w, other, meter, save);
    expect(b.saved.tuVi!.total).toBe(cultivationStatus(save).tuVi);
    expect(b.saved.progress!.total).toBe(cultivationStatus(save).current);
    expect(b.stats.realm!.total).toBe(w.realm);
    expect(b.typing.accuracy!.total).toBe(70);
    expect(b.typing.wpm!.total).toBe(meter.wpm);
    expect(b.stats.ironSkin!.total).toBe(0);
    expect(a.stats.ironSkin!.total).toBeGreaterThan(0);
    expect(readAttributes(w, l)).toBe(a);
    checkSums(b);
  });

  it("tracks conditional card bonuses, a live ward, and a change in invulnerability", () => {
    const { w, l } = setup(44, { skillMode: "talisman" });
    w.phase = "wave";
    grantCard(w, 0, "eternal-flow", 1);
    grantCard(w, 0, "flowing-qi", 2);
    grantCard(w, 0, "lotus-ward", 3);
    const ward = createWard(w, 0, l);
    const first = readAttributes(w, l);
    expect(first.stats.blocks!.total).toBe(wardAt(w, 0)!.charges);
    w.cards!.counters.shield = 1;
    w.cards!.counters.streak = 10;
    const boosted = readAttributes(w, l);
    const bonus = boosted.slots[1]!.rows.goodBonus!;
    expect(bonus.total - first.slots[1]!.rows.goodBonus!.total).toBe(
      cardParam(w, "eternal-flow", "damageBonusPm") + cardParam(w, "flowing-qi", "damageBonusPm"));
    expect(bonus.parts.slice(-2).map(p => p.source)).toEqual(["flowing-qi", "eternal-flow"]);
    expect(boosted.stats.wardUntil!.total).toBe(ward.untilTick);
    expect(boosted.stats.speed!.total).toBeGreaterThan(first.stats.speed!.total);
    w.talismans!.invulnUntilTick = [ward.untilTick];
    expect(readAttributes(w, l).stats.taken!.total).toBe(0);
    w.tick = ward.untilTick;
    const end = readAttributes(w, l);
    expect(end.stats.blocks!.total).toBe(0);
    expect(end.stats.taken!.total).toBeGreaterThan(0);
    checkSums(boosted);
    checkSums(end);
  });

  it("reads a held talisman and its seal independently of its old ground lifetime", () => {
    const { w, l } = setup(55, { skillMode: "talisman" });
    w.phase = "wave";
    expect(grantTalisman(w, 0, "cloudpiercer")).toBe(true);
    const item = w.talismans!.pouch[0]![0]!;
    const key = "pouch." + item.uid + ".cloudpiercer";
    const a = readAttributes(w, l);
    expect(a.stats[key]!.total).toBe(1);
    applyBacklash(w, 0, item.uid);
    const b = readAttributes(w, l);
    expect(a.stats[key + ".sealed"]!.total).toBe(0);
    expect(b.stats[key + ".sealed"]!.total).toBe(1);
    expect(b.stats[key + ".sealEnd"]!.total).toBe(item.sealedUntil);
    checkSums(b);
  });

  it("shows a same-count rank change and keeps saved balances independent of the wallet", () => {
    const { w, l } = setup(51);
    const item = w.consumables.seats[0]!.slots[0]!;
    item.item = "hoi-xuan-dan";
    item.count = 1;
    item.ranks = ["Rare"];
    const save = { ...freshProgress(), vanKhi: 9, thuHach: 23, stars: { pass: 3 } };
    const a = readAttributes(w, l, undefined, save);
    item.ranks[0] = "Epic";
    const b = readAttributes(w, l, undefined, save);
    expect(compareAttributes(a, b)).toEqual([expect.objectContaining({ key: "stats.item.hoi-xuan-dan", delta: 0 })]);
    expect(a.stats["item.hoi-xuan-dan"]!.parts[0]!.source).toBe("Rare");
    expect(b.saved.ink!.total).toBe(9);
    expect(b.saved.cores!.total).toBe(23);
    expect(b.saved["stars.pass"]!.total).toBe(3);
    expect(b.stats.thuHach!.total).toBe(w.economy.wallets[0]!.thuHach);
    expect(b.stats.healLeft!.total).toBe(0);
    checkSums(b);
  });
});
