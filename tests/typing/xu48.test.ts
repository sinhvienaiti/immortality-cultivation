import { expect, it } from "vitest";
import { runLog } from "../../src/sim/world";
import { hashLocal, hashWorld, hex32 } from "../../src/sim/hash";
import { createMatchRunner, rebuild } from "../../src/app/match";
import { loadReplays, saveReplay } from "../../src/app/replay-store";
import { createReplayHeader, optionsFromUrl } from "../../src/app/app";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { liveWords, releaseWord, stepWords, typeKey } from "../../src/sim/words";
import { testHeader } from "../sim/combat-fixture";
import { arena, keyboard } from "./carry-fixture";
import { key } from "./world-fixture";

function cut() {
  const w = arena(7, 45), k = keyboard(w);
  const [lost, target] = liveWords(w, 0);
  const tail = lost!.text.slice(1);
  k.press(lost!.text[0]!, 10);
  releaseWord(w, lost!.index, "replaced");
  return { w, k, target: target!, tail, state: w.words.carry![0]! };
}

it("persists the exact carry clock and rebuilds both hashes through the cache", async () => {
  let raw = "";
  const store = { getItem: () => raw || null, setItem(_k: string, v: string) { raw = v; return true; } };
  const r = createMatchRunner({ ...testHeader(), carry: 1 });
  r.send({ type: "start" }); r.tick();
  const text = liveWords(r.world, 0)[0]!.text;
  r.send(key(r.world, text[0]!, 3.125));
  r.send({ type: "down", seat: 0, origin: { x: 0, z: 0 } }); r.tick();
  r.send(key(r.world, text[1]!, 42.75)); r.tick(); r.stop();
  expect(await saveReplay("r", r.replay(), store)).toBe(true);
  const { header, body, tail } = loadReplays(store)[0]!.replay;
  const copy = runLog(header, body, tail.at(-1)!.tick);
  expect({ world: hex32(hashWorld(copy.world)), local: hex32(hashLocal(copy.local)) }).toEqual(r.hashes());
  expect(body).toEqual(r.log);
});

it.each(["exhausted", "mismatch", "late"])("restores a live prefix with original timing on %s", why => {
  const { w, k, target, state } = cut();
  const text = target.text, id = target.index;
  state.rest = "z" + text[0] + (why === "exhausted" ? "" : why === "late" ? text[1] : "!");
  k.press("z", 20);
  w.tick = 5; k.press(text[0]!, 80.125);
  expect(target.typed).toBe(0);
  w.tick = 90; k.press(text[1]!, why === "late" ? 1500 : 240);
  expect([target.typed, target.firstKeyTick, w.wall.wordFirstMs?.[id]]).toEqual([2, 5, 80.125]);
  w.tick = 100;
  for (const c of text.slice(2)) k.press(c, 1600);
  expect(w.events.drain().filter(e => e.type === "word-complete")).toMatchObject([
    { word: id, keyTicks: 95, responseMs: 1519.875, errors: 0 },
  ]);
});

it("handles a gap of 1.8 beats after uneven input", () => {
  const { w, k, tail } = cut();
  k.press(tail[0]!, 490);
  expect(w.words.carry![0]!.rest).toBe(tail.slice(1));
  expect(w.stats.keys).toBe(1);
});

it("preserves kit grace, including the unconsumed tail", () => {
  const { w, k, state, tail } = cut();
  const stray = [..."abcdefghijklmnopqrstuvwxyz"].find(c => c !== tail[0] && !liveWords(w, 0).some(x => x.text[0] === c))!;
  k.press(stray, 100);
  expect([w.stats.strayKeys, w.words.sessions[0]!.stats.forgiven, state.rest]).toEqual([0, 1, tail]);
  k.press(tail[0]!, 200);
  expect(state.rest).toBe(tail.slice(1));
});

it("routes Backspace to one swallowed letter, including the last, or does nothing before it", () => {
  const { w, k, state, tail } = cut();
  k.press("Backspace", 20);
  expect(state.rest).toBe(tail);
  for (const c of tail) k.press(c, 30);
  k.press("Backspace", 40);
  expect(state.rest).toBe(tail.slice(-1));
  k.press(tail.at(-1)!, 50);
  expect(w.stats.keys).toBe(1);
});

it("counts continuous typing towards new-word recognition", () => {
  const { w, k, state } = cut();
  const fresh = liveWords(w, 0).find(v => v.group === "new")!;
  state.rest = "zzzzzzz";
  for (let i = 1; i <= 7; i++) { w.tick = i * 16; k.press("z", i * 267); }
  w.tick = 128; k.press(fresh.text[0]!, 2136);
  expect(fresh.typed).toBe(1);
  expect(w.words.newPauseWave[0]).not.toBe(w.waves.index);
});

