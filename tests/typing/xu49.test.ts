import { expect, it } from "vitest";
import { hashWorld, HASH_SKIP, hashedFloats } from "../../src/sim/hash";
import { coldDeck, key } from "./world-fixture";
import { liveWords, releaseWord, stepWords, typeKey } from "../../src/sim/words";
import { arena, keyboard } from "./carry-fixture";

function split(other = "rain") {
  const deck = coldDeck().map(v => v.text === "rain" ? { ...v, text: other, wordId: other } : v);
  const w = arena(32, 35, true, { deck }), k = keyboard(w);
  const word = (s: string) => liveWords(w, 0).find(v => v.text === s)!;
  const door = word("door"), a = word("apple"), b = word(other);
  for (const c of "doo") k.press(c, 0);
  releaseWord(w, door.index, "replaced");
  w.tick = 6;
  k.press("r", 100);
  return { w, k, a, b };
}

it.each([0, 300, 800, 1500])("casts apple after the r of door with a %i ms gap", gap => {
  const { w, k } = split();
  for (const [i, c] of [..."apple"].entries()) {
    const ms = 100 + gap + i * 200;
    w.tick = Math.floor(ms * .06);
    k.press(c, ms);
  }
  const casts = w.events.drain().filter(e => e.type === "cast");
  expect([casts.map(e => e.wordId), w.stats.wrongKeys, w.stats.strayKeys]).toEqual([["apple"], 0, 0]);
});

it("removes the forgiven typo before the last correct tail letter", () => {
  const w = arena(32), k = keyboard(w);
  const door = liveWords(w, 0).find(x => x.text === "door")!;
  k.press("d", 0);
  releaseWord(w, door.index, "replaced");
  k.press("o", 100); k.press("z", 200); k.press("Backspace", 300);
  expect(w.words.carry![0]!.rest).toBe("or");
  k.press("o", 400); k.press("r", 500);
  expect([w.stats.keys, w.words.carry![0]!.rest]).toEqual([2, ""]);
});

it("locks apple immediately and restores A completely when only rain fits", () => {
  const { w, k, a, b } = split();
  const before = { ...a }, s = w.words.sessions[0]!, slot = a.kitSlot;
  w.tick = 12; k.press("a", 200.125);
  expect([w.words.seats[0]!.locked, a.typed, b.typed]).toEqual([a.index, 1, 0]);
  expect(hashedFloats(w, HASH_SKIP)).toEqual([]);
  const alt = w.words.carry![0]!.alternative!;
  const hash = hashWorld(w);
  delete w.words.carry![0]!.alternative;
  expect(hashWorld(w)).not.toBe(hash);
  w.words.carry![0]!.alternative = alt;
  w.tick = 18; k.press("i", 300);
  expect(a).toEqual(before);
  expect([s.words.touched[slot], s.words.firstTick[slot], s.words.lastTick[slot],
    w.wall.wordFirstMs![a.index], w.wall.wordLastMs![a.index]]).toEqual([0, -1, -1, -1, -1]);
  expect([b.typed, b.firstKeyTick, s.stats.locks, s.stats.keys, w.stats.keys]).toEqual([3, 6, 2, 6, 6]);
  w.tick = 24; k.press("n", 400);
  expect(w.events.drain().filter(e => e.type === "word-complete")).toMatchObject([
    { wordId: "rain", keyTicks: 18, responseMs: 300, errors: 0 },
  ]);
});

it("charges A, even if a third word starts with the wrong key", () => {
  const { w, k, a } = split();
  k.press("a", 200); k.press("h", 300);
  expect([a.typed, a.errors, w.stats.wrongKeys, w.words.seats[0]!.locked]).toEqual([1, 1, 1, a.index]);
  expect(w.words.carry![0]!.alternative).toBeUndefined();
});

function pending() {
  const f = split("rap"), { w, k } = f;
  w.tick = 12; k.press("a", 200);
  w.tick = 18;
  typeKey(w, { ...key(w, "p", 300.25), origin: { x: 6000, z: 12000 } });
  expect(w.stats.words).toBe(0);
  return f;
}

it("commits rap only once after the inclusive tick deadline with the original position", () => {
  const { w } = pending();
  const s = w.words.carry![0]!;
  s.limitUs = 500000;
  w.tick += 30; stepWords(w);
  expect(w.stats.words).toBe(0);
  w.tick++; stepWords(w);
  w.tick++; stepWords(w);
  const events = w.events.drain();
  expect(events.filter(e => e.type === "cast")).toMatchObject([{ wordId: "rap", origin: { x: 6000, z: 12000 } }]);
  expect(events.filter(e => e.type === "word-complete")).toMatchObject([{ keyTicks: 12, responseMs: 200.25 }]);
});

