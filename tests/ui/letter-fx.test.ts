import { beforeEach, describe, expect, it, vi } from "vitest";
import { spawnSync } from "node:child_process";
vi.mock("../../src/sim/skills", () => ({ resolveCast: vi.fn(() => true) }));
vi.mock("../../src/sim/chan-nguyen", () => ({ addChanNguyen: vi.fn() }));
vi.mock("../../src/sim/posture", () => ({ postureHit: vi.fn() }));

import type { FrameInfo } from "../../src/app/contracts";
import { resolveCast } from "../../src/sim/skills";
import { slotEntry, stepWords, typeBackspace, typeKey } from "../../src/sim/words";
import { createBanQuyet } from "../../src/ui/ban-quyet";
import { WordFx } from "../../src/ui/word-fx";
import { WordFxEvents } from "../../src/ui/word-fx-events";
import { key, makeWorld } from "../typing/world-fixture";
import { TestDocument, type TestNode } from "./word-fx-dom";

beforeEach(() => vi.mocked(resolveCast).mockReset().mockReturnValue(true));
const hasClass = (name: string) => (node: TestNode): boolean => node.classList.contains(name);
const scale = (transform: string): number => Number(transform.match(/scale\(([^)]+)\)/)?.[1]);
const locked = () => {
  const fx = new WordFx();
  fx.show("stone", "1", 1, true, false, 0);
  return fx;
};
function setup() {
  const { world } = makeWorld({ phase: "wave" });
  const doc = new TestDocument(), host = doc.createElement("main");
  const presenter = createBanQuyet(host as unknown as HTMLElement, 0, { livingText: () => "still" });
  const frame = (now: number): void => {
    presenter.onEvents(world.events.drain(), world);
    presenter.frame(world, { now } as FrameInfo);
  };
  const cell = () => host.find(node => node.dataset.wordKey === "slot-1")!;
  const word = () => cell().find(hasClass("ic-bq__word"))!;
  stepWords(world); frame(0); frame(300);
  return { world, doc, host, presenter, frame, cell, word };
}

