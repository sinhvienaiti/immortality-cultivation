import { describe, expect, it } from "vitest";
import type { ScriptureResult } from "../../src/scripture/contract";
import { BACKUP, dayOf, freshSave, KEY, kindOf, loadSave, moreAt, optionsText, playedOnce, recordRun, repeatAt, takeChest, takeOptions, upgrade, usualWpm, writeSave, type Store } from "../../src/scripture/store";

const memory = (): Store & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => { data.set(key, value); return true; } };
};
const NOW = new Date(2027, 0, 1, 12).getTime();
const run = (over: Partial<ScriptureResult> = {}): ScriptureResult => ({
  v: 1, id: "r" + Math.round((over.endedAt ?? NOW) + (over.wpm ?? 0)), endedAt: NOW, mode: "time", size: 60, textId: null, wpm: 50, raw: 52, accuracy: 97, consistency: 80,
  words: 50, cleanWords: 45, bestChain: 20, ink: 300, score: 5000, chest: 2, missed: [], ...over,
});

describe("scripture store", () => {
  it.each([
    ["highlight", "word", ["off", "letter", "word", "next", "two", "three"]],
    ["done", "shown", ["shown", "faded", "hidden", "dots"]],
    ["typos", "mark", ["mark", "below", "instead", "both"]],
    ["unit", "wpm", ["wpm", "cpm", "wps", "cps", "wph"]],
    ["wordSpeed", false, [true, false]],
    ["quickEnd", false, [true, false]],
    ["minBurst", 0, [0, 5, 30, 200]],
    ["wipe", false, [true, false]],
    ["oppositeShift", false, [true, false]],
    ["rows", 3, [1, 3, "all"]],
    ["lift", "smooth", ["smooth", "jump"]],
    ["away", true, [true, false]],
    ["numberSize", "small", ["small", "large"]],
    ["leftStyle", "number", ["number", "bar", "both", "flash"]],
  ] as const)("keeps %s and repairs missing or unknown choices", (key, initial, choices) => {
    const read = (options: object) => upgrade({ v: 1, options })!.options[key];
    expect(freshSave().options[key]).toBe(initial);
    expect(read({})).toBe(initial);
    expect(read({ [key]: "unknown" })).toBe(initial);
    for (const value of choices) expect(read({ [key]: value })).toBe(value);
  });
  it("rejects word speeds outside the page speed range", () => {
    for (const minBurst of [-1, 4, 30.5, 201, "30"]) expect(upgrade({ v: 1, options: { minBurst } })!.options.minBurst).toBe(0);
  });
  it("enables the swordsman for old saves and remembers an explicit opt-out", () => {
    const store = memory();
    store.data.set(KEY, JSON.stringify({ v: 1, options: { theme: "night" } }));
    const save = loadSave(store);
    expect(save.options).toMatchObject({ theme: "night", swordsman: true });
    save.options.swordsman = false;
    writeSave(save, store);
    expect(loadSave(store).options.swordsman).toBe(false);
  });
  it("keeps the restart key of older saves", () => {
    const store = memory();
    for (const [old, now] of [["tab", "tab"], ["enter", "off"]]) {
      store.data.set(KEY, JSON.stringify({ v: 1, options: { restart: old } }));
      expect(loadSave(store).options.quick).toBe(now);
    }
  });
  it("turns the old switch for the mistake sound into a choice, and mends odd values", () => {
    const old = (options: object) => { const store = memory(); store.data.set(KEY, JSON.stringify({ v: 1, options })); return loadSave(store).options; };
    expect(old({ slip: false }).slip).toBe("any");
    expect(old({ slip: true }).slip).toBe("soft");
    expect(old({ slip: "none" }).slip).toBe("none");
    expect(old({ tape: "left", keyShape: 3, warn: 7, paceShape: "star", paceRepeat: "yes" })).toMatchObject({ tape: "off", keyShape: "stagger", warn: 0, paceShape: "same", paceRepeat: false });
  });

  it("writes, reads back, and survives a broken main slot", () => {
    const store = memory();
    const save = freshSave();
    save.lifetime = 120;
    writeSave(save, store);
    save.lifetime = 240;
    writeSave(save, store);
    expect(loadSave(store)).toEqual(save);
    store.data.set(KEY, "{broken");
    expect(loadSave(store).lifetime).toBe(120);
    // A broken value never replaces the good backup.
    writeSave(save, store);
    expect(JSON.parse(store.data.get(BACKUP)!).lifetime).toBe(120);
    expect(loadSave(memory())).toEqual(freshSave());
  });
  it("repairs odd values and refuses other versions", () => {
    expect(upgrade({ v: 2 })).toBeNull();
    expect(upgrade([])).toBeNull();
    const save = upgrade({ v: 1, options: { mode: "haiku", stop: "never", read: 3, topic: "../x", rows: 2, blind: "yes", time: 2, words: 9000, letters: "odd", erase: 1, minWpm: -4, minAccuracy: 400, unit: "kph", width: 3, done: "", scenery: 12, textSize: 500, wordLevel: -3, practice: "guess", mistakes: 2, fix: "", theme: "neon", font: "comic", glide: 3, pace: "fast", effect: "boom", strength: "mega", readVolume: 7 }, lifetime: 600, ink: "x", owned: ["nope", "ink-lapis"], worn: { ink: "ink-plum" }, runs: [{}, null], pending: [{ kind: "treasure", id: "nope" }] })!;
    expect(save.options).toEqual(freshSave().options);
    expect(save.ink).toBe(0);
    expect(save.owned).toContain("ink-lapis");
    expect(save.owned).toContain("ink-spring");
    expect(save.worn.ink).toBe("ink-jade");
    expect(save.runs).toEqual([]);
    expect(save.pending).toEqual([]);
  });
  it("remembers who you run as and how fast the swordsman is", () => {
    const options = (over: object) => upgrade({ v: 1, options: over })!.options;
    expect(options({}).place).toBe("change");
    expect(options({ place: "palace" }).place).toBe("palace");
    expect(options({ place: "moon" }).place).toBe("change");
    expect(freshSave().options).toMatchObject({ role: "swordsman", hunter: 0 });
    expect(options({ role: "bandit", hunter: 55 })).toMatchObject({ role: "bandit", hunter: 55 });
    expect(options({ role: "crow", hunter: 9000 }).role).toBe("swordsman");
    expect(options({ hunter: 9000 }).hunter).toBeLessThanOrEqual(200);
    expect(options({ hunter: "fast" }).hunter).toBe(0);
  });
  it("gives old saves the dark page they saw over the scenery, and keeps later choices", () => {
    const options = (over: object) => upgrade({ v: 1, options: over })!.options;
    expect(options({ theme: "day", showInk: true })).toMatchObject({ theme: "night", showInk: false });
    expect(options({ theme: "day", swordsman: false }).theme).toBe("day");
    expect(options({ theme: "day", showInk: true, backdrop: "clear" })).toMatchObject({ theme: "day", showInk: true });
    expect(options({ backdrop: "plain" }).backdrop).toBe("plain");
    expect(options({ backdrop: "fog" }).backdrop).toBe("clear");
    expect(options({ colors: { ink: "#abcdef", typed: "red;x", nope: 1 } }).colors).toEqual({ ...freshSave().options.colors, ink: "#abcdef" });
    expect(options({ fontName: 'Comic "Sans"; x{}' }).fontName).toBe("Comic Sans x");
  });
  it("keeps sizes of the player's own and the old caret choice", () => {
    expect(upgrade({ v: 1, options: { time: 45, words: 75, glide: false } })!.options).toMatchObject({ time: 45, words: 75, glide: "off" });
    expect(upgrade({ v: 1, options: { glide: true } })!.options.glide).toBe("normal");
  });
  it("settings go out as text and come back; nothing else comes with them", () => {
    const save = freshSave();
    Object.assign(save.options, { theme: "night", erase: "off", minWpm: 45 });
    const text = optionsText(save);
    const other = { ...freshSave(), ink: 9, lifetime: 30 };
    expect(takeOptions(other, text)).toBe(true);
    expect(other.options).toEqual(save.options);
    expect([other.ink, other.lifetime]).toEqual([9, 30]);
    for (const bad of ["", "{}", "[1]", "null", '{"scripture":2,"options":{}}']) expect(takeOptions(other, bad)).toBe(false);
    expect(other.options.theme).toBe("night");
  });
  it("the same page again pays as its second time", () => {
    const save = freshSave();
    expect(repeatAt(save, "text-a", NOW)).toBe(1);
    playedOnce(save, "text-a", NOW);
    expect(repeatAt(save, "text-a", NOW)).toBeLessThan(1);
    const once = repeatAt(save, "text-a", NOW);
    playedOnce(save, "text-a", NOW);
    expect(repeatAt(save, "text-a", NOW)).toBe(once);
  });
  it("usual speed is the median of the last ten runs of the same kind", () => {
    const save = freshSave();
    expect(usualWpm(save, "time:60")).toBeNull();
    for (let i = 1; i <= 12; i += 1) recordRun(save, run({ wpm: i * 10 }), 1);
    recordRun(save, run({ size: 15, wpm: 500 }), 1);
    expect(usualWpm(save, kindOf("time", 60))).toBe(75);
  });
  it("first run sets the record quietly; later ones announce it; careless runs never do", () => {
    const save = freshSave();
    expect(recordRun(save, run(), 1).newBest).toBe(false);
    expect(recordRun(save, run({ wpm: 60 }), 1)).toMatchObject({ newBest: true, best: 60, usual: 50 });
    expect(recordRun(save, run({ wpm: 90, accuracy: 60, ink: 0 }), 1)).toMatchObject({ newBest: false, best: 60 });
  });
  it("more pages in a row pay more, until a ten-minute rest", () => {
    const save = freshSave();
    expect(moreAt(save, NOW)).toBe(1);
    for (let i = 0; i < 7; i += 1) recordRun(save, run({ endedAt: NOW + i * 60_000 }), 1);
    expect(moreAt(save, NOW + 7 * 60_000)).toBe(1.5);
    expect(moreAt(save, NOW + 17 * 60_000)).toBe(1);
  });
  it("a passage pays less each time the same day", () => {
    const save = freshSave();
    const seen: number[] = [];
    for (let i = 0; i < 5; i += 1) { seen.push(repeatAt(save, "L001-P001", NOW)); recordRun(save, run({ mode: "passage", textId: "L001-P001" }), 1); }
    expect(seen).toEqual([1, 0.6, 0.3, 0.1, 0.1]);
    expect(repeatAt(save, "L001-P002", NOW)).toBe(1);
    expect(repeatAt(save, null, NOW)).toBe(1);
    expect(repeatAt(save, "L001-P001", NOW + 86_400_000)).toBe(1);
    expect(dayOf(NOW)).toBe("2027-1-1");
  });
  it("opens pages on lifetime words and takes one thing from a chest", () => {
    const save = freshSave();
    save.lifetime = 470;
    expect(recordRun(save, run(), 0.5).pages).toEqual([]);
    expect(save.lifetime).toBe(495);
    expect(recordRun(save, run({ ink: 0 }), 1).pages).toEqual([]);
    save.pending = [{ kind: "treasure", id: "ink-lapis" }, { kind: "fragment", words: 15 }];
    expect(takeChest(save, 1)).toEqual([0]);
    expect(save.owned).toContain("ink-spring");
    expect(save.pending).toBeNull();
    save.pending = [{ kind: "treasure", id: "ink-lapis" }];
    takeChest(save, 0);
    expect(save.worn.ink).toBe("ink-lapis");
    expect(takeChest(save, 0)).toEqual([]);
  });
});
