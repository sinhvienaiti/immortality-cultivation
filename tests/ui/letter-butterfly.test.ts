import { readFileSync } from "node:fs";
import { DISSOLVE, dissolveRun, dissolvePose, pieceOpacity } from "../../src/ui/word-fx-butterfly";
import { WORD_FX } from "../../src/ui/word-fx";
import { describe, expect, it, vi } from "vitest";
import { LETTER_EFFECT_MODULES, LETTER_EFFECT_NAMES } from "../../src/ui/word-fx-effect";
import { WordDeparture, createWordFlight } from "../../src/ui/word-flight";
import { letterImages } from "../../src/ui/word-fx-images";
import { TestDocument } from "./word-fx-dom";
import type { LetterEffectSetting } from "../../src/app/storage";

const release = (actionId = 0) => ({ seat: 0, key: "letter-" + actionId, generation: 1, actionId, text: "a", letterIndex: 0, direction: "attack" as const });
const clock = (seed: number) => new WordDeparture(release(), 0, seed);

function fixture(effect: LetterEffectSetting) {
  const doc = new TestDocument(), create = doc.createElement.bind(doc);
  const ctx = { globalAlpha: 1, measureText: () => ({ width: 18 }), setTransform: vi.fn(), clearRect: vi.fn(),
    save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(), rect: vi.fn(), clip: vi.fn(), translate: vi.fn(), rotate: vi.fn(),
    scale: vi.fn(), fillText: vi.fn(), drawImage: vi.fn(), fillRect: vi.fn() };
  doc.createElement = tag => { const node = create(tag); if (tag === "canvas") node.getContext = () => ctx as unknown as null; return node; };
  const host = doc.createElement("main");
  const flight = createWordFlight(host as unknown as HTMLElement, () => "full", () => effect);
  for (const record of letterImages(doc as unknown as Document).values()) Object.assign(record, { ready: true, width: 128, height: 128 });
  const word = doc.createElement("span"), glyph = doc.createElement("span"); glyph.textContent = "a";
  const capture = (id = 0, reduced = false) => flight.capture(release(id), word as unknown as HTMLElement, [glyph as unknown as HTMLElement], 0, reduced);
  return { doc, ctx, flight, capture, host, word: word as unknown as HTMLElement, glyph: glyph as unknown as HTMLElement };
}

