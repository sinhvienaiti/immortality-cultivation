// S5 uses the real sim, local damage, event queue, words and replay pipeline; no mocks.
import { describe, expect, it } from "vitest";
import { matchRulesHash } from "../../src/app/app";
import { createMatchRunner } from "../../src/app/match";
import { BEASTS, GENERALS } from "../../src/content/data/beasts";
import { BOSSES } from "../../src/content/data/boss";
import { CONSUMABLE_DEFS } from "../../src/content/data/consumables";
import { SHOP_ITEMS } from "../../src/content/data/economy";
import { ELITE_TRAITS } from "../../src/content/data/elites";
import { MECHANISM_DEFS } from "../../src/content/data/mechanisms";
import { SCHOOL_KIEM, TAM_PHAP } from "../../src/content/data/school-kiem";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { TELEGRAPHS } from "../../src/content/data/telegraphs";
import { RULES, SURVIVAL, contentHash, gPm, matchMode } from "../../src/content/rules";
import type { BeastState, EventOf, Grade, ReplayEntry, ReplayHeader, SimCommand, SpeciesId, StageDef } from "../../src/content/types";
import { createLocal, drainLocalEvents, stepLocal } from "../../src/local/index";
import { emit, type EventBody } from "../../src/sim/events";
import { dist, mToU, mmToU, msToTicks, mulDiv } from "../../src/sim/fixed";
import { HASH_SKIP, LOCAL_HASH_SKIP, hashedFloats, hashLocalHex, hashWorldHex } from "../../src/sim/hash";
import { beastDamage } from "../../src/sim/pressure";
import { spawnBeast } from "../../src/sim/spawn";
import { survivalTelegraphDef } from "../../src/sim/survival-strike";
import { createWorld, runLog, stepMatch } from "../../src/sim/world";
import { testHeader } from "../local/fakes";

function setup(header: ReplayHeader = testHeader({ mode: "survival" }), matchStage: StageDef = stage) {
  const world = createWorld(matchStage, header.seed, header);
  const local = createLocal(header.seats[0]!.seat, matchStage, world.gPm, matchMode(header));
  return { world, local };
}
type Match = ReturnType<typeof setup>;

function beastAt(match: Match, species: SpeciesId, xM: number, zM = 0, cluster = -1): BeastState {
  const { world, local } = match;
  return spawnBeast(world, species, "A", { wave: 1, x: local.x + mToU(xM), z: local.z + mToU(zM), cluster });
}

function advance(match: Match, ticks: number): void {
  for (let i = 0; i < ticks; i += 1) stepMatch(match.world, match.local, [], []);
}

/** Publish contract events through the real world queue and let stepMatch consume them once. */
function publish(match: Match, events: EventBody[]): void {
  for (const event of events) emit(match.world, event);
  match.world.events.endTick?.();
  match.world.tick += 1;
  stepMatch(match.world, match.local, [], []);
}

const grade = (value: Grade, seat = 0): EventBody => ({ type: "word-complete", seat, word: 0, slot: 2, wordId: "example", text: "example", grade: value,
  errors: 0, wrongKeys: 0, keyTicks: 60, responseMs: 1000, activity: "typing-skill", scored: false, hintUsed: false, channel: "typing" });
const phase = (wave: number, value: EventOf<"phase">["phase"] = "wave"): EventBody => ({ type: "phase", phase: value, wave, endsAtTick: -1 });

