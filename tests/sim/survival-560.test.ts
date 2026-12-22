// xa87: rebaseline after the approved 6 m -> 11 m radius in 0c5514c; see ../xa87-evidence.md.
import { describe, expect, it } from "vitest";
import { chooseWord, survivalHeader } from "../../scripts/balance/survival-bot";
import { matchRulesHash } from "../../src/app/app";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { POSTURE, SURVIVAL } from "../../src/content/rules";
import { createLocal, drainLocalEvents } from "../../src/local/index";
import { stepBeasts } from "../../src/sim/beasts";
import { stepBoss } from "../../src/sim/boss";
import { mToU, msToTicks } from "../../src/sim/fixed";
import { hashLocalHex, hashWorldHex } from "../../src/sim/hash";
import { holdAllowance } from "../../src/sim/mechanisms";
import { postureHit } from "../../src/sim/posture";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { spawnBeast } from "../../src/sim/spawn";
import { createWard } from "../../src/sim/wards";
import { breakTicks } from "../../src/sim/waves";
import { createWorld, stepMatch } from "../../src/sim/world";
import { testHeader } from "../local/fakes";
import { castOf, setTamNhan } from "./combat-fixture";

describe("560 survival regressions", () => {
  it.each(["balanced", "challenge"] as const)("adds eight seconds only to survival timed breaks in %s", (preset) => {
    const header = testHeader({ preset });
    const heart = createWorld(stage, header.seed, header);
    const survival = createWorld(stage, header.seed, { ...header, mode: "survival" });
    expect(breakTicks(heart)).toBe(msToTicks(preset === "balanced" ? 20_000 : 15_000));
    expect(breakTicks(survival) - breakTicks(heart)).toBe(480);
    expect(SURVIVAL.hero.cleanWordHealPm).toBe(0);
    expect(SURVIVAL.hero.breakHealPm).toBe(0);
  });
  it("narrows only the survival collision strip, preserving the queued swords", () => {
    for (const mode of ["heart", "survival"] as const) {
      const header = testHeader({ mode });
      const world = createWorld(stage, header.seed, header);
      const main = spawnBeast(world, "lang-dau-dan", "A", { wave: 1, x: 0, z: -mToU(4) });
      const side = spawnBeast(world, "lang-dau-dan", "A", { wave: 1, x: mToU(1), z: -mToU(10) });
      world.seats[0]!.softTarget = { slot: main.slot, serial: main.serial };
      expect(resolveCast(world, castOf(world, 1, { quality: "ok" }))).toBe(true);
      expect(world.skills.strikes).toHaveLength(5);
      world.tick = 15;
      stepSkills(world);
      expect(side.hp < side.hpMax).toBe(mode === "heart");
      expect(main.hp).toBeLessThan(main.hpMax);
    }
  });
  it("scales only survival Cloudpiercer and Swordfall damage, including the zone cap", () => {
    const states = (["heart", "survival"] as const).map((mode) => {
      const header = testHeader({ mode });
      const world = createWorld(stage, header.seed, header);
      spawnBeast(world, "lang-dau-dan", "A", { wave: 1, x: 0, z: -mToU(6) });
      setTamNhan(world, true);
      for (const slot of [1, 2, 4] as const) expect(resolveCast(world, castOf(world, slot, { quality: "ok" }))).toBe(true);
      const swords = world.skills.strikes.filter((s) => s.source === "slot1").map((s) => ({ amount: s.amount, tick: s.tick, to: s.to }));
      const line = world.skills.strikes.find((s) => s.source === "slot2")!.amount;
      const zone = world.skills.strikes.find((s) => s.source === "slot4")!.amount;
      world.tick = 12;
      stepSkills(world);
      return { swords, line, zone, cap: world.skills.zones[0]!.cap };
    });
    const [heart, survival] = states;
    expect(survival!.swords).toEqual(heart!.swords);
    expect(survival!.swords).toHaveLength(5);
    expect(survival!.line).toBe(Math.round(heart!.line * SURVIVAL.skillDamagePm.slot2 / 1000));
    expect(survival!.zone).toBe(Math.round(heart!.zone * SURVIVAL.skillDamagePm.slot4 / 1000));
    expect(survival!.cap).toBe(Math.round(heart!.cap * SURVIVAL.skillDamagePm.slot4 / 1000));
  });
  it("pins the pre-change heart match after 600 deterministic ticks", () => {
    const header = testHeader({ deck: ["apple", "beacon", "cloud", "dream", "eagle", "flame", "grace", "heart"].map((text) => ({ wordId: text, text, group: "known", mastery: 0, recalls: 0, assumed: true })) });
    const world = createWorld(stage, header.seed, header);
    const local = createLocal(0, stage, world.gPm);
    for (let i = 0; i < 600; i += 1) {
      const word = world.words.live.find((w) => w.state === "typing") ?? world.words.live.find((w) => w.state === "ready");
      stepMatch(world, local, i === 30 ? [{ type: "arrows", mask: 8 }] : i === 120 ? [{ type: "arrows", mask: 0 }] : [],
        i === 0 ? [{ type: "start" }] : i % 6 === 0 && word ? [{ type: "key", seat: 0, letter: word.text.charCodeAt(word.typed) - 97, ms: i * 17, origin: { x: local.x, z: local.z }, aim: null }] : []);
    }
    expect(hashWorldHex(world)).toBe("48b764d1");
    expect(hashLocalHex(local)).toBe("c9b3348b");
    expect(matchRulesHash(stage)).toBe("6b6e80f0");
    expect(matchRulesHash(stage, { mode: "heart" })).toBe("6b6e80f0");
  });

  it("blocks a stationary survival Vồ Xé completely and spends exactly one ward charge", () => {
    const header = testHeader({ mode: "survival" });
    const world = createWorld(stage, header.seed, header);
    const local = createLocal(0, stage, world.gPm, "survival");
    local.autoNext = 1_000_000;
    spawnBeast(world, "thiet-boi-lang-vuong", "A", { wave: 0, x: local.x - mToU(5), z: local.z });
    world.phase = "boss";
    world.waves.bossStarted = true;
    stepBoss(world);
    for (let i = 0; i < 1200 && !world.telegraphs.active.some((t) => t.def === "vuong-vo-xe"); i += 1) stepMatch(world, local, [], []);
    const tell = world.telegraphs.active.find((t) => t.def === "vuong-vo-xe")!;
    expect(tell).toBeDefined();
    const ward = createWard(world, 0, local);
    const charges = ward.charges;
    const hp = local.hp;
    const pos = { x: local.x, z: local.z };
    const fed = [];
    while (world.tick <= tell.strikeTick + 1) fed.push(...stepMatch(world, local, [], []));
    expect(local.hp).toBe(hp);
    expect({ x: local.x, z: local.z }).toEqual(pos);
    expect(ward.charges).toBe(charges - 1);
    expect(fed.filter((c) => c.type === "ward-use")).toEqual([{ type: "ward-use", seat: 0, wardId: ward.id }]);
    expect(drainLocalEvents(local)).toContainEqual(expect.objectContaining({ type: "player-hit", blocked: true, amount: 0 }));
  });

  it.each(["vuong-vo-xe", "nham-vien-throw-heart", "thiet-giap-tru-ram"])("chooses the visible ward over offense when %s leaves enough typing time", (def) => {
    const header = survivalHeader({ seed: 1, preset: "balanced", bot: "standard", policy: "stand" });
    const world = createWorld(stage, header.seed, header);
    const local = createLocal(0, stage, world.gPm, "survival");
    for (let i = 0; i < 311; i += 1) stepMatch(world, local, [], i === 0 ? [{ type: "start" }] : []);
    const ward = world.words.live.find((w) => w.slot === 3 && w.state === "ready")!;
    expect(ward).toBeDefined();
    world.telegraphs.active.push({ id: 999, def, source: null, from: { x: local.x - mToU(5), z: local.z }, to: { x: local.x + mToU(1), z: local.z }, reachU: mToU(6), widthU: mToU(6), startTick: world.tick, strikeTick: world.tick + 600, cancelled: false });
    expect(chooseWord(world, 0)).toBe(ward);
    world.telegraphs.active[0]!.cancelled = true;
    expect(chooseWord(world, 0)).not.toBe(ward);
    world.telegraphs.active[0]!.cancelled = false;
    world.telegraphs.active[0]!.strikeTick = world.tick + 1;
    expect(chooseWord(world, 0)).not.toBe(ward);
  });

  it.each(["survival", "heart"] as const)("caps an early posture break only in %s", (mode) => {
    const header = testHeader({ mode });
    const world = createWorld(stage, header.seed, header);
    const beast = spawnBeast(world, "nham-vien", "A", { wave: 1, x: mToU(4), z: 0, elite: "thiet-bi" });
    world.phase = "wave";
    world.tick = 202;
    const want = msToTicks(POSTURE.brokenMs);
    const allowance = holdAllowance(world, beast, want);
    postureHit(world, beast, 1000, "slot2");
    const duration = beast.posture!.brokenUntil - world.tick;
    expect(duration).toBe(mode === "survival" ? allowance : want);
    for (let i = 1; i < duration; i += 1) { world.tick += 1; stepBeasts(world); }
    if (mode === "survival") expect(beast.hardTicks * 100).toBeLessThanOrEqual(35 * (world.tick - beast.bornAt));
  });
});
