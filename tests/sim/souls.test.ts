import { describe, expect, it } from "vitest";
import { chooseWord, rebuildSurvival, runSurvival, soulHand, survivalHeader } from "../../scripts/balance/survival-bot";
import { optionsFromUrl } from "../../src/app/app";
import { trackEffort } from "../../src/app/mastery";
import { createMatchRunner, replayCheck } from "../../src/app/match";
import { loadReplays, saveReplay } from "../../src/app/replay-store";
import { DEFAULT_SKILLS, PRIORITY_SLOTS, skillIn } from "../../src/content/data/skill-registry";
import { SOULS, soulCost, soulSwordPm } from "../../src/content/data/souls";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { matchRulesHash } from "../../src/content/match-rules";
import type { DeckWord, ReplayHeader, SimCommand, SkillSet, World } from "../../src/content/types";
import { createLocal } from "../../src/local";
import { stepAuto } from "../../src/local/auto";
import { mmToU } from "../../src/sim/fixed";
import { hashLocalHex, hashWorldHex, hashedFloats, HASH_SKIP } from "../../src/sim/hash";
import { createPosture } from "../../src/sim/posture";
import { stepSkills } from "../../src/sim/skills";
import { addBeast, advance as stepCombat, at } from "./combat-fixture";
import { visibleSouls } from "../../src/sim/souls";
import { dealSeal, onBeastGone, stepWords } from "../../src/sim/words";
import { allocBeast, applyCommand, createWorld, runLog, step } from "../../src/sim/world";

const options = { seed: 19, arena: "open", preset: "balanced", policy: "stand", bot: "standard", skills: DEFAULT_SKILLS } as const;
const header = (wpm = 35) => survivalHeader({ ...options, souls: 1, wpm });
const build = (h: ReplayHeader) => createWorld(THANH_THACH_AI, h.seed, h);
function field(patch: Partial<ReplayHeader> = {}) {
  const w = build({ ...header(), ...patch });
  w.phase = "wave";
  stepWords(w);
  return w;
}
const bubble = (w: World, seat = 0) => visibleSouls(w, seat)[0]!;
const state = (w: World, seat = 0) => w.souls![seat]!;
const advance = (w: World, ticks: number) => {
  for (let i = 0; i < ticks; i++) { w.tick++; stepWords(w); }
};
function type(w: World, text: string, seat = 0) {
  for (const ch of text) applyCommand(w, { type: "key", seat, letter: ch.charCodeAt(0) - 97, ms: w.tick * 16, origin: w.heroes![seat]!, aim: null });
}
function foe(w: World, distance = 60000) {
  const b = allocBeast(w);
  b.x = w.heroes![0]!.x + distance;
  b.z = w.heroes![0]!.z;
  b.posture = createPosture(60);
  return b;
}
function kill(w: World, x: number) {
  const b = foe(w, x);
  b.alive = false;
  b.killedBy = "slot1";
  onBeastGone(w, b);
  return b;
}
function fill(w: World) {
  for (let i = 0; i < state(w).cap; i++) kill(w, i + 1);
}
const deck = ["cat", "four", "water", "summer", "morning", "cucumber"].map((text, i): DeckWord => ({
  wordId: "id-" + text, text, group: SOULS.stream.groups[i % 5]!, mastery: 0, recalls: 0, assumed: false,
}));

