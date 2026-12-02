import { describe, expect, it } from "vitest";
import { WordFx, WORD_FX } from "../../src/ui/word-fx";
import { motionReduced } from "../../src/ui/skin";
import { TestDocument } from "./word-fx-dom";
import { WordDeparture } from "../../src/ui/word-flight";
import { WORD_FX_CSS, WORD_GLINT_COLOR } from "../../src/ui/styles/word-fx-css";

const departure = (text: string, direction: "attack" | "defence", now: number, actionId = 0) =>
  new WordDeparture({ seat: 0, key: "slot-1", generation: actionId + 1, actionId, text, direction }, now);

const scale = (transform: string): number => Number(transform.match(/scale\(([^)]+)\)/)?.[1]);

describe("word lifecycle presentation clock", () => {
  it("uses ivory for an untyped lead and suppresses its separate idle gold halo", () => {
    const fx = new WordFx();
    fx.show("stone", "1", 0, false, false, 0);
    for (const now of [0, 500, 1500, 5000]) for (let i = 0; i < 5; i++) expect(fx.letterColor(i, now, 1)).toBe("#F4EFE3");
    expect(WORD_FX_CSS).toContain(".ic-bq__word-float:has(.is-lead) .ic-typing-idle--hint { visibility: hidden; }");
    expect(WORD_FX_CSS).toContain("text-decoration-color: currentColor; text-decoration-thickness: 1px");
  });

  it("staggers the 220 ms arrival above the immediately visible live-word floor", () => {
    const fx = new WordFx();
    fx.show("lantern", "1", 0, false, false, 0);
    expect(fx.phase(0)).toBe("enter");
    expect(fx.letter(0, 16, false).opacity).toBeGreaterThan(0);
    expect(fx.letter(1, 16, false).opacity).toBe(.15);
    expect(fx.letter(1, 34, false).opacity).toBeGreaterThan(.15);
    for (let i = 0; i < 7; i += 1) expect(fx.letter(i, 220, false)).toEqual({ opacity: 1, transform: "scale(1)" });
    expect(fx.phase(220)).toBe("steady");
  });

  it("peaks only the locked correct glyph at 1.18/28 ms and recoils only the pending glyph", () => {
    const fx = new WordFx();
    fx.show("stone", "1", 1, true, false, 0);
    fx.correct(1, 300);
    fx.wrong(300);
    expect(scale(fx.letter(0, 328, false).transform)).toBeCloseTo(1.18);
    expect(fx.sprites.halo(0, 328, false).opacity).toBeCloseTo(.38);
    expect(fx.sprites.halo(1, 340, false).opacity).toBe(0);
    expect(scale(fx.letter(1, 340, false).transform)).toBe(1);
    for (let now = 300; now < 490; now += 1) {
      expect(scale(fx.letter(0, now, false).transform)).toBeLessThanOrEqual(1.18);
      expect(fx.letterOffset(0, now, false)).toBe(0);
      expect(fx.letterOffset(1, now, false)).toBeGreaterThanOrEqual(-4);
      expect(fx.letterOffset(1, now, false)).toBeLessThanOrEqual(2.5);
    }
    expect(fx.letter(0, 420, false).transform).toBe("scale(1)");
    expect(fx.error(490)).toBe(0);
    fx.show("stone", "1", 0, false, false, 500);
    fx.correct(1, 500);
    fx.wrong(500);
    expect(fx.error(510)).toBe(0);
    expect(fx.letter(0, 540, false).transform).toBe("scale(1)");
  });

  it("flies upward 80–110 px along a curve while still legible, then fades completely at 640 ms", () => {
    const fx = departure("stone", "attack", 300);
    const live = new WordFx();
    expect(fx.phase(300)).toBe("flash");
    expect(fx.flash(300)).toBe(1);
    expect(fx.flash(340)).toBe(0);
    expect(fx.phase(340)).toBe("depart");
    live.show("river", "2", 0, false, false, 400);
    expect(live.text).toBe("river");
    expect(fx.text).toBe("stone");
    expect(fx.travel(0, 640, false).y).toBeLessThan(-40);
    const end = [0, 1, 2, 3, 4].map(i => fx.travel(i, 940, false));
    expect(end.map(p => -p.y)).toEqual([80, 87.5, 95, 102.5, 110]);
    for (let i = 0; i < 5; i += 1) {
      const visible = fx.travel(i, 700, false);
      expect(-visible.y).toBeGreaterThanOrEqual(80);
      expect(-visible.y).toBeLessThanOrEqual(110);
      expect(visible.opacity).toBeGreaterThan(.95);
    }
    expect(end.every(p => p.opacity === 0 && Math.abs(p.turn) <= 10)).toBe(true);
    const halfway = fx.travel(0, 640, false);
    expect(halfway.x / halfway.y).not.toBeCloseTo(end[0]!.x / end[0]!.y);
    expect(fx.travel(0, 939, false).opacity).toBeLessThan(.0001);
    expect(live.phase(940)).toBe("steady");
    expect(live.letter(0, 940, false).opacity).toBe(1);
  });

  it("drops defence 50–80 px with exactly one 12 px rebound; rapid casts have independent exits", () => {
    const fx = departure("ward", "defence", 0);
    const at = (p: number) => WORD_FX.flashMs + (WORD_FX.exitMs - WORD_FX.flashMs) * p;
    for (const [index, drop] of [[0, 50], [3, 80]]) {
      expect(fx.travel(index!, at(.7), false).y).toBeCloseTo(drop!);
      expect(fx.travel(index!, at(.85), false).y).toBeCloseTo(drop! - 12);
      expect(fx.travel(index!, at(1), false).y).toBeCloseTo(drop!);
    }
    for (let now = 0; now <= 640; now += 10) for (let i = 0; i < WORD_FX.motes; i += 1) {
      expect(fx.mote(i, now, false).opacity).toBeGreaterThanOrEqual(0);
      expect(fx.mote(i, now, false).opacity).toBeLessThanOrEqual(.9);
    }
    const next = departure("new", "attack", 400, 1);
    expect(next.text).toBe("new");
    expect(next.leaving(640)).toBe(true);
    expect(fx.text).toBe("ward");
    expect(fx.leaving(640)).toBe(false);
    expect(WORD_FX.exitMs).toBeGreaterThanOrEqual(550);
    expect(WORD_FX.exitMs).toBeLessThanOrEqual(700);
  });

  it("shortens the fall to its viewport allowance and preserves one smaller rebound", () => {
    const fx = departure("ward", "defence", 0);
    for (const limit of [0, 4, 20, 49, 80]) for (const index of [0, 3]) {
      const changes: number[] = [];
      let previous = 0;
      for (let now = 40; now <= 640; now += 1) {
        const { y } = fx.travel(index, now, false, limit);
        expect(y).toBeGreaterThanOrEqual(0);
        // Allow floating-point roundoff only; keep the viewport limit unchanged.
        expect(y - limit).toBeLessThanOrEqual(Number.EPSILON * Math.max(1, limit) * 8);
        const direction = Math.sign(y - previous);
        if (direction !== 0 && changes.at(-1) !== direction) changes.push(direction);
        previous = y;
      }
      expect(changes).toEqual(limit === 0 ? [] : [1, -1, 1]);
    }
  });

  it("keeps larger painted glints bright through the flight and fades them with the glyphs", () => {
    const fx = departure("stone", "attack", 0);
    expect(WORD_FX.motes).toBeGreaterThanOrEqual(6);
    expect(WORD_FX.motes).toBeLessThanOrEqual(10);
    expect(WORD_FX_CSS).toContain(`width: ${WORD_FX.motePx}px; height: ${WORD_FX.motePx}px`);
    expect(WORD_GLINT_COLOR.slice(1).match(/../g)!.every(channel => parseInt(channel, 16) / 255 <= .9)).toBe(true);
    for (let i = 0; i < WORD_FX.motes; i += 1) {
      const bright = fx.moteTravel(i, 240, false);
      expect(bright.opacity).toBeCloseTo(.9);
      expect(WORD_FX.motePx * bright.scale).toBeGreaterThanOrEqual(36);
      for (const now of [400, 520, 600, 639]) {
        const glyph = fx.travel(0, now, false);
        expect(fx.moteTravel(i, now, false).opacity).toBeCloseTo(glyph.opacity * .9);
      }
      expect(fx.moteTravel(i, 640, false).opacity).toBe(0);
      expect(fx.moteTravel(i, 700, false).opacity).toBe(0);
      expect(fx.moteTravel(i, 240, true).opacity).toBe(0);
    }
  });

  it("honours the resolved game choice ahead of OS, with reduced effects at rest", () => {
    const doc = new TestDocument();
    doc.documentElement.dataset.motion = "reduce";
    expect(motionReduced(doc.documentElement as unknown as HTMLElement)).toBe(true);
    doc.documentElement.dataset.motion = "full"; doc.systemReduced = true;
    expect(motionReduced(doc.documentElement as unknown as HTMLElement)).toBe(false);
    doc.systemReduced = false; delete doc.documentElement.dataset.motion;
    expect(motionReduced(doc.documentElement as unknown as HTMLElement)).toBe(false);
    const fx = new WordFx();
    fx.show("ward", "1", 0, false, false, 0);
    expect(fx.letter(0, 100, true).opacity).toBe(fx.letter(3, 100, true).opacity);
    fx.show("ward", "1", 1, true, false, 300);
    fx.correct(1, 300);
    fx.wrong(300);
    expect(fx.letter(0, 340, true).transform).toBe("scale(1)");
    expect(fx.sprites.halo(0, 340, true).opacity).toBe(0);
    expect(fx.letterOffset(1, 310, true)).toBe(0);
    const outgoing = departure("ward", "defence", 400);
    expect(outgoing.travel(0, 460, true)).toMatchObject({ x: 0, y: 0, turn: 0 });
    expect(outgoing.mote(0, 460, true)).toEqual({ opacity: 0, transform: "none" });
    fx.show("next", "2", 0, false, false, 400);
    expect(fx.letter(0, 400, true)).toEqual({ opacity: 1, transform: "scale(1)" });
    expect(fx.text).toBe("next");
  });
});