it("keeps the next initial when a mismatch commits rap", () => {
  const { w, k } = pending();
  k.press("h", 400);
  expect(w.events.drain().filter(e => e.type === "cast")).toMatchObject([{ wordId: "rap" }]);
  expect(w.words.live[w.words.seats[0]!.locked]).toMatchObject({ text: "harbor", typed: 1 });
  expect(w.stats.wrongKeys + w.stats.strayKeys).toBe(0);
});

it("commits only A if the player continues it after finishing B", () => {
  const { w, k } = pending();
  for (const c of "ple") k.press(c, 400);
  w.tick += 150; stepWords(w);
  expect(w.events.drain().filter(e => e.type === "cast")).toMatchObject([{ wordId: "apple" }]);
});

it.each(["sleep", "escape", "drop A", "drop B"])("cancels delayed B on %s", why => {
  const { w, k, a, b } = pending();
  if (why === "sleep") { w.phase = "break"; stepWords(w); w.phase = "wave"; }
  if (why === "escape") k.press("Escape", 400);
  if (why.startsWith("drop")) releaseWord(w, why === "drop A" ? a.index : b.index, "replaced");
  w.tick += 150; stepWords(w);
  expect(w.words.carry![0]!.alternative).toBeUndefined();
  expect(w.stats.words).toBe(0);
});

it("rewinds the two readings together, including across the fresh initial", () => {
  const { w, k, a } = pending();
  k.press("Backspace", 350);
  expect(a.typed).toBe(1);
  w.tick += 140; stepWords(w);
  expect(w.stats.words).toBe(0);
  // Re-enter within the held-prefix window in a separate trace.
  const f = pending();
  f.k.press("Backspace", 350); f.k.press("Backspace", 360);
  expect(f.w.words.seats[0]!.locked).toBe(-1);
  f.k.press("a", 380); f.k.press("p", 400);
  f.w.tick += 140; stepWords(f.w);
  expect(f.w.events.drain().filter(e => e.type === "cast")).toMatchObject([{ wordId: "rap" }]);
});

it.each([false, true])("ignores ongoing Vietnamese composition across long gaps (carry=%s)", enabled => {
  const w = arena(32, 35, enabled), k = keyboard(w);
  k.fire("compositionstart");
  k.press("a", 1500, { isComposing: true });
  k.fire("compositionupdate", { data: "â" });
  k.press("s", 2400);
  k.press("Process", 3600);
  k.press("a", 4900, { keyCode: 229 });
  k.press("ấ", 6500);
  k.press("s", 7499);
  expect(k.commands).toEqual([]);
  expect(w.stats.keys).toBe(0);
  k.fire("compositionend", { data: "ấ" });
  k.press("a", 7500);
  expect(k.commands).toMatchObject([{ type: "key", letter: 0 }]);
});

it("continues the tail after erasing a typo that briefly locked a live word", () => {
  const w = arena(32), k = keyboard(w);
  const door = liveWords(w, 0).find(x => x.text === "door")!;
  k.press("d", 0); releaseWord(w, door.index, "replaced");
  k.press("o", 100); k.press("a", 200);
  expect(w.words.live[w.words.seats[0]!.locked]!.text).toBe("apple");
  k.press("Backspace", 300);
  expect(w.words.seats[0]!.locked).toBe(-1);
  expect(w.words.carry![0]!.rest).toBe("or");
  k.press("o", 400); k.press("r", 500);
  expect([w.stats.keys, w.words.carry![0]!.rest]).toEqual([2, ""]);
});

it("replays several shared keys to B without leaving any typed keys on A", () => {
  const { w, a, k } = split("rapt");
  k.press("a", 200); k.press("p", 300);
  expect(a.typed).toBe(2);
  k.press("t", 400);
  expect([a.typed, a.firstLocked, w.stats.keys, w.stats.wrongKeys]).toEqual([0, false, 7, 0]);
  expect(w.events.drain().filter(e => e.type === "cast")).toMatchObject([{ wordId: "rapt" }]);
});

it("returns a recovered prefix to the tail when the next key was a typo", () => {
  const w = arena(3), k = keyboard(w);
  const farm = liveWords(w, 0).find(x => x.text === "farm")!;
  const ant = liveWords(w, 0).find(x => x.text === "ant")!;
  const before = { ...ant };
  k.press("f", 0); releaseWord(w, farm.index, "replaced");
  k.press("a", 100); k.press("n", 200);
  expect(ant.typed).toBe(2);
  k.press("Backspace", 300);
  expect(w.words.carry![0]!.rest).toBe("rm");
  expect(ant).toEqual(before);
  k.press("r", 400); k.press("m", 500);
  expect([w.stats.keys, w.stats.wrongKeys, w.words.seats[0]!.locked, w.words.carry![0]!.rest]).toEqual([2, 0, -1, ""]);
});