describe("Classic word souls", () => {
  it("opts in only in dev Classic, keeps auto through prep and rejects incompatible replays", () => {
    const query = "?mode=survival&souls=1";
    expect(optionsFromUrl(query, true).souls).toBe(1);
    expect(optionsFromUrl(query, false).souls).toBeUndefined();
    for (const suffix of ["&path=sigil", "&foes=2", "&skills=talisman"]) expect(optionsFromUrl(query + suffix, true).souls).toBeUndefined();
    expect(optionsFromUrl("?mode=heart&souls=1", true).souls).toBeUndefined();
    const h = header();
    expect(h.loadout.auto).toBe("phi-kiem");
    const w = build(h);
    applyCommand(w, { type: "loadout", seat: 0, guard: "ward", tamPhap: "tich-kiem" });
    expect(w.seats[0]!.loadout.auto).toBe("phi-kiem");
    for (const patch of [{ mode: "heart" }, { path: "sword" }, { activity: { id: "daily-trial" } }, { foes: 2 },
      { skillMode: "talisman" }, { loadout: { ...h.loadout, skills: undefined } }, { loadout: { ...h.loadout, auto: "invalid" } },
      { rulesHash: "old" }]) expect(() => build({ ...h, ...patch } as ReplayHeader)).toThrow(/souls/);
    const old = survivalHeader(options);
    expect(build(old)).not.toHaveProperty("souls");
    expect(old.loadout).not.toHaveProperty("auto");
    expect(h.rulesHash).toBe(matchRulesHash(THANH_THACH_AI, { ...h, fourSkills: true }));
    expect(h.rulesHash).not.toBe(matchRulesHash(THANH_THACH_AI, { ...h, fourSkills: true, souls: undefined }));
  });

  it("keeps every visible word, then spends the newest three deaths first, by serial on ties", () => {
    const w = field();
    for (let i = 1; i < 5; i++) kill(w, i);
    const ids = visibleSouls(w, 0).map(b => b.id);
    expect(ids).toHaveLength(5);
    const same = [foe(w, 100), foe(w, 200), foe(w, 300), foe(w, 400)];
    for (const b of same.reverse()) {
      b.alive = false;
      b.killedBy = "slot1";
      onBeastGone(w, b);
    }
    expect(visibleSouls(w, 0).map(b => b.id)).toEqual(ids);
    advance(w, 1);
    const latest = kill(w, 500);
    for (const x of [latest.x, same[0]!.x, same[1]!.x]) {
      type(w, bubble(w).text);
      advance(w, 1);
      expect(visibleSouls(w, 0).at(-1)).toMatchObject({ from: "ground", at: { x } });
    }
    type(w, bubble(w).text);
    advance(w, 1);
    expect(visibleSouls(w, 0)).toHaveLength(4);
  });

  it("gives the last free place to the highest serial of a simultaneous kill", () => {
    const w = field();
    for (let i = 0; i < 3; i++) {
      const b = foe(w, i + 1);
      b.alive = false;
      b.killedBy = "slot1";
    }
    const first = foe(w, 100), second = foe(w, 200);
    step(w);
    for (const b of [first, second]) {
      b.alive = false;
      b.killedBy = "slot1";
    }
    step(w);
    expect(visibleSouls(w, 0).at(-1)?.at?.x).toBe(second.x);
    expect(state(w).drops.map(d => d.serial)).toEqual([first.serial]);
  });

  it("expires stored drops at four live seconds and hashes both the stash and wave", () => {
    const w = field();
    fill(w);
    const before = hashWorldHex(w);
    state(w).lastKillWave++;
    expect(hashWorldHex(w)).not.toBe(before);
    state(w).lastKillWave--;
    state(w).drops[0]!.until++;
    expect(hashWorldHex(w)).not.toBe(before);
    state(w).drops[0]!.until--;
    w.phase = "break";
    advance(w, 600);
    w.phase = "wave";
    advance(w, 239);
    expect(state(w).drops).toHaveLength(1);
    advance(w, 1);
    expect(state(w).drops).toHaveLength(0);
  });

  it("adds one sky word every 48 ticks below the wave floor and keeps survivors on wave change", () => {
    const w = field();
    advance(w, 47);
    expect(visibleSouls(w, 0)).toHaveLength(1);
    advance(w, 97);
    expect(visibleSouls(w, 0)).toHaveLength(2);
    kill(w, 100);
    expect(visibleSouls(w, 0).at(-1)?.from).toBe("ground");
    type(w, bubble(w).text);
    advance(w, 48);
    expect(visibleSouls(w, 0)).toHaveLength(3);
    const survivors = [...visibleSouls(w, 0)];
    w.phase = "warning";
    advance(w, 48);
    expect(visibleSouls(w, 0)).toEqual(survivors);
    w.phase = "wave";
    w.waves.index++;
    type(w, bubble(w).text);
    advance(w, 48);
    expect(visibleSouls(w, 0)).toHaveLength(2);
  });

  it("rotates equally priced successful attacks, lowest slot first", () => {
    const slots: number[] = [];
    runSurvival({ ...options, wpm: 35, souls: 1, maxTicks: 240 }, world => {
      // Keep both attacks eligible. Natural spawns enter the longer range first.
      if (world.tick === 15) for (let i = 0; i < 4; i++) {
        const b = foe(world, mmToU(5000 + i * 100));
        b.hp = b.hpMax = 100000;
      }
      state(world).balance = SOULS.costs.slot4;
      for (const e of world.events.lastTick()) if (e.type === "soul-spend" && e.amount === SOULS.costs.slot4) slots.push(e.slot);
      return slots.length >= 3;
    });
    expect(slots).toEqual([2, 4, 2]);
  });

  it("lands Storm Swords via soul-cast only on its scheduled north-facing discs", () => {
    const skills: SkillSet = [DEFAULT_SKILLS[0], DEFAULT_SKILLS[1], DEFAULT_SKILLS[2], "mua-kiem"];
    const w = field({ loadout: { ...header().loadout, skills } });
    w.skills.nextId = 2;
    Object.assign(w.heroes![0]!, at(0, 0));
    const hit = addBeast(w, "nham-vien", { x: 7.02, z: -10.62 });
    const miss = addBeast(w, "nham-vien", { x: 0, z: 15 });
    hit.hp = hit.hpMax = miss.hp = miss.hpMax = 1_000_000;
    state(w).balance = SOULS.costs.energy;
    applyCommand(w, { type: "soul-cast", seat: 0, slot: 5 });
    expect(state(w).balance).toBe(0);
    stepCombat(w, 241, [stepSkills]);
    expect(hit.hp).toBe(hit.hpMax);
    stepCombat(w, 483, [stepSkills]);
    expect(w.events.drain().filter(e => e.type === "hit").map(e => e.tick)).toEqual([241, 299, 397]);
    expect(hit.hp).toBeLessThan(hit.hpMax);
    expect(miss.hp).toBe(miss.hpMax);
  });

  it.each([[30, 4], [31, 5], [55, 5], [56, 6]])("caps %i WPM at %i and refills within 48 ticks", (speed, cap) => {
    const w = field(header(speed));
    for (let i = 1; i < cap; i++) kill(w, i);
    const list = visibleSouls(w, 0);
    expect(list.length).toBe(cap);
    expect(new Set(list.map(b => b.text[0])).size).toBe(cap);
    for (const b of [...list]) {
      expect(b.until - b.born).toBe(540 + 30 * Math.max(0, b.text.length - 5));
      type(w, b.text);
    }
    advance(w, 48);
    expect(list.length).toBe(1);
    expect(w.casts.held).toEqual([]);
  });

  it("uses all five groups without duplicate initials and charges new words only on lock", () => {
    const w = field({ ...header(60), deck });
    fill(w);
    expect(new Set(visibleSouls(w, 0).map(b => w.words.live[b.word]!.group))).toEqual(new Set(SOULS.stream.groups));
    expect(visibleSouls(w, 0)).toHaveLength(5);
    const thin = field({ deck: deck.slice(0, 1), newWordAllowance: 1 });
    const id = bubble(thin).id;
    advance(thin, 588);
    expect(bubble(thin).id).toBeGreaterThan(id);
    expect(thin.words.newUsed).toBe(0);
    expect(thin.words.deckUse[0]!.meetings).toBe(0);
    expect(thin.cards!.seenWords).toEqual([]);
    type(thin, "c");
    applyCommand(thin, { type: "backspace", seat: 0 });
    expect(thin.words.seats[0]!.locked).toBe(-1);
    type(thin, "cat");
    expect(thin.words.newUsed).toBe(1);
    expect(thin.words.deckUse[0]!.meetings).toBe(1);
    expect(thin.events.drain().filter(e => e.type === "word-first-seen")).toHaveLength(1);
  });

  it("locks through a wrong initial, freezes expiry and pauses for rest and cards", () => {
    const w = field();
    fill(w);
    const b = bubble(w);
    type(w, b.text[0]!);
    type(w, visibleSouls(w, 0).find(v => v !== b && v.text[0] !== b.text[1])!.text[0]!);
    expect(w.stats.wrongKeys).toBe(1);
    advance(w, 720);
    expect(visibleSouls(w, 0)).toContain(b);
    expect(b.typed).toBe(1);
    const clock = state(w).clock;
    w.phase = "break";
    advance(w, 600);
    expect(visibleSouls(w, 0)).toEqual([]);
    w.phase = "wave";
    w.cardOffer = { seat: 0 } as NonNullable<World["cardOffer"]>;
    advance(w, 100);
    expect(visibleSouls(w, 0)).toEqual([]);
    expect(state(w)).toMatchObject({ clock, balance: 3 });
    delete w.cardOffer;
    advance(w, 1);
    type(w, b.text.slice(1));
    expect(w.events.drain()).toContainEqual(expect.objectContaining({ type: "word-complete", errors: 1, slot: 2 }));
  });

  it("awards length tiers, keeps regular rewards after eight clean words and clamps gains", () => {
    for (const d of deck) {
      const w = field({ deck: [d] });
      type(w, d.text);
      expect(state(w).balance).toBe(3 + (d.text.length < 5 ? 1 : d.text.length < 8 ? 2 : 3));
    }
    const w = field({ deck: [deck[0]!] });
    for (let i = 0; i < 8; i++) { type(w, "cat"); advance(w, 48); }
    expect(bubble(w)).not.toHaveProperty("gold");
    type(w, "cat");
    expect(state(w).balance).toBe(12);
    expect(w.events.drain()).toContainEqual(expect.objectContaining({ type: "soul-word", gain: 1 }));
    state(w).balance = SOULS.limit;
    advance(w, 48);
    type(w, "cat");
    expect(w.events.drain()).toContainEqual(expect.objectContaining({ type: "soul-gain", balance: SOULS.limit, amount: 0 }));
  });

  it("fires one sword towards the nearest foe, regardless of soft target", () => {
    const w = field();
    const far = foe(w, 300000), near = foe(w);
    w.seats[0]!.softTarget = { slot: far.slot, serial: far.serial };
    type(w, bubble(w).text);
    expect(w.skills.strikes).toHaveLength(1);
    expect(w.skills.strikes[0]).toMatchObject({ source: "slot1", kind: "line-sword", splashAt: { x: near.x, z: near.z } });
    expect(w.stats.words).toBe(1);
  });

  it("keeps Seal posture, removes a dead carrier even under lock and records the kill position", () => {
    const w = field();
    fill(w);
    const b = foe(w);
    const ref = { slot: b.slot, serial: b.serial };
    dealSeal(w, 0, ref);
    const seal = () => visibleSouls(w, 0).find(s => s.from === "seal")!;
    expect(visibleSouls(w, 0)).toHaveLength(5);
    type(w, seal().text);
    expect(b.posture!.value).toBe(25);
    expect(w.skills.strikes).toHaveLength(0);
    expect(state(w).balance).toBeGreaterThan(3);
    dealSeal(w, 0, ref);
    type(w, seal().text[0]!);
    b.alive = false;
    b.killedBy = "slot1";
    onBeastGone(w, b);
    expect(seal()).toBeUndefined();
    expect(w.words.seats[0]!.locked).toBe(-1);
    expect(visibleSouls(w, 0)).toContainEqual(expect.objectContaining({ from: "ground", at: { x: b.x, z: b.z } }));
  });

  it("prices by family in any slot, pays only on resolve and shares cooldown", () => {
    const skills: SkillSet = ["thien-ha-kiem-vu", "lac-kiem-tran", "nhat-tuyen-xuyen-van", "hoi-kiem-ho-than"];
    const w = field({ loadout: { ...header().loadout, skills } });
    const { energy, slot4, attack, guard } = SOULS.costs;
    expect(PRIORITY_SLOTS.map(slot => soulCost(skillIn({ skills }, slot)))).toEqual([energy, slot4, attack, guard]);
    const cast = (slot: 2 | 3 | 4 | 5) => applyCommand(w, { type: "soul-cast", seat: 0, slot });
    cast(2);
    expect(w.events.drain()).toContainEqual(expect.objectContaining({ type: "soul-short", missing: energy - SOULS.initial }));
    type(w, bubble(w).text);
    state(w).balance = SOULS.limit;
    cast(4);
    expect(w.events.drain()).toContainEqual(expect.objectContaining({ type: "rejected", reason: "target" }));
    expect(w.casts.held).toHaveLength(0);
    expect(state(w).balance).toBe(SOULS.limit);
    foe(w);
    cast(2);
    expect(w.seats[0]!.chanNguyenPm).toBe(0);
    expect(w.casts.prepared[0]).toBeNull();
    expect(state(w).balance).toBe(SOULS.limit - energy);
    w.tick += 89;
    cast(5);
    expect(state(w).balance).toBe(SOULS.limit - energy);
    w.tick++;
    cast(5);
    expect(state(w).balance).toBe(SOULS.limit - energy - guard);
    expect(w.skills.seats[0]!.cooldownUntil).toEqual([0, 0, 0, 0, 0, 570]);
    const events = w.events.drain();
    expect(events.filter(e => e.type === "soul-spend")).toHaveLength(2);
    expect(events).toContainEqual(expect.objectContaining({ type: "cast", slot: 2, state: "resolved", wordId: state(w).lastWordId }));
    expect(events.some(e => e.type === "word-complete")).toBe(false);
  });

  it("counts the word once for cards, retaining clean mastery through a separate button press", () => {
    const w = field();
    w.cards!.owned.push("arcing-qi");
    const effort = trackEffort(0);
    const target = foe(w, 1_800_000);
    type(w, bubble(w).text);
    expect(w.skills.strikes[0]?.to).toEqual({ x: target.x, z: target.z });
    expect(w.cards!.counters.streak).toBe(1);
    effort.observe(w.events.drain());
    applyCommand(w, { type: "soul-cast", seat: 0, slot: 3 });
    expect(w.cards!.counters.streak).toBe(1);
    const events = w.events.drain();
    expect(events.some(e => e.type === "word-complete")).toBe(false);
    effort.observe(events);
    expect(effort.finish(false).skills).toMatchObject({ "ngu-kiem-quyet": 1, "hoi-kiem-ho-than": 1 });
  });

  it("isolates seats, locks, costs and hashed bubble state", () => {
    const h = header();
    const first = h.seats[0]!;
    const w = field({ seats: [first, { ...first, seat: 1, profile: { ...first.profile, e: 60 } }] });
    fill(w);
    expect(state(w, 1).bubbles).toHaveLength(6);
    const before = JSON.stringify(state(w));
    type(w, bubble(w, 1).text, 1);
    expect(state(w, 1).balance).toBeGreaterThan(3);
    expect(JSON.stringify(state(w))).toBe(before);
    const beast = foe(w);
    for (const seat of [0, 1]) {
      dealSeal(w, seat, { slot: beast.slot, serial: beast.serial });
      expect(visibleSouls(w, seat).some(b => b.beast?.serial === beast.serial)).toBe(true);
    }
    beast.alive = false;
    onBeastGone(w, beast);
    expect(w.souls!.every(s => !s.bubbles.some(b => b.beast))).toBe(true);
    expect(hashedFloats(w, HASH_SKIP)).toEqual([]);
    const hash = hashWorldHex(w);
    state(w, 1).bubbles[0]!.until++;
    expect(hashWorldHex(w)).not.toBe(hash);
  });

  it("replays independent inputs from two soul seats", () => {
    const run = runSurvival({ ...options, wpm: 35, souls: 1, seats: 2, recordLog: true, maxTicks: 12000 });
    for (const seat of [0, 1]) {
      expect(run.log!.some(e => "command" in e && e.command.type === "soul-cast" && e.command.seat === seat)).toBe(true);
    }
    expect(rebuildSurvival(JSON.parse(JSON.stringify(run)))).toEqual(run.checkpoints.at(-1));
  });

  it("persists commands and reconstructs both hashes through the replay cache", async () => {
    const runner = createMatchRunner(header());
    runner.send({ type: "start" });
    runner.tick();
    const b = bubble(runner.world);
    for (const c of b.text) runner.send({ type: "key", seat: 0, letter: c.charCodeAt(0) - 97, ms: 100, origin: runner.world.heroes![0]!, aim: null });
    runner.send({ type: "soul-cast", seat: 0, slot: 3 });
    for (let i = 0; i < 599; i++) runner.tick();
    expect(replayCheck(runner)).toMatchObject({ same: true, official: { same: true } });
    const data = new Map<string, string>();
    const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => !!data.set(k, v) };
    expect(await saveReplay("trial", runner.replay(), store)).toBe(true);
    const saved = loadReplays(store)[0]!.replay;
    expect(saved.body.some(e => "command" in e && e.command.type === "soul-cast")).toBe(true);
    const copy = runLog(saved.header, saved.body, saved.tail.at(-1)!.tick);
    expect([hashWorldHex(copy.world), hashLocalHex(copy.local)]).toEqual([hashWorldHex(runner.world), hashLocalHex(runner.local)]);
  });
});

