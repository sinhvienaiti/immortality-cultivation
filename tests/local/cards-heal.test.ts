import { describe, expect, it } from "vitest";
import type { CardId, EventOf, Grade } from "../../src/content/types";
import { createLocal, drainLocalCommands, stepLocal } from "../../src/local/index";
import { healCard, onCardLifesteal, onCardWordLocal, shieldCard } from "../../src/local/cards";
import { damagePlayer } from "../../src/local/zones";
import { stepConsumableEffects } from "../../src/local/consumables";
import { emit, type EventBody } from "../../src/sim/events";
import { HASH_SKIP, LOCAL_HASH_SKIP, hashedFloats, hashLocalHex, hashWorldHex } from "../../src/sim/hash";
import { applyCommand, runLog, stepMatch } from "../../src/sim/world";
import { makeWorld } from "../sim/combat-fixture";

function setup(ids: CardId[] = [], hpMax = 1000) {
  const m = makeWorld({ mode: "survival" });
  m.world.cards!.owned.push(...ids);
  const local = createLocal(0, m.world.stage, m.world.gPm, "survival");
  local.hpMax = hpMax; local.hp = 100; local.autoNext = 1_000_000;
  return { ...m, local };
}
type Match = ReturnType<typeof setup>;
function word(slot: EventOf<"word-complete">["slot"] = 2, grade: Grade = "good", seat = 0): EventOf<"word-complete"> {
  return { type: "word-complete", tick: 0, seat, word: 0, wordId: "example", text: "example", slot, wrongKeys: 0, errors: 0, grade,
    keyTicks: 60, responseMs: 1000, activity: "typing-skill", scored: false, hintUsed: false, channel: "typing" };
}
function publish(m: Match, events: EventBody[], tick = m.world.tick) {
  m.world.tick = tick;
  for (const e of events) emit(m.world, e);
  m.world.events.endTick?.(); m.world.tick += 1;
  stepLocal(m.local, m.world, []);
}
function life(m: Match, damage: number, tick: number) {
  onCardLifesteal(m.local, m.world, { type: "card-lifesteal", tick, seat: 0, damage });
}

