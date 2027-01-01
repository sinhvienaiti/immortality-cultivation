import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("../../src/sim/skills", () => ({ resolveCast: vi.fn(() => true) }));
vi.mock("../../src/sim/chan-nguyen", () => ({ addChanNguyen: vi.fn() }));
vi.mock("../../src/sim/posture", () => ({ postureHit: vi.fn() }));

import type { FrameInfo } from "../../src/app/contracts";
import { resolveCast } from "../../src/sim/skills";
import { stepCasts } from "../../src/sim/cast";
import { dealSeal, slotEntry, stepWords, typeKey } from "../../src/sim/words";
import { createBanQuyet } from "../../src/ui/ban-quyet";
import { createWordFlight, type WordRelease } from "../../src/ui/word-flight";
import { WordFx, WORD_FX } from "../../src/ui/word-fx";
import { WordFxEvents } from "../../src/ui/word-fx-events";
import { addBeast, key, makeWorld } from "../typing/world-fixture";
import { TestDocument, type TestNode } from "./word-fx-dom";

beforeEach(() => vi.mocked(resolveCast).mockReset().mockReturnValue(true));
const hasClass = (name: string) => (node: TestNode) => node.className.split(" ").includes(name);

function canvasSetup() {
  const doc = new TestDocument();
  const draws: { text: string; alpha: number }[] = [];
  const ctx = {
    globalAlpha: 1, font: "", fillStyle: "", setTransform: vi.fn(), clearRect: vi.fn(), save: vi.fn(), restore: vi.fn(),
    beginPath: vi.fn(), rect: vi.fn(), clip: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(),
    fillText: (text: string) => draws.push({ text, alpha: ctx.globalAlpha }),
    measureText: (text: string) => ({ width: text.length * 16 }),
  };
  const create = doc.createElement.bind(doc);
  doc.createElement = tag => {
    const node = create(tag);
    if (tag === "canvas") node.getContext = () => node.className === "ic-word-flight" ? ctx as unknown as null : null;
    return node;
  };
  const host = doc.createElement("main");
  return { doc, ctx, draws, host };
}

function setup() {
  const base = canvasSetup();
  const { world } = makeWorld({ phase: "wave" });
  const presenter = createBanQuyet(base.host as unknown as HTMLElement, 0);
  const frame = (now: number) => {
    base.draws.length = 0;
    presenter.onEvents(world.events.drain(), world);
    presenter.frame(world, { now } as FrameInfo);
  };
  const cell = (key: string) => base.host.find(node => node.dataset.wordKey === key)!;
  const word = (key = "slot-1") => cell(key).find(hasClass("ic-bq__word"))!;
  const complete = (slot = 1) => {
    const text = slotEntry(world, 0, slot as 1 | 2 | 3 | 4 | 5)!.text;
    for (const char of text) typeKey(world, key(world, char));
    stepWords(world);
    return text;
  };
  stepWords(world);
  frame(0);
  frame(300);
  return { ...base, world, presenter, frame, cell, word, complete };
}

