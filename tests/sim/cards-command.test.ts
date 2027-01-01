import { describe, expect, it, vi } from "vitest";
import { chooseWord, mobileArrows, survivalHeader } from "../../scripts/balance/survival-bot";
import { createLearning, learningRuleProblems } from "../../src/app/learning";
import { cardDefsFor } from "../../src/content/data/talisman-cards";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import type { DeckWord, ReplayEntry, SimCommand, World } from "../../src/content/types";
import { createLocal } from "../../src/local/index";
import { HASH_SKIP, hashedFloats, hashLocalHex, hashWorldHex } from "../../src/sim/hash";
import { spawnBeast } from "../../src/sim/spawn";
import { breakTicks, checkWaves, continueBreak } from "../../src/sim/waves";
import { applyCommand, createWorld, runLog, step, stepMatch } from "../../src/sim/world";
import { deckUseOf, isBanQuyetLive, liveWords } from "../../src/sim/words";
import { createNewWordLedger } from "../../src/typing/new-word-ledger";
import { testHeader } from "../local/fakes";

const deck: DeckWord[] = ["river", "stone", "flame", "guard", "crane", "garden", "silver", "winter", "ribbon"].map((text) => ({
  wordId: text, text, group: "known", mastery: 90, recalls: 3, assumed: false,
}));

function setup(over: Parameters<typeof testHeader>[0] = {}) {
  const header = testHeader({ mode: "survival", deck, ...over });
  const world = createWorld(stage, header.seed, header);
  step(world, [{ type: "start" }]);
  // Offer-command units start with recorded mid-match history; the journal and replay cases below build it themselves.
  world.cards!.seenWords.splice(0, world.cards!.seenWords.length, ...header.deck.map((word) => ({ seat: 0, wordId: word.wordId })));
  return world;
}

/** Unit fixture at a cleared wave's real cleanup boundary. */
function endWave(world: World, wave = 1): void {
  world.phase = "wave";
  world.waves.index = wave;
  world.waves.groupsTotal = 0;
  world.waves.groupsSpawned = 0;
  world.waves.startedAt = world.tick - 1;
  world.waves.liveByWave[wave] = 0;
  checkWaves(world);
}

function card(world: World, choice: Extract<SimCommand, { type: "card" }>["choice"]): void {
  applyCommand(world, { type: "card", seat: 0, pick: world.cardOffer!.pick, choice });
}