describe("C4 card healing and shields", () => {
  it("#25 is installed by card-pick, heals from word-complete once, not grade; exact 120 permille wave cap", () => {
    const m = setup(["jade-dew"]);
    publish(m, [{ type: "card-pick", seat: 0, pick: 1, id: "jade-dew", wordId: "example" }]);
    expect(m.local.survival!.healPerCleanWordPm).toBe(4);
    publish(m, [{ type: "grade", seat: 0, word: 0, grade: "flash", mqPm: 1000 }]);
    expect(m.local.hp).toBe(100);
    publish(m, [word()]); stepLocal(m.local, m.world, []);
    expect(m.local.hp).toBe(104);
    publish(m, Array.from({ length: 50 }, () => word()));
    expect(m.local.hp).toBe(220);
    expect(m.local.survival!.cleanWordHealPm).toBe(120);
    expect(m.local.survival!.cards!.healX10000).toBe(1_200_000);
  });

  it.each([1, null, undefined] as const)("slot %s does not trigger Jade Dew", (slot) => {
    const m = setup(["jade-dew"]); m.local.survival!.healPerCleanWordPm = 4;
    onCardWordLocal(m.local, m.world, { ...word(), slot });
    expect(m.local.hp).toBe(100);
  });
  it.each(["ok", "sloppy"] as Grade[])("%s is not clean, and another seat cannot heal", (grade) => {
    const m = setup(["jade-dew"]); m.local.survival!.healPerCleanWordPm = 4;
    onCardWordLocal(m.local, m.world, word(2, grade));
    onCardWordLocal(m.local, m.world, word(2, "good", 1));
    expect(m.local.hp).toBe(100);
  });

  it.each([[false, 200], [true, 300]] as const)("all card heals share the exact total ceiling (Blood Ink=%s)", (ink, cap) => {
    const m = setup(["jade-dew", "blood-drinker", ...(ink ? ["blood-ink"] as CardId[] : [])]);
    m.local.survival!.healPerCleanWordPm = 4;
    for (let i = 0; i < 30; i++) onCardWordLocal(m.local, m.world, word());
    for (let i = 0; i < 30; i++) life(m, 100_000, i * 60);
    expect(m.local.survival!.cards!.healX10000).toBe(cap * 10_000);
    const before = m.local.hp;
    life(m, 100_000, 2000);
    expect(m.local.hp).toBe(before);
    expect(m.local.survival!.cards!.lifeX10000).toBe((cap - 120) * 10_000);
  });

  it.each([[false, 1_500_000, 150], [true, 2_250_000, 225]] as const)("keeps 1.5%% / 2.25%% fractions at ×10000 (ink=%s)", (ink, expectedX, expectedHp) => {
    const m = setup(["blood-drinker", ...(ink ? ["blood-ink"] as CardId[] : [])], 10_000);
    for (let i = 0; i < 10_000; i++) life(m, 1, Math.floor(i / 400) * 60);
    expect(m.local.survival!.cards!.lifeX10000).toBe(expectedX);
    expect(m.local.hp).toBe(100 + expectedHp);
    expect(hashedFloats(m.local, LOCAL_HASH_SKIP)).toEqual([]);
  });

  it("lifesteal has an exact 10 permille/s and 180 permille/wave cap", () => {
    const m = setup(["blood-drinker"]);
    life(m, 1_000_000, 0); life(m, 1_000_000, 59);
    expect(m.local.hp).toBe(110);
    life(m, 1_000_000, 60); expect(m.local.hp).toBe(120);
    for (let i = 2; i < 25; i++) life(m, 1_000_000, i * 60);
    expect(m.local.hp).toBe(280);
    expect(m.local.survival!.cards!.lifeX10000).toBe(1_800_000);
  });

  it("rest healing also uses the total card budget", () => {
    const m = setup(["rest-pavilion"]); m.local.survival!.breakHealPm = 250;
    publish(m, [{ type: "phase", phase: "break", wave: 0, endsAtTick: 1000 }]);
    expect(m.local.hp).toBe(300);
    expect(m.local.survival!.cards!.healX10000).toBe(2_000_000);
  });

  it("#35 charges every word, including slot 1; cannot resurrect a dead/defeated player", () => {
    const m = setup(["blood-ink", "jade-dew"]); m.local.survival!.healPerCleanWordPm = 4;
    onCardWordLocal(m.local, m.world, word(1)); expect(m.local.hp).toBe(98);
    onCardWordLocal(m.local, m.world, word()); expect(m.local.hp).toBe(100);
    m.local.hp = 2;
    publish(m, [word()]); expect(m.local.hp).toBe(0); expect(m.local.down).toBe(true);
    life(m, 1000, 100); expect(m.local.hp).toBe(0);
  });

  it("#37 accounts for overheal in total and converts half, retaining half-shield fractions", () => {
    const m = setup(["eternal-flow", "jade-dew"]); m.local.hp = 999;
    healCard(m.local, m.world, 20_000, "jade-dew");
    expect(m.local.hp).toBe(1000); expect(m.local.shield).toBe(0);
    healCard(m.local, m.world, 10_000, "jade-dew"); expect(m.local.shield).toBe(1);
    healCard(m.local, m.world, 10_000_000, "jade-dew");
    expect(m.local.survival!.cards!.healX10000).toBe(2_000_000);
    expect(m.local.shield).toBe(99);
  });

  it("shields share 150 permille per wave even after damage/expiry; rhythm has a 45 permille active cap", () => {
    const m = setup(["rhythm-step", "unbroken-barrier"]);
    for (let i = 0; i < 5; i++) shieldCard(m.local, m.world, 15, 180, "rhythm-step");
    expect(m.local.shield).toBe(45);
    shieldCard(m.local, m.world, 100, 0, "unbroken-barrier");
    expect(m.local.shield).toBe(145);
    damagePlayer(m.local, 140); expect(m.local.shield).toBe(5);
    shieldCard(m.local, m.world, 50, 0, "unbroken-barrier");
    expect(m.local.shield).toBe(10);
    expect(m.local.survival!.cards!.shieldGranted).toBe(150);
  });

  it("#28 triggers strictly below 25%, once a wave, lasts 240 ticks, and shares the shield cap", () => {
    const m = setup(["golden-body-seal"]); m.local.hp = 250;
    stepLocal(m.local, m.world, []); expect(m.local.shield).toBe(0);
    m.local.hp = 249; stepLocal(m.local, m.world, []); expect(m.local.shield).toBe(120);
    m.world.tick = 239; stepLocal(m.local, m.world, []); expect(m.local.shield).toBe(120);
    m.world.tick = 240; stepLocal(m.local, m.world, []); expect(m.local.shield).toBe(0);
    m.world.tick = 241; stepLocal(m.local, m.world, []); expect(m.local.shield).toBe(0);
    publish(m, [{ type: "phase", phase: "wave", wave: 1, endsAtTick: -1 }]);
    expect(m.local.shield).toBe(120);
  });

  it("card shield expiry leaves the consumable shield and local shield mirror replays as a command", () => {
    const m = setup(["rhythm-step", "eternal-flow"]);
    m.local.shield = 200; m.local.shieldUntil = 480;
    shieldCard(m.local, m.world, 15, 180, "rhythm-step");
    stepLocal(m.local, m.world, []);
    const commands = drainLocalCommands(m.local);
    expect(commands).toContainEqual({ type: "card-shield", seat: 0, active: true });
    commands.forEach((c) => applyCommand(m.world, c)); expect(m.world.cards!.counters.shield).toBe(1);
    m.world.tick = 180; stepLocal(m.local, m.world, []); expect(m.local.shield).toBe(200);
    m.world.tick = 480; stepLocal(m.local, m.world, []); expect(m.local.shield).toBe(0);
    expect(drainLocalCommands(m.local)).toContainEqual({ type: "card-shield", seat: 0, active: false });
    stepConsumableEffects(m.local); expect(m.local.shield).toBe(0);
  });

  it("expired card shields cannot absorb a strike at their exact end tick", () => {
    const m = setup(["rhythm-step"]); m.local.hp = 500;
    shieldCard(m.local, m.world, 15, 180, "rhythm-step");
    publish(m, [{ type: "hero-strike", seat: 0, hp: 20, source: { slot: 0, serial: 1 }, species: "phong-lang", kind: "melee" }], 179);
    expect(m.local.hp).toBe(480); expect(m.local.shield).toBe(0);
  });

  it.each([800, 1120])("uses current maximum HP %i for all permille budgets and preserves fractional caps", (hpMax) => {
    const m = setup(["jade-dew", "blood-drinker"] , hpMax);
    m.local.survival!.healPerCleanWordPm = 4;
    for (let i = 0; i < 50; i++) onCardWordLocal(m.local, m.world, word());
    for (let i = 0; i < 30; i++) life(m, 100_000, i * 60);
    expect(m.local.survival!.cards!.jadeX10000).toBe(hpMax * 120 * 10);
    expect(m.local.survival!.cards!.healX10000).toBe(hpMax * 200 * 10);
    expect(m.local.hp).toBe(100 + Math.floor(hpMax * 200 / 1000));
  });

  it("every new budget and fractional remainder affects hashLocal; world/local replay remains deterministic", () => {
    const a = setup(["blood-drinker"]);
    const before = hashLocalHex(a.local); life(a, 1, 0);
    expect(hashLocalHex(a.local)).not.toBe(before);
    const header = a.world.header;
    const first = runLog(header, [], 0);
    const log: Parameters<typeof runLog>[1][number][] = [];
    for (let i = 0; i < 300; i++) stepMatch(first.world, first.local, i === 30 ? [{ type: "arrows", mask: 8 }] : [], i === 0 ? [{ type: "start" }] : [], log);
    const replay = runLog(header, log, 300);
    expect(hashWorldHex(replay.world)).toBe(hashWorldHex(first.world));
    expect(hashLocalHex(replay.local)).toBe(hashLocalHex(first.local));
    expect(hashedFloats(replay.world, HASH_SKIP)).toEqual([]);
  });
});