describe("pre-match soul autos and balance", () => {
  function scene(auto: NonNullable<ReplayHeader["loadout"]["auto"]>) {
    const h = survivalHeader({ ...options, wpm: 35, souls: 1, auto });
    const w = field(h);
    const local = createLocal(0, w.stage, w.gPm, "survival");
    const shoot = (tick: number) => {
      local.tick = w.tick = tick;
      stepAuto(local, w);
      const cmd = local.outbox.shift();
      if (cmd?.type !== "auto") return undefined;
      applyCommand(w, cmd);
      return cmd.beast.serial;
    };
    return { w, local, shoot };
  }

  it.each(SOULS.autos)("accepts %s before the trial only and replays its strikes", auto => {
    const query = "?mode=survival&souls=1&auto=" + auto;
    expect(optionsFromUrl(query, true).auto).toBe(auto);
    expect(optionsFromUrl(query, false).auto).toBeUndefined();
    expect(optionsFromUrl("?mode=survival&auto=" + auto, true).auto).toBeUndefined();
    const run = runSurvival({ ...options, wpm: 35, souls: 1, auto, recordLog: true, maxTicks: 3600 });
    expect(run.header.loadout.auto).toBe(auto);
    expect(run.damage.auto).toBeGreaterThan(0);
    expect(rebuildSurvival(JSON.parse(JSON.stringify(run)))).toEqual(run.checkpoints.at(-1));
    const classic = survivalHeader(options);
    expect(() => build({ ...classic, loadout: { ...classic.loadout, auto } })).toThrow(/requires souls/);
  });

  it("rotates the aim around the hero, keeping the school cadence and range", () => {
    const { w, shoot } = scene("kiem-hoan");
    const left = foe(w, mmToU(-1800)), right = foe(w, mmToU(1800));
    foe(w, mmToU(11_000));
    w.seats[0]!.softTarget = { slot: left.slot, serial: left.serial };
    expect(shoot(0)).toBe(right.serial);
    expect(shoot(71)).toBeUndefined();
    expect(shoot(180)).toBe(left.serial);
    left.alive = right.alive = false;
    expect(shoot(360)).toBeUndefined();
    expect(w.skills.strikes.map(s => s.target?.serial)).toEqual([right.serial, left.serial]);
  });

  it("sweeps a fixed disc once per foe, then starts a fresh disc", () => {
    const { w, local, shoot } = scene("kiem-toa");
    const outside = foe(w, mmToU(1000)), first = foe(w, mmToU(5000));
    const edge = foe(w, mmToU(7500)), inside = foe(w, mmToU(5300));
    w.seats[0]!.softTarget = { slot: first.slot, serial: first.serial };
    expect(shoot(0)).toBe(first.serial);
    w.seats[0]!.softTarget = null;
    first.x = outside.x;
    expect(shoot(72)).toBe(inside.serial);
    expect(shoot(144)).toBe(edge.serial);
    expect(local.soulSweep!.struck).toEqual([first.serial, inside.serial, edge.serial]);
    expect(shoot(216)).toBe(outside.serial);
    expect(shoot(432)).toBe(outside.serial);
    expect(w.skills.strikes).toHaveLength(5);
  });

  it("keeps guard locked after the common delay, without blocking attacks or charging twice", () => {
    const w = field();
    foe(w);
    state(w).balance = SOULS.limit;
    const cast = (slot: 2 | 3) => applyCommand(w, { type: "soul-cast", seat: 0, slot });
    cast(3);
    w.tick = SOULS.cooldownTicks;
    cast(3);
    expect(w.events.drain()).toContainEqual(expect.objectContaining({ type: "rejected", reason: "cooldown" }));
    const afterWard = SOULS.limit - SOULS.costs.guard;
    const afterAttack = afterWard - soulCost(skillIn(w.seats[0]!.loadout, 2));
    expect(state(w).balance).toBe(afterWard);
    cast(2);
    expect(state(w).balance).toBe(afterAttack);
    w.tick = SOULS.guardCooldownTicks - 1;
    cast(3);
    expect(state(w).balance).toBe(afterAttack);
    w.tick++;
    cast(3);
    expect(state(w).balance).toBe(afterAttack - SOULS.costs.guard);
    expect(state(w).readyAt).toBe(w.tick + SOULS.cooldownTicks);
  });

  it("takes the integer speed from the header and clamps both ends of the curve", () => {
    const { fullAt, normalAt, maxPm } = SOULS.slowSword;
    expect(soulSwordPm(10)).toBe(maxPm);
    expect(soulSwordPm(fullAt)).toBe(maxPm);
    expect(soulSwordPm(normalAt)).toBe(SOULS.swordDamagePm);
    expect(soulSwordPm(90)).toBe(SOULS.swordDamagePm);
    for (let speed = 1; speed <= 90; speed++) {
      expect(soulSwordPm(speed)).toBeLessThanOrEqual(speed <= 20 ? 1800 : 1200);
      expect(soulSwordPm(speed)).toBeLessThanOrEqual(soulSwordPm(speed - 1));
    }
    const h = header();
    const seat = h.seats[0]!;
    expect(() => build({ ...h, seats: [{ ...seat, profile: { ...seat.profile, e: 20.5 } }] })).toThrow(/souls/);
    const amount = (speed: number) => {
      const w = field(header(speed));
      foe(w);
      type(w, bubble(w).text);
      return w.skills.strikes[0]!.amount;
    };
    expect(amount(20)).toBeGreaterThan(amount(35));
  });

  function decision(count: number, hp: number, balance: number, distance = 5000,
    kind?: "boss" | "general" | "elite" | "busy") {
    const w = field();
    const local = createLocal(0, w.stage, w.gPm, "survival");
    local.hpMax = 1000;
    local.hp = hp;
    for (let i = 0; i < count; i++) {
      const b = foe(w, mmToU(distance));
      if (kind === "elite") b.elite = "cuong";
      if (kind === "boss" || kind === "general") b[kind] = true;
    }
    if (kind === "busy") {
      state(w).balance = SOULS.costs.energy;
      applyCommand(w, { type: "soul-cast", seat: 0, slot: 5 });
      expect(w.skills.vanKiem).toHaveLength(1);
      state(w).readyAt = w.tick;
    }
    state(w).balance = balance;
    const commands: SimCommand[] = [];
    soulHand(w, local, commands, Array(6).fill(-1));
    return commands.filter(cmd => cmd.type === "soul-cast");
  }

  it("waits for four ordinary foes and guards below sixty percent without a tell", () => {
    const price = SOULS.costs.energy;
    expect(decision(3, 600, price)).toEqual([]);
    expect(decision(4, 600, price)).toEqual([{ type: "soul-cast", seat: 0, slot: 5 }]);
    expect(decision(4, 599, price)[0]?.slot).toBe(3);
    expect(decision(4, 599, SOULS.costs.guard - 1)).toEqual([]);
  });

  it("guards against a visible boss strike only inside its area and reaction window", () => {
    const w = field(), local = createLocal(0, w.stage, w.gPm, "survival");
    const source = foe(w);
    source.boss = true;
    w.tick = 60;
    state(w).balance = SOULS.costs.guard;
    const guard = (age: number, remaining: number, offset = 0, noGuard = false) => {
      const center = { x: local.x + mmToU(offset), z: local.z };
      w.telegraphs.active[0] = {
        id: 1, def: "tuong-lieu-doc-cau", source, from: center, to: center, reachU: mmToU(7000),
        widthU: mmToU(14000), startTick: w.tick - age, strikeTick: w.tick + remaining, cancelled: false,
      };
      const commands: SimCommand[] = [];
      soulHand(w, local, commands, Array(6).fill(-1), noGuard);
      return commands;
    };
    expect(guard(26, 240)).toEqual([]);
    expect(guard(27, 241)).toEqual([]);
    expect(guard(27, 240, 8000)).toEqual([]);
    expect(guard(27, 240, 0, true)).toEqual([]);
    expect(guard(27, 240)).toEqual([{ type: "soul-cast", seat: 0, slot: 3 }]);
    source.boss = false;
    expect(guard(27, 240)).toEqual([]);
  });

  it("selects Seal before an expiring bubble but keeps a word already locked", () => {
    const w = field();
    const ordinary = bubble(w);
    ordinary.until = state(w).clock + 1;
    const seal = dealSeal(w, 0, foe(w));
    expect(seal).toBeGreaterThanOrEqual(0);
    expect(chooseWord(w, 0)?.index).toBe(seal);
    type(w, ordinary.text[0]!);
    expect(chooseWord(w, 0)?.index).toBe(ordinary.word);
  });

  it.each(["boss", "general", "elite"] as const)("uses Frost Lance acquisition range on a lone %s", kind => {
    expect(decision(1, 600, SOULS.costs.energy, 20000, kind)).toEqual([{ type: "soul-cast", seat: 0, slot: 4 }]);
    expect(decision(1, 600, SOULS.costs.energy, 23000, kind)).toEqual([]);
  });

  it("spends near the cap, skipping a busy Myriad Swords without supplying aim", () => {
    expect(decision(1, 600, SOULS.limit - 3)).toEqual([]);
    expect(decision(1, 599, SOULS.limit - 2)[0]?.slot).toBe(5);
    expect(decision(1, 600, SOULS.limit, 5000, "busy")).toEqual([{ type: "soul-cast", seat: 0, slot: 2 }]);
    expect(decision(1, 600, SOULS.limit, 23000)).toEqual([]);
  });

  it("uses the same accuracy and recognition delay for both typing policies", () => {
    for (const souls of [undefined, 1] as const) {
      // The first word can overlap a prep purchase. Measure from the first completion.
      let shown = -1;
      const run = runSurvival({ ...options, wpm: 35, souls, soulTrial: "type", recordLog: true, maxTicks: 900 }, w => {
        if (w.stats.words === 1 && shown === -1) shown = w.tick;
        return w.stats.words > 1;
      });
      expect(run.header.seats[0]!.profile.a).toBe(960);
      const key = run.log!.find(e => e.tick >= shown && "command" in e && e.command.type === "key");
      expect(shown).toBeGreaterThanOrEqual(0);
      expect(key!.tick - shown).toBe(45);
    }
  });

  it("favours a short word until expiry is imminent, then honours a lock", () => {
    const w = field({ deck });
    fill(w);
    const list = [...visibleSouls(w, 0)].sort((a, b) => a.text.length - b.text.length);
    const short = list[0]!, long = list.at(-1)!;
    expect(chooseWord(w, 0)?.index).toBe(short.word);
    long.until = state(w).clock + 80;
    expect(chooseWord(w, 0)?.index).toBe(long.word);
    type(w, short.text[0]!);
    expect(chooseWord(w, 0)?.index).toBe(short.word);
  });
});
