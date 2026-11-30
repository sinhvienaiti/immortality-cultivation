import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("../../src/sim/skills", () => ({ resolveCast: vi.fn(() => true) }));
import { resolveCast } from "../../src/sim/skills";
import type { FrameInfo } from "../../src/app/contracts";
import { createBanQuyet } from "../../src/ui/ban-quyet";
import { TypingHintClock, WordIdleHints } from "../../src/ui/typing-hints";
import { TYPING_FX_ART } from "../../src/ui/typing-fx-sprites";
import { WORD_FX_CSS } from "../../src/ui/styles/word-fx-css";
import { WordFx } from "../../src/ui/word-fx";
import { slotEntry, stepWords, typeBackspace, typeKey } from "../../src/sim/words";
import { key, makeWorld } from "../typing/world-fixture";
import { TestDocument, type TestNode } from "./word-fx-dom";

beforeEach(() => vi.mocked(resolveCast).mockReset().mockReturnValue(true));
const hasClass = (name: string) => (node: TestNode): boolean => node.classList.contains(name);
function state() {
  const clock = new TypingHintClock(), idle = new WordIdleHints();
  clock.frame(0, false); idle.sync("one", 0, true, clock);
  return { clock, idle, at: (now: number, paused = false) => clock.frame(now, paused) };
}
function setup() {
  const { world } = makeWorld({ phase: "wave" });
  const doc = new TestDocument(), host = doc.createElement("main");
  let paused = false;
  const presenter = createBanQuyet(host as unknown as HTMLElement, 0, { gloss: () => ({ vi: "hòn đá", ipa: "" }), hintsPaused: () => paused });
  const frame = (now: number): void => {
    presenter.onEvents(world.events.drain(), world);
    presenter.frame(world, { now } as FrameInfo);
  };
  const cell = () => host.find(node => node.dataset.wordKey === "slot-1")!;
  const word = () => cell().find(hasClass("ic-bq__word"))!;
  stepWords(world); frame(0); frame(300);
  return { world, doc, host, presenter, frame, cell, word, pause: (value: boolean) => { paused = value; } };
}

/** Exercise the actual creation-site callback without booting the WebGL app. */
function pauseSignal(reason: string) {
  const source = readFileSync("src/app/app.ts", "utf8");
  const expression = source.match(/hintsPaused:\s*\(\)\s*=>\s*([\s\S]+?),\n\s*keepouts:/)![1]!.replace(/view!/g, "view");
  const evaluate = new Function("loop", "pausedNow", "view", "runner", "doc", `return (${expression});`) as
    (loop: object, paused: () => boolean, view: object, runner: object, doc: object) => boolean;
  let stopped = false;
  return {
    stop: (value: boolean) => { stopped = value; },
    read: () => evaluate({ paused: stopped && reason === "pause" },
      () => stopped && ["blur / alt-tab", "countdown"].includes(reason), { performance: { now: () => 0 } },
      { world: { talismans: { realm: stopped && reason === "realm" ? {} : null } } },
      { hidden: stopped && reason === "document.hidden", querySelector: (selector: string) => {
        if (!stopped) return null;
        if (["Settings", "Sound"].includes(reason) && selector.includes(".kit-qs__corner[aria-expanded='true']")) return {};
        if (reason === "panel countdown" && selector.includes(".kit-qs__count:not([hidden])")) return {};
        return null;
      } }),
  };
}

