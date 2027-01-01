import { describe, expect, it } from "vitest";
import { readAttributes } from "../../src/app/attributes";
import { CARDS } from "../../src/content/data/cards";
import { CONSUMABLE_DEFS } from "../../src/content/data/consumables";
import { cardDefsFor } from "../../src/content/data/talisman-cards";
import { GOALS } from "../../src/content/data/goals";
import { skillById, SKILL_REGISTRY, DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { TALISMAN_RULES, SIM, SURVIVAL, CHAN_NGUYEN } from "../../src/content/rules";
import { createLocal } from "../../src/local";
import { onCardWordLocal } from "../../src/local/cards";
import { HIT_AREA } from "../../src/content/hit-area";
import { skillDescription } from "../../src/ui/skill-book";
import { stepMechanisms } from "../../src/sim/mechanisms";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { startRealmCooldown } from "../../src/sim/talismans";
import { cardDescription } from "../../src/ui/run-cards-art";
import { itemDescription } from "../../src/ui/shop-view";
import { skillRange } from "../../src/ui/skill-range";
import { addBeast, advance, at, castOf, makeWorld } from "../sim/combat-fixture";
import { setup } from "../sim/realm-fixture";

describe("numbers the player uses to choose", () => {
  it("distinguishes the normal and quick team clocks", () => {
    const w = setup();
    const seconds = () => (w.talismans!.realmCooldownUntil - w.tick) / SIM.tickHz;
    startRealmCooldown(w, false);
    const before = seconds();
    w.talismans!.realmCooldownUntil = 0;
    w.cards!.owned.push("qi-circulation");
    startRealmCooldown(w, false);
    startRealmCooldown(w, true);
    const stats = readAttributes(w, createLocal(0, w.stage, w.gPm, "survival")).stats;
    expect(stats["card.qi-circulation.realmCooldownMs"]!.total).toBe(seconds() * 1000);
    expect(w.talismans!.quickCooldownUntil - w.tick).toBe(TALISMAN_RULES.cooldown.quickMs * SIM.tickHz / 1000);
    expect(cardDescription(w, "qi-circulation")).toContain(TALISMAN_RULES.cooldown.quickMs / 1000 + " s");
    expect(cardDescription(w, "qi-circulation")).toContain(before + " s to " + seconds() + " s");
  });

  it("reports the rain radius after Survival scaling, including the card", () => {
    function rain(boost: boolean) {
      const { world: w, of } = makeWorld({ mode: "survival" });
      addBeast(w, "nham-vien", { x: 0, z: -5 });
      if (boost) w.cards!.owned.push("heaven-seal");
      w.seats[0]!.chanNguyenPm = CHAN_NGUYEN.full * 1000;
      expect(resolveCast(w, castOf(w, 5, { aim: at(0, -5) }))).toBe(true);
      advance(w, 121, [stepSkills]);
      const hits = of("skill-fx").filter(e => e.stage === "ultimate");
      const effect = skillById("thien-ha-kiem-vu").def.effect;
      if (effect.kind !== "ultimate") throw Error("Expected rain");
      expect(hits.length).toBe(effect.hitTicks.length);
      return { w, effect, radius: hits[0]!.radiusM! };
    }
    const { w, effect, radius } = rain(false);
    expect(skillRange(effect, w)).toBe(radius + " m radius");
    expect(cardDescription(w, "heaven-seal")).toContain("+" + (rain(true).radius - radius) + " m radius");
  });

  it("uses a circle around the hero only for escort stakes", () => {
    const { world: w } = makeWorld({ mode: "survival" });
    Object.assign(w.heroes![0]!, at(0, -5));
    Object.assign(w.mechanisms.slots[0]!, { mech: "kiem-thung", level: 1, nextFire: 0 });
    const r = SURVIVAL.escort.kiemThung.radiusMm / 1000;
    const near = addBeast(w, "nham-vien", { x: r, z: -5 });
    const far = addBeast(w, "nham-vien", { x: r + .001, z: -5 });
    stepMechanisms(w);
    expect(near.hp).toBeLessThan(near.hpMax);
    expect(far.hp).toBe(far.hpMax);
    const copy = itemDescription("kiem-thung", undefined, true);
    expect(copy).toContain(r + " m");
    expect(copy).toContain(near.slows[0]!.pct + "%");
    expect(itemDescription("kiem-thung")).toContain("Strip");
  });

  it("limits automatic targeting, not the cursor", () => {
    const e = CONSUMABLE_DEFS["loi-hoa-phu"].effect;
    if (e.kind !== "bomb") throw Error("Expected blast");
    expect(itemDescription("loi-hoa-phu")).toContain("Auto-target: " + e.rangeMm / 1000 + " m");
  });

  it("does not use a control-only strike as the damage radius", () => {
    const effect = skillById("nhat-niem").def.effect;
    if (effect.kind !== "forge") throw Error("Expected forge");
    const outer = Math.max(...effect.strikes.filter(s => s.w100 > 0).map(s => s.radiusMm));
    expect(skillRange(effect)).toContain(outer / 1000 + " m");
  });

  it("ties card units and counts to the rules", () => {
    const { world } = makeWorld({ mode: "survival" });
    const check = (id: keyof typeof CARDS, ...numbers: string[]) => {
      for (const token of numbers) expect(cardDescription(world, id), id).toContain(token);
    };
    const echo = CARDS["echo-thread"].params, arc = CARDS["arcing-qi"].params;
    check("echo-thread", echo.delayMs! / 1000 + " s", echo.echoDamagePm! / 10 + "%");
    check("arcing-qi", String(arc.everyWords), arc.targets + " beasts");
    check("mirror-focus", CARDS["mirror-focus"].params.minLetters + "+", CARDS["mirror-focus"].params.cooldownReductionMs! / 1000 + " s");
    check("jade-dew", CARDS["jade-dew"].params.cleanWordHealHpPm! / 10 + "%", CARDS["jade-dew"].params.healCapPerWaveHpPm! / 10 + "%");
    check("qi-circulation", CARDS["qi-circulation"].params.cooldownReductionMs! / 1000 + " s");
    check("merchants-seal", CARDS["merchants-seal"].params.dropBonusPm! / 10 + "% Gold from kills", CARDS["merchants-seal"].params.shopDiscountPm! / 10 + "%");
    check("rhythm-step", CARDS["rhythm-step"].params.withinMs! / 1000 + " s");
    check("spirit-reserve", CARDS["spirit-reserve"].params.interestPm! / 10 + "%", CARDS["spirit-reserve"].params.interestMax + " Gold");
    check("avarice-incense", CARDS["avarice-incense"].params.linhSaBonusPm! / 10 + "% Gold from kills");
  });

  it("keeps talisman card timers, percentages and caps in player units", () => {
    const w = setup(), defs = cardDefsFor(w);
    for (const id of ["flawless-edge", "severing-truth", "deep-incantation", "scholars-echo", "heaven-splitting-prose",
      "afterglow-blades", "insight-resonance", "talisman-pouch", "scribes-blessing", "talisman-seeker", "swift-brush"] as const) {
      const params = defs[id]!.params;
      const copy = cardDescription(w, id);
      for (const key of ["damageBonusPm", "damagePerWordPm", "damageMaxPm", "widthBonusPm", "healHpPm"]) {
        if (params[key] !== undefined) expect(copy, id).toContain(params[key] / 10 + "%");
      }
      if (params.durationMs) expect(copy, id).toContain(params.durationMs / 1000 + " s");
      if (params.critMultiplierPm) expect(copy, id).toContain("×" + params.critMultiplierPm / 1000);
      if (params.pouchSize) expect(copy, id).toContain(params.pouchSize + " talismans");
      if (params.pityHalf) expect(copy, id).toContain(params.pityHalf / 2 + " points");
      if (params.speedBps) expect(copy, id).toContain(params.speedBps / 100 + "%");
      if (params.chanceBonusBps) expect(copy, id).toContain(params.chanceBonusBps / 100 + "%");
    }
  });

  it("separates a timed copy from the attack it repeats", () => {
    const { world } = makeWorld({ mode: "survival", skills: ["phan-than", "hoi-kiem-ho-than", "nhat-tuyen-khai-son", "van-kiem"] });
    expect(cardDescription(world, "tide-crescent")).toBe("Mirror Selves: −1 s cooldown.");
    expect(cardDescription(world, "piercing-thread")).toBe("Skycleaver: +15% damage.");
    expect(cardDescription(world, "echo-thread")).toContain("fire Cloudpiercer");
  });

  it("identifies the slots that can trigger a burn or expose directly", () => {
    const { world } = makeWorld({ mode: "survival", skills: ["ngu-kiem-giang", "hoi-kiem-ho-than", "van-kiem", "nhat-tuyen-xuyen-van"] });
    for (const id of ["ember-ink", "shatter-armor"] as const)
      expect(cardDescription(world, id)).toContain("Direct hits: slots 4 and 5");
    expect(cardDescription(world, "deep-incantation")).toContain("Wider: slot 5");
  });

  it("limits Jade Dew to eligible words even when slot 1 earns Good", () => {
    const { world } = makeWorld({ mode: "survival" });
    const local = createLocal(0, world.stage, world.gPm, "survival");
    world.cards!.owned.push("jade-dew");
    local.survival!.healPerCleanWordPm = CARDS["jade-dew"].params.cleanWordHealHpPm!;
    local.hp = 500;
    const complete = (slot: 1 | 2) => onCardWordLocal(local, world, {
      type: "word-complete", tick: 0, seat: 0, slot, grade: "good", word: 0, wordId: "w", text: "word",
      errors: 0, wrongKeys: 0, responseMs: 100, keyTicks: 6, scored: true, activity: "typing-skill", hintUsed: false, channel: "typing",
    });
    complete(1);
    expect(local.hp).toBe(500);
    complete(2);
    expect(local.hp).toBeGreaterThan(500);
    expect(cardDescription(world, "jade-dew")).toContain("Slots 2–5");
    expect(cardDescription(setup(), "jade-dew")).toContain("Slots 2–4");
  });

  it("matches base cooldowns to successful casts and the Bladefall collision switch", () => {
    for (const entry of SKILL_REGISTRY) {
      const rest = DEFAULT_SKILLS.filter(id => id !== entry.id);
      const { world } = makeWorld({ mode: "survival", skills: [entry.id, rest[0]!, rest[1]!, rest[2]!] });
      addBeast(world, "nham-vien", { x: 0, z: -8 });
      world.seats[0]!.chanNguyenPm = CHAN_NGUYEN.full * 1000;
      const rows = readAttributes(world, createLocal(0, world.stage, world.gPm, "survival")).slots[1]!.rows;
      expect(resolveCast(world, castOf(world, 2, { aim: at(0, -8) })), entry.id).toBe(true);
      expect(world.skills.seats[0]!.cooldownUntil[2], entry.id).toBe(Math.round(rows.baseCooldown!.total * SIM.tickHz / 1000));
      if (entry.id === "ngu-kiem-giang") {
        Object.assign(world.header, { hitArea: 1 });
        expect(skillRange(entry.def.effect, world)).toBe(HIT_AREA.bladefallFinishMm / 1000 + " m radius");
      }
    }
  });

  it("describes the active duration of Mirror Selves", () => {
    const entry = skillById("phan-than"), effect = entry.def.effect;
    if (effect.kind !== "mirror") throw Error("Expected mirror");
    expect(skillDescription(entry)).toContain((effect.untilTick - effect.arriveTick) / SIM.tickHz + " s");
    expect(skillRange(effect)).toContain(effect.damagePm / 10 + "%");
  });

  it("keeps explicit counting goals in step with the catalogue thresholds", () => {
    const words: Record<number, string> = { 2: "two|twice", 3: "three", 4: "four", 5: "five", 6: "six", 8: "eight", 12: "twelve", 20: "twenty" };
    for (const g of GOALS) {
      if (!g.enabled || g.min === 1 || ["A17", "A19", "A23", "A25"].includes(g.id)) continue;
      const numbers = [String(g.min), words[g.min]].filter(Boolean).join("|");
      expect(g.description, g.id).toMatch(new RegExp("\\b(" + numbers + ")\\b", "i"));
    }
  });
});
