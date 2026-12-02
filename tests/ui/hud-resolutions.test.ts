import { describe, expect, it } from "vitest";
import { hudWingsLayout, overlapArea, type Rect } from "../../src/ui/screen-zones";
import { HUD_INK, hudTextColour, textContrast } from "../../src/ui/hud-legibility";
import { TYPING_PALETTE } from "../../src/ui/palette";

const sizes = [[1280,720],[1366,768],[1920,1080],[2560,1440],[3440,1440],[1024,768],[1920,1080]];
describe("xa46 frameless HUD geometry in CSS pixels (including DPR 2)", () => {
  it.each(sizes)("keeps text, pouch heading and hero disjoint at %i × %i", (width, height) => {
    for (const capacity of [3, 4]) for (const textScale of [1, 1.25, 1.5]) {
      for (const [x, y] of [[.5,.72],[.28,.78],[.72,.67],[.5,.45],[.1,.5],[.9,.8]]) {
        const hero: Rect = { x: width * x! - width * .06, y: height * y! - height * .09, w: width * .12, h: height * .18 };
        const layout = hudWingsLayout(width, height, capacity, hero, textScale, 1);
        const row = { x: layout.pouchCount.x, y: layout.pouchCount.y, w: capacity * layout.pouch[0]!.w,
          h: layout.pouch[0]!.h + 24 };
        const cells = [...layout.slots, row, ...layout.extras];
        for (const [i, cell] of cells.entries()) {
          const context = `${width}×${height}; capacity ${capacity}; scale ${textScale}; hero ${x},${y}; cell ${i}`;
          expect(cell.x, context).toBeGreaterThanOrEqual(12);
          expect(cell.y, context).toBeGreaterThanOrEqual(68);
          expect(cell.x + cell.w, context).toBeLessThanOrEqual(width - 12 + 1e-6);
          expect(cell.y + cell.h, context).toBeLessThanOrEqual(height - 12 + 1e-6);
          expect(overlapArea(cell, hero), context).toBe(0);
          cells.slice(i + 1).forEach(other => expect(overlapArea(cell, other), context).toBe(0));
        }
      }
    }
  });
});

describe("xa46 opaque glyph contour", () => {
  it("keeps the existing ivory, gold and tier colours above 7:1", () => {
    for (const colour of [TYPING_PALETTE["paper-ivory"], TYPING_PALETTE["gold-imperial"], "#c6d3dc", "#80bfff", "#e5bd68", "#d8e5ee", "#fff5dc"]) {
      expect(textContrast(colour, HUD_INK)).toBeGreaterThanOrEqual(7);
      expect(hudTextColour(colour)).toBe(colour);
    }
  });
  it("retains a readable red error hue throughout its interpolation to ivory", () => {
    for (let step = 0; step <= 100; step++) {
      const colour = "#" + [0xd9, 0x4e, 0x41].map((value, i) => Math.round(value + ([0xf4,0xef,0xe3][i]! - value) * step / 100).toString(16).padStart(2, "0")).join("");
      expect(textContrast(hudTextColour(colour), HUD_INK)).toBeGreaterThanOrEqual(7);
    }
  });
});