describe("survival hero strikes (S5)", () => {
  it("limits six settled wolves over five seconds to melee hits at least 18 ticks apart", () => {
    const match = setup();
    match.local.autoNext = 1_000_000;
    const xs = [1_000_000, 500_000, -500_000, -1_000_000, -500_000, 500_000];
    const zs = [0, 866_025, 866_025, 0, -866_025, -866_025];
    for (let s = 0; s < 6; s += 1) {
      const b = beastAt(match, "phong-lang", 0);
      b.x += Math.round(xs[s]! * mmToU(1400) / 1_000_000);
      b.z += Math.round(zs[s]! * mmToU(1400) / 1_000_000);
    }
    const hits: EventOf<"hero-strike">[] = [];
    for (let tick = 0; tick < 300; tick += 1) {
      advance(match, 1);
      hits.push(...match.world.events.drain().filter((e) => e.type === "hero-strike"));
    }
    expect(match.world.beasts.list.every((b) => b.mode === "bite")).toBe(true);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.length).toBeLessThanOrEqual(Math.floor(5000 / SURVIVAL.hero.meleeGapMs) + 1);
    for (let i = 1; i < hits.length; i += 1) expect(hits[i]!.tick - hits[i - 1]!.tick).toBeGreaterThanOrEqual(18);
    expect(hits.every((e) => e.kind === "melee" && e.hp === 14 && e.seat === 0 && e.species === "phong-lang")).toBe(true);
    expect(match.world.beasts.list.every((b) => b.attackAt === -1)).toBe(true);
  });

  it("drops a gap-blocked bite and advances that cell's cadence instead of queuing it", () => {
    const match = setup();
    match.local.autoNext = 1_000_000;
    const a = beastAt(match, "phong-lang", 1.4);
    const b = beastAt(match, "phong-lang", -1.4);
    advance(match, 1);
    const { world } = match;
    const sa = world.survival!.claims[a.slot]!.slot;
    const sb = world.survival!.claims[b.slot]!.slot;
    const times = world.survival!.biteAt[0]!;
    times[sa] = world.tick;
    times[sb] = world.tick + 17;
    const first = world.tick;
    world.events.drain();
    advance(match, 18);
    const hits = world.events.drain().filter((e) => e.type === "hero-strike");
    expect(hits.map((e) => e.tick)).toEqual([first]);
    expect(times[sb]).toBe(first + 17 + msToTicks(SURVIVAL.beasts.phongLang.biteMs));
    // Exactly 18 ticks is eligible; the blocked hit did not move the hero's last-hit tick.
    times[sb] = world.tick;
    advance(match, 1);
    expect(world.events.drain().filter((e) => e.type === "hero-strike")).toHaveLength(1);
  });

  it("uses one six-HP bite per occupied swarm cell, regardless of member count", () => {
    const match = setup();
    match.local.autoNext = 1_000_000;
    for (let i = 0; i < 12; i += 1) beastAt(match, "thach-thu", 2 + i * 0.01, 0, 42);
    advance(match, 300);
    const { world } = match;
    const cells = world.survival!.slots[0]!.flatMap((serial, slot) => serial < 0 ? [] : [slot]);
    expect(cells).toHaveLength(2);
    expect(world.beasts.list.every((b) => b.mode === "bite")).toBe(true);
    world.survival!.lastMeleeTick[0] = -1_000_000;
    world.survival!.biteAt[0]![cells[0]!] = world.tick;
    world.survival!.biteAt[0]![cells[1]!] = world.tick + 18;
    world.events.drain();
    advance(match, 120);
    const hits = world.events.drain().filter((e) => e.type === "hero-strike");
    expect(hits).toHaveLength(4);
    expect(hits.every((e) => e.hp === 6 && world.survival!.slots[0]!.includes(e.source.serial))).toBe(true);
    expect(world.beasts.list.every((b) => b.attackAt === -1)).toBe(true);
  });

  it("scales bites in sim, then pays shields before HP with no survival barrier discount", () => {
    const match = setup(testHeader({ mode: "survival", preset: "challenge" }), { ...stage, realm: 1 });
    match.local.autoNext = 1_000_000;
    match.local.shield = 5;
    match.local.shieldUntil = 1_000_000;
    beastAt(match, "phong-lang", 1.4);
    advance(match, 74);
    const hits = match.world.events.drain().filter((e) => e.type === "hero-strike");
    expect(hits).toHaveLength(1);
    expect(hits[0]!.hp).toBe(beastDamage(match.world, 14));
    expect(hits[0]!.hp).toBe(19); // round(round(14 × 1.12) × 1.2).
    expect(match.local.shield).toBe(0);
    expect(match.local.hp).toBe(match.local.hpMax - (hits[0]!.hp - 5));
    expect(drainLocalEvents(match.local)).toContainEqual(expect.objectContaining({ type: "player-hit", amount: match.local.hpMax - match.local.hp, blocked: false }));
  });

  it.each(["held", "broken"] as const)("does not bite while %s", (control) => {
    const match = setup();
    match.local.autoNext = 1_000_000;
    const b = beastAt(match, "phong-lang", 1.4);
    advance(match, 1);
    if (control === "held") b.hardUntil = match.world.tick + 150;
    else b.posture = { value: 0, max: 40, brokenUntil: match.world.tick + 150, immuneUntil: -1 };
    match.world.events.drain();
    advance(match, 140);
    expect(match.world.events.drain().filter((e) => e.type === "hero-strike")).toEqual([]);
    expect(match.local.hp).toBe(match.local.hpMax);
  });

  it("keeps a telegraphed hit one tick after a bite, inside the shared melee gap", () => {
    const match = setup();
    match.local.autoNext = 1_000_000;
    const wolf = beastAt(match, "phong-lang", 1.4);
    beastAt(match, "hoa-nha", 0, -3);
    advance(match, 1);
    const attack = match.world.telegraphs.active[0]!;
    expect(attack.def).toBe("hoa-nha-dive-heart");
    const slot = match.world.survival!.claims[wolf.slot]!.slot;
    match.world.survival!.biteAt[0]![slot] = attack.strikeTick - 1;
    advance(match, attack.strikeTick + 2 - match.world.tick);
    const hits = drainLocalEvents(match.local).filter((e) => e.type === "player-hit");
    expect(hits.map((e) => e.amount)).toEqual([14, 30]);
    expect(hits[1]!.tick - hits[0]!.tick).toBe(1);
    expect(match.local.hp).toBe(956);
  });

  it.each([
    ["hoa-nha", 0, -3, "hoa-nha-dive-heart", 30, 1500],
    ["nham-vien", -10, 0, "nham-vien-throw-heart", 10, 2000],
    ["thiet-giap-tru", -5, 0, "thiet-giap-tru-ram", 60, 0],
  ] as const)("starts %s at the hero without a legacy target, hits once and never damages formation", (species, x, z, id, hp, radius) => {
    const match = setup();
    match.local.autoNext = 1_000_000;
    const b = beastAt(match, species, x, z);
    const before = { x: match.local.x, z: match.local.z };
    const heart = match.world.formation.heart;
    // A pillar and a ward do not stop the sim's survival resolution; S6's ward follows its owner.
    const pillar = match.world.formation.pillars[0]!;
    match.world.formation.pillars[0] = { ...pillar, at: { x: before.x + mToU(x / 2), z: before.z + mToU(z / 2) } };
    if (species === "thiet-giap-tru") match.world.wards.list.push({ id: 99, seat: 0,
      originU: { x: before.x - mToU(3), z: before.z }, radiusU: mToU(0.5), charges: 2, untilTick: 1000 });
    advance(match, 1);
    const attack = match.world.telegraphs.active.find((t) => t.source?.serial === b.serial)!;
    expect(attack.def).toBe(id);
    expect(b.target).toBeNull();
    const def = survivalTelegraphDef(id);
    expect(def.id).toBe(id);
    expect(def.strike).toMatchObject({ formation: 0, formationPm: 0, playerHp: hp });
    if (radius > 0) expect(attack.reachU).toBe(mmToU(radius));
    else {
      expect(attack.to.x).toBeGreaterThan(before.x);
      expect(def.strike.knockMm).toBe(SURVIVAL.beasts.thietGiapTru.knockMm);
    }
    b.attackAt = 1_000_000;
    // Read the strike locally, but do not let the beast move away from the line end yet.
    advance(match, attack.strikeTick - match.world.tick + 1);
    expect(match.world.events.lastTick()).toContainEqual(expect.objectContaining({ type: "telegraph", stage: "strike", def: id }));
    if (species === "thiet-giap-tru") {
      expect({ x: b.x, z: b.z }).toEqual(attack.to);
      expect(match.world.wards.list.find((w) => w.id === 99)!.charges).toBe(2);
    }
    advance(match, 1);
    expect(match.local.hp).toBe(match.local.hpMax - (species === "thiet-giap-tru" ? 0 : hp));
    expect(match.world.formation.heart).toBe(heart);
    expect(match.world.stats.heartLost).toBe(0);
    expect(match.world.formation.nodes.every((n) => n.capturedBy === null)).toBe(true);
    if (species === "thiet-giap-tru") {
      expect(dist(match.local.x, match.local.z, before.x, before.z)).toBe(0);
      expect(match.world.wards.list.find((w) => w.id === 99)!.charges).toBe(1);
    }
  });

  it.each(["hoa-nha", "nham-vien", "thiet-giap-tru"] as const)("locks %s to the hero's warning-start position and allows walking out", (species) => {
    const match = setup();
    match.local.autoNext = 1_000_000;
    const b = beastAt(match, species, species === "nham-vien" ? -10 : -3);
    advance(match, 1);
    const attack = match.world.telegraphs.active[0]!;
    const from = { ...attack.from };
    const to = { ...attack.to };
    b.attackAt = 1_000_000;
    // Move perpendicular to the ram; rings keep their original centre too.
    advanceWithArrows(match, attack.strikeTick - match.world.tick + 2);
    expect(attack.from).toEqual(from);
    expect(attack.to).toEqual(to);
    expect(match.local.hp).toBe(match.local.hpMax);
  });

  it("cancels a controlled survival telegraph at resolution", () => {
    const match = setup();
    const b = beastAt(match, "hoa-nha", 0, -3);
    match.local.autoNext = 1_000_000;
    advance(match, 1);
    const attack = match.world.telegraphs.active[0]!;
    b.hardUntil = attack.strikeTick + 5;
    advance(match, attack.strikeTick - match.world.tick + 2);
    const events = match.world.events.drain().filter((e) => e.type === "telegraph");
    expect(events.some((e) => e.stage === "cancel" && e.id === attack.id)).toBe(true);
    expect(events.some((e) => e.stage === "strike")).toBe(false);
    expect(match.local.hp).toBe(match.local.hpMax);
  });

  it.each([0, 1, 3])("starts survival at 1000 × g(K%d), heart at 600 × g(K), and app passes mode", (realm) => {
    const g = gPm(realm);
    expect(createLocal(0, stage, g, "survival").hp).toBe(mulDiv(1000, g, 1000));
    for (const mode of [undefined, "heart"] as const) {
      const local = createLocal(0, stage, g, mode);
      expect(local.hp).toBe(mulDiv(600, g, 1000));
      expect("survival" in local).toBe(false);
    }
    const runner = createMatchRunner(testHeader({ mode: "survival" }), { ...stage, realm });
    expect(runner.local.hpMax).toBe(mulDiv(1000, g, 1000));
    expect(runner.local.survival).toBeDefined();
  });

  it("has no innate heal: clean words and breaks heal nothing by default (owner 24/11)", () => {
    const match = setup();
    match.local.hp = 200;
    publish(match, [phase(1), grade("flash"), grade("perfect"), grade("good"), phase(1, "break")]);
    expect(match.local.hp).toBe(200);
    expect(match.local.survival).toMatchObject({ healPerCleanWordPm: 0, breakHealPm: 0, cleanWordHealedHp: 0 });
  });

  it("with a heal modifier: 30 clean words heal exactly the 10-percent wave cap; ignores ok, sloppy and other seats", () => {
    const match = setup();
    match.local.survival!.healPerCleanWordPm = 5;
    match.local.survival!.breakHealPm = 300;
    match.local.hp = 200;
    publish(match, [phase(1), ...Array.from({ length: 30 }, (_, i) => grade((["flash", "perfect", "good"] as const)[i % 3]!))]);
    expect(match.local.hp).toBe(300);
    expect(match.local.survival).toMatchObject({ wave: 1, cleanWordHealPm: 100, cleanWordHealedHp: 100 });
    publish(match, [grade("ok"), grade("sloppy"), grade("good", 1)]);
    expect(match.local.hp).toBe(300);
    publish(match, [phase(1, "break"), phase(1, "lull"), phase(1, "boss"), grade("good")]);
    expect(match.local.hp).toBe(400); // All card healing, including the break, shares the 20% cap.
    expect(match.local.survival!.cleanWordHealPm).toBe(100);
    publish(match, [phase(2, "warning")]);
    expect(match.local.survival).toMatchObject({ wave: 2, cleanWordHealPm: 0, cleanWordHealedHp: 0 });
    publish(match, [grade("ok"), grade("sloppy"), grade("flash", 1)]);
    expect(match.local.hp).toBe(400);
    expect(match.local.survival!.cleanWordHealPm).toBe(0);
    publish(match, [grade("good")]);
    expect(match.local.hp).toBe(405);
    expect(match.local.survival!.cleanWordHealedHp).toBe(5);
  });

  it("reads the same completed-word tick once even if the app asks for another local step", () => {
    const match = setup();
    match.local.survival!.healPerCleanWordPm = 5;
    match.local.survival!.breakHealPm = 300;
    match.local.hp = 200;
    emit(match.world, grade("perfect"));
    match.world.events.endTick?.();
    match.world.tick += 1;
    stepLocal(match.local, match.world, []);
    stepLocal(match.local, match.world, []);
    expect(match.local.hp).toBe(205);
    expect(match.local.survival!.cleanWordHealedHp).toBe(5);
  });

  it("clips accumulated clean-word HP to a strict 10 percent and does not heal a defeated hero", () => {
    const match = setup();
    match.local.survival!.healPerCleanWordPm = 5;
    match.local.survival!.breakHealPm = 300;
    match.local.hpMax = 1120;
    match.local.hp = 100;
    publish(match, [phase(1), grade("perfect")]);
    expect(match.local.hp).toBe(105); // The 0.6 HP remainder stays in the fixed-point accumulator.
    publish(match, Array.from({ length: 29 }, () => grade("good")));
    expect(match.local.hp).toBe(212);
    expect(match.local.survival!.cleanWordHealedHp).toBe(112);
    match.world.phase = "defeat";
    publish(match, [phase(2), grade("flash"), phase(2, "break")]);
    expect(match.local.hp).toBe(212);
  });

  it("kills a solo hero on the next sim tick without formation damage or a later player-up", () => {
    const match = setup();
    match.local.autoNext = 1_000_000;
    const b = beastAt(match, "phong-lang", 1.4);
    advance(match, 1);
    match.local.hp = 1;
    const heart = match.world.formation.heart;
    const slot = match.world.survival!.claims[b.slot]!.slot;
    match.world.survival!.biteAt[0]![slot] = match.world.tick;
    advance(match, 1);
    const biteTick = match.world.events.lastTick().find((e) => e.type === "hero-strike")!.tick;
    expect(match.world.phase).toBe("prep");
    advance(match, 1);
    expect(match.local.hp).toBe(0);
    expect(match.local.down).toBe(true);
    expect(match.world.phase).toBe("defeat");
    expect(match.world.events.lastTick()).toContainEqual(expect.objectContaining({ type: "defeat", tick: biteTick + 1 }));
    expect(match.world.events.lastTick()).toContainEqual(expect.objectContaining({ type: "phase", phase: "defeat", tick: biteTick + 1 }));
    expect(match.world.formation.heart).toBe(heart);
    expect(match.world.stats.heartLost).toBe(0);
    expect(match.world.seats[0]!.downUntil).toBe(-1);
    expect(match.world.survival!.heroDown).toBe(true);
    advance(match, 600);
    publish(match, [grade("good"), phase(1, "break")]);
    expect(match.local.hp).toBe(0);
    expect(match.local.down).toBe(true);
    expect(drainLocalEvents(match.local).some((e) => e.type === "player-up")).toBe(false);
  });

  it.each([1, 2, 3, 4, 5])("idle balanced seed %s loses before wave three ends, through direct stepMatch", (seed) => {
    const match = setup(testHeader({ mode: "survival", seed }));
    while (match.world.tick < 36_000 && match.world.phase !== "defeat" && match.world.waves.endedThrough < 3) {
      stepMatch(match.world, match.local, [], match.world.tick === 0 ? [{ type: "start" }] : []);
      match.world.events.drain();
      drainLocalEvents(match.local);
    }
    console.info(`S5 IDLE seed=${seed} tick=${match.world.tick} wave=${match.world.waves.index} phase=${match.world.phase}`);
    expect(match.world.phase).toBe("defeat");
    expect(match.world.waves.endedThrough).toBeLessThan(3);
    expect(match.local.hp).toBe(0);
    expect(match.world.stats.keys).toBe(0);
  });

  it("replays real grades, strikes, defeat and 600 later ticks with both hashes identical and no revival", () => {
    const header = testHeader({ mode: "survival", seed: 1, deck: ["apple", "beacon", "cloud", "dream", "eagle", "flame", "grace", "heart"].map((text) => ({
      wordId: text, text, group: "known", mastery: 0, recalls: 0, assumed: true,
    })) });
    const match = setup(header);
    const log: ReplayEntry[] = [];
    let defeatTick = -1;
    let completed = false;
    let cleanGrades = 0;
    let hits = 0;
    let ups = 0;
    while (match.world.tick < 6000 && (defeatTick < 0 || match.world.tick < defeatTick + 600)) {
      const { world, local } = match;
      const commands: SimCommand[] = world.tick === 0 ? [{ type: "start" }] : [];
      if (!completed && world.tick % 6 === 0) {
        const seat = world.words.seats[0]!;
        const word = seat.locked >= 0 ? world.words.live[seat.locked] : world.words.live.find((w) => w.state === "ready");
        if (word) commands.push({ type: "key", seat: 0, letter: word.text.charCodeAt(word.typed) - 97,
          ms: world.tick * 17, origin: { x: local.x, z: local.z }, aim: null });
      }
      stepMatch(world, local, [], commands, log);
      for (const event of world.events.drain()) if (event.type === "grade") {
        completed = true;
        if (["flash", "perfect", "good"].includes(event.grade)) cleanGrades += 1;
      }
      for (const event of drainLocalEvents(local)) {
        if (event.type === "player-hit") hits += 1;
        if (event.type === "player-up") ups += 1;
      }
      if (world.phase === "defeat" && defeatTick < 0) defeatTick = world.tick;
    }
    expect(cleanGrades).toBeGreaterThan(0);
    expect(hits).toBeGreaterThan(0);
    expect(defeatTick).toBeGreaterThan(0);
    expect(ups).toBe(0);
    const replay = runLog(header, log, match.world.tick);
    expect(hashWorldHex(replay.world)).toBe(hashWorldHex(match.world));
    expect(hashLocalHex(replay.local)).toBe(hashLocalHex(match.local));
    expect(replay.local.hp).toBe(0);
    expect(replay.local.down).toBe(true);
    expect(replay.world.phase).toBe("defeat");
    expect(replay.world.survival).toEqual(match.world.survival);
    expect(hashedFloats(replay.world, HASH_SKIP)).toEqual([]);
    expect(hashedFloats(replay.local, LOCAL_HASH_SKIP)).toEqual([]);
  });

  it.each([undefined, "heart"] as const)("keeps the pre-S5 600-tick heart hashes, mode %s", (mode) => {
    const match = setup(mode ? testHeader({ mode }) : testHeader());
    for (let tick = 0; tick < 600; tick += 1) stepMatch(match.world, match.local, [], tick === 0 ? [{ type: "start" }] : []);
    expect(hashWorldHex(match.world)).toBe("55120f8a");
    expect(hashLocalHex(match.local)).toBe("2d5a4c76");
    expect("survival" in match.world).toBe(false);
    expect("survival" in match.local).toBe(false);
    expect(match.world.events.drain().some((e) => e.type === "hero-strike")).toBe(false);
  });

  it("keeps heart rules hashing exactly the legacy tables, with no telegraph mutation", () => {
    const legacy = [RULES, stage, BEASTS, GENERALS, ELITE_TRAITS, BOSSES, TELEGRAPHS, SCHOOL_KIEM, TAM_PHAP, MECHANISM_DEFS, CONSUMABLE_DEFS, SHOP_ITEMS];
    const before = contentHash([TELEGRAPHS]);
    for (const id of Object.keys(TELEGRAPHS)) survivalTelegraphDef(id);
    expect(contentHash([TELEGRAPHS])).toBe(before);
    expect(TELEGRAPHS["thiet-giap-tru-ram"]!.strike.playerHp).toBe(0);
    expect(matchRulesHash(stage)).toBe(contentHash(legacy));
    expect(matchRulesHash(stage, { mode: "heart" })).toBe(contentHash(legacy));
  });
});

function advanceWithArrows(match: Match, ticks: number): void {
  for (let i = 0; i < ticks; i += 1) stepMatch(match.world, match.local, i === 0 ? [{ type: "arrows", mask: 1 }] : [], []);
}