describe("588 per-letter correct and wrong feedback", () => {
  it("allows the existing headless Node tools to import WordFx outside Vite", () => {
    const child = spawnSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e",
      'const { WordFx } = await import("./src/ui/word-fx.ts"); const fx = new WordFx(); fx.show("stone", "1", 1, true, false, 0); fx.correct(1, 300); if (fx.letter(0, 328, false).transform !== "scale(1.18)") process.exit(1);'],
    { cwd: process.cwd(), encoding: "utf8" });
    expect(child.stderr).toBe("");
    expect(child.status).toBe(0);
  });

  it("peaks at 28 ms and returns at 120 ms with the specified scale and colour curves", () => {
    const fx = locked();
    fx.correct(1, 300);
    for (const [ms, value, color] of [[0, 1, "#E3BC66"], [28, 1.18, "#E5D9B2"], [120, 1, "#E3BC66"]] as const) {
      expect(scale(fx.letter(0, 300 + ms, false).transform)).toBeCloseTo(value, 6);
      expect(fx.letterColor(0, 300 + ms)).toBe(color);
    }
    // These interior samples distinguish the requested Beziers from linear/sine motion.
    expect(scale(fx.letter(0, 314, false).transform)).toBeCloseTo(1.174920, 5);
    expect(scale(fx.letter(0, 374, false).transform)).toBeCloseTo(.998222, 5);
    expect(fx.letterColor(0, 314)).toBe("#E5D8B0");
    expect(fx.letterColor(0, 374)).toBe("#E3BC66");
    expect(fx.letter(1, 328, false).transform).toBe("scale(1)");
  });

  it("keeps two 64 px halos and fades the oldest for 40 ms before the third replaces it", () => {
    const fx = locked();
    fx.correct(1, 300); fx.correct(2, 330);
    expect(fx.sprites.halo(0, 328, false)).toMatchObject({ index: 0, size: 64, opacity: .38 });
    fx.correct(3, 360);
    const at = (now: number) => fx.sprites.halos.map((_, i) => fx.sprites.halo(i, now, false));
    expect(at(360).filter(p => p.opacity > 0).map(p => p.index)).toEqual([0, 1]);
    expect(at(380)[0]!.opacity).toBeCloseTo(at(360)[0]!.opacity / 2);
    expect(at(399)[0]!.index).toBe(0);
    expect(at(400)[0]!.index).toBe(2);
    for (let now = 400; now <= 540; now += 1) {
      expect(at(now).filter(p => p.opacity > 0).length).toBeLessThanOrEqual(2);
      expect(at(now).every(p => p.opacity >= 0 && p.opacity <= .38)).toBe(true);
    }
    expect(at(540).every(p => p.opacity === 0)).toBe(true);
  });

  it("emits 2–3 rays slowly and 1–2 at ten or fifteen keys/s, with bounded size and life", () => {
    const fx = locked();
    const emit = (now: number) => {
      fx.correct(1, now);
      return fx.sprites.rays.filter(ray => ray.at === now);
    };
    expect(emit(300).length).toBeGreaterThanOrEqual(2);
    expect(emit(650).length).toBeGreaterThanOrEqual(2);
    for (const now of [750, 850, 850 + 1000 / 15]) {
      const rays = emit(now);
      expect(rays.length).toBeGreaterThanOrEqual(1);
      expect(rays.length).toBeLessThanOrEqual(2);
      expect(rays.every(ray => ray.size >= 14 && ray.size <= 20)).toBe(true);
    }
    expect(fx.sprites.rays.map((_, i) => fx.sprites.ray(i, 1100, false).opacity).every(alpha => alpha === 0)).toBe(true);
  });

  it("moves only the pending glyph through 0 / -4 / +2.5 / 0 px and returns cinnabar to ivory", () => {
    const fx = locked();
    fx.wrong(300, 1, "z");
    for (const [ms, x] of [[0, 0], [45, -4], [105, 2.5], [190, 0]]) {
      expect(fx.letterOffset(1, 300 + ms!, false)).toBeCloseTo(x!);
      expect(fx.letterOffset(0, 300 + ms!, false)).toBe(0);
      expect(fx.letter(0, 300 + ms!, false).transform).toBe("scale(1)");
    }
    expect(fx.letterColor(1, 300)).toBe("#D94E41");
    expect(fx.letterColor(1, 490)).toBe("#F4EFE3");
    expect(fx.sprites.error(300, false)).toMatchObject({ opacity: .38, scale: .65 });
    expect(fx.sprites.error(490, false)).toMatchObject({ opacity: 0, scale: 1.15 });
  });

  it("cancels the error ring, broken mark and echoes immediately on a correct key", () => {
    const fx = locked();
    fx.wrong(300, 1, "z"); fx.wrong(340, 1, "x");
    fx.correct(2, 350);
    expect(fx.error(350)).toBe(0);
    expect(fx.letterOffset(1, 350, false)).toBe(0);
    expect(fx.sprites.error(350, false).opacity).toBe(0);
    expect(fx.sprites.mark(350, false).opacity).toBe(0);
    expect(fx.sprites.echoes.every((_, i) => fx.sprites.echo(i, 350, false).opacity === 0)).toBe(true);
  });

  it("shows the actually pressed wrong letter only on repeated errors at the same position for 260 ms", () => {
    const fx = locked();
    fx.wrong(300, 1, "z");
    expect(fx.sprites.echoes.every((_, i) => fx.sprites.echo(i, 310, false).opacity === 0)).toBe(true);
    fx.wrong(340, 1, "x");
    expect(fx.sprites.echo(0, 340, false)).toMatchObject({ text: "x", index: 1, opacity: .38, x: 0, y: 0 });
    expect(fx.sprites.echo(0, 470, false).y).toBeLessThan(0);
    expect(fx.sprites.echo(0, 470, false).opacity).toBeLessThan(.38);
    expect(fx.sprites.echo(0, 600, false).opacity).toBe(0);
    fx.wrong(610, 2, "z");
    expect(fx.sprites.echoes.every((_, i) => fx.sprites.echo(i, 620, false).opacity === 0)).toBe(true);
  });

  it("reduces feedback to colour, a stationary 180 ms cinnabar outline and broken mark", () => {
    const fx = locked(); fx.correct(1, 300); fx.wrong(310, 1, "z"); fx.wrong(320, 1, "x");
    for (let now = 320; now <= 510; now += 10) {
      expect(fx.letter(0, now, true).transform).toBe("scale(1)");
      expect(fx.letter(1, now, true).transform).toBe("scale(1)");
      expect(fx.letterOffset(1, now, true)).toBe(0);
      expect(fx.sprites.error(now, true).scale).toBe(1);
      expect(fx.sprites.halos.every((_, i) => fx.sprites.halo(i, now, true).opacity === 0)).toBe(true);
      expect(fx.sprites.rays.every((_, i) => fx.sprites.ray(i, now, true).opacity === 0)).toBe(true);
      expect(fx.sprites.echoes.every((_, i) => fx.sprites.echo(i, now, true).opacity === 0)).toBe(true);
    }
    expect(fx.letterColor(1, 320)).toBe("#D94E41");
    expect(fx.sprites.mark(330, true).opacity).toBeGreaterThan(0);
    expect(fx.sprites.error(500, true).opacity).toBe(0);
    expect(fx.sprites.mark(500, true).opacity).toBe(0);
  });

  it("carries the event's cursor and actual letter without consulting mutable word state", () => {
    const { world } = makeWorld({ phase: "wave" }); stepWords(world);
    const events = new WordFxEvents(0); events.read(world.events.drain(), world);
    const entry = slotEntry(world, 0, 1)!;
    expect(events.read([{ type: "word-progress", tick: 0, seat: 0, word: entry.index, typed: 1, result: "wrong", letter: 25 }], world))
      .toContainEqual({ key: "slot-1", generation: 1, kind: "wrong", typed: 1, letter: "z" });
  });

  it("expires old halos within 140 ms and clears presentation on unlock, Backspace or a new generation", () => {
    const fx = locked();
    fx.correct(1, 300); fx.correct(2, 365); fx.correct(3, 430);
    expect(fx.sprites.halo(0, 439, false).index).toBe(0);
    expect(fx.sprites.halo(0, 440, false).index).toBe(2);
    fx.wrong(450, 1, "z"); fx.wrong(460, 1, "x");
    fx.show("stone", "1", 0, true, false, 470);
    expect(fx.error(470)).toBe(0);
    expect(fx.sprites.echoes.every((_, i) => fx.sprites.echo(i, 470, false).opacity === 0)).toBe(true);
    fx.show("stone", "1", 0, false, false, 480);
    expect(fx.sprites.halos.every((_, i) => fx.sprites.halo(i, 480, false).opacity === 0)).toBe(true);
    fx.show("river", "2", 1, true, false, 490);
    expect(fx.letter(0, 490, false).transform).toBe("scale(1)");
    expect(fx.sprites.rays.every((_, i) => fx.sprites.ray(i, 490, false).opacity === 0)).toBe(true);
  });

  it("reuses the echo's text node and preserves the 18 × 8 px broken mark on repeated wrong keys", () => {
    const { world, doc, frame, cell, word } = setup();
    const entry = slotEntry(world, 0, 1)!;
    typeKey(world, key(world, entry.text[0]!)); frame(400);
    const wrong = entry.text[1] === "z" ? "x" : "z";
    typeKey(world, key(world, wrong)); frame(410);
    const echoes = cell().all(hasClass("ic-typing-fx--echo"));
    const textNodes = echoes.map(echo => echo.children[0]);
    const created = doc.created;
    typeKey(world, key(world, wrong)); frame(430);
    expect(echoes.find(echo => echo.style.getPropertyValue("opacity") === ".38" || echo.style.getPropertyValue("opacity") === "0.38")!.textContent).toBe(wrong);
    expect(echoes.map(echo => echo.children[0])).toEqual(textNodes);
    expect(doc.created).toBe(created);
    const mark = cell().find(hasClass("ic-typing-fx--mark"))!;
    expect(mark.style.getPropertyValue("width")).toBe("18px");
    expect(mark.style.getPropertyValue("height")).toBe("8px");
    const glyphs = [...word().children];
    doc.documentElement.dataset.motion = "reduce"; frame(475);
    frame(655);
    expect(word().children.every(glyph => glyph.style.getPropertyValue("transform") === "scale(1)")).toBe(true);
    expect(cell().find(hasClass("ic-typing-fx--error"))!.style.getPropertyValue("opacity")).toBe("0");
    expect(word().children).toEqual(glyphs);
  });

  it("cancels a wrong key followed by a correct key in the same presenter batch", () => {
    const { world, frame, cell, word } = setup();
    const entry = slotEntry(world, 0, 1)!;
    typeKey(world, key(world, entry.text[0]!)); frame(400);
    typeKey(world, key(world, entry.text[1] === "z" ? "x" : "z"));
    typeKey(world, key(world, entry.text[1]!)); frame(420); frame(465);
    expect(cell().style.getPropertyValue("--word-error")).toBe("0");
    expect(word().children.every(glyph => !glyph.style.getPropertyValue("transform").includes("translateX"))).toBe(true);
    expect(cell().all(hasClass("ic-typing-fx--mark")).every(node => node.style.getPropertyValue("opacity") === "0")).toBe(true);
  });

  it("draws recoil only on the pending glyph and leaves the cell and word geometry still", () => {
    const { world, frame, cell, word } = setup();
    const entry = slotEntry(world, 0, 1)!;
    typeKey(world, key(world, entry.text[0]!)); frame(400);
    typeKey(world, key(world, entry.text[1] === "z" ? "x" : "z")); frame(410); frame(455);
    expect(cell().style.getPropertyValue("transform")).toBe("none");
    expect(word().style.getPropertyValue("transform")).toBe("");
    expect(word().children[0]!.style.getPropertyValue("transform")).not.toContain("translateX");
    expect(word().children[1]!.style.getPropertyValue("transform")).toContain("translateX(-0.03em)");
    expect(word().children[2]!.style.getPropertyValue("transform")).toBe("scale(1)");
    expect(word().children[1]!.style.getPropertyValue("color")).not.toBe("");
    typeKey(world, key(world, entry.text[1]!)); frame(460);
    expect(cell().style.getPropertyValue("--word-error")).toBe("0");
    expect(cell().all(hasClass("ic-typing-fx--error")).every(node => node.style.getPropertyValue("opacity") === "0")).toBe(true);
  });

  it("creates no nodes after initialization at 15 keys/s, including replacements, Backspace and repeated errors", () => {
    const { world, doc, host, frame, presenter } = setup();
    const created = doc.created, nodeCount = host.all(() => true).length;
    let completed = 0;
    for (let i = 0; i < 90; i += 1) {
      const entry = slotEntry(world, 0, 1)!;
      const now = 400 + i * 1000 / 15;
      if (i % 15 === 6 || i % 15 === 7) typeKey(world, key(world, entry.text[entry.typed] === "z" ? "x" : "z"));
      else if (i % 15 === 8 && entry.typed > 1) typeBackspace(world, 0);
      else { typeKey(world, key(world, entry.text[entry.typed]!)); if (entry.state !== "typing") { completed += 1; stepWords(world); } }
      frame(now); frame(now + 28);
      expect(doc.created).toBe(created);
      expect(host.all(() => true).length).toBe(nodeCount);
    }
    expect(completed).toBeGreaterThan(5);
    presenter.dispose(); expect(host.children).toHaveLength(0);
  });
});
