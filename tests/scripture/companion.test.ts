import { afterEach, expect, it, vi } from "vitest";
import { Engine, type EngineConfig, type EngineInput } from "../../src/scripture/sim/engine";
import type { Swordsman } from "../../src/scripture/swordsman/index";
import { Companion } from "../../src/scripture/ui/companion";

afterEach(() => { vi.unstubAllGlobals(); });

function setup() {
  const actor = { scene: false, reset: vi.fn(), word: vi.fn(), energy: vi.fn(), frame: vi.fn(), still: vi.fn(), key: vi.fn(), miss: vi.fn() };
  const factory = vi.fn(async (_canvas: HTMLCanvasElement, _signal: AbortSignal): Promise<Swordsman> => actor);
  const media = Object.assign(new EventTarget(), { matches: true });
  const canvas = Object.assign(new EventTarget(), {
    hidden: false, classList: { toggle: vi.fn() }, remove: vi.fn(), setAttribute: vi.fn(), getContext: () => null,
  });
  const doc = Object.assign(new EventTarget(), { hidden: false, createElement: () => canvas });
  const frames = new Map<number, FrameRequestCallback>();
  let id = 0;
  vi.stubGlobal("matchMedia", () => media);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => { frames.set(++id, fn); return id; });
  vi.stubGlobal("cancelAnimationFrame", (n: number) => frames.delete(n));
  const paint = (t = 100) => {
    const batch = [...frames.values()];
    frames.clear();
    for (const fn of batch) fn(t);
  };
  const app = { prepend: vi.fn(), dataset: { motion: "full", theme: "day" } };
  const companion = new Companion(app as unknown as HTMLElement, { append: vi.fn() } as unknown as HTMLElement, factory);
  const start = async () => { companion.sync(true, false); await Promise.resolve(); await Promise.resolve(); };
  const page = (over: Partial<EngineConfig> = {}, blind = false) => {
    companion.reset();
    const engine = new Engine({ words: ["go", "a"], mode: "words", size: 2, seed: 42, textId: null, usual: null, more: 1, repeat: 1, bonus: 1, ...over });
    companion.progress(engine);
    let time = 0;
    const feed = (input: EngineInput, composing = false) => {
      for (const event of engine.input(input)) companion.on(event);
      companion.commit(input, engine.words, blind, composing);
      if (!composing) companion.progress(engine);
    };
    return {
      type: (text: string) => { for (const c of text) feed({ k: "char", c, t: ++time }); },
      field: (s: string, composing = false) => feed({ k: "text", s, t: ++time }, composing),
      press: (k: "back" | "backWord" | "tick" | "hint" | "blur") => feed({ k, t: ++time }),
    };
  };
  return { actor, app, canvas, companion, doc, factory, frames, media, page, paint, start };
}

it.each(["full", "reduce"])("reveals the canvas inside the first paint before the renderer measures it (%s)", async (motion) => {
  const h = setup();
  h.app.dataset.motion = motion;
  const render = motion === "reduce" ? h.actor.still : h.actor.frame;
  const hiddenAtPaint: boolean[] = [];
  render.mockImplementationOnce(() => { hiddenAtPaint.push(h.canvas.hidden); });
  await h.start();
  expect(h.canvas.hidden).toBe(true);
  h.paint();
  expect(hiddenAtPaint).toEqual([false]);
});

it("sends one blow per key, including space and the last letter, without painting", async () => {
  const h = setup();
  await h.start();
  h.page().type("go a");
  expect(h.actor.key.mock.calls).toEqual([[false], [false], [true], [true]]);
  expect(h.actor.frame).not.toHaveBeenCalled();
  expect(h.actor.still).not.toHaveBeenCalled();
});