describe("587 live words and independent outgoing snapshots", () => {
  it("uses skin ink for remaining letters and hides the departed glyph without collapsing it", () => {
    const { frame, word, world } = setup();
    frame(5000);
    const colours = word().children.filter(g => !g.hidden).map(g => g.style.getPropertyValue("color"));
    expect(new Set(colours)).toEqual(new Set(["var(--ink)"]));
    const text = slotEntry(world, 0, 1)!.text;
    typeKey(world, key(world, text[0]!)); frame(5010);
    expect(word().children[0]!.style.getPropertyValue("visibility")).toBe("hidden");
    expect(word().children[0]!.classList.contains("is-done")).toBe(true);
    expect(word().children[1]!.style.getPropertyValue("color")).toBe("var(--ink)");
    frame(6000);
    expect(word().children[0]!.style.getPropertyValue("visibility")).toBe("visible");
    expect(word().children[0]!.style.getPropertyValue("color")).toBe("#FFE3A0");
  });

  it("hides the captured DOM before show, fades all replacement letters in 80 ms, and accepts its first key immediately", () => {
    const { world, word, complete, frame, draws, cell } = setup();
    const previous = complete();
    const next = slotEntry(world, 0, 1)!.text;
    const show = WordFx.prototype.show;
    const spy = vi.spyOn(WordFx.prototype, "show").mockImplementation(function (this: WordFx, ...args) {
      if (this.text === previous) expect(cell("slot-1").find(hasClass("ic-bq__word-float"))!.style.getPropertyValue("visibility")).toBe("hidden");
      return show.apply(this, args);
    });
    frame(400); spy.mockRestore();
    expect(draws.map(d => d.text).join("")).toBe(previous);
    expect(word().textContent).toBe(next); expect(next).not.toBe(previous);
    expect(cell("slot-1").find(hasClass("ic-bq__word-float"))!.style.getPropertyValue("visibility")).toBe("visible");
    for (const age of [0, 20, 40, WORD_FX.replaceMs]) {
      frame(400 + age);
      expect(word().children.filter(g => !g.hidden).every(g => Number(g.style.getPropertyValue("opacity")) >= .15 + .85 * age / WORD_FX.replaceMs)).toBe(true);
      expect(word().textContent).not.toBe(previous);
    }
    // A second replacement receives a key on its first frame, before the fade finishes.
    complete(); frame(500);
    const live = slotEntry(world, 0, 1)!;
    typeKey(world, key(world, live.text[0]!));
    expect(live.typed).toBe(1);
    frame(501);
    expect(word().children[0]!.className).toContain("is-done");
  });

  it("never redraws a retired generation even if its sim view is stale, but allows an identical new generation", () => {
    const { world, word, frame, draws, cell } = setup();
    const text = slotEntry(world, 0, 1)!.text;
    const read = vi.spyOn(WordFxEvents.prototype, "read");
    read.mockReturnValueOnce([{ kind: "finish", key: "slot-1", generation: 1, action: 123, seat: 0, text }]);
    frame(400);
    const floating = cell("slot-1").find(hasClass("ic-bq__word-float"))!;
    expect(floating.style.getPropertyValue("visibility")).toBe("hidden");
    expect(draws.map(d => d.text).join("")).toBe(text.at(-1));
    frame(500); expect(floating.style.getPropertyValue("visibility")).toBe("hidden");
    frame(1100); expect(draws).toEqual([]); expect(floating.style.getPropertyValue("visibility")).toBe("hidden");
    read.mockReturnValueOnce([{ kind: "assigned", key: "slot-1", generation: 2 }]);
    frame(1200); read.mockRestore();
    expect(word().textContent).toBe(text);
    expect(floating.style.getPropertyValue("visibility")).toBe("visible");
    frame(1280);
    expect(word().children.filter(g => !g.hidden).every(g => g.style.getPropertyValue("opacity") === "1")).toBe(true);
  });

  it("draws the sim replacement on the next frame while the old text flashes on canvas", () => {
    const { world, word, complete, frame, draws } = setup();
    const previous = complete();
    const next = slotEntry(world, 0, 1)!.text;
    expect(next).not.toBe(previous);
    frame(400);
    expect(word().textContent).toBe(next);
    expect(word().style.getPropertyValue("opacity")).not.toBe("0");
    expect(word().children.every(glyph => Number(glyph.style.getPropertyValue("opacity")) > 0)).toBe(true);
    expect(draws.map(draw => draw.text).join("")).toBe(previous);
    frame(400 + 1000 / 60);
    expect(Number(word().children[0]!.style.getPropertyValue("opacity"))).toBeGreaterThan(0);
  });

  it("keeps three completions 100 ms apart and applies keys during flight to the live generation", () => {
    const { world, word, complete, frame, draws, doc } = setup();
    const completed: string[] = [];
    for (let i = 0; i < 3; i += 1) { completed.push(complete()); frame(400 + i * 100); }
    expect(draws.map(draw => draw.text).join("")).toBe(completed.join(""));
    const text = slotEntry(world, 0, 1)!.text;
    const created = doc.created;
    const letters = [...word().children];
    typeKey(world, key(world, text[0]!));
    frame(610);
    frame(650);
    expect(word().textContent).toBe(text);
    expect(word().children).toEqual(letters);
    expect(word().children[0]!.className).toContain("is-done");
    expect(word().children[1]!.className).toContain("is-next");
    expect(word().children[0]!.style.getPropertyValue("color")).not.toBe("#E3BC66");
    expect(doc.created).toBe(created);
  });

  it("preserves every completion and its own text when three casts arrive before one frame", () => {
    const { complete, frame, draws, word, world } = setup();
    const completed = [complete(), complete(), complete()];
    frame(400);
    expect(draws.map(draw => draw.text).join("")).toBe(completed.join(""));
    expect(word().textContent).toBe(slotEntry(world, 0, 1)!.text);
    expect(word().children.some(hasClass("is-done"))).toBe(false);
  });

  it("departs per letter while targetless and never replays when the held cast resolves", () => {
    const { world, complete, frame, draws, word, cell } = setup();
    vi.mocked(resolveCast).mockReturnValue(false);
    const text = complete(2);
    frame(400);
    expect(word("slot-2").textContent).toBe(text);
    expect(cell("slot-2").find(hasClass("ic-bq__note"))!.textContent).toBe("No target yet");
    expect(draws.map(d => d.text).join("")).toBe(text);
    frame(1040); expect(draws).toEqual([]);
    vi.mocked(resolveCast).mockReturnValue(true);
    world.tick += 1;
    stepCasts(world);
    frame(1100);
    expect(draws).toEqual([]);
  });

  it("shows a reduced-motion replacement immediately and draws only the outgoing 120 ms fade", () => {
    const { world, complete, frame, draws, word, doc, ctx } = setup();
    doc.systemReduced = true;
    const text = complete();
    frame(400);
    expect(word().textContent).toBe(slotEntry(world, 0, 1)!.text);
    expect(word().children.every(glyph => glyph.style.getPropertyValue("opacity") === "1")).toBe(true);
    expect(word().children.every(glyph => glyph.style.getPropertyValue("transform") === "scale(1)")).toBe(true);
    expect(draws.map(draw => draw.text).join("")).toBe(text);
    ctx.translate.mockClear();
    frame(460);
    expect(draws.every(draw => Math.abs(draw.alpha - .5) < .00001)).toBe(true);
    expect(ctx.rotate.mock.calls.every(([angle]) => angle === 0)).toBe(true);
    frame(520);
    expect(draws).toEqual([]);
  });

  it("retains the removed Seal cell by its outgoing channel, while a remaining Seal keeps its DOM", () => {
    const { world, frame, cell, host, draws } = setup();
    dealSeal(world, 0, addBeast(world)); dealSeal(world, 0, addBeast(world));
    frame(400);
    const [first, second] = world.words.seats[0]!.seals;
    const firstCell = cell("seal-" + first), secondCell = cell("seal-" + second);
    const text = world.words.live[first!]!.text;
    for (const char of text) typeKey(world, key(world, char));
    frame(500);
    expect(cell("seal-" + first)).toBe(firstCell);
    expect(cell("seal-" + second)).toBe(secondCell);
    expect(draws.map(draw => draw.text).join("")).toBe(text);
    frame(1140);
    expect(host.find(node => node === firstCell)).toBeUndefined();
  });

  it("promotes a preview in 95 ms and compresses its remaining slide into 40 ms without a jump", () => {
    const fx = new WordFx();
    fx.show("river", "1", 0, false, true, 0);
    fx.show("river", "2", 0, false, false, 300);
    const initial = fx.letter(0, 300, false);
    const before = fx.letter(0, 320, false);
    expect(initial.transform).toContain("translateY(");
    fx.show("river", "2", 1, true, false, 320);
    expect(fx.letter(0, 320, false)).toEqual(before);
    expect(fx.letter(0, 359, false).transform).not.toBe("scale(1)");
    expect(fx.letter(0, 360, false)).toEqual({ opacity: 1, transform: "scale(1)" });
    const normal = new WordFx();
    normal.show("river", "1", 0, false, true, 0);
    normal.show("river", "2", 0, false, false, 300);
    expect(normal.letter(0, 394, false).transform).not.toBe("scale(1)");
    expect(normal.letter(0, 395, false)).toEqual({ opacity: 1, transform: "scale(1)" });
  });


  it("freezes release text and geometry before the live DOM and the source object change", () => {
    const { doc, draws, host, ctx } = canvasSetup();
    const flight = createWordFlight(host as unknown as HTMLElement);
    const word = doc.createElement("span"), glyph = doc.createElement("span");
    glyph.textContent = "a";
    glyph.getBoundingClientRect = () => ({ left: 80, top: 600, width: 16, height: 32 });
    const source = { key: "slot-1", seat: 0, generation: 1, actionId: 7, text: "a", direction: "attack" as const };
    flight.capture(source, word as unknown as HTMLElement, [glyph as unknown as HTMLElement], 0);
    source.text = "new"; source.generation = 2; source.actionId = 8;
    glyph.textContent = "z";
    glyph.getBoundingClientRect = () => ({ left: 900, top: 300, width: 40, height: 80 });
    flight.paint(0, false, () => []);
    expect(draws.map(draw => draw.text).join("")).toBe("a");
    expect(ctx.translate.mock.calls.at(-1)).toEqual([88, 616]);
    expect(flight.has("slot-1", 639)).toBe(true);
    expect(flight.has("slot-1", 640)).toBe(false);
  });

  it("flashes only the outgoing snapshot for 40 ms with a 1.09 horizontal scale and 4 px lift", () => {
    const { doc, draws, host, ctx } = canvasSetup();
    const flight = createWordFlight(host as unknown as HTMLElement);
    const word = doc.createElement("span"), glyph = doc.createElement("span");
    glyph.textContent = "a";
    flight.capture({ key: "slot-1", seat: 0, generation: 1, actionId: 0, text: "a", direction: "attack" },
      word as unknown as HTMLElement, [glyph as unknown as HTMLElement], 0);
    flight.paint(20, false, () => []);
    expect(ctx.scale.mock.calls.at(-1)).toEqual([1.09, 1]);
    expect(ctx.translate.mock.calls.at(-1)?.[1]).toBe(612);
    expect(ctx.fillStyle).toBe("#E5D9B2");
    expect(draws).toEqual([{ text: "a", alpha: 1 }]);
    ctx.scale.mockClear();
    flight.paint(40, false, () => []);
    expect(ctx.scale).not.toHaveBeenCalled();
    expect(ctx.fillStyle).toBe("#E3BC66");
  });

  it("latches a mid-flight reduction into a 120 ms stationary fade without reviving travel", () => {
    const { doc, draws, host, ctx } = canvasSetup();
    const flight = createWordFlight(host as unknown as HTMLElement);
    const word = doc.createElement("span"), glyph = doc.createElement("span");
    glyph.textContent = "a";
    flight.capture({ key: "slot-1", seat: 0, generation: 1, actionId: 0, text: "a", direction: "attack" },
      word as unknown as HTMLElement, [glyph as unknown as HTMLElement], 0);
    flight.paint(100, false, () => []);
    flight.paint(200, true, () => []);
    const frozen = ctx.translate.mock.calls.at(-1);
    draws.length = 0;
    ctx.translate.mockClear();
    flight.paint(260, false, () => []);
    expect(draws).toEqual([{ text: "a", alpha: .5 }]);
    expect(ctx.translate.mock.calls.at(-1)).toEqual(frozen);
    draws.length = 0;
    flight.paint(320, false, () => []);
    expect(draws).toEqual([]);
    expect(flight.has("slot-1", 320)).toBe(false);
  });

  it("caps the shared letter pool and immediately replaces its oldest letter", () => {
    const { doc, draws, host } = canvasSetup();
    const flight = createWordFlight(host as unknown as HTMLElement);
    const word = doc.createElement("span"), glyph = doc.createElement("span");
    const capture = (id: number) => {
      glyph.textContent = String.fromCharCode(97 + id);
      flight.capture({key:"slot-1",seat:0,generation:1,actionId:id,letterIndex:id,text:glyph.textContent,direction:"attack"},word as unknown as HTMLElement,[glyph as unknown as HTMLElement],id*5);
    };
    for(let i=0;i<WORD_FX.flights;i++) capture(i);
    const created = doc.created;
    capture(WORD_FX.flights);
    flight.paint(100,false,()=>[]);
    expect(draws).toHaveLength(WORD_FX.flights);
    expect(draws.some(draw=>draw.text==="a")).toBe(false);
    expect(draws.some(draw=>draw.text===String.fromCharCode(97+WORD_FX.flights))).toBe(true);
    capture(WORD_FX.flights);draws.length=0;flight.paint(110,false,()=>[]);
    expect(draws).toHaveLength(WORD_FX.flights);
    expect(doc.created).toBe(created);
    expect(host.children).toHaveLength(1);
  });
});
