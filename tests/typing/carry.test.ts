import { describe, expect, it } from "vitest";
import { createMatchRunner, replayCheck } from "../../src/app/match";
import { buildTrial } from "../../src/app/trial-build";
import { readTrial, scoreTrial } from "../../src/app/trial-score";
import { closeRealm, openPendingRealms } from "../../src/sim/realm";
import { applyCommand } from "../../src/sim/world";
import { huntSession } from "../../src/content/data/hunt";
import { pathSession } from "../../src/content/data/paths";
import { BORROWED_V1 } from "../../src/content/data/short-modes";
import { activityStage } from "../../src/content/data/stage-m0a";
import { matchRulesHash } from "../../src/content/match-rules";
import type { LiveWord, ReplayHeader, World } from "../../src/content/types";
import { openCardOffer } from "../../src/sim/cards";
import { HASH_SKIP, hashedFloats } from "../../src/sim/hash";
import { grantTalisman, startRealmCooldown } from "../../src/sim/talismans";
import { createWorld } from "../../src/sim/world";
import { dealCleanse, dealSeal, liveWords, onBeastGone, onSeatDown, releaseLock, releaseTalismanWord,
  releaseWord, stepWords, typeBackspace, typeKey } from "../../src/sim/words";
import { createCarry, takeCarry } from "../../src/typing/carry";
import { RunCardsInput } from "../../src/ui/run-cards";
import { ReviewModel } from "../../src/ui/review-card";
import { addBeast, testHeader } from "../sim/combat-fixture";
import { arena, keyboard } from "./carry-fixture";
import { coldDeck, key } from "./world-fixture";

const first = (w: World) => liveWords(w, 0)[0]!;
const send = (w: World, c: string, ms: number) => typeKey(w, key(w, c, ms));
const losses = ["death", "boss", "cleanse", "replace", "down", "break", "lull", "card", "cooldown", "quick", "swap"] as const;
function loss(kind: typeof losses[number], carry: boolean) {
  const pouch = ["cooldown", "quick", "swap"].includes(kind);
  const w = arena(7, 25, carry, pouch ? { mode: "survival", skillMode: "talisman" } :
    ["lull", "card"].includes(kind) ? { mode: "survival" } : {});
  const beast = addBeast(w, "lang-dau-dan");
  let word = first(w);
  if (kind === "death" || kind === "boss") word = w.words.live[dealSeal(w, 0, beast)]!;
  if (kind === "cleanse") word = w.words.live[dealCleanse(w, 0, "tam-nhan")]!;
  if (pouch) {
    expect(grantTalisman(w, 0, kind === "quick" ? "sword-ward" : "cloudpiercer")).toBe(true);
    word = liveWords(w, 0).find(x => x.kind === "talisman")!;
  }
  const text = word.text;
  send(w, text[0]!, 12.25);
  expect(word.typed).toBe(1);
  switch (kind) {
    case "death": onBeastGone(w, beast); break;
    case "boss": releaseWord(w, word.index, "phase"); break;
    case "cleanse": releaseWord(w, word.index, "target-gone"); break;
    case "replace": releaseWord(w, word.index, "replaced"); break;
    case "down": onSeatDown(w, 0); stepWords(w); break;
    case "break": w.phase = "break"; stepWords(w); w.phase = "warning"; stepWords(w); break;
    case "card": case "lull":
      w.cards!.seenWords.push(...coldDeck().map(x => ({ seat: 0, wordId: x.wordId })));
      w.phase = kind === "card" ? "break" : "lull";
      openCardOffer(w);
      expect(w.cardOffer).toBeDefined();
      // Instant return isolates the lock reset from the presenter's reveal timer.
      delete w.cardOffer; w.phase = "lull"; break;
    case "swap": releaseTalismanWord(w, word.index); break;
    default: startRealmCooldown(w, kind === "quick");
  }
  expect(w.words.seats[0]!.locked).toBe(-1);
  return { w, tail: text.slice(1) };
}

