import { describe, expect, it, vi } from "vitest";
import { optionsFromUrl, startApp } from "../../src/app/app";
import { createGarden } from "../../src/app/garden";
import { gardenWords, readBook, rememberBook } from "../../src/app/garden-book";
import { isRightRecall, learningRuleProblems, type DeckSource, type IcLearningEvent } from "../../src/app/learning";
import type { JsonStore } from "../../src/app/storage";
import { WORD_GARDEN } from "../../src/content/data/garden";
import { selectMode, STAGES } from "../../src/content/data/stage-m0a";
import type { WordGroup } from "../../src/content/types";

function source(...rows: [string, string, WordGroup, number][]): DeckSource {
  return { records: rows.map(([text, , group, mastery]) => ({ wordId: text, text, level: 1, group, mastery, recalls: 0 })),
    gloss: new Map(rows.map(([text, vi]) => [text, { vi, ipa: "" }])), fallback: false, dueCount: 0 };
}
function setup(words: DeckSource, wpm = 35) {
  const data = new Map<string, string>();
  const store: JsonStore = { readJson: k => JSON.parse(data.get(k) ?? "null"),
    writeJson(k, v) { data.set(k, JSON.stringify(v)); return true; } };
  const events: IcLearningEvent[] = [];
  let time = 100;
  return { store, data, events, open: () => createGarden({ source: words, recent: [], wpm, store, now: () => time,
    send: e => events.push(e) }), advance(ms: number) { time += ms; } };
}
const cold = source(["cold", "lạnh", "weak", 14]);