describe("card turn and command (552)", () => {
  it("journals only words actually assigned to the bar, excluding learn-ahead and dim previews", () => {
    const fresh = { ...deck[0]!, wordId: "voyage", text: "voyage", group: "new" as const };
    const header = testHeader({ mode: "survival", deck: [...deck, fresh], newWordAllowance: 1 });
    const world = createWorld(stage, header.seed, header);
    applyCommand(world, { type: "learn-ahead", seat: 0, wordId: fresh.wordId, correct: true });
    expect(deckUseOf(world, 0, deck.length).meetings).toBe(1);
    expect(world.cards!.seenWords).toEqual([]);
    step(world, [{ type: "start" }]);
    const assigned = world.events.drain().filter((event) => event.type === "word-assigned");
    expect(assigned.length).toBeGreaterThan(0);
    expect(world.cards!.seenWords).toEqual(assigned.map((event) => ({ seat: event.seat, wordId: event.wordId })));
    const before = [...world.cards!.seenWords];
    step(world);
    expect(world.cards!.seenWords).toEqual(before);
  });

  it.each([1, 2, 3, 4, 5])("opens one turn at wave %i's break, with three seen words and distinct prefixes", (wave) => {
    const world = setup();
    const seen = [...world.cards!.seenWords];
    endWave(world, wave);
    expect(world.phase).toBe("break");
    expect(world.cardOffer).toMatchObject({ seat: 0, pick: 1, renewsThisBreak: 0 });
    const offer = world.cardOffer!;
    expect(offer.ids).toHaveLength(3);
    expect(new Set(offer.ids).size).toBe(3);
    expect(offer.words).toHaveLength(3);
    expect(new Set(offer.words.map((word) => word.text.slice(0, 2))).size).toBe(3);
    for (const word of offer.words) {
      expect(seen).toContainEqual({ seat: 0, wordId: word.wordId });
      expect(word.text).toMatch(/^[a-z]{5,8}$/);
      expect(deck.some((row) => row.wordId === word.wordId && row.text === word.text)).toBe(true);
    }
    checkWaves(world);
    expect(world.cards!.pick).toBe(1);
    expect(world.events.drain().filter((event) => event.type === "card-offer")).toHaveLength(1);
  });

  it("filters unshown words, short/long words, shared prefixes and another seat's words", () => {
    const words = ["sun", "waterfall", "river", "ribbon", "stone", "flame", "crane", "guard"];
    const world = setup({ deck: words.map((text) => ({ ...deck[0]!, wordId: text, text })) });
    world.cards!.seenWords.splice(0, world.cards!.seenWords.length,
      ...words.slice(0, -1).map((wordId) => ({ seat: 0, wordId })), { seat: 1, wordId: "guard" }, { seat: 0, wordId: "outside-deck" });
    endWave(world);
    for (let renew = 0; renew < 3; renew += 1) {
      const offer = world.cardOffer!;
      expect(new Set(offer.words.map((word) => word.text.slice(0, 2))).size).toBe(3);
      expect(offer.words.every((word) => ["river", "ribbon", "stone", "flame", "crane"].includes(word.text))).toBe(true);
      if (renew < 2) card(world, "renew");
    }
  });

  it("never invents unseen words or advances the card RNG on an ineligible tiny deck", () => {
    const world = setup({ deck: deck.slice(0, 2) });
    const rng = world.cards!.rng.state;
    endWave(world);
    expect(world.cardOffer).toBeUndefined();
    expect(world.cards!.pick).toBe(0);
    expect(world.cards!.rng.state).toBe(rng);
  });

  it("charges 0, 25, then 50 across turns, while allowing only two renewals per turn", () => {
    const world = setup();
    endWave(world);
    world.economy.wallets[0]!.linhSa = 200;
    card(world, "renew");
    expect(world.economy.wallets[0]!.linhSa).toBe(200);
    card(world, "renew");
    expect(world.economy.wallets[0]!.linhSa).toBe(175);
    expect(world.cards!.renewsTotal).toBe(2);
    expect(world.cardOffer!.renewsThisBreak).toBe(2);
    const before = hashWorldHex(world);
    card(world, "renew");
    expect(hashWorldHex(world)).toBe(before);
    card(world, "pass");
    expect(world.economy.wallets[0]!.linhSa).toBe(205);
    endWave(world, 2);
    expect(world.cardOffer!.renewsThisBreak).toBe(0);
    expect(world.cards!.renewsTotal).toBe(2);
    const wallet = world.economy.wallets[0]!.linhSa;
    card(world, "renew");
    card(world, "renew");
    expect(world.economy.wallets[0]!.linhSa).toBe(wallet - 100);
    expect(world.events.drain().filter((event) => event.type === "card-renew").map((event) => event.cost)).toEqual([0, 25, 50, 50]);
    expect(world.stats.linhSaSpent).toBe(125);
  });

  it("allows the free renewal with an empty wallet, rejects unpaid renewal atomically and pays pass once", () => {
    const world = setup();
    endWave(world);
    world.economy.wallets[0]!.linhSa = 0;
    card(world, "renew");
    expect(world.cards!.renewsTotal).toBe(1);
    const before = hashWorldHex(world);
    card(world, "renew");
    expect(hashWorldHex(world)).toBe(before);
    const pick = world.cardOffer!.pick;
    card(world, "pass");
    applyCommand(world, { type: "card", seat: 0, pick, choice: "pass" });
    expect(world.economy.wallets[0]!.linhSa).toBe(30);
    expect(world.cards!.owned).toEqual([]);
    expect(world.events.drain().filter((event) => event.type === "linh-sa" && event.reason === "card")).toEqual([
      expect.objectContaining({ delta: 30, total: 30 }),
    ]);
  });

  it("rejects wrong seats, stale picks, unavailable ids and commands outside a card turn", () => {
    const seat = testHeader().seats[0]!;
    const world = setup({ seats: [seat, { ...seat, seat: 1 }] });
    endWave(world);
    const offer = world.cardOffer!;
    const unavailable = Object.keys(cardDefsFor(world)).find((id) => !offer.ids.includes(id as typeof offer.ids[number]))! as typeof offer.ids[number];
    for (const command of [
      { type: "card", seat: 1, pick: offer.pick, choice: offer.ids[0] },
      { type: "card", seat: 99, pick: offer.pick, choice: "pass" },
      { type: "card", seat: 0, pick: offer.pick - 1, choice: "renew" },
      { type: "card", seat: 0, pick: offer.pick + 1, choice: "pass" },
      { type: "card", seat: 0, pick: offer.pick, choice: unavailable },
    ] as const) {
      const before = hashWorldHex(world);
      applyCommand(world, command);
      expect(hashWorldHex(world)).toBe(before);
    }
    card(world, offer.ids[0]);
    const before = hashWorldHex(world);
    applyCommand(world, { type: "card", seat: 0, pick: offer.pick, choice: "renew" });
    expect(hashWorldHex(world)).toBe(before);
    expect(world.cards!.owned).toEqual([offer.ids[0]]);
  });

  it.each(["balanced", "challenge", "relax", "learn"] as const)("holds all break ticks and rejects continue during a card offer for %s", (preset) => {
    const world = setup({ preset });
    endWave(world);
    const left = world.phaseEndsAt - world.tick;
    expect(left).toBe(breakTicks(world));
    for (let tick = 0; tick < 130; tick += 1) step(world, [{ type: "continue" }]);
    expect(world.phase).toBe("break");
    expect(world.phaseEndsAt - world.tick).toBe(left);
    continueBreak(world);
    expect(world.phase).toBe("break");
    card(world, "pass");
    step(world);
    expect(world.phaseEndsAt - world.tick).toBe(left - 1);
  });

  it("keeps wave pay, picked card and review pay when skipping a long Survival break", () => {
    const w = setup({ preset: "balanced" });
    endWave(w);
    expect(w.phaseEndsAt - w.tick).toBe(28 * 60);
    const chosen = w.cardOffer!.ids[0]!;
    card(w, chosen);
    applyCommand(w, { type: "review-card", seat: 0, wordId: "river", correct: true });
    expect(w.economy.paidWaveEnds).toBeGreaterThan(0);
    expect(w.economy.reviewPaid).toBe(1);
    const wallet = w.economy.wallets[0]!.linhSa;
    applyCommand(w, { type: "continue" });
    expect(w.phase).toBe("warning");
    expect(w.cards!.owned).toContain(chosen);
    expect(w.economy.wallets[0]!.linhSa).toBe(wallet);
  });

  it("opens wave 6 in the boss lull while beasts remain alive, then resumes that lull", () => {
    const world = setup();
    world.phase = "wave";
    world.waves.index = 6;
    world.waves.groupsTotal = world.waves.groupsSpawned = 1;
    world.waves.startedAt = world.tick - 1;
    spawnBeast(world, "phong-lang", "A", { wave: 6 });
    checkWaves(world);
    expect(world.waves.lullStarted).toBe(true);
    expect(world.phase).toBe("lull");
    expect(world.cardOffer).toBeDefined();
    expect(isBanQuyetLive(world, 0)).toBe(false);
    expect(world.waves.endedThrough).toBe(0);
    const left = world.phaseEndsAt - world.tick;
    for (let i = 0; i < left + 5; i += 1) step(world);
    expect(world.phase).toBe("lull");
    expect(world.phaseEndsAt - world.tick).toBe(left);
    expect(world.waves.bossStarted).toBe(false);
    card(world, "pass");
    expect(isBanQuyetLive(world, 0)).toBe(true);
    for (let i = 0; i <= left; i += 1) step(world);
    expect(world.waves.bossStarted).toBe(true);
    expect(world.cardOffer).toBeUndefined();
  });

  it("blocks combat keys, ultimate and all shop commands until the card turn closes", () => {
    const world = setup();
    const live = liveWords(world, 0)[0]!;
    applyCommand(world, { type: "key", seat: 0, letter: live.text.charCodeAt(0) - 97, ms: 0, origin: { x: 0, z: 0 }, aim: null });
    expect(world.words.seats[0]!.locked).toBeGreaterThanOrEqual(0);
    endWave(world);
    expect(world.words.seats[0]!.locked).toBe(-1);
    expect(world.words.live.every((word) => word.typed === 0)).toBe(true);
    const commands: SimCommand[] = [
      { type: "key", seat: 0, letter: 0, ms: 77, origin: { x: 0, z: 0 }, aim: null },
      { type: "backspace", seat: 0 }, { type: "release", seat: 0 },
      { type: "ultimate", seat: 0, origin: { x: 0, z: 0 }, aim: null },
      { type: "buy", seat: 0, item: "hoi-xuan-dan" },
      { type: "place", seat: 0, slot: 0, mech: "kiem-thung" },
      { type: "upgrade", seat: 0, slot: 0 }, { type: "sell", seat: 0, slot: 0 },
    ];
    const before = hashWorldHex(world);
    for (const command of commands) applyCommand(world, command);
    expect(hashWorldHex(world)).toBe(before);
    expect(world.wall.lastKeyMs[0]).toBe(0);
    card(world, "pass");
    applyCommand(world, { type: "buy", seat: 0, item: "hoi-xuan-dan" });
    expect(world.consumables.seats[0]!.slots[0]!.count).toBe(1);
  });

  it.each([false, true])("counts exactly one HC8 remeeting and one card-channel ledger event for a pick (already in ledger: %s)", (known) => {
    const world = setup();
    endWave(world);
    const offer = world.cardOffer!;
    const word = offer.words[0];
    const use = deckUseOf(world, 0, deck.findIndex((row) => row.wordId === word.wordId));
    const meetings = use.meetings;
    const ledger = createNewWordLedger({ v: 1, entries: known ? [{ wordId: word.wordId, firstSeenMs: 500, channel: "slot4" }] : [] });
    const take = vi.spyOn(ledger, "take");
    const learning = createLearning({ dryRun: true, bot: true, ledger, now: () => 1000 });
    world.events.drain();
    card(world, offer.ids[0]);
    applyCommand(world, { type: "card", seat: 0, pick: offer.pick, choice: offer.ids[0] });
    const events = world.events.drain();
    expect(events.filter((event) => event.type === "word-first-seen" && event.channel === "card")).toHaveLength(1);
    expect(use.meetings).toBe(meetings + 1);
    learning.onEvents(events, world);
    expect(take).toHaveBeenCalledExactlyOnceWith(word.wordId, 1000, "card");
    expect(learning.drafts).toHaveLength(1);
    expect(learning.drafts[0]).toMatchObject({ entityId: word.wordId, userAnswer: word.text, result: "correct", channel: "card", activityType: "review-card", hintUsed: true, dryRun: true, bot: true });
    expect(learningRuleProblems(learning.drafts)).toEqual([]);
    expect(ledger.snapshot().entries).toEqual([{ wordId: word.wordId, firstSeenMs: known ? 500 : 1000, channel: known ? "slot4" : "card" }]);
    expect(learning.queue.sent).toBe(0);
  });

  it("remembers seeing a legendary, including a renewed offer that is then passed", () => {
    const world = setup();
    world.cards!.pick = 4;
    endWave(world);
    expect(world.cardOffer!.ids.some((id) => cardDefsFor(world)[id]!.rarity === "legendary")).toBe(true);
    expect(world.cards!.seenLegendary).toBe(true);
    card(world, "renew");
    card(world, "pass");
    expect(world.cards!.seenLegendary).toBe(true);
    expect(world.cards!.owned).toEqual([]);
    expect(hashedFloats(world, HASH_SKIP)).toEqual([]);
  });

  it("replays real battle typing, renewal and a pick with identical world/local hashes", () => {
    const header = survivalHeader({ seed: 7, preset: "balanced", bot: "standard", policy: "mobile" });
    const world = createWorld(stage, header.seed, header);
    const local = createLocal(0, stage, world.gPm, "survival");
    const log: ReplayEntry[] = [];
    let picked = false;
    let chosenWord = -1;
    for (let i = 0; i < 16_000 && !picked && world.phase !== "defeat"; i += 1) {
      const commands: SimCommand[] = [];
      if (i === 0) commands.push({ type: "start" });
      if (world.cardOffer) {
        const offer = world.cardOffer;
        if (offer.renewsThisBreak === 0) commands.push({ type: "card", seat: 0, pick: offer.pick, choice: "renew" });
        else {
          commands.push({ type: "card", seat: 0, pick: offer.pick, choice: offer.ids[0] });
          picked = true;
        }
      } else {
        const words = liveWords(world, 0);
        const word = words.find((row) => row.index === chosenWord && !row.jammed) ?? chooseWord(world, 0);
        if (world.casts.prepared[0]) commands.push({ type: "ultimate", seat: 0, origin: { x: local.x, z: local.z }, aim: null });
        if (word) {
          chosenWord = word.index;
          const target = world.beasts.list.find((beast) => beast.alive);
          commands.push({ type: "key", seat: 0, letter: word.text.charCodeAt(word.typed) - 97, ms: i * 17,
            origin: { x: local.x, z: local.z }, aim: target ? { x: target.x, z: target.z } : null });
        }
      }
      stepMatch(world, local, i % 30 === 0 ? [{ type: "arrows", mask: mobileArrows(world, local) }] : [], commands, log);
      world.events.drain();
    }
    expect({ picked, phase: world.phase, wave: world.waves.index, tick: world.tick }).toMatchObject({ picked: true });
    expect(log.some((entry) => "command" in entry && entry.command.type === "card")).toBe(true);
    const replay = runLog(header, log, world.tick);
    expect(hashWorldHex(replay.world)).toBe(hashWorldHex(world));
    expect(hashLocalHex(replay.local)).toBe(hashLocalHex(local));
    expect(world.cards!.owned).toHaveLength(1);
    expect(world.cards!.renewsTotal).toBe(1);
    expect(world.cardOffer).toBeUndefined();
  });
});