describe("xu46: involuntary loss", () => {
  it.each(losses)("%s: exact rolling tail, no score, new lock, grace, cast or word event", kind => {
    for (const carry of [false, true]) {
      const { w, tail } = loss(kind, carry);
      w.events.drain();
      const before = JSON.stringify([w.stats, w.words.sessions, w.words.lastKeyTick, w.cards]);
      [...tail].forEach((c, i) => send(w, c, 12.25 + (i + 1) * 720));
      if (!carry) {
        expect(w.words).not.toHaveProperty("carry");
        expect(w.stats.keys).toBe(1 + tail.length);
        expect(w.stats.strayKeys + w.stats.wrongKeys + w.words.sessions[0]!.stats.locks).toBeGreaterThan(1);
        continue;
      }
      expect(JSON.stringify([w.stats, w.words.sessions, w.words.lastKeyTick, w.cards])).toBe(before);
      expect(w.events.drain()).toEqual([]);
      expect(w.words.carry![0]!.rest).toBe("");
      expect(hashedFloats(w, HASH_SKIP)).toEqual([]);
      const target = first(w);
      // A fresh initial wins immediately, even if the tail can start a second word.
      send(w, target.text[0]!, 13 + tail.length * 720);
      expect(target.typed).toBe(1);
      expect(w.words.seats[0]!.locked).toBe(target.index);
    }
  });

  it.each([[10, 2200], [15, 2000], [25, 1200], [45, 666.668], [100, 300], [150, 250]])("uses %i WPM and an inclusive %i ms", (e, limit) => {
    for (const delta of [0, limit, limit + .001, -1]) {
      const s = createCarry(e);
      takeCarry(s, 0, 10.125); s.rest = "bc";
      expect(takeCarry(s, 1, 10.125 + delta)).toBe(delta >= 0 && delta <= limit);
    }
  });
  it("does not restart the clock on removal or revive an expired tail", () => {
    for (const late of [true, false]) {
      const { w, tail } = loss("death", true);
      const next = liveWords(w, 0).find(x => late || x.text[0] !== tail[0])!;
      send(w, late ? tail[0]! : next.text[0]!, late ? 12.251 + w.words.carry![0]!.limitUs / 1000 : 12.25);
      expect(w.stats.keys).toBe(2);
      expect(w.words.carry![0]!.rest).toBe("");
      if (!late) expect(next.typed).toBe(1);
      send(w, tail[1]!, 2300);
      expect(w.stats.keys).toBe(3);
    }
  });
  it("keeps the single kit grace on a stray and charges the second one", () => {
    const { w, tail } = loss("death", true);
    const other = [..."abcdefghijklmnopqrstuvwxyz"].find(c => c !== tail[0] && !liveWords(w, 0).some(x => x.text.startsWith(c)))!;
    send(w, other, 20);
    expect(w.stats.strayKeys).toBe(0);
    expect(w.words.sessions[0]!.stats.forgiven).toBe(1);
    expect(w.words.carry![0]!.rest).toBe(tail);
    send(w, other, 21);
    expect(w.stats.strayKeys).toBe(1);
    expect(w.words.carry![0]!.rest).toBe("");
  });
  it("a voluntary soft switch, release and re-lock never eat an initial", () => {
    const w = arena(), a = first(w);
    const b = liveWords(w, 0).find(v => v !== a && v.text[0] !== a.text[1])!;
    send(w, a.text[0]!, 1);
    send(w, b.text[0]!, 2);
    expect([a.typed, b.typed, w.words.seats[0]!.locked]).toEqual([0, 1, b.index]);
    releaseLock(w, 0);
    send(w, a.text[0]!, 3);
    expect([a.typed, w.stats.keys, w.stats.wrongKeys]).toEqual([1, 3, 0]);
  });
  it("keeps the other seat and an unrelated disappearing word independent", () => {
    const w = arena(8, 45, true, {}, 2);
    const a = first(w), b = liveWords(w, 0)[1]!;
    const text = a.text;
    send(w, text[0]!, 0); releaseWord(w, b.index, "replaced"); send(w, text[1]!, 1);
    expect(a.typed).toBe(2);
    releaseWord(w, a.index, "replaced");
    typeKey(w, { ...key(w, text[2]!, 2), seat: 1 });
    send(w, text[2]!, 2);
    expect(w.words.sessions.map(x => x.stats.keys)).toEqual([2, 1]);
  });
  it("Backspace adjusts the cursor and Esc clears it; finishing never arms carry", () => {
    const w = arena(), a = first(w), text = a.text;
    send(w, text[0]!, 0); send(w, text[1]!, 1); typeBackspace(w, 0);
    releaseWord(w, a.index, "replaced");
    expect(w.words.carry![0]!.rest).toBe(text.slice(1));
    typeBackspace(w, 0);
    const b = first(w);
    send(w, b.text[0]!, 2); releaseLock(w, 0); releaseWord(w, b.index, "replaced");
    expect(w.words.carry![0]!.rest).toBe("");
    for (const c of first(w).text) send(w, c, 3);
    expect(w.stats.words).toBe(1);
    expect(w.words.carry![0]!.rest).toBe("");
  });
});

