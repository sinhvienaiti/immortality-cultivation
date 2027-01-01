import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { CARDS } from "../../src/content/data/cards";
import type { CardId, Phase, World } from "../../src/content/types";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { CARD_EXIT, CARD_ICON_SCALE, cardDismissAt, cardIconScale } from "../../src/ui/run-cards";
import { hudWaveLabel } from "../../src/ui/hud";
import { ownedCardsLayout, overlapArea, screenZones, type Rect } from "../../src/ui/screen-zones";
import { cardWave, waveCardSpots } from "../../src/ui/wave-card";

const rect = (z: { x: number; y: number; width: number; height: number }): Rect => ({ x: z.x, y: z.y, w: z.width, h: z.height });

describe("557b: owned card keepout", () => {
  it.each([[1280, 720, 40], [1920, 1080, 52]])("keeps 1, 4, 8 cards clear of wave, health, words and controls at %i × %i", (width, height, minCell) => {
    for (const count of [1, 4, 8]) for (const textScale of [100, 125, 150]) {
      const row = ownedCardsLayout(width, height, count);
      const zones = screenZones(width, height, textScale, count);
      const zone = (id: string) => rect(zones.find(z => z.id === id)!);
      expect(row.cell).toBeGreaterThanOrEqual(minCell);
      expect(row.width).toBeGreaterThanOrEqual(row.cell);
      expect(row.x + row.width).toBeLessThanOrEqual(width);
      expect(row.y + row.height).toBeLessThan(zone("quyet").y);
      for (const id of ["top", "hud", "notices", "shop", "quyet", "card"]) expect(overlapArea(rect(row), zone(id)), `${count} cards / ${id}`).toBe(0);
      // Settings/Sound kit controls occupy the bottom edge, outside this top row.
      expect(overlapArea(rect(row), { x: width - 108, y: height - 54, w: 108, h: 54 })).toBe(0);
      const preview = zone("card");
      const candidates = waveCardSpots(width, zone("quyet").y, preview.w, preview.h, [zone("shop")], preview.y);
      expect(candidates.length).toBeGreaterThan(0);
      for (const candidate of candidates) {
        expect(overlapArea(rect(row), candidate)).toBe(0);
        expect(overlapArea(candidate, zone("quyet"))).toBe(0);
      }
    }
  });

  it("wraps eight large cells and caps a full catalogue at two scrollable rows", () => {
    const eight = ownedCardsLayout(1920, 1080, 8);
    expect(eight.columns).toBeLessThan(8);
    expect(eight.height).toBe(2 * eight.cell + eight.gap);
    expect(ownedCardsLayout(1920, 1080, 39).height).toBe(eight.height);
  });
});

describe("557b: card dismissal", () => {
  it("eases out for 300 ms, moves slightly and stays gone", () => {
    expect(CARD_EXIT.dismissMs).toBe(300);
    expect(cardDismissAt(0)).toEqual({ opacity: 1, y: -0, scale: 1 });
    let previous = 1;
    for (let ms = 0; ms <= 600; ms += 10) {
      const state = cardDismissAt(ms);
      expect(state.opacity).toBeLessThanOrEqual(previous);
      if (ms < 300) expect(state.opacity).toBeGreaterThan(0);
      else expect(state.opacity).toBe(0);
      expect(state.scale).toBeGreaterThanOrEqual(.965);
      expect(state.y).toBeGreaterThanOrEqual(-12);
      previous = state.opacity;
    }
  });

  it("only fades with reduced motion and finishes within 150 ms", () => {
    expect(CARD_EXIT.reducedMs).toBeLessThanOrEqual(150);
    for (const ms of [0, 50, 100, 150, 300]) {
      expect(cardDismissAt(ms, true)).toMatchObject({ y: 0, scale: 1 });
      if (ms >= 150) expect(cardDismissAt(ms, true).opacity).toBe(0);
    }
  });
});

describe("557b: measured alpha coverage", () => {
  it("normalizes every actual icon to 88% ± 5% without changing media", () => {
    const measured = JSON.parse(execFileSync(process.execPath, ["tools/measure-card-icons.mjs"], { encoding: "utf8" })) as { id: CardId; coverage: number }[];
    expect(measured.map(r => r.id).sort()).toEqual([...Object.keys(CARDS), "talisman-pouch", "talisman-seeker", "scribes-blessing", "afterglow-blades", "insight-resonance"].sort());
    expect(Object.keys(CARD_ICON_SCALE).sort()).toEqual(Object.keys(CARDS).sort());
    for (const row of measured) expect(Math.abs(row.coverage * cardIconScale(row.id) - .88), row.id).toBeLessThanOrEqual(.05);
    expect(CARD_ICON_SCALE["deep-incantation"]).toBeGreaterThan(1.3);
  });
});

describe("557b: one wave label", () => {
  it("gives prep/break to the forecast and combat/warnings to the current HUD", () => {
    for (const phase of ["prep", "warning", "wave", "break", "lull", "boss"] as Phase[]) for (let index = 0; index <= 6; index++) {
      const world = { phase, stage, waves: { index, total: 6 } } as World;
      const forecast = cardWave(phase, index, 6);
      const label = hudWaveLabel(world);
      expect(Number(forecast >= 0) + Number(label !== null), `${phase} ${index}`).toBe(1);
      if (phase === "wave") expect(label).toBe(`Wave ${Math.max(1, index)} / 6`);
      if (phase === "warning") expect(label).toBe(`Wave ${Math.min(6, index + 1)} / 6`);
      if (phase === "boss") expect(label).toBe("Boss");
    }
  });
});