describe("Word Garden", () => {
  it("enters study without touching any battle host, even if there is no pack", async () => {
    expect(selectMode("word-garden").rules).toBe("study");
    expect(STAGES["word-garden"]).toBeUndefined();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const app = startApp({ defaultView: { location: { search: "" } } } as Document,
        optionsFromUrl("?mode=word-garden&skills=talisman", false));
      expect((await app.garden)?.sample).toBe(true);
      expect(app.trial()).toBeNull();
      app.dispose();
    } finally { warn.mockRestore(); }
  });

  it("warms study words but only speaks a completed submission, including a correction", () => {
    const prepare = vi.fn(), pronounce = vi.fn();
    const g = createGarden({ source: cold, wpm: 35, store: setup(cold).store, recent: [], dryRun: true, prepare, pronounce });
    expect(prepare).toHaveBeenCalledWith(["cold"]);
    g.submit("col");
    expect(pronounce).not.toHaveBeenCalled();
    g.submit("Cold");
    g.show();
    expect(pronounce.mock.calls).toEqual([["cold"]]);
    g.submit("cold");
    expect(pronounce.mock.calls).toEqual([["cold"], ["cold"]]);
    g.dispose();
  });

  it("uses three base words for an empty book, with no real learning or storage", () => {
    const f = setup(source(["new", "mới", "new", 0]));
    const g = f.open();
    expect(g.sample).toBe(true);
    expect(g.total).toBe(3);
    for (let n = 0; n < 2; n++) for (const word of WORD_GARDEN.sample) g.submit(word);
    expect(g.result()).toMatchObject({ written: 3, sample: true, needed: 2 });
    expect(f.events).toEqual([]);
    expect(f.data.size).toBe(0);
  });

  it("keeps one immediate spelling distinct from a right recall and schedules it for tomorrow", () => {
    const f = setup(cold);
    const g = f.open();
    expect(g.prompt()).toMatchObject({ round: "recognize", text: "cold", sentence: "The water is cold." });
    expect(g.submit("col")?.differences.at(-1)).toEqual({ typed: "", expected: "d", same: false });
    expect(g.prompt()?.round).toBe("recognize");
    g.submit("Cold");
    expect(g.prompt()).toEqual({ index: 0, round: "recall", vi: "lạnh", correcting: false, sentence: "The water is ____." });
    g.submit("  COLD ");
    expect(g.result()).toMatchObject({ written: 1, needed: 1, passed: true, immediateOnly: true });
    expect(f.events).toHaveLength(3);
    expect(learningRuleProblems(f.events, { queued: true })).toEqual([]);
    for (const e of f.events) {
      expect(e).toMatchObject({ channel: "typing", hintUsed: true, activityType: "review-card" });
      expect(isRightRecall(e.activityType, e.result, e.hintUsed)).toBe(false);
    }
    f.advance(86_399_999);
    expect(f.open().sample).toBe(true);
    f.advance(1);
    const later = f.open();
    later.skip();
    later.submit("cold");
    expect(later.result()?.delayed).toEqual({ total: 1, repeated: 1, recovered: 0 });
  });

  it.each(["show", "miss", "skip"])("locks the first result across a mid-session exit after %s", action => {
    const f = setup(source(["cold", "lạnh", "weak", 1], ["day", "ngày", "weak", 2]));
    const g = f.open();
    g.submit("cold"); g.skip();
    if (action === "miss") g.submit("colder");
    else if (action === "show") g.show();
    else g.skip();
    g.dispose();
    const n = f.events.length;
    const next = f.open();
    expect(next.resumed).toBe(true);
    expect(f.events).toHaveLength(n);
    if (action !== "skip") {
      expect(next.prompt()).toMatchObject({ correcting: true, text: "cold" });
      next.submit("cold");
    }
    next.submit("day");
    next.submit("cold");
    expect(next.result()).toMatchObject({ passed: false, written: 1, needed: 2 });
    expect(JSON.stringify([...f.data.values()])).not.toContain("colder");
    const again = f.open();
    expect(again.total).toBe(1);
    expect(again.prompt()?.text).toBe("cold");
    again.skip();
    f.advance(86_400_000);
    again.submit("cold");
    expect(again.result()?.delayed.recovered).toBe(1);
  });

  it("keeps dry-run drafts out of the learning queue and the local schedule", () => {
    const f = setup(cold);
    const g = createGarden({ source: cold, recent: [], wpm: 25, dryRun: true, store: f.store, send: e => f.events.push(e) });
    g.submit("cold");
    g.submit("cold");
    expect(g.drafts).toHaveLength(2);
    expect(g.drafts.every(e => e.dryRun && e.hintUsed)).toBe(true);
    expect(f.events).toHaveLength(0);
    expect(f.data.size).toBe(0);
  });

  it("orders mistakes before weak and due, filters ambiguity, blocked words and unseen entries", () => {
    const words = source(["cold", "lạnh", "due", 90], ["day", "ngày", "weak", 5], ["easy", "dễ", "due", 4],
      ["new", "mới", "new", 0], ["young", "trẻ", "new", 0], ["car", "xe", "weak", 8],
      ["bus", "xe", "weak", 2], ["gun", "súng", "due", 40], ["cat", "", "weak", 0],
      ["hot", "nóng", "due", 51], ["hello", "xin chào", "known", 80]);
    const f = setup(words);
    rememberBook([{ kind: "mistyped", text: "cold", wordId: "cold", vi: "lạnh" }], [], f.store);
    const book = readBook(f.store);
    expect(gardenWords(words, book, ["new"], 1).words.map(w => w.text)).toEqual(["cold", "new", "easy", "day", "hot"]);
    expect(gardenWords({ ...source(), fallback: true }, book, [], 1).words.map(w => w.text)).toEqual(["cold"]);
  });

  it("uses two groups below 25 WPM, caps at six and scores four first answers out of six", () => {
    const f = setup(source(...["air", "bat", "car", "day", "ear", "fog", "gum"].map((w, n) =>
      [w, "nghĩa " + n, "weak", 1] as [string, string, WordGroup, number])), 24);
    const g = f.open();
    expect(g.total).toBe(6);
    for (const group of [["air", "bat", "car"], ["day", "ear", "fog"]]) {
      for (const word of group) { expect(g.prompt()?.text).toBe(word); g.skip(); }
      for (const [i, w] of group.entries()) { expect(g.prompt()?.round).toBe("recall"); i === 0 ? g.skip() : g.submit(w); }
    }
    expect(g.result()).toMatchObject({ passed: true, written: 4, needed: 4 });
  });
});