describe("xu46: different key owners", () => {
  it.each(["victory", "defeat"] as const)("does not skip %s on the last word's tail", phase => {
    for (const carry of [false, true]) {
      const w = arena(7, 35, carry), text = first(w).text;
      let skipped = 0;
      const k = keyboard(w, { intercept() {
        if (w.phase !== phase) return false;
        skipped++;
        return true;
      } });
      k.press(text[0]!, 30);
      w.phase = phase;
      for (const c of text.slice(1)) k.press(c, 31);
      expect(skipped).toBe(carry ? 0 : text.length - 1);
      k.press("a", 32);
      expect(skipped).toBe(carry ? 1 : text.length);
    }
  });

  it.each(["scripture", "truth", "mend", "question"] as const)("takes only the timed-out %s token back out of combat", kind => {
    for (const carry of [false, true]) for (const queued of [false, true]) {
      const w = arena(7, 45, carry, { mode: "survival", skillMode: "talisman", devTools: true });
      applyCommand(w, { type: "dev-next-trial", kind });
      expect(grantTalisman(w, 0, "cloudpiercer")).toBe(true);
      const text = liveWords(w, 0).find(x => x.kind === "talisman")!.text;
      const keys: string[] = [];
      let sheet: ReturnType<typeof buildTrial>;
      const dataset = { submitted: "false" };
      const k = keyboard(w, { realm: () => !w.talismans?.realm ? null : {
        isOpen: true, handleAction: () => true, handleLetter: () => true,
        handleKey(e) { if (dataset.submitted === "false") keys.push(e.key); return true; },
        get typedIndex() { return readTrial(sheet, keys, false).progress.item; },
      } });
      for (const c of text) k.press(c, 1);
      openPendingRealms(w);
      const source = w.talismans!.realm!;
      expect(source.kind).toBe(kind);
      sheet = buildTrial(source, w.header.deck, { entries: [], lookup: {} }, []);
      const tokens = sheet.items.map(i => i.answer).join(" ").split(" ");
      const view = { document: { querySelector: () => ({ dataset, querySelectorAll: () => tokens.map(textContent => ({ textContent })) }) } } as unknown as Window;
      const index = tokens.findIndex(t => /^[a-z]{3,}$/i.test(t));
      expect(index).toBeGreaterThanOrEqual(0);
      for (const token of tokens.slice(0, index)) for (const c of token + " ") k.press(c, 50, { view });
      const token = tokens[index]!;
      k.press(token[0]!, sheet.limitMs - 1, { view });
      const score = scoreTrial(sheet, keys, sheet.limitMs);
      expect(score.timedOut).toBe(true);
      dataset.submitted = "true";
      if (queued) k.press(token[1]!, sheet.limitMs, { view });
      applyCommand(w, { type: "trial-result", uid: source.uid, seat: 0, ...score, quit: false });
      closeRealm(w);
      const count = w.stats.keys;
      const rest = token.slice(queued ? 2 : 1);
      for (const c of rest) k.press(c, sheet.limitMs + 1);
      expect(w.stats.keys - count).toBe(carry ? 0 : rest.length);
      const next = first(w);
      k.press(next.text[0]!, sheet.limitMs + 3);
      if (carry) expect(next.typed).toBe(1);
    }
  });
  it.each(["review", "cards", "realm"])("keeps a rolling tail out of %s and accepts the first mismatch", kind => {
    for (const carry of [false, true]) {
      const w = arena(8, 15, carry, { mode: "survival" });
      const a = liveWords(w, 0).sort((x, y) => y.text.length - x.text.length)[0]!;
      const text = a.text;
      expect(text.length).toBeGreaterThanOrEqual(4);
      const review = new ReviewModel([{ kind: "listening", text: "mountain", wordId: "m", vi: "núi", ipa: "", choices: [], answer: -1 }]);
      const cards = new RunCardsInput();
      const raw: string[] = [];
      let open = false;
      const panel = { get isOpen() { return open; }, handleAction: () => true, handleLetter(c: string) {
        if (kind === "cards") cards.letter(c, w.tick, false);
        else review.letter(c, 0);
        return true;
      } };
      const k = keyboard(w, {
        panel: () => kind === "review" ? panel : null, cards: () => kind === "cards" ? panel : null,
        realm: () => kind === "realm" ? { ...panel, handleKey(e) { raw.push(e.key); return true; } } : null,
      });
      k.press(text[0]!, 0);
      if (kind === "cards") {
        w.phase = "lull";
        w.cards!.seenWords.push(...coldDeck().map(x => ({ seat: 0, wordId: x.wordId })));
        openCardOffer(w); expect(w.cardOffer).toBeDefined(); cards.sync(w.cardOffer, 0);
      } else if (kind === "review") {
        w.phase = "break"; stepWords(w); review.start(800);
      } else releaseWord(w, a.index, "target-gone");
      for (let i = 1; i < text.length; i++) {
        w.tick = i * 48;
        open = kind !== "review" || i >= 2;
        k.press(text[i]!, i * 800);
      }
      const count = () => review.typed.length + cards.mistakes + cards.buffer.length + raw.length;
      expect(count() === 0).toBe(carry);
      if (carry) {
        k.press("z", text.length * 800);
        expect(count()).toBe(1);
      }
      expect(k.commands).toHaveLength(1);
    }
  });

  it("returns mid-tail, records cancellation once and never reconsumes a matching initial", () => {
    const w = arena(), a = first(w), text = a.text;
    let active = false;
    const seen: string[] = [];
    const k = keyboard(w, { panel: () => ({ isOpen: active, handleLetter(c) { seen.push(c); return true; }, handleAction: () => true }) });
    k.press(text[0]!, 10); releaseWord(w, a.index, "replaced");
    active = true; k.press(text[1]!, 11); active = false;
    k.press(text[2]!, 12);
    expect(seen).toEqual([]);
    expect(w.stats.keys).toBe(1);
    k.press(text[1]!, 13);
    expect(w.stats.keys).toBe(2);
    expect(k.commands.at(-2)).toMatchObject({ carryEnded: 1, carryResume: { rest: text.slice(2) } });
    expect(k.commands.at(-1)).not.toHaveProperty("carryEnded");
    expect(k.commands.flatMap(Object.getOwnPropertySymbols)).toEqual([]);
  });

  it("keeps the held word across pause and drops letters at the terminal phases", () => {
    const w = arena(), a = first(w);
    let paused = false;
    const k = keyboard(w, { intercept: () => paused });
    k.press(a.text[0]!, 0); paused = true; k.press(a.text[1]!, 5); paused = false;
    k.press(a.text[1]!, 7000);
    expect(a.typed).toBe(2);
    for (const phase of ["victory", "defeat", "prep"] as const) { w.phase = phase; k.press("x", 7010); }
    expect(k.router.stats.droppedLetters).toBe(3);
    expect(w.stats.keys).toBe(2);
  });

  it("replays sub-tick input and an involuntary down with identical hashes", () => {
    const runner = createMatchRunner({ ...testHeader(), carry: 1 });
    runner.send({ type: "start" }); runner.tick();
    const w = runner.world, text = first(w).text;
    const k = keyboard(w, {}, c => { runner.send(c); });
    k.press(text[0]!, 1.51); runner.send({ type: "down", seat: 0, origin: { x: 0, z: 0 } });
    runner.tick();
    expect(w.words.carry![0]!.rest).toBe(text.slice(1));
    runner.send(key(w, text[1]!, 1.52));
    expect(w.words.carry![0]!.rest).toBe(text.slice(2));
    runner.tick();
    runner.stop();
    expect(replayCheck(runner).official).toMatchObject({ same: true });
  });
});

