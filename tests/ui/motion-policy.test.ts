import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { motionReduced, watchMotion, type MotionSetting } from "../../src/ui/skin";
import { WordFx } from "../../src/ui/word-fx";
import { createWordFlight } from "../../src/ui/word-flight";
import { TypingFxSprites } from "../../src/ui/typing-fx-sprites";
import { TypingHintClock, WordIdleHints } from "../../src/ui/typing-hints";
import { TestDocument } from "./word-fx-dom";

function watched(setting: MotionSetting, system: boolean) {
  const doc = new TestDocument();
  let listener = () => {};
  const query = { matches: system, addEventListener: (_: string, fn: () => void) => { listener = fn; }, removeEventListener: vi.fn() };
  const win = { document: doc, location: { search: "" }, matchMedia: () => query };
  const watch = watchMotion(win as unknown as Window, setting);
  return { doc, watch, query, update: () => listener() };
}

describe("593 single typing motion policy", () => {
  it.each([
    ["system", false, false], ["system", true, true],
    ["full", false, false], ["full", true, false],
    ["reduce", false, true], ["reduce", true, true],
  ] as const)("%s × OS %s → reduced %s", (setting, system, expected) => {
    const { doc, watch } = watched(setting, system);
    doc.systemReduced = system;
    expect(watch.reduced).toBe(expected);
    expect(motionReduced(doc.documentElement as unknown as HTMLElement)).toBe(expected);
    watch.dispose();
  });

  it("follows OS changes only in system mode, preserves an explicit Full and disposes the listener", () => {
    const t = watched("system", false);
    t.query.matches = true; t.update();
    expect(motionReduced(t.doc.documentElement as unknown as HTMLElement)).toBe(true);
    t.watch.set("full"); t.update();
    expect(motionReduced(t.doc.documentElement as unknown as HTMLElement)).toBe(false);
    t.watch.set("reduce"); t.query.matches = false; t.update();
    expect(motionReduced(t.doc.documentElement as unknown as HTMLElement)).toBe(true);
    t.watch.dispose(); expect(t.query.removeEventListener).toHaveBeenCalledWith("change", expect.any(Function));
  });

  it("queries OS only when the resolved dataset is absent (lab/test fallback)", () => {
    const doc = new TestDocument();
    doc.systemReduced = true;
    expect(motionReduced(doc.documentElement as unknown as HTMLElement)).toBe(true);
    doc.documentElement.dataset.motion = "full";
    const query = vi.spyOn(doc.defaultView, "matchMedia");
    expect(motionReduced(doc.documentElement as unknown as HTMLElement)).toBe(false);
    expect(query).not.toHaveBeenCalled();
  });

  it("routes the resolved policy to live letters, flights, sprite layers and idle hints", () => {
    const source = readFileSync("src/ui/ban-quyet.ts", "utf8");
    expect(source).toContain("motionReduced(doc.documentElement)");
    expect(source).not.toMatch(/matchMedia|wordMotionReduced/);
    expect(source).toMatch(/flight\.paint\(now, reduced/);
    expect(source).toMatch(/drawTypingFx\([^;]+reduced/);
    expect(source).toMatch(/drawTypingIdle\([^;]+reduced/);
    for (const file of ["word-fx", "word-flight", "typing-fx-sprites", "typing-hints"]) {
      expect(readFileSync(`src/ui/${file}.ts`, "utf8")).not.toMatch(/matchMedia|prefers-reduced-motion|dataset\.motion/);
    }
  });

  it("settles a running letter and sprite without changing their pose on the switch frame", () => {
    const fx = new WordFx();
    fx.show("river", "1", 1, true, false, 0); fx.correct(1, 0);
    const before = fx.letter(0, 28, false);
    expect(fx.letter(0, 28, true)).toEqual(before);
    expect(fx.letter(0, 208, true)).toEqual({ opacity: 1, transform: "scale(1)" });
    const sprites = new TypingFxSprites(); sprites.correct(0, 0);
    expect(sprites.halo(0, 28, false).opacity).toBeGreaterThan(0);
    const halo = sprites.halo(0, 28, false);
    expect(sprites.halo(0, 28, true)).toEqual(halo);
    expect(sprites.halo(0, 208, true).opacity).toBe(0);
  });

  it("settles idle float and cursor slide without teleporting, including a reversal", () => {
    const clock = new TypingHintClock(), idle = new WordIdleHints();
    clock.frame(0, false); idle.sync("river", 0, true, clock); idle.cursor(8, clock, false);
    clock.frame(900, false);
    const y = idle.idleY(clock, false);
    idle.cursor(24, clock, false);
    clock.frame(920, false);
    const cursor = idle.cursor(24, clock, false);
    expect(idle.cursor(24, clock, true)).toEqual(cursor);
    const float = idle.idleY(clock, true);
    expect(float).toBeCloseTo(idle.idleY(clock, false));
    expect(y).toBeCloseTo(1.5);
    idle.idleY(clock, true);
    clock.frame(1100, false);
    expect(idle.idleY(clock, true)).toBe(0);
    expect(idle.cursor(24, clock, true)).toMatchObject({ x: 24, y: 0 });
    expect(idle.idleY(clock, false)).toBe(0);
  });

  it("freezes a departing word at its current pose and fades there instead of returning to its origin", () => {
    const doc = new TestDocument();
    const ctx = { globalAlpha: 1, fillStyle: "", font: "", scale: vi.fn(), measureText: () => ({ width: 16 }), setTransform: vi.fn(), clearRect: vi.fn(), save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(), rect: vi.fn(), clip: vi.fn(), translate: vi.fn(), rotate: vi.fn(), fillText: vi.fn() };
    const create = doc.createElement.bind(doc);
    doc.createElement = tag => { const node = create(tag); if (tag === "canvas") node.getContext = () => ctx as unknown as null; return node; };
    const flight = createWordFlight(doc.createElement("main") as unknown as HTMLElement);
    const word = doc.createElement("span"), glyph = doc.createElement("span"); glyph.textContent = "a";
    flight.capture({ seat: 0, key: "slot-1", generation: 1, actionId: 1, text: "a", direction: "attack" }, word as unknown as HTMLElement, [glyph as unknown as HTMLElement], 0);
    flight.paint(240, false, () => []);
    const before = ctx.translate.mock.calls.at(-1);
    flight.paint(240, true, () => []);
    expect(ctx.translate.mock.calls.at(-1)).toEqual(before);
    flight.paint(300, true, () => []);
    expect(ctx.translate.mock.calls.at(-1)).toEqual(before);
    ctx.fillText.mockClear(); flight.paint(360, false, () => []);
    expect(ctx.fillText).not.toHaveBeenCalled();
    flight.dispose();
  });
});
