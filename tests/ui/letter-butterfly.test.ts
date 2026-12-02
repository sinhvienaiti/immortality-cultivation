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
  const flight = createWordFlight(doc.createElement("main") as unknown as HTMLElement, () => "full", () => effect);
  for (const record of letterImages(doc as unknown as Document).values()) Object.assign(record, { ready: true, width: 128, height: 128 });
  const word = doc.createElement("span"), glyph = doc.createElement("span"); glyph.textContent = "a";
  const capture = (id = 0, reduced = false) => flight.capture(release(id), word as unknown as HTMLElement, [glyph as unknown as HTMLElement], 0, reduced);
  return { doc, ctx, flight, capture };
}

describe("xa57 approved letter art", () => {
  it("registers both English names and preserves a stable A/B/C selection across wing cycles", () => {
    expect(LETTER_EFFECT_NAMES.butterflies).toBe("Butterflies"); expect(LETTER_EFFECT_NAMES.petals).toBe("Petals");
    const effect = LETTER_EFFECT_MODULES.butterflies;
    for (const [seed, sprite] of [[.05, "butterfly-A"], [.45, "butterfly-B"], [.95, "butterfly-C"]] as const) {
      const c = clock(seed), period = 1000 / (8 + seed * 2);
      for (const t of [0, period / 2, period, period * 2]) {
        const pose = effect.mote(c, 0, t, Infinity);
        expect(pose.sprite).toBe(sprite); expect(pose.alternate).toBe("butterfly-half");
      }
      expect(effect.mote(c, 0, period / 2, Infinity).mix).toBeCloseTo(1);
      expect(effect.mote(c, 0, period, Infinity).mix).toBeCloseTo(0);
      expect(effect.mote(c, 0, period / 2, Infinity).scaleX).toBeLessThan(effect.mote(c, 0, period, Infinity).scaleX!);
    }
  });
  it("starts at the letter centre, flies upward and fades by 0.9–1.2 s with three small glints", () => {
    const effect = LETTER_EFFECT_MODULES.butterflies;
    for (const seed of [.01, .4, .99]) {
      const c = clock(seed), first = effect.mote(c, 0, 0, Infinity), mid = effect.mote(c, 0, 400, Infinity);
      expect(first.x).toBeCloseTo(0); expect(first.y).toBeCloseTo(0); expect(mid.y).toBeLessThan(0); expect(Math.abs(mid.x)).toBeGreaterThan(0);
      expect(mid.opacity).toBeGreaterThan(0); expect(effect.mote(c, 0, 900 + seed * 300, Infinity).opacity).toBe(0);
      for (let i = 1; i <= 3; i++) { const glint = effect.mote(c, i, 400, Infinity); expect(glint.sprite).toBe("glint"); expect(glint.y).toBeGreaterThan(mid.y); expect(glint.scale).toBeLessThan(.25); }
    }
  });
  it("scatters 3–5 stable D/E/F petals, rotates and falls without surviving 1.1 s", () => {
    const effect = LETTER_EFFECT_MODULES.petals, variants = new Set<string>();
    for (const [seed, count] of [[.01, 3], [.5, 4], [.99, 5]]) {
      const c = clock(seed!);
      const poses = Array.from({ length: 5 }, (_, i) => effect.mote(c, i, 350, Infinity));
      expect(poses.filter(p => p.opacity > 0)).toHaveLength(count!);
      poses.forEach((pose, i) => {
        variants.add(pose.sprite); expect(effect.mote(c, i, 600, Infinity).sprite).toBe(pose.sprite);
        expect(effect.mote(c, i, 700, Infinity).turn).not.toBe(pose.turn);
        expect(effect.mote(c, i, 700, Infinity).y).toBeGreaterThan(pose.y);
        expect(effect.mote(c, i, 1100, Infinity).opacity).toBe(0);
        expect(effect.mote(c, i, 0, Infinity).x).toBeCloseTo(0); expect(effect.mote(c, i, 0, Infinity).y).toBeCloseTo(0);
      });
    }
    expect([...variants].sort()).toEqual(["petal-D", "petal-E", "petal-F"]);
  });
  it.each(["butterflies", "petals"] as const)("uses the capped pool, painted sprites and stationary reduced fade for %s", effect => {
    const f = fixture(effect);
    for (let i = 0; i < 24; i++) f.capture(i);
    expect(f.flight.has("letter-7", 200)).toBe(false); expect(f.flight.has("letter-8", 200)).toBe(true);
    f.flight.paint(250, false, () => []);
    expect(f.ctx.drawImage).toHaveBeenCalled(); expect(f.ctx.rotate.mock.calls.some(call => call[0] !== 0)).toBe(true);
    const created = f.doc.created;
    f.flight.paint(260, false, () => []); expect(f.doc.created).toBe(created);
    f.flight.dispose();
    const reduced = fixture(effect); reduced.capture(0, true); reduced.flight.paint(60, true, () => []);
    expect(reduced.ctx.drawImage).not.toHaveBeenCalled(); expect(reduced.ctx.fillText).toHaveBeenCalledWith("a", 0, 0);
    expect(reduced.ctx.translate).toHaveBeenCalledWith(88, 616); expect(reduced.ctx.rotate).toHaveBeenCalledWith(0);
    expect(reduced.flight.has("letter-0", 119, true)).toBe(true); expect(reduced.flight.has("letter-0", 120, true)).toBe(false);
  });
});
