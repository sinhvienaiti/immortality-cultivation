import { describe, expect, it } from "vitest";
import { BLAST_BOOK, HEAD_ELEMENT, blastScaleFor } from "../../src/view/xiangliu-fx/blast-table";

describe("Xiangliu blast atlas table", () => {
  it("assigns all nine heads their existing element", () => {
    expect(HEAD_ELEMENT).toEqual({
      "head-1": "fire", "head-2": "fire", "head-3": "shadow",
      "head-4": "venom", "head-5": "fire", "head-6": "fire",
      "head-7": "ash", "head-8": "venom", "head-9": "fire",
    });
  });

  it("keeps the approved playback settings and source pivots for all four elements", () => {
    expect(BLAST_BOOK).toEqual({
      fire: { file: "blast/blast-fire", cols: 8, rows: 8, frames: 36, fps: 12, start: 6, speed: 1.3, fill: 1.35, blend: "normal", pivot: { x: .5086, y: .5046 } },
      venom: { file: "blast/blast-venom", cols: 8, rows: 8, frames: 36, fps: 12, start: 0, speed: 1.4, fill: 1, blend: "additive", pivot: { x: .4959, y: .4944 } },
      shadow: { file: "blast/blast-shadow", cols: 8, rows: 8, frames: 40, fps: 8, start: 0, speed: 2.5, fill: 1, blend: "additive", pivot: { x: .5018, y: .4822 } },
      ash: { file: "blast/blast-ash", cols: 8, rows: 4, frames: 26, fps: 12, start: 0, speed: 1, fill: 1.35, blend: "normal", pivot: { x: .5206, y: .5134 } },
    });
  });

  it("fills every element blast with positive coverage and expands fire and ash", () => {
    for (const element of ["fire", "venom", "shadow", "ash"] as const) expect(BLAST_BOOK[element].fill).toBeGreaterThan(0);
    expect(BLAST_BOOK.fire.fill).toBeGreaterThanOrEqual(1.3);
    expect(BLAST_BOOK.ash.fill).toBeGreaterThanOrEqual(1.3);
  });

  it("sizes the full and small blast from the supplied radius", () => {
    expect(blastScaleFor(7, false)).toBeCloseTo(16.1, 10);
    expect(blastScaleFor(7, true)).toBeCloseTo(16.1 * .45, 10);
  });

  it("uses only runtime asset paths", () => {
    for (const book of Object.values(BLAST_BOOK)) expect(book.file).not.toContain("art-src");
  });
});