describe("xa67 approved in-place letter dissolve", () => {
  it("matches every approved lab constant, including the owner's final smaller sizes", () => {
    const lab = readFileSync(new URL("../../art-src/ui/letter-effect-lab-v1/letter-effects.js", import.meta.url), "utf8");
    const source = lab.slice(lab.indexOf("export const DISSOLVE ="), lab.indexOf("const dissolveLife"));
    const approved = new Function(source.replace("export const DISSOLVE =", "return"))();
    expect(DISSOLVE).toEqual(approved);
    expect(DISSOLVE.petals.N).toEqual([11, 14]); expect(DISSOLVE.petals.SIZE).toEqual([8, 16]);
    expect(DISSOLVE.butterflies.N).toEqual([4, 6]); expect(DISSOLVE.butterflies.SIZE).toEqual([15, 23]);
    expect(LETTER_EFFECT_NAMES.butterflies).toBe("Butterflies"); expect(LETTER_EFFECT_NAMES.petals).toBe("Petals");
  });
  it.each(["butterflies", "petals"] as const)("spawns %s on sampled ink, grows from zero and never changes its glyph position", kind => {
    const points = [[-4, 8, .2], [3, -5, .8], [0, 0, .5]] as const, P = DISSOLVE[kind];
    const counts = new Set<number>();
    for (let i = 0; i < 100; i++) {
      const seed = i / 100, run = dissolveRun(points, kind, seed); counts.add(run.pieces.length);
      expect(run.pieces.length).toBeGreaterThanOrEqual(P.N[0]); expect(run.pieces.length).toBeLessThanOrEqual(P.N[1]);
      expect(run.sparks).toHaveLength(7); expect(run.motes).toHaveLength(6);
      for (const p of run.pieces) {
        expect(points).toContain(p.point); expect(p.size).toBeGreaterThanOrEqual(P.SIZE[0]); expect(p.size).toBeLessThanOrEqual(P.SIZE[1]);
        expect(p.tin).toBeGreaterThanOrEqual(90); expect(p.tin).toBeLessThanOrEqual(120);
        expect(p.life).toBeGreaterThanOrEqual(P.LIFE[0]); expect(p.life).toBeLessThanOrEqual(P.LIFE[1]);
        expect(p.distance).toBeLessThanOrEqual(50);
        const born = dissolvePose(p, p.born, kind), peak = dissolvePose(p, p.born + p.tin, kind);
        expect(born).toMatchObject({ x: p.point[0], y: p.point[1], size: 0, alpha: 0 });
        expect(peak.alpha).toBeCloseTo(P.ALPHA); expect(peak.size).toBeCloseTo(p.size);
        expect(dissolvePose(p, p.born + p.life, kind).alpha).toBe(0);
      }
      const effect = LETTER_EFFECT_MODULES[kind];
      for (const time of [0, 160, 339]) expect(effect.glyph(clock(seed), 0, time, Infinity)).toMatchObject({ x: 0, y: 0, turn: 0, opacity: 1 });
      expect(effect.glyph(clock(seed), 0, 340, Infinity).opacity).toBe(0);
      expect(effect.duration).toBe(P.LIFE[1] + 120 + 340);
    }
    expect([...counts].sort()).toEqual(Array.from({ length: P.N[1] - P.N[0] + 1 }, (_, i) => P.N[0] + i).sort());
    expect(dissolveRun([], kind, .4).pieces).toHaveLength(0);
  });
  it("uses all three painted wing poses at the lab's 7–10 Hz", () => {
    const run = dissolveRun([[0, 0, .5]], "butterflies", .42), frames = new Set<number>();
    for (const p of run.pieces) {
      expect(p.flipHz).toBeGreaterThanOrEqual(7); expect(p.flipHz).toBeLessThanOrEqual(10);
      for (let t = 0; t < 1000; t++) frames.add(dissolvePose(p, p.born + t, "butterflies").frame);
    }
    expect([...frames].sort()).toEqual([0, 1, 2]);
  });
  it.each(["butterflies", "petals"] as const)("bounds %s to sixteen letter sets at ten keys/s", kind => {
    const f = fixture(kind);
    for (let i = 0; i < 24; i++) f.capture(i);
    expect(f.flight.has("letter-7", 200)).toBe(false); expect(f.flight.has("letter-8", 200)).toBe(true);
    f.flight.dispose();
    expect(WORD_FX.flights * DISSOLVE[kind].N[1]).toBeLessThanOrEqual(224);
  });
  it.each(["butterflies", "petals"] as const)("turns %s into a stationary 120 ms Fade with Reduce motion", kind => {
    const f = fixture(kind); f.capture(0, true); f.flight.paint(60, true, () => []);
    expect(f.ctx.drawImage).not.toHaveBeenCalled(); expect(f.ctx.fillText).toHaveBeenCalledWith("a", 0, 0);
    expect(f.ctx.translate).toHaveBeenCalledWith(88, 616); expect(f.ctx.rotate).toHaveBeenCalledWith(0);
    expect(f.flight.has("letter-0", 119, true)).toBe(true); expect(f.flight.has("letter-0", 120, true)).toBe(false);
    const midway = fixture(kind); midway.capture(); midway.flight.paint(250, true, () => []);
    expect(midway.ctx.drawImage).not.toHaveBeenCalled(); expect(midway.ctx.translate).toHaveBeenCalledWith(88, 616);
    expect(midway.flight.has("letter-0", 369, true)).toBe(true); expect(midway.flight.has("letter-0", 370, true)).toBe(false);
  });
});

it.each(["fly-up","fade","ember-burn","star-burst","petals","butterflies"] as const)("orders %s against the live letters and respects contrast", effect => {
  const f = fixture(effect);
  const layer = () => f.host.find(n => n.className === "ic-word-flight")!.style.getPropertyValue("z-index");
  f.flight.paint(0, false, () => []);
  expect(layer()).toBe(effect === "petals" || effect === "butterflies" ? "44" : "46");
  f.doc.documentElement.dataset.wordContrast = "high";
  f.flight.paint(1, false, () => []);
  expect(layer()).toBe("46");
});

it.each(["petals","butterflies"] as const)("protects each new letter once and fades all %s from just the completed word in 600 ms", effect => {
  const {flight, word, glyph} = fixture(effect);
  const send = (i: number, now: number, complete = false) =>
    flight.capture({...release(), actionId: i, letterIndex: i, complete}, word, [glyph], now);
  send(0, 0);
  const reads = vi.spyOn(glyph, "getBoundingClientRect");
  for (let i = 0; i < 5; i++) {
    flight.protect("letter-0", 1, "abc", 1, glyph);
    flight.paint(i * 16, false, () => []);
  }
  expect(reads).toHaveBeenCalledTimes(1);
  const rect = reads.mock.results[0]!.value;
  expect(pieceOpacity(rect, 88, 610)).toBe(.2);
  expect(pieceOpacity(rect, 77, 610)).toBe(1);
  send(1, 100);
  send(2, 200, true);
  flight.capture({...release(3), key:"letter-0", generation:2}, word, [glyph], 300);
  reads.mockClear();
  flight.protect("letter-0", 2, "abc", 1, glyph);
  flight.protect("letter-0", 2, "abc", 2, glyph);
  expect(reads).toHaveBeenCalledTimes(2);
  expect(flight.has("letter-0", 799)).toBe(true);
  expect(flight.has("letter-0", 800)).toBe(true);
  flight.cancel("letter-0", 2, 0);
  expect(flight.has("letter-0", 800)).toBe(false);
});
