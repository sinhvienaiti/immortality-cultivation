import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { survivalHeader } from "../../scripts/balance/survival-bot";
import authored from "../../scripts/golden/authored.json";
import { createLearning, learningRuleProblems } from "../../src/app/learning";
import { createMatchRunner, replayCheck } from "../../src/app/match";
import { loadReplays, saveReplay } from "../../src/app/replay-store";
import { splitSentences, type TrialPassage } from "../../src/app/trial-build";
import { GOLDEN_SENTENCES as bank } from "../../src/content/data/golden-sentences";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { SOULS } from "../../src/content/data/souls";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import type { GoldenBubble, SimCommand, World } from "../../src/content/types";
import { goldenTicks, maskedGolden, visibleGolden } from "../../src/sim/golden";
import { HASH_SKIP, hashedFloats, hashLocalHex, hashWorldHex } from "../../src/sim/hash";
import { groundSouls } from "../../src/sim/souls";
import { stepWords } from "../../src/sim/words";
import { allocBeast, applyCommand, createWorld, runLog } from "../../src/sim/world";
import { createNewWordLedger } from "../../src/typing/new-word-ledger";

const rules = SOULS.golden;
const options = { arena: "open", preset: "balanced", policy: "stand", bot: "standard", skills: DEFAULT_SKILLS, seed: 73 } as const;
function field(wpm = 35, seats: 1 | 2 = 1) {
  const header = survivalHeader({ ...options, souls: 1, wpm, seats });
  const w = createWorld(THANH_THACH_AI, header.seed, header);
  w.phase = "wave";
  stepWords(w);
  return w;
}
const soul = (w: World) => w.souls![0]!;
function advance(w: World, n = 1) {
  for (let i = 0; i < n; i++) { w.tick++; stepWords(w); }
}
function trigger(w: World) {
  const s = soul(w);
  s.streak = rules.streak;
  s.nextGoldenAt = s.clock + 1;
  advance(w);
  return s.golden!;
}
function keys(w: World, text: string, send = (c: SimCommand) => applyCommand(w, c)) {
  for (const ch of text.toLowerCase().replace(/[',.?]/g, "")) {
    const ms = w.tick * 16;
    send(ch === " " ? { type: "golden-space", seat: 0, ms }
      : { type: "key", seat: 0, ms, letter: ch.charCodeAt(0) - 97, origin: { x: 0, z: 0 }, aim: null });
  }
}
function choose(w: World, line: string): GoldenBubble {
  const { id, hidden } = bank.find(r => r.words.join(" ") === line)!;
  const g = { id, hidden, text: line, total: 1000, until: soul(w).clock + 1000,
    misses: new Array<number>(line.length).fill(0), hiddenErrors: 0, typed: 0, hiddenStart: -1, hiddenTicks: -1, lastKeyAt: soul(w).clock };
  soul(w).golden = g;
  return g;
}
const back = (w: World) => applyCommand(w, { type: "backspace", seat: 0 });

describe("golden sentences", () => {
  it("verifies every source, exact vocabulary key, mask, point and distribution", () => {
    const lookup = JSON.parse(readFileSync("../../shared/vocabulary/lookup.json", "utf8")).entries;
    const answers = new Map<string, number>();
    const letters = new Map<string, number>(), points = new Map<string, number>();
    expect(new Set(bank.map(r => r.words.join(" "))).size).toBe(400);
    expect(bank.filter(r => r.level === "A1").length).toBeGreaterThanOrEqual(200);
    for (const [index, r] of bank.entries()) {
      const line = r.words.join(" ");
      expect(r.id).toBe(index + 1);
      expect(r.level).toMatch(/^A[12]$/);
      expect(line).toMatch(/^[A-Z][a-zA-Z ',]+[.?]$/);
      expect(line.length).toBeGreaterThanOrEqual(18);
      expect(line.length).toBeLessThanOrEqual(42);
      expect(r.words.length).toBeGreaterThanOrEqual(4);
      expect(r.words.length).toBeLessThanOrEqual(7);
      expect(r.hidden.length).toBe(1);
      const pos = r.hidden[0]!;
      const answer = r.words[pos]!.replace(/[.,?]$/, "");
      expect(answer).toMatch(/^[A-Za-z]{2,}$/);
      const id = answer.toLowerCase();
      answers.set(id, (answers.get(id) ?? 0) + 1);
      expect(r.wordId).toBe(Object.hasOwn(lookup, id) ? id : undefined);
      expect(maskedGolden({ text: line, hidden: r.hidden, typed: 0, misses: [] }).split(" ")[pos]!.replace(/[.,?]$/, ""))
        .toBe(answer[0] + "·".repeat(answer.length - 1));
      const [file, path] = r.source.split("#") as [string, string];
      if (file === "authored.json") {
        expect(authored[Number(path.slice(1))]).toEqual([r.level, r.point, id, line]);
      } else {
        const data = JSON.parse(readFileSync("../../shared/typing-texts/levels/" + file, "utf8"));
        const [passage, n] = path.split(":");
        expect(splitSentences(data.passages.find((p: TrialPassage) => p.id === passage).text)[Number(n) - 1]).toBe(line);
      }
      letters.set(line[0]!, (letters.get(line[0]!) ?? 0) + 1);
      points.set(r.point, (points.get(r.point) ?? 0) + 1);
    }
    expect(letters.size).toBeGreaterThanOrEqual(15);
    expect(Math.max(...letters.values())).toBeLessThanOrEqual(bank.length * .12);
    expect(answers.size).toBeGreaterThanOrEqual(80);
    expect(Math.max(...answers.values())).toBeLessThanOrEqual(12);
    for (const point of ["be", "auxiliary", "article"]) expect(points.get(point)).toBeGreaterThanOrEqual(20);
    for (const point of ["verb-s", "past-verb", "participle", "plural", "comparative", "modal", "preposition", "pronoun"])
      expect(points.get(point)).toBeGreaterThanOrEqual(25);
    const masks = (point: string) => bank.filter(r => r.point === point).map(r => r.words[r.hidden[0]!]!);
    expect(masks("verb-s")).toEqual(expect.arrayContaining(["start", "carry", "sleeps"]));
    const adjectives = bank.filter(r => r.point === "comparative" &&
      ["is", "are", "grows", "grew", "get", "gets", "got", "getting", "feel", "feels", "tastes"].includes(r.words[r.hidden[0]! - 1]!));
    expect(adjectives.length).toBeGreaterThanOrEqual(25);
    expect(adjectives.every(r => /(?:er|worse)[.?]?$/.test(r.words[r.hidden[0]!]!))).toBe(true);
    expect(masks("article").every(w => w === "an" || w === "the")).toBe(true);
    expect(bank.some(r => r.point === "preposition" && /^(Turn|Please put) on /.test(r.words.join(" ")))).toBe(false);
  });

  it("keeps an individual rival and rejection reason for each sentence", () => {
    const notes = readFileSync("scripts/golden/doi-thu.md", "utf8").split("\n")
      .filter(line => /^\| \d+ /.test(line)).map(line => line.split(" | "));
    expect(notes).toHaveLength(400);
    expect(notes.filter(fields => fields[1] === "Mới")).toHaveLength(200);
    for (const row of bank) {
      const fields = notes[row.id - 1]!;
      expect(fields[2]).toBe(row.words.join(" "));
      expect(fields[3]).toBe(row.words[row.hidden[0]!]!.toLowerCase().replace(/[.,?]$/, ""));
      expect(fields[4]).toMatch(/^[a-z]+$/);
      expect(fields[4]).not.toBe(fields[3]);
      expect(fields[5]!.length).toBeGreaterThan(5);
    }
  });

  it("requires both gates, respects the first ten boss seconds and never takes a kit slot", () => {
    const w = field(30), s = soul(w);
    expect(rules).toMatchObject({ gapTicks: 3600, streak: 6, swiftPm: 360 });
    s.clock = rules.gapTicks - 2;
    s.streak = rules.streak;
    advance(w);
    expect(s.golden).toBeNull();
    s.streak--;
    advance(w);
    expect(s.golden).toBeNull();
    w.phase = "boss";
    s.streak++;
    advance(w, 600);
    expect(s.golden).toBeNull();
    // The trial fills the last slots from kills, not sky refills.
    for (let i = s.bubbles.length; i < s.cap; i++) {
      const beast = allocBeast(w);
      beast.alive = false;
      groundSouls(w, beast);
    }
    const ids = s.bubbles.map(b => b.id);
    advance(w);
    const g = s.golden!;
    expect(bank[g.id - 1]?.level).toBe("A1");
    expect(s.bubbles.every(b => b.text[0] !== g.text[0]!.toLowerCase())).toBe(true);
    expect(s.bubbles).toHaveLength(s.cap);
    expect(s.bubbles.map(b => b.id)).toEqual(ids);
    expect(w.events.drain()).toContainEqual(expect.objectContaining({ type: "golden-open", seat: 0, id: g.id, hidden: g.hidden }));
    advance(w, g.total);
    expect(s.golden).toBeNull();
    expect(trigger(w).id).not.toBe(g.id);
  });

  it.each(["release", "backspace", "finish"])("defers the deadline until ordinary word %s", how => {
    const w = field(), s = soul(w), b = s.bubbles[0]!;
    keys(w, b.text[0]!);
    const g = trigger(w);
    advance(w, 180);
    expect(g.until).toBe(-1);
    if (how === "finish") keys(w, b.text.slice(1));
    else if (how === "release") applyCommand(w, { type: "release", seat: 0 });
    else back(w);
    expect(g.until - s.clock).toBe(goldenTicks(g.text, 35));
    expect(g.total).toBe(180 + Math.round(g.text.replace(/[',.?]/g, "").length * 720 * 1.6 / 35));
  });

  it("keeps locks separate, auto-fills punctuation, accepts omitted spaces and backs over automatic characters", () => {
    const w = field(35, 2), g = choose(w, "I'd like an egg, please.");
    const other = JSON.stringify(w.souls![1]);
    const before = hashWorldHex(w);
    keys(w, "I");
    expect(g.typed).toBe(2);
    expect(hashWorldHex(w)).not.toBe(before);
    expect(w.words.sessions[0]!.router.lock).toBe(-1);
    back(w);
    expect(g.typed).toBe(0);
    keys(w, "Id likean egg");
    expect(g.text.slice(0, g.typed)).toBe("I'd like an egg,");
    back(w);
    expect(g.text.slice(0, g.typed)).toBe("I'd like an eg");
    applyCommand(w, { type: "release", seat: 0 });
    expect(g.typed).toBe(0);
    keys(w, "IDLIKEANEGGPLEASE");
    expect(soul(w).golden).toBeNull();
    expect(JSON.stringify(w.souls![1])).toBe(other);
    expect(hashedFloats(w, HASH_SKIP)).toEqual([]);
  });

  it("reveals only the missed letter after three errors there, persists it across Escape, and fires a Clear sword", () => {
    const w = field(), g = choose(w, "Could you check the bill?");
    const b = allocBeast(w);
    b.x = w.heroes![0]!.x + 60000;
    b.z = w.heroes![0]!.z;
    keys(w, "cxx");
    expect(maskedGolden(g)).toBe("C···· you check the bill?");
    expect(g.typed).toBe(1);
    keys(w, "x");
    expect(maskedGolden(g)).toBe("Co··· you check the bill?");
    applyCommand(w, { type: "release", seat: 0 });
    expect(maskedGolden(g)).toBe("Co··· you check the bill?");
    keys(w, g.text);
    expect(w.skills.strikes).toHaveLength(1);
    expect(w.events.drain()).toContainEqual(expect.objectContaining({ type: "golden-done", tier: "Clear", gain: 8, radiusU: 0 }));
  });

  it("pauses under cards and breaks, then expires even under lock without penalty", () => {
    const w = field(), s = soul(w), g = trigger(w);
    keys(w, g.text[0]!);
    const clock = s.clock;
    w.phase = "break";
    advance(w, 40);
    expect(visibleGolden(w, 0)).toBeNull();
    w.phase = "wave";
    w.cardOffer = { seat: 0 } as World["cardOffer"];
    advance(w, 100);
    expect(visibleGolden(w, 0)).toBeNull();
    delete w.cardOffer;
    expect(s.clock).toBe(clock);
    s.streak = 4;
    advance(w, g.total);
    expect(s).toMatchObject({ streak: 4, balance: 3, golden: null });
    expect(w.events.drain()).toContainEqual(expect.objectContaining({ type: "golden-gone", seat: 0, id: g.id }));
    expect(s.swallowUntil).toBe(s.clock + 30);
    const hash = hashWorldHex(w);
    s.swallowUntil--;
    expect(hashWorldHex(w)).not.toBe(hash);
    s.swallowUntil++;
    for (let i = 0; i < 30; i++) {
      keys(w, s.bubbles[0]!.text[0]! + " x");
      expect(w.words.seats[0]!.locked).toBe(-1);
      expect(s.streak).toBe(4);
      advance(w);
    }
    keys(w, s.bubbles[0]!.text[0]!);
    expect(w.words.seats[0]!.locked).toBeGreaterThanOrEqual(0);
  });

  it("does not swallow ordinary keys after an untouched sentence expires", () => {
    const w = field(), s = soul(w), g = trigger(w);
    advance(w, g.total);
    keys(w, s.bubbles[0]!.text[0]!);
    expect(w.words.seats[0]!.locked).toBeGreaterThanOrEqual(0);
  });

  it.each(["first", "middle", "joined"])("times only the hidden word (%s)", position => {
    const w = field(), first = position === "first";
    const g = choose(w, first ? "Can I borrow your pen?" : "Birds can fly very high.");
    const learning = createLearning({ dryRun: true, bot: true, ledger: createNewWordLedger({ v: 1, entries: [] }), now: () => 10000 });
    if (!first) {
      advance(w, 120);
      keys(w, position === "joined" ? "Birds" : "Birds ");
    }
    advance(w, 12);
    keys(w, "c");
    advance(w, 18);
    keys(w, "an");
    advance(w, 90);
    keys(w, g.text.slice(g.typed));
    learning.onEvents(w.events.drain(), w);
    expect(learning.drafts).toHaveLength(1);
    expect(learning.drafts[0]).toMatchObject({ responseMs: 500, userAnswer: "can" });
  });

  it("includes the exact Swift threshold and all targets through 20 m, caps souls and excludes the next unit", () => {
    const w = field(), s = soul(w), g = choose(w, "Are you busy today?");
    s.balance = 27;
    const enemies = [100, 1200000, 1200001].map(dx => {
      const b = allocBeast(w);
      b.x = w.heroes![0]!.x + dx;
      b.z = w.heroes![0]!.z;
      b.hp = b.hpMax = 1000000;
      return b;
    });
    g.until = s.clock + rules.swiftPm;
    keys(w, g.text);
    expect(s.balance).toBe(30);
    expect(enemies.map(b => b.hp < b.hpMax)).toEqual([true, true, false]);
    expect(w.events.drain()).toContainEqual(expect.objectContaining({ type: "golden-done", tier: "Swift", gain: 3, radiusU: 1200000 }));
    const next = choose(w, "Where is my other shoe?");
    next.until = s.clock + rules.swiftPm - 1;
    keys(w, next.text);
    expect(w.events.drain()).toContainEqual(expect.objectContaining({ type: "golden-done", tier: "Clear" }));
  });

  it("drafts exactly one trial recall for a matched hidden word and none for a missing id", () => {
    const w = field();
    const learning = createLearning({ dryRun: true, bot: true, ledger: createNewWordLedger({ v: 1, entries: [] }), now: () => 10000 });
    for (const matched of [true, false]) {
      const row = bank.find(r => !!r.wordId === matched)!;
      const g = choose(w, row.words.join(" "));
      keys(w, g.text);
      learning.onEvents(w.events.drain(), w);
      if (matched) expect(learning.drafts[0]).toMatchObject({ activityType: "typing-skill", hintUsed: true, channel: "trial",
        uid: row.id, itemIndex: 0, seat: 0, entityId: row.wordId, bot: true });
    }
    expect(learning.drafts).toHaveLength(1);
    expect(learningRuleProblems(learning.drafts)).toEqual([]);
    expect(learning.queue.sent).toBe(0);
  });

  it("keeps remote bots out of the human queue and counts a hint as an assisted miss", () => {
    const w = field(35, 2);
    const row = bank.find(r => r.wordId && r.hidden[0] === 0)!;
    const g = choose(w, row.words.join(" "));
    keys(w, g.text[0]! + "zzz" + g.text.slice(1));
    const done = w.events.drain().find(e => e.type === "golden-done")!;
    expect(done).toMatchObject({ tier: "Clear", hiddenErrors: 3 });
    const queued: string[] = [];
    const learning = createLearning({ dryRun: false, ledger: createNewWordLedger({ v: 1, entries: [] }),
      now: () => 10000, send: e => queued.push(e.entityId) });
    learning.onEvents([done, { ...done, seat: 1 }], w);
    learning.flush();
    expect(queued).toEqual([row.wordId]);
    expect(learning.drafts).toHaveLength(1);
    expect(learning.drafts[0]).toMatchObject({ seat: 1, bot: true, dryRun: true, hintUsed: true, userAnswer: "" });
  });

  it("awards twelve for a clean Swift and leaves the ordinary session untouched", () => {
    const w = field();
    const g = trigger(w);
    const before = JSON.stringify(w.words.sessions[0]);
    keys(w, g.text);
    expect(soul(w).balance).toBe(15);
    expect(w.events.drain()).toContainEqual(expect.objectContaining({ type: "golden-done", tier: "Swift", gain: 12 }));
    expect(JSON.stringify(w.words.sessions[0])).toBe(before);
  });

  it("retains golden-space through cache and both replay paths, with no state when disabled", async () => {
    const off = survivalHeader(options);
    const old = createWorld(THANH_THACH_AI, off.seed, off);
    const hash = hashWorldHex(old);
    applyCommand(old, { type: "golden-space", seat: 0, ms: 1 });
    expect(hashWorldHex(old)).toBe(hash);
    expect(old).not.toHaveProperty("souls");
    const runner = createMatchRunner(survivalHeader({ ...options, souls: 1 }));
    runner.send({ type: "start" });
    const w = runner.world;
    for (let i = 0; i < rules.gapTicks + 2000 && !soul(w).golden; i++) {
      runner.tick();
      if (w.cardOffer) runner.send({ type: "card", seat: 0, pick: w.cardOffer.pick, choice: "pass" });
      const b = soul(w).bubbles[0];
      if (b && !soul(w).golden && i % 30 === 0) keys(w, b.text, runner.send);
    }
    const g = soul(w).golden!;
    expect(g).toBeTruthy();
    keys(w, g.text, runner.send);
    runner.tick();
    runner.stop();
    expect(replayCheck(runner)).toMatchObject({ same: true, official: { same: true } });
    const data = new Map<string, string>();
    const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => !!data.set(k, v) };
    expect(await saveReplay("golden", runner.replay(), store)).toBe(true);
    const replay = loadReplays(store)[0]!.replay;
    expect(replay.body.some(e => "command" in e && e.command.type === "golden-space" && e.command.ms === 0)).toBe(true);
    const copy = runLog(replay.header, replay.body, replay.tail.at(-1)!.tick);
    expect([hashWorldHex(copy.world), hashLocalHex(copy.local)]).toEqual([hashWorldHex(w), hashLocalHex(runner.local)]);
  });
});