it.each(["expired", "ended", "escape", "sleep", "born later"])("forgets a prefix when %s", reason => {
  const { w, k, state, target } = cut();
  const text = target.text;
  state.rest = text[0]!;
  k.press(text[0]!, 100);
  w.tick++;
  if (reason === "escape") k.press("Escape", 130);
  if (reason === "sleep") { w.phase = "break"; stepWords(w); w.phase = "wave"; stepWords(w); }
  if (reason === "born later") target.born = w.tick;
  if (reason === "ended") typeKey(w, { ...key(w, text[1]!, 150), carryEnded: 1 } as ReturnType<typeof key>);
  else k.press(text[1]!, reason === "expired" ? 2300.001 : 150);
  expect(liveWords(w, 0).every(x => x.typed < 2)).toBe(true);
});

it("recovers at 1000 ms from the last IME sign only, with no compositionend", () => {
  const k = keyboard(arena());
  k.fire("compositionstart");
  k.press("a", 800); k.fire("compositionupdate");
  k.press("a", 1500); k.press("Process", 1600); k.press("Enter", 2600, { keyCode: 229 });
  k.press("đ", 3600); k.press("b", 4599.999); k.press("c", 4600);
  expect(k.commands).toMatchObject([{ type: "key", letter: 2, ms: 4600 }]);
});

it("only the exact development flag reaches the replay header", () => {
  for (const [s, dev] of [["", true], ["?carry=1", false], ["?carry=0", true], ["?carry=1", true]] as const) {
    const options = optionsFromUrl(s, dev);
    const h = createReplayHeader({ ...options, stage: THANH_THACH_AI, seed: 7, preset: "balanced", pacing: true,
      mode: "survival", loadout: testHeader().loadout, profile: testHeader().seats[0]!.profile,
      records: [], level: 1, dueCount: 0, nowMs: 0 }, [], 0, 1000, "00000000");
    if (s === "?carry=1" && dev) expect(h.carry).toBe(1);
    else { expect(options).not.toHaveProperty("carry"); expect(h).not.toHaveProperty("carry"); }
  }
});

it("recovers the longest matching suffix, even on the closing key", () => {
  const { w, k, target, state } = cut();
  const text = target.text, id = target.wordId;
  state.rest = "z" + text.slice(0, -1);
  for (const [i, c] of [...state.rest].entries()) { w.tick = i + 1; k.press(c, 20 + 30 * i); }
  w.tick = 10;
  k.press(text.at(-1)!, 220);
  expect(w.events.drain().filter(e => e.type === "word-complete")).toMatchObject([
    { wordId: id, keyTicks: 8, responseMs: 170 },
  ]);
  expect(w.stats.keys).toBe(1 + text.length);
});

it("never guesses a cast when every key still matches the old tail", () => {
  const { w, k, target, state } = cut();
  state.rest = target.text;
  for (const c of target.text) k.press(c, 70);
  expect(w.stats.words).toBe(0);
  expect(target.typed).toBe(0);
});

it("ignores expired Backspace and keeps an exact prefix through a forgiven insertion", () => {
  const { k, w, target, state } = cut();
  state.rest = target.text[0]! + "x";
  k.press(target.text[0]!, 30);
  const stray = [..."abcdefghijklmnopqrstuvwxyz"].find(c => c !== "x" && c !== target.text[1] && !liveWords(w, 0).some(x => x.text[0] === c))!;
  k.press(stray, 40);
  k.press(target.text[1]!, 50);
  expect(target.typed).toBe(2);
  const b = cut();
  b.k.press(b.tail[0]!, 20);
  b.k.press("Backspace", 2300);
  expect(b.state.rest).toBe("");
});

it("an IME update extends protection but discarded plain letters do not", () => {
  const k = keyboard(arena());
  k.fire("compositionstart"); k.press("f", 950); k.fire("compositionupdate");
  k.press("a", 1000); k.press("b", 1949); k.press("c", 1950);
  expect(k.commands).toMatchObject([{ type: "key", letter: 2 }]);
});

it("does not lend the live prefix to a replacement after another drop", () => {
  const { w, k, state, target } = cut();
  const text = target.text;
  state.rest = text[0]!;
  k.press(text[0]!, 20);
  releaseWord(w, target.index, "replaced");
  k.press(text[1]!, 50);
  expect(w.stats.keys).toBe(2);
});

it("restores keys from play after a panel consumed part of a tail", () => {
  const w = arena(7, 45), [lost, target] = liveWords(w, 0);
  let open = false;
  const k = keyboard(w, { panel: () => ({ isOpen: open, handleLetter: () => true, handleAction: () => true }) });
  k.press(lost!.text[0]!, 10);
  releaseWord(w, lost!.index, "replaced");
  w.words.carry![0]!.rest = "z" + target!.text[0];
  open = true; k.press("z", 20); open = false;
  w.tick = 3; k.press(target!.text[0]!, 50);
  expect(target!.typed).toBe(0);
  w.tick = 4; k.press(target!.text[1]!, 65);
  expect([target!.typed, target!.firstKeyTick]).toEqual([2, 3]);
});

