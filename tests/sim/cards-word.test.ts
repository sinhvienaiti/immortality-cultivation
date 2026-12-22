import { chooseWord, mobileArrows, survivalHeader } from "../../scripts/balance/survival-bot";
import { describe, expect, it } from "vitest";
import type { CardId, Cast, EventOf, ReplayEntry, SimCommand, SlotId } from "../../src/content/types";
import { CARDS } from "../../src/content/data/cards";
import { createLocal, drainLocalCommands, stepLocal } from "../../src/local/index";
import { cardDamagePm } from "../../src/sim/card-effects";
import { cardVulnerablePm, onCardResolve, onCardWord, stepCardEffects } from "../../src/sim/card-word";
import { damageBeast, scaleHit, wHpOf } from "../../src/sim/combat";
import { HASH_SKIP, LOCAL_HASH_SKIP, hashedFloats, hashLocalHex, hashWorldHex } from "../../src/sim/hash";
import { mToU, mulDiv } from "../../src/sim/fixed";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { spawnBeast } from "../../src/sim/spawn";
import { applyCommand, createWorld, runLog, step, stepMatch } from "../../src/sim/world";
import { liveWords, slotEntry } from "../../src/sim/words";
import { testHeader } from "../local/fakes";
import { advance, castOf, makeWorld } from "./combat-fixture";

function setup(ids: CardId[] = []) {
  const m = makeWorld({ mode: "survival" });
  m.world.cards!.owned.push(...ids);
  const local = createLocal(0, m.world.stage, m.world.gPm, "survival");
  local.autoNext = 1_000_000;
  const origin = { x: local.x, z: local.z };
  return { ...m, local, origin };
}
type Match = ReturnType<typeof setup>;
function target(m: Match, x = 3, z = 0) {
  const b = spawnBeast(m.world, "lang-dau-dan", "A", { wave: 0, x: m.origin.x + mToU(x), z: m.origin.z + mToU(z) });
  b.hp = b.hpMax = 100_000;
  return b;
}
function completed(extra: Partial<EventOf<"word-complete">> = {}): EventOf<"word-complete"> {
  return { type: "word-complete", tick: 0, seat: 0, slot: 2, word: 0, wordId: "example", text: "example", grade: "perfect", errors: 0, wrongKeys: 0,
    keyTicks: 60, responseMs: 1000, activity: "typing-skill", scored: false, hintUsed: false, channel: "typing", ...extra };
}
function word(m: Match, extra: Partial<EventOf<"word-complete">> = {}, id = m.world.casts.nextAction[0]!++): Cast {
  const event = completed(extra);
  const card = onCardWord(m.world, event, id);
  return castOf(m.world, event.slot ?? 2, { actionId: id, wordId: event.wordId, quality: event.grade, origin: m.origin, ...(card ? { card } : {}) });
}