it("counts the separator except on the last word and reads run progress from the engine", async () => {
  const h = setup();
  await h.start();
  const line = h.page();
  expect(h.actor.word).toHaveBeenLastCalledWith(3);
  line.type("g");
  expect(h.actor.word).toHaveBeenLastCalledWith(2);
  expect(h.actor.energy).toHaveBeenLastCalledWith(1 / 6, 1);
  line.type("o ");
  expect(h.actor.word).toHaveBeenLastCalledWith(1);
  expect(h.actor.energy).toHaveBeenLastCalledWith(.5, 1);
  line.type("a");
  expect(h.actor.energy).toHaveBeenLastCalledWith(1, 1);
  expect(h.actor.word).toHaveBeenLastCalledWith(0);
  h.page({ words: ["a", "a", "a", "a", "a", "b"], size: 6 }).type("a ".repeat(5));
  expect(h.actor.energy).toHaveBeenLastCalledWith(5 / 6, 1.2);
  h.page({ mode: "time", size: 10 }).type("go");
  expect(h.actor.energy).toHaveBeenLastCalledWith(.0001, 1);
});

it("wakes on a corrected error but ignores further retypes, deletion, hints and blur", async () => {
  const h = setup();
  await h.start();
  const line = h.page();
  line.type("x");
  line.press("back");
  line.type("g");
  line.press("backWord");
  line.type("g");
  line.press("hint");
  line.press("blur");
  h.companion.sync(true, true);
  line.press("blur");
  expect(h.actor.miss).toHaveBeenCalledTimes(1);
  expect(h.actor.key.mock.calls).toEqual([[false]]);
  h.companion.sync(true, false);
  h.page({ stop: "letter" }).type("xgo");
  expect(h.actor.miss).toHaveBeenCalledTimes(2);
  expect(h.actor.key.mock.calls).toEqual([[false], [false], [false]]);
});

it("an early space is a miss even if the word closes, and Blind hides both errors", async () => {
  const h = setup();
  await h.start();
  h.page().type("x ");
  expect(h.actor.miss).toHaveBeenCalledTimes(2);
  h.page({}, true).type("x ");
  expect(h.actor.miss).toHaveBeenCalledTimes(2);
  expect(h.actor.key.mock.calls).toEqual([[false], [false]]);
});

it("waits through composition and ticks, striking once for the committed text", async () => {
  const h = setup();
  await h.start();
  const line = h.page({ vietnamese: true, words: ["đá", "mưa"] });
  line.field("đ", true);
  line.press("tick");
  line.field("đax", true);
  line.field("đá", true);
  expect(h.actor.key).not.toHaveBeenCalled();
  line.field("đá");
  line.field("đá");
  line.field("đ");
  line.field("đá");
  line.type(" ");
  line.field("mưa");
  expect(h.actor.key.mock.calls).toEqual([[false], [true], [true]]);
  expect(h.actor.miss).not.toHaveBeenCalled();
});

it("loads only when enabled and tall enough, suspends in dialogs and hidden tabs, then disposes", async () => {
  const h = setup();
  h.companion.sync(false, false);
  h.media.matches = false;
  await h.start();
  expect(h.factory).not.toHaveBeenCalled();
  h.media.matches = true;
  await h.start();
  expect(h.canvas.setAttribute).toHaveBeenCalledWith("aria-hidden", "true");
  h.paint();
  h.app.dataset.theme = "night";
  h.paint(116);
  expect(h.actor.frame.mock.calls).toEqual([[0, false], [16, true]]);
  h.companion.sync(true, true);
  expect(h.frames.size).toBe(0);
  h.companion.sync(true, false);
  h.doc.hidden = true;
  h.doc.dispatchEvent(new Event("visibilitychange"));
  expect(h.frames.size).toBe(0);
  h.doc.hidden = false;
  h.doc.dispatchEvent(new Event("visibilitychange"));
  h.paint(5000);
  expect(h.actor.frame).toHaveBeenLastCalledWith(0, true);
  h.companion.sync(false, false);
  expect(h.frames.size).toBe(0);
  expect(h.canvas.remove).toHaveBeenCalledTimes(1);
  await h.start();
  h.companion.dispose();
  h.media.dispatchEvent(new Event("change"));
  h.doc.dispatchEvent(new Event("visibilitychange"));
  expect(h.frames.size).toBe(0);
  expect(h.canvas.remove).toHaveBeenCalledTimes(2);
  expect(h.factory).toHaveBeenCalledTimes(2);
});

