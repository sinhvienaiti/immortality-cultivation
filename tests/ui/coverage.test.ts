import { describe, expect, it } from "vitest";
import { rectUnionArea } from "../../src/ui/coverage";

describe("DOM coverage union", () => {
  it("counts nested/overlapping panels once and includes disjoint notices", () => {
    expect(rectUnionArea([])).toBe(0);
    expect(rectUnionArea([
      { x: 0, y: 0, w: 100, h: 100 },
      { x: 10, y: 10, w: 10, h: 10 },
      { x: 50, y: 50, w: 100, h: 100 },
      { x: 200, y: 0, w: 20, h: 20 },
    ])).toBe(17_900);
  });
});

describe("604 frameless coverage", () => {
  it("counts painted cells, excludes the fullscreen anchor and ignores hidden Ultimate font size", async () => {
    const { measureUiCoverage } = await import("../../src/ui/coverage");
    const make = (name: string, x: number, y: number, w: number, h: number, hidden = false) => ({
      className: name, classList: { contains: (c: string) => c === name },
      closest: () => hidden ? {} : null,
      getBoundingClientRect: () => ({ left: x, top: y, right: x + w, bottom: y + h }),
    });
    const root = make("ic-hud-wings", 0, 0, 1920, 1080);
    const primary = make("ic-wing-slot", 840, 724, 240, 210);
    const pouch = make("ic-pouch-cell", 1650, 659, 130, 145);
    const visible = make("word", 0, 0, 0, 0), hidden = make("word", 0, 0, 0, 0, true);
    const doc = { defaultView: { innerWidth: 1920, innerHeight: 1080, getComputedStyle: (n: unknown) => ({ fontSize: n === hidden ? "12px" : "28px" }) },
      querySelectorAll: (selector: string) => selector.includes("__word") ? [visible, hidden] : [root, primary, pouch] } as unknown as Document;
    const world = { telegraphs: { active: [] } } as unknown as import("../../src/content/types").World;
    const result = measureUiCoverage(doc, world, (_x, _y, _z, p) => { p.x = 960; p.y = 530; p.visible = true; return p; }, { survival: true, hero: { x: 0, z: 0 } });
    expect(result.area).toBe(240 * 210 + 130 * 145);
    expect(result.surfaces).toHaveLength(2); expect(result.minimumWordPx).toBe(28);
    expect(result.overlaps).toHaveLength(0);
  });
});