describe("C4 word-triggered survival cards", () => {
  it("#10/#21 subtract thresholds and preserve remainders when #15 adds two", () => {
    const m = setup(["severing-truth", "arcing-qi", "swift-brush"]); target(m);
    const crits = [], arcs = [];
    for (let i = 0; i < 6; i++) {
      const c = word(m); crits.push(c.card!.critPm); onCardResolve(m.world, c); arcs.push(m.world.cards!.counters.arc);
    }
    expect(crits).toEqual([1000, 1400, 1400, 1000, 1400, 1400]);
    expect(arcs).toEqual([2, 0, 2, 0, 2, 0]);
    expect(m.of("card-proc").filter((e) => e.kind === "arcing-qi")).toHaveLength(3);
    expect(m.of("hit")).toHaveLength(3);
  });

  it("keeps every-N remainders across waves while renewing Calm Mind's one-key allowance", () => {
    const m = setup(["arcing-qi", "swift-brush", "calm-mind"]); target(m);
    const first = word(m); onCardResolve(m.world, first);
    expect(m.world.cards!.counters.arc).toBe(2);
    m.world.cards!.counters.forgiven = 1;
    m.world.waves.index += 1;
    onCardResolve(m.world, word(m));
    expect(m.world.cards!.counters.arc).toBe(0);
    expect(m.world.cards!.counters.forgiven).toBe(0);
    expect(m.world.cards!.counters.streak).toBe(2);
    expect(m.of("card-proc").filter((e) => e.kind === "arcing-qi")).toHaveLength(1);
  });

  it.each([1, null] as const)("slot %s activates no word cards or counters, including long words", (slot) => {
    const m = setup(Object.keys(CARDS) as CardId[]); target(m);
    const c = word(m, { slot, text: "everlasting" });
    expect(c.card).toBeUndefined();
    onCardResolve(m.world, c); expect(m.of("card-proc")).toHaveLength(0);
    expect(m.world.cards!.counters.arc).toBe(0);
  });

  it("#8 uses wrongKeys rather than grade: a slow perfect word qualifies, a good word with errors does not", () => {
    const m = setup(["flawless-edge", "flawless-edge"]);
    const slow = word(m, { grade: "perfect", keyTicks: 1000 });
    const good = word(m, { grade: "good", wrongKeys: 1, errors: 1 });
    expect(slow.card!.bonusPm).toBe(360); expect(good.card!.bonusPm).toBe(0);
    expect(m.world.cards!.counters.streak).toBe(0);
    expect(cardDamagePm(m.world, 0, "slot2", slow.card)).toBe(360);
    expect(cardDamagePm(m.world, 0, "slot1", slow.card)).toBe(0);
  });

  it("#9 removes the first real wrong key before word-complete and grading, once per wave", () => {
    const m = setup(["calm-mind", "flawless-edge"]);
    m.world.phase = "prep"; step(m.world, [{ type: "start" }]);
    const live = liveWords(m.world, 0).find((w) => w.slot === 2)!;
    const key = (letter: string) => applyCommand(m.world, { type: "key", seat: 0, letter: letter.charCodeAt(0) - 97, ms: m.world.tick * 17, origin: m.origin, aim: null });
    key(live.text[0]!);
    key(live.text[1] === "z" ? "q" : "z");
    for (const c of live.text.slice(1)) key(c);
    const first = m.of("word-complete")[0]!;
    expect(first.wrongKeys).toBe(0); expect(first.errors).toBe(0); expect(first.grade).toBe("flash");
    expect(m.world.stats.wrongKeys).toBe(0); expect(m.world.cards!.counters.forgiven).toBe(1);
    const other = liveWords(m.world, 0).find((w) => w.typed === 0)!;
    key(other.text[0]!); key(other.text[1] === "z" ? "q" : "z");
    expect(m.world.stats.wrongKeys).toBe(1);
    expect(m.world.cards!.counters.streak).toBe(0);
    m.world.waves.index += 1;
    key(other.text[1] === "z" ? "q" : "z");
    expect(m.world.stats.wrongKeys).toBe(1);
  });

  it("#6 queues a 40% second line exactly 18 ticks after the first; #7 changes other slots' real word cooldowns", () => {
    const m = setup(["echo-thread", "qi-circulation"]); target(m);
    m.world.skills.seats[0]!.cooldownUntil.splice(0, 6, 0, 500, 500, 500, 500, 500);
    const entry = slotEntry(m.world, 0, 4)!; entry.state = "cooldown"; entry.until = 500;
    expect(resolveCast(m.world, word(m))).toBe(true);
    const lines = m.world.skills.strikes;
    expect(lines).toHaveLength(2);
    expect(lines[1]!.tick - lines[0]!.tick).toBe(18);
    expect(lines[1]!.amount).toBe(lines[0]!.amount);
    expect(lines[1]!.echoFactorPm).toBe(400);
    expect(m.world.skills.seats[0]!.cooldownUntil.slice(1)).toEqual([500, 360, 464, 464, 464]);
    expect(entry.until).toBe(464);
    advance(m.world, 73, [stepSkills]);
    // The first victim is now off the line. A fresh target enters the locked corridor.
    target(m);
    advance(m.world, 18, [stepSkills]);
    expect(m.of("hit")).toHaveLength(2);
    expect(m.of("hit").map((e) => e.tick)).toEqual([72, 90]);
    expect(m.of("skill-fx").filter(e => e.stage === "line").map(e => e.widthM)).toEqual([1.8, 1.8]);
    expect(m.of("hit")[1]!.amount).toBe(mulDiv(m.of("hit")[0]!.amount, 400, 1000));
  });

  it("#11 chooses the longest active cooldown, lower slot on ties, and keeps slot 1 untouched", () => {
    const m = setup(["mirror-focus"]);
    m.world.skills.seats[0]!.cooldownUntil.splice(0, 6, 0, 9000, 400, 500, 500, 300);
    word(m, { text: "silver" });
    expect(m.world.skills.seats[0]!.cooldownUntil).toEqual([0, 9000, 400, 410, 500, 300]);
  });

  it("#12 at ten perfect eligible words adds 10% damage and 12% walking speed; an error clears it", () => {
    const m = setup(["flowing-qi"]);
    for (let i = 0; i < 9; i++) expect(word(m).card!.bonusPm).toBe(0);
    expect(word(m).card!.bonusPm).toBe(100);
    stepLocal(m.local, m.world, [{ type: "arrows", mask: 8 }]);
    expect(m.local.x - m.origin.x).toBe(5600);
    word(m, { wrongKeys: 1 }); expect(m.world.cards!.counters.streak).toBe(0);
  });

  it("#13 and #14 emit only on their cadence; counter thresholds are consumed", () => {
    const m = setup(["rhythm-step", "unbroken-barrier"]);
    for (let i = 0; i < 31; i++) { m.world.tick = i * 108; word(m); }
    expect(m.of("card-proc").filter((e) => e.kind === "rhythm-step")).toHaveLength(30);
    expect(m.of("card-proc").filter((e) => e.kind === "unbroken-barrier")).toHaveLength(2);
    expect(m.world.cards!.counters.barrier).toBe(1);
  });

  it("#16 attaches +20% damage and area to its own delayed hit; combined card bucket stays at 40%", () => {
    const m = setup(["deep-incantation", "flawless-edge", "glass-meridian"]); target(m);
    const c = word(m, { text: "scholar" }); expect(c.card!.areaPm).toBe(1200);
    expect(cardDamagePm(m.world, 0, "slot2", c.card)).toBe(400);
    resolveCast(m.world, c);
    const snapshot = m.world.skills.strikes[0]!.card;
    word(m, { text: "ant", wrongKeys: 1 });
    expect(snapshot!.bonusPm).toBe(380); expect(snapshot!.areaPm).toBe(1200);
    advance(m.world, 73, [stepSkills]); expect(m.of("hit")).toHaveLength(1);
  });

  it("#17 adds a 50% slot-2 line for an eight-letter slot-3 word", () => {
    const m = setup(["scholars-echo"]); target(m);
    expect(resolveCast(m.world, word(m, { slot: 3, text: "mountain" }))).toBe(true);
    expect(m.world.skills.strikes).toHaveLength(1);
    expect(m.world.skills.strikes[0]!.source).toBe("slot2");
    const plain = setup(); target(plain); resolveCast(plain.world, castOf(plain.world, 2, { origin: plain.origin }));
    expect(m.world.skills.strikes[0]!.amount).toBe(plain.world.skills.strikes[0]!.amount);
    expect(m.world.skills.strikes[0]!.echoFactorPm).toBe(500);
  });

  it("#18 procs once per word with a 180 tick cooldown, including held retries", () => {
    const m = setup(["grand-lexicon"]);
    const c = word(m, { text: "formation" });
    expect(resolveCast(m.world, c)).toBe(false); expect(resolveCast(m.world, c)).toBe(false);
    target(m); expect(resolveCast(m.world, c)).toBe(true);
    resolveCast(m.world, word(m, { text: "formation" }));
    expect(m.of("card-proc").filter((e) => e.kind === "grand-lexicon")).toHaveLength(1);
    m.world.tick = 179; resolveCast(m.world, word(m, { text: "formation" }));
    m.world.tick = 180; resolveCast(m.world, word(m, { text: "formation" }));
    expect(m.of("card-proc").filter((e) => e.kind === "grand-lexicon")).toHaveLength(2);
  });

  it("#19 burn is typed, lasts 120 ticks, refreshes without stacking, and guards reused serials", () => {
    const m = setup(["ember-ink", "blood-drinker"]); const b = target(m);
    const c = word(m); damageBeast(m.world, b, 10, "typed", { seat: 0, source: "slot2", grade: null, card: c.card });
    damageBeast(m.world, b, 10, "typed", { seat: 0, source: "slot2", grade: null, card: c.card });
    expect(m.world.cards!.burns).toHaveLength(1);
    m.world.tick = 60; stepCardEffects(m.world); m.world.tick = 120; stepCardEffects(m.world);
    expect(m.of("hit").slice(2).map((e) => e.amount)).toEqual([97, 97]);
    expect(m.of("hit").every((e) => e.bucket === "typed")).toBe(true);
    expect(m.of("card-lifesteal")).toHaveLength(4);
    expect(m.world.cards!.burns).toHaveLength(0);
    damageBeast(m.world, b, 10, "typed", { seat: 0, source: "slot2", grade: null, card: c.card });
    const hp = b.hp; b.serial += 1; m.world.tick += 60; stepCardEffects(m.world);
    expect(b.hp).toBe(hp);
  });

  it("#20 is strict below 25% and lives within the card bucket", () => {
    const m = setup(["cull-the-weak"]); const b = target(m);
    b.hp = 25_000; expect(cardDamagePm(m.world, 0, "slot2", undefined, b)).toBe(0);
    b.hp = 24_999; expect(cardDamagePm(m.world, 0, "slot2", undefined, b)).toBe(200);
    expect(cardDamagePm(m.world, 0, "slot1", undefined, b)).toBe(0);
  });

  it("#22 crit applies one 15% vulnerability for 180 ticks, uses max with canon rather than stacking", () => {
    const m = setup(["shatter-armor", "heaven-splitting-prose", "severing-truth"]); const b = target(m);
    const c = word(m); damageBeast(m.world, b, 100, "typed", { seat: 0, source: "slot2", grade: null, card: c.card });
    expect(cardVulnerablePm(m.world, b)).toBe(150);
    const before = b.hp; damageBeast(m.world, b, 100, "typed", { seat: 0, source: "slot2", grade: null });
    expect(before - b.hp).toBe(124); // 100 × 1.08 × 1.15.
    m.world.tick = 180; expect(cardVulnerablePm(m.world, b)).toBe(0);
  });

  it("#23 spreads burn/lightning over 2m and #36 explodes at most once for both chained victims", () => {
    const m = setup(["ember-ink", "arcing-qi", "tribulation-conduit", "storm-verse"]);
    const a = target(m), b = target(m, 3, 1.9), outside = target(m, 3, 2.01);
    const c = word(m); damageBeast(m.world, a, 10, "typed", { seat: 0, source: "slot2", grade: null, card: c.card });
    expect(m.world.cards!.burns!.map((burn) => burn.target.serial)).toEqual([a.serial, b.serial]);
    for (let i = 0; i < 3; i++) word(m);
    const strike = word(m); onCardResolve(m.world, strike);
    expect(m.of("card-proc").filter((e) => e.kind === "storm-verse")).toHaveLength(1);
    expect(m.of("hit").some((e) => e.beast.serial === outside.serial)).toBe(true); // 3m explosion reaches it.
    expect(m.world.cards!.burns![0]!.amount).toBe(mulDiv(wHpOf(m.world, 200), 1350, 2000));
  });

  it("#37 needs shield and a clean eligible word; #38 always crits at seven letters", () => {
    const m = setup(["eternal-flow", "heaven-splitting-prose", "severing-truth"]);
    expect(word(m, { wrongKeys: 1, grade: "good" }).card!.critPm).toBe(1400);
    applyCommand(m.world, { type: "card-shield", seat: 0, active: true });
    expect(word(m).card!.bonusPm).toBe(200);
    expect(word(m, { grade: "ok" }).card!.bonusPm).toBe(0);
    applyCommand(m.world, { type: "card-shield", seat: 0, active: false });
    expect(word(m).card!.bonusPm).toBe(0);
  });

  it("lifesteal excludes slot1, auto and mechanism damage; neither can start a burn", () => {
    const m = setup(["blood-drinker", "ember-ink"]); const b = target(m);
    for (const source of ["slot1", "auto", "mechanism"] as const) damageBeast(m.world, b, 10, "typed", { seat: 0, source, grade: null });
    expect(m.of("card-lifesteal")).toHaveLength(0); expect(m.world.cards!.burns).toBeUndefined();
  });

  it("#16 widens the real zone and Crescent Barrage while their existing damage caps remain", () => {
    const m = setup(["deep-incantation"]); target(m);
    resolveCast(m.world, word(m, { slot: 4 }));
    advance(m.world, 13, [stepSkills]);
    expect(m.world.skills.zones[0]!.radiusU).toBe(mToU(8.4));
    const crescent = setup(["deep-incantation"]); target(crescent);
    (crescent.world.seats[0]!.loadout as { slot4?: string }).slot4 = "nguyet-nhan-lien-hoan";
    resolveCast(crescent.world, word(crescent, { slot: 4 }));
    const blades = crescent.world.skills.crescents![0]!.blades;
    const plain = setup(); target(plain);
    (plain.world.seats[0]!.loadout as { slot4?: string }).slot4 = "nguyet-nhan-lien-hoan";
    resolveCast(plain.world, castOf(plain.world, 4, { origin: plain.origin }));
    expect(blades[0]!.widthMm).toBe(mulDiv(plain.world.skills.crescents![0]!.blades[0]!.widthMm, 1200, 1000));
    expect(crescent.world.skills.crescents![0]!.card!.bonusPm).toBe(200);
  });

  it("runLog rebuilds a real selected C4 card and the following wave from an unmodified header", () => {
    const header = survivalHeader({ seed: 7, preset: "balanced", bot: "standard", policy: "mobile" });
    const world = createWorld(makeWorld().world.stage, header.seed, header);
    const local = createLocal(0, world.stage, world.gPm, "survival");
    const log: ReplayEntry[] = [];
    let pickedAt = -1, chosenWord = -1;
    const c4: CardId[] = ["echo-thread", "qi-circulation", "flawless-edge", "calm-mind", "severing-truth", "mirror-focus", "flowing-qi", "rhythm-step", "unbroken-barrier", "swift-brush", "deep-incantation", "scholars-echo", "jade-dew", "blood-drinker", "golden-body-seal", "blood-ink"];
    for (let i = 0; i < 16_000 && world.phase !== "defeat"; i++) {
      if (pickedAt >= 0 && i >= pickedAt + 1800) break;
      const commands: SimCommand[] = i === 0 ? [{ type: "start" }] : [];
      if (world.cardOffer) {
        const offer = world.cardOffer;
        const selected = offer.ids.find((id) => c4.includes(id));
        if (!selected && offer.renewsThisBreak < 2) commands.push({ type: "card", seat: 0, pick: offer.pick, choice: "renew" });
        else {
          expect(selected).toBeDefined();
          commands.push({ type: "card", seat: 0, pick: offer.pick, choice: selected! });
          pickedAt = i;
        }
      } else {
        const words = liveWords(world, 0);
        const word = words.find((row) => row.index === chosenWord && !row.jammed) ?? chooseWord(world, 0);
        if (world.casts.prepared[0]) commands.push({ type: "ultimate", seat: 0, origin: { x: local.x, z: local.z }, aim: null });
        if (word) {
          chosenWord = word.index;
          const beast = world.beasts.list.find((row) => row.alive);
          commands.push({ type: "key", seat: 0, letter: word.text.charCodeAt(word.typed) - 97, ms: i * 17,
            origin: { x: local.x, z: local.z }, aim: beast ? { x: beast.x, z: beast.z } : null });
        }
      }
      stepMatch(world, local, i % 30 === 0 ? [{ type: "arrows", mask: mobileArrows(world, local) }] : [], commands, log);
      world.events.drain();
    }
    expect(pickedAt).toBeGreaterThan(0);
    expect(world.tick).toBeGreaterThan(pickedAt + 900);
    expect(world.cards!.owned.some((id) => c4.includes(id))).toBe(true);
    expect(local.survival!.cards).toBeDefined();
    const replay = runLog(header, log, world.tick);
    expect(hashWorldHex(replay.world)).toBe(hashWorldHex(world));
    expect(hashLocalHex(replay.local)).toBe(hashLocalHex(local));
  });

  it.each([undefined, "heart"] as const)("heart mode %s keeps its exact world/local hash and absent card state", (mode) => {
    const header = testHeader({ mode }); const first = runLog(header, [], 0); const log: ReplayEntry[] = [];
    expect(hashWorldHex(first.world)).toBe("643efb57"); expect(hashLocalHex(first.local)).toBe("41985141");
    for (let tick = 0; tick < 300; tick++) stepMatch(first.world, first.local,
      tick === 10 ? [{ type: "arrows", mask: 8 }] : tick === 200 ? [{ type: "arrows", mask: 0 }] : [], tick === 0 ? [{ type: "start" }] : [], log);
    const replay = runLog(header, log, 300);
    expect(hashWorldHex(replay.world)).toBe("168f1f6e"); expect(hashLocalHex(replay.local)).toBe("f6e272f8");
    expect("cards" in replay.world).toBe(false); expect("cardOffer" in replay.world).toBe(false);
  });

  it("replays typed commands with card counters, delayed lines, burn, crit and fractional local HP identically", () => {
    const ids: CardId[] = ["echo-thread", "jade-dew", "blood-drinker", "swift-brush", "severing-truth", "arcing-qi", "ember-ink", "storm-verse", "eternal-flow"];
    function initial() {
      const m = setup(ids); target(m); m.local.hp = 800; m.local.survival!.healPerCleanWordPm = 4;
      m.world.phase = "prep"; applyCommand(m.world, { type: "start" });
      return m;
    }
    const a = initial(), b = initial(); const log: { tick: number; commands: SimCommand[] }[] = [];
    for (let tick = 0; tick < 650; tick++) {
      const w = liveWords(a.world, 0).find((row) => row.kind === "slot" && row.slot !== 1 && row.slot !== 5);
      const commands: SimCommand[] = w ? [{ type: "key", seat: 0, letter: w.text.charCodeAt(w.typed) - 97, ms: tick * 17, origin: a.origin, aim: null }] : [];
      stepLocal(a.local, a.world, []); const fed = [...commands, ...drainLocalCommands(a.local)];
      log.push({ tick, commands: fed }); step(a.world, fed);
    }
    for (const row of log) { stepLocal(b.local, b.world, []); drainLocalCommands(b.local); step(b.world, row.commands); }
    expect(a.of("word-complete").length).toBeGreaterThan(3);
    expect(a.of("card-lifesteal").length).toBeGreaterThan(0);
    expect(hashWorldHex(a.world)).toBe(hashWorldHex(b.world)); expect(hashLocalHex(a.local)).toBe(hashLocalHex(b.local));
    expect(hashedFloats(a.world, HASH_SKIP)).toEqual([]); expect(hashedFloats(a.local, LOCAL_HASH_SKIP)).toEqual([]);
  });
});