it("paints once in reduced motion, updates the theme and resumes full motion", async () => {
  const h = setup();
  h.app.dataset.motion = "reduce";
  await h.start();
  h.paint();
  h.page().type("gx");
  expect(h.frames.size).toBe(0);
  expect(h.actor.key).not.toHaveBeenCalled();
  expect(h.actor.miss).not.toHaveBeenCalled();
  h.app.dataset.theme = "night";
  h.companion.sync(true, true);
  h.paint();
  expect(h.actor.still.mock.calls).toEqual([[false], [true]]);
  expect(h.frames.size).toBe(0);
  h.app.dataset.motion = "full";
  h.companion.sync(true, false);
  h.paint();
  expect(h.frames.size).toBe(1);
});

it("removes the canvas on load failure or WebGL loss, leaving typing alone", async () => {
  const h = setup();
  h.factory.mockRejectedValueOnce(new Error("missing atlas"));
  await h.start();
  expect(h.canvas.remove).toHaveBeenCalledTimes(1);
  h.companion.sync(false, false);
  await h.start();
  h.paint();
  h.canvas.dispatchEvent(new Event("webglcontextlost"));
  h.page().type("xgo");
  expect(h.actor.key).not.toHaveBeenCalled();
  expect(h.actor.miss).not.toHaveBeenCalled();
  expect(h.canvas.remove).toHaveBeenCalledTimes(2);
  expect(h.frames.size).toBe(0);
});

it("aborts an unfinished load and ignores its late result", async () => {
  const h = setup();
  h.companion.sync(true, false);
  h.companion.dispose();
  expect(h.factory.mock.calls[0]![1].aborted).toBe(true);
  await Promise.resolve();
  expect(h.frames.size).toBe(0);
  expect(h.canvas.remove).toHaveBeenCalledOnce();
});

it("plays the end of the chase only where it can be seen", async () => {
  const h = setup();
  const actor = Object.assign(h.actor, { scene: true, finale: vi.fn(), chase: vi.fn() });
  await h.start();
  expect(h.companion.finale(true)).toBeGreaterThan(0);
  expect(actor.finale).toHaveBeenCalledWith(true);
  h.app.dataset.motion = "reduce";
  h.companion.sync(true, false);
  expect(h.companion.finale(true)).toBe(0);
  h.app.dataset.motion = "full";
  h.companion.sync(true, true);
  expect(h.companion.finale(false)).toBe(0);
  expect(actor.finale).toHaveBeenCalledTimes(1);
});

it("tells the scene how fast the swordsman behind the bandit runs", async () => {
  const h = setup();
  const chase = vi.fn();
  Object.assign(h.actor, { scene: true, chase });
  await h.start();
  h.page({ chase: true, usual: 60, flee: 45 });
  expect(chase.mock.calls.at(-1)?.[4]).toBe(45);
  h.page({ chase: true, usual: 60 });
  expect(chase.mock.calls.at(-1)?.[4]).toBeUndefined();
});

it("keeps a broken frame out of the typing path", async () => {
  const h = setup();
  h.actor.frame.mockImplementationOnce(() => { throw new Error("bad atlas"); });
  await h.start();
  h.paint();
  expect(h.canvas.remove).toHaveBeenCalledOnce();
  expect(h.frames.size).toBe(0);
  h.page().type("go a");
  expect(h.actor.key).not.toHaveBeenCalled();
});

it("seeds once per run, including a restart with the same text", async () => {
  const h = setup();
  await h.start();
  h.page().type("go ");
  h.page().type("go");
  h.page({ seed: 27 }).type("g");
  expect(h.actor.reset.mock.calls).toEqual([[42], [42], [27]]);
});

it("moves only the canvas behind the page when scenery is ready, respecting small and off", async () => {
  const h = setup();
  await h.start();
  h.paint();
  expect(h.app.prepend).not.toHaveBeenCalled();
  h.actor.scene = true;
  h.paint(116);
  expect(h.app.prepend).toHaveBeenCalledWith(h.canvas);
  expect(h.canvas.classList.toggle).toHaveBeenLastCalledWith("sa-panorama", true);
  h.companion.sync("small", false);
  h.paint(132);
  expect(h.canvas.classList.toggle).toHaveBeenLastCalledWith("sa-panorama", false);
  h.companion.sync("off", false);
  expect(h.canvas.remove).toHaveBeenCalledOnce();
  expect(h.frames.size).toBe(0);
});