describe("592 idle life and T1 hints", () => {
  it("floats the block at ±1.5 px / 3600 ms, fades for 180 ms and waits 1200 ms before restarting", () => {
    const { clock, idle, at } = state();
    at(900); expect(idle.idleY(clock, false)).toBeCloseTo(1.5);
    idle.sync("one", 1, true, clock);
    expect(idle.idleY(clock, false)).toBeCloseTo(1.5);
    at(990); expect(idle.idleY(clock, false)).toBeCloseTo(.75);
    at(1080); expect(idle.idleY(clock, false)).toBe(0);
    at(2099); expect(idle.idleY(clock, false)).toBe(0);
    at(2100); expect(idle.idleY(clock, false)).toBe(0);
    at(3000); expect(idle.idleY(clock, false)).toBeCloseTo(1.5);
    at(4800); expect(idle.idleY(clock, false)).toBeCloseTo(-1.5);
  });

  it("slides the cursor for 65 ms using (0.22,1,0.36,1), including an interrupted slide", () => {
    const { clock, idle, at } = state();
    expect(idle.cursor(8, clock, false).x).toBe(8);
    at(300); idle.cursor(24, clock, false);
    at(332.5); expect(idle.cursor(24, clock, false).x).toBeCloseTo(23.382, 3);
    const x = idle.cursor(24, clock, false).x;
    expect(idle.cursor(40, clock, false).x).toBe(x);
    at(397.5); expect(idle.cursor(40, clock, false).x).toBe(40);
  });

  it("breathes the cursor at .60–.90 and ±1.5 px every 1800 ms", () => {
    const { clock, idle, at } = state();
    at(450); expect(idle.cursor(8, clock, false)).toMatchObject({ alpha: .9, y: 1.5 });
    idle.press(clock);
    at(1350); expect(idle.cursor(8, clock, false)).toMatchObject({ alpha: .6, y: -1.5 });
    at(2250); expect(idle.cursor(8, clock, false).alpha).toBeCloseTo(.9);
    expect(idle.cursor(8, clock, false).y).toBeCloseTo(1.5);
  });

  it("sweeps left to right for 650 ms each 4200 ms and stops on a key without a flash", () => {
    const { clock, idle, at } = state();
    at(4199); expect(idle.sweep(clock, false).alpha).toBe(0);
    at(4200); expect(idle.sweep(clock, false)).toEqual({ progress: 0, alpha: 0 });
    at(4525); expect(idle.sweep(clock, false)).toEqual({ progress: .5, alpha: .1 });
    at(4850); expect(idle.sweep(clock, false).alpha).toBe(0);
    at(8725); expect(idle.sweep(clock, false)).toEqual({ progress: .5, alpha: .1 });
    idle.sync("one", 1, true, clock);
    expect(idle.sweep(clock, false).alpha).toBe(0);
  });

  it("reduces idle to alpha breathing, including cursor movement and an active sweep", () => {
    const { clock, idle, at } = state(); idle.cursor(8, clock, false);
    at(4525);
    const before = idle.idleY(clock, false);
    expect(idle.idleY(clock, true)).toBe(before);
    idle.cursor(24, clock, true);
    at(4705);
    expect(idle.idleY(clock, true)).toBe(0);
    expect(idle.sweep(clock, true).alpha).toBe(0);
    const a = idle.cursor(24, clock, true);
    expect(a).toMatchObject({ x: 24, y: 0 });
    at(4975); const b = idle.cursor(40, clock, true);
    expect(b).toMatchObject({ x: 40, y: 0 }); expect(b.alpha).not.toBe(a.alpha);
  });

  it("computes T1 from the median of ten key intervals, with exact 950 / 1600 clamps", () => {
    const clock = new TypingHintClock();
    clock.frame(0, false); clock.recordKey();
    expect(clock.threshold).toBe(950);
    let now = 0;
    for (const interval of [100, 200, 240, 260, 280, 300, 320, 340, 360, 2000]) {
      now += interval; clock.frame(now, false); clock.recordKey();
    }
    expect(clock.threshold).toBe(290 * 4.5);
    // The eleventh replaces the oldest, and equal-time batched keys add no zero interval.
    now += 380; clock.frame(now, false); clock.recordKey(); clock.recordKey();
    expect(clock.threshold).toBe(310 * 4.5);
    for (let i = 0; i < 10; i += 1) { now += 500; clock.frame(now, false); clock.recordKey(); }
    expect(clock.threshold).toBe(1600);
    for (let i = 0; i < 10; i += 1) { now += 50; clock.frame(now, false); clock.recordKey(); }
    expect(clock.threshold).toBe(950);
  });

  it("keeps cadence across words but resets each new word's wait; warms only the next glyph", () => {
    const { clock, idle, at } = state();
    for (let typed = 1; typed <= 4; typed += 1) { at(typed * 300); idle.sync("one", typed, true, clock); }
    expect(clock.threshold).toBe(1350);
    at(1250); idle.sync("two", 0, true, clock);
    expect(clock.threshold).toBe(1350); expect(idle.warm(clock)).toBe(0);
    at(2599); expect(idle.warm(clock)).toBe(0);
    at(2740); expect(idle.warm(clock)).toBeGreaterThan(0); expect(idle.warm(clock)).toBeLessThan(1);
    at(2880); expect(idle.warm(clock)).toBe(1);
    const fx = new WordFx(); fx.show("stone", "1", 1, true, false, 0);
    expect(fx.letterColor(1, 300, 1)).toBe("#E6AA4E");
    expect(fx.letterColor(2, 300, 1)).toBe("#F4EFE3");
    expect(fx.letterColor(0, 300, 1)).toBe("#E3BC66");
    const normal = idle.cursor(8, clock, false).alpha;
    at(1250 + 3150); expect(idle.cursor(8, clock, false).alpha).toBeLessThan(normal);
  });

  it.each(["pause", "blur / alt-tab", "Settings", "Sound", "countdown", "panel countdown", "realm", "document.hidden"])("freezes the clock during %s, resumes without catch-up and omits the bridged interval", (reason) => {
    const { clock, idle, at } = state();
    const signal = pauseSignal(reason);
    for (let typed = 1; typed <= 3; typed += 1) { at(typed * 300); idle.sync("one", typed, true, clock); }
    at(1800); expect(idle.warm(clock)).toBe(0);
    const before = clock.now;
    signal.stop(true); at(1810, signal.read()); at(20000, signal.read());
    signal.stop(false); at(20100, signal.read());
    expect(clock.now).toBe(before); expect(idle.warm(clock)).toBe(0);
    at(20549); expect(idle.warm(clock)).toBe(0);
    at(20690); expect(idle.warm(clock)).toBeGreaterThan(0);
    idle.sync("one", 4, true, clock); expect(clock.threshold).toBe(1350);
  });

  it("keeps meaning immediate and hintUsed unchanged regardless of T1 or pause", () => {
    const { world, frame, cell, pause } = setup();
    const entry = slotEntry(world, 0, 1)!;
    typeKey(world, key(world, entry.text[0]!));
    entry.hint = true; frame(301);
    const note = cell().find(hasClass("ic-bq__note"))!;
    expect(note.textContent).toBe("hòn đá");
    pause(true); frame(10000); expect(note.textContent).toBe("hòn đá");
    entry.hint = false; pause(false); frame(10100);
    const before = JSON.stringify(entry); frame(20000);
    expect(note.textContent).toBe(""); expect(JSON.stringify(entry)).toBe(before);
    for (const letter of entry.text.slice(entry.typed)) typeKey(world, key(world, letter));
    expect(world.events.drain()).toContainEqual(expect.objectContaining({ type: "word-complete", hintUsed: false }));
  });

  it("wires hintsPaused to the live presenter, and T1 adds a .35 halo with deeper cursor breathing", () => {
    const { world, frame, cell, word, pause } = setup();
    typeKey(world, key(world, slotEntry(world, 0, 1)!.text[0]!)); frame(400);
    pause(true); frame(500); frame(50000); pause(false); frame(50100);
    const halo = cell().find(hasClass("ic-typing-idle--hint"))!;
    expect(halo.style.getPropertyValue("opacity")).toBe("0");
    frame(51400);
    expect(halo.style.getPropertyValue("opacity")).toBe("0.35");
    expect(word().children[1]!.style.getPropertyValue("color")).toBe("#E6AA4E");
    expect(word().children[2]!.style.getPropertyValue("color")).toBe("#F4EFE3");
    typeKey(world, key(world, slotEntry(world, 0, 1)!.text[1]!)); frame(51410);
    expect(halo.style.getPropertyValue("opacity")).toBe("0");
  });

  it("reuses fixed idle sprite nodes through keys, errors, Backspace, new words, sweeps and motion changes", () => {
    const { world, doc, host, frame, cell, word } = setup();
    const cursor = cell().find(hasClass("ic-typing-idle--cursor"))!;
    const sweep = cell().find(hasClass("ic-typing-idle--sweep"))!;
    expect(cursor).toBeDefined(); expect(sweep).toBeDefined();
    word().children.forEach((glyph, i) => { glyph.offsetLeft = i * 16; });
    const created = doc.created, count = host.all(() => true).length;
    let completed = 0;
    for (let i = 0; i < 75; i += 1) {
      const entry = slotEntry(world, 0, 1)!;
      if (i % 12 === 6) typeKey(world, key(world, entry.text[entry.typed] === "z" ? "x" : "z"));
      else if (i % 12 === 7 && entry.typed > 1) typeBackspace(world, 0);
      else { typeKey(world, key(world, entry.text[entry.typed]!)); if (entry.state !== "typing") { completed += 1; stepWords(world); } }
      const now = 400 + i * 100;
      frame(now); frame(now + 65);
      expect(doc.created).toBe(created); expect(host.all(() => true).length).toBe(count);
    }
    expect(completed).toBeGreaterThan(3);
    frame(14000); frame(14325);
    doc.documentElement.dataset.motion = "reduce"; frame(14400);
    expect(cell().find(hasClass("ic-bq__word-float"))!.style.getPropertyValue("transform")).toBe("none");
    expect(sweep.style.getPropertyValue("opacity")).toBe("0");
    expect(doc.created).toBe(created); expect(host.all(() => true).length).toBe(count);
  });

  it("uses the named painted glint and jade cursor assets, with every glow channel ≤ .9", () => {
    expect(TYPING_FX_ART.glint).toMatch(/ui\/typing-fx\/glint\.png$/);
    expect(TYPING_FX_ART.cursor).toMatch(/ui\/typing-fx\/circle_02\.png$/);
    expect(WORD_FX_CSS).toContain(TYPING_FX_ART.glint);
    expect(WORD_FX_CSS).toContain("var(--jade-celadon)");
    expect(WORD_FX_CSS).toContain("var(--gold-radiance)");
    const source = readFileSync("art-src/lab/vfx/ice-ult/glint.png");
    expect(readFileSync("public/assets/immortality-cultivation/ui/typing-fx/glint.png")).toEqual(source);
    // Amber is the letter core; painted cursor / halos use the bounded gold palette.
    for (const hex of ["E3BC66", "E5D9B2", "5AD1B8"]) {
      expect(Math.max(...hex.match(/../g)!.map(channel => parseInt(channel, 16))) / 255).toBeLessThanOrEqual(.9 + 1e-12);
    }
  });
});