function checkMode(w: World) {
  w.phase = "wave"; stepWords(w);
  const word: LiveWord = first(w), text = word.text;
  send(w, text[0]!, 0); releaseWord(w, word.index, "replaced");
  for (const c of text.slice(1)) send(w, c, 1);
  expect([w.stats.keys, w.words.seats[0]!.locked, w.stats.strayKeys, w.stats.wrongKeys]).toEqual([1, -1, 0, 0]);
}

const activities = [
  { seed: 7, activity: { id: "twin-tide", v: 1, runId: "t", attempt: 1 } },
  { seed: 20261226, activity: { id: "daily-trial", v: 1, runId: "d", attempt: 1, day: 20261226, threshold: 80, practiceOnly: false } },
  { seed: 20261225, activity: { id: "daily-trial", v: 1, runId: "d", attempt: 2, day: 20261225, threshold: 75, practiceOnly: true } },
  huntSession("k", 7, 0, 1), huntSession("k", 7, 1, 1), pathSession("p", 7, [], 0), pathSession("p", 7, ["risk"], 1),
  pathSession("p", 7, ["safe"], 1), pathSession("p", 7, ["safe", "safe"], 2), pathSession("p", 7, ["safe", "risk"], 2),
  pathSession("p", 7, ["safe", "safe", "safe"], 3), pathSession("p", 7, ["safe", "safe", "risk"], 3),
] as const;
for (const s of activities) it("xu46: " + s.activity.id + " " + s.seed, () => {
  const stage = activityStage(s.activity);
  const h: ReplayHeader = { ...testHeader({ stage, seed: s.seed, skills: BORROWED_V1 }), newWordAllowance: 0,
    mode: "survival", arena: "open", spawn: "spawn" in s ? s.spawn : "front", iceRain: "lotus",
    activity: s.activity, deck: coldDeck(0), carry: 1 };
  checkMode(createWorld(stage, s.seed, { ...h, rulesHash: matchRulesHash(stage, { ...h, fourSkills: true }) }));
});

it.each(["balanced", "challenge", "relax", "learn"] as const)("xu46: %s in Survival fan and open arenas", preset => {
  for (const arena of ["fan", "open"] as const) {
    const h = testHeader({ preset, mode: "survival", skills: BORROWED_V1 });
    const runner = createMatchRunner({ ...h, arena, carry: 1, ...(arena === "open" ? { spawn: "ring", foes: 2, spacedPractice: [] } as const : {}) });
    checkMode(runner.world);
  }
});

it("xu46: the first tail letter falls between checkWaves and sleepSeat, the second lands at review opening", () => {
  const w = arena(8, 15), a = first(w), text = a.text;
  const seen: string[] = [];
  let open = false;
  const k = keyboard(w, { panel: () => ({ isOpen: open, handleLetter(c) { seen.push(c); return true; }, handleAction: () => true }) });
  k.press(text[0]!, 0);
  w.phase = "break";
  k.press(text[1]!, 4);
  stepWords(w);
  open = true;
  k.press(text[2]!, 805);
  expect(seen).toEqual([]);
  k.press("z", 810);
  expect(seen).toEqual(["z"]);
});