it("retains the fractional time on an ordinary saved match without local overrides", async () => {
  let raw = "";
  const store = { getItem: () => raw || null, setItem(_k: string, v: string) { raw = v; return true; } };
  const r = createMatchRunner({ ...testHeader(), carry: 1 });
  r.send({ type: "start" }); r.tick();
  const text = liveWords(r.world, 0)[0]!.text;
  for (const [i, c] of [...text].entries()) { r.send(key(r.world, c, 10.000123 + 195 * i)); r.tick(); }
  r.stop();
  expect(await saveReplay("normal", r.replay(), store)).toBe(true);
  const { header, body, tail } = loadReplays(store)[0]!.replay;
  expect(body).toEqual(r.log);
  expect(rebuild(header, body, tail.at(-1)!.tick, false).hashes()).toEqual(r.hashes());
});

it("clears swallowed input at Escape without reporting an abandoned lock", () => {
  const { w, k, state, tail } = cut();
  k.press(tail[0]!, 20);
  const count = w.director.abandons;
  k.press("Escape", 30);
  expect([state.held.length, state.rest, w.director.abandons]).toEqual([0, "", count]);
});

it("does not resurrect a stroke older than 2200 ms with repeated Backspace", () => {
  const { k, state } = cut();
  const tail = state.rest = "abc";
  k.press(tail[0]!, 20);
  k.press(tail[1]!, 550);
  k.press(tail[2]!, 1080);
  k.press("Backspace", 1630);
  k.press("Backspace", 2180);
  k.press("Backspace", 2350);
  expect(state.rest).toBe(tail.slice(1));
});

it("preserves the tail on a stray forgiven by Calm Mind after the kit grace", () => {
  const w = arena(7, 45, true, { mode: "survival" }), k = keyboard(w);
  w.cards!.owned.push("calm-mind");
  const lost = liveWords(w, 0)[0]!;
  const tail = lost.text.slice(1);
  k.press(lost.text[0]!, 10);
  releaseWord(w, lost.index, "replaced");
  const stray = [..."abcdefghijklmnopqrstuvwxyz"].find(c => c !== tail[0] && !liveWords(w, 0).some(x => x.text.startsWith(c)))!;
  k.press(stray, 20); k.press(stray, 30);
  expect(w.cards!.counters.forgiven).toBe(1);
  expect(w.words.carry![0]!.rest).toBe(tail);
});

it("does not undo a swallowed key once a panel accepts its own letter", () => {
  const w = arena(), lost = liveWords(w, 0)[0]!, kActions: string[] = [];
  const text = lost.text;
  let open = false;
  const k = keyboard(w, { panel: () => ({ isOpen: open, handleLetter: c => !!kActions.push(c),
    handleAction: a => !!kActions.push(a) }) });
  k.press(text[0]!, 10); releaseWord(w, lost.index, "replaced");
  open = true;
  for (const c of text.slice(1)) k.press(c, 20);
  k.press("a", 30); k.press("Backspace", 40);
  expect(kActions).toEqual(["a", "backspace"]);
});

it("does not drop an IME timestamp carried on a shortcut", () => {
  const k = keyboard(arena());
  k.fire("compositionstart");
  k.press("Process", 900, { ctrlKey: true });
  k.press("b", 1100); k.press("c", 1900);
  expect(k.commands).toMatchObject([{ type: "key", letter: 2 }]);
});

it.each(["panel", "realm"])("keeps Backspace on the tail before and during input in a %s", kind => {
  const w = arena(), lost = liveWords(w, 0)[0]!, text = lost.text;
  const received: string[] = [];
  let open = false;
  const panel = {
    get isOpen() { return open; },
    handleLetter(c: string) { received.push(c); return true; },
    handleAction(a: string) { received.push(a); return true; },
    handleKey(e: KeyboardEvent) { received.push(e.key); return true; },
  };
  const k = keyboard(w, { panel: () => kind === "panel" ? panel : null, realm: () => kind === "realm" ? panel : null });
  k.press(text[0]!, 10); releaseWord(w, lost.index, "replaced");
  open = true;
  k.press("Backspace", 20);
  k.press(text[1]!, 30);
  k.press("Backspace", 40);
  for (const c of text.slice(1)) k.press(c, 50);
  k.press("z", 60);
  expect(received).toEqual(["z"]);
});

it("Escape in a raw trial cancels its partial tail before the next live key", () => {
  const w = arena(), lost = liveWords(w, 0)[0]!, text = lost.text;
  let open = false;
  const k = keyboard(w, { realm: () => ({ isOpen: open, handleAction: () => true, handleLetter: () => true,
    handleKey(e) { if (e.key === "Escape") open = false; return true; } }) });
  k.press(text[0]!, 10); releaseWord(w, lost.index, "replaced");
  open = true;
  k.press(text[1]!, 20); k.press("Escape", 30);
  k.press(text[2]!, 40);
  expect(w.stats.keys).toBe(2);
  expect(k.commands.at(-1)).not.toHaveProperty("carryResume");
});
