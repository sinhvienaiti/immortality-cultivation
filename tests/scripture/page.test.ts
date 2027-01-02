import { afterEach, expect, it, vi } from "vitest";
import type { Engine } from "../../src/scripture/sim/engine";
import type { Options, Save } from "../../src/scripture/store";

let save: Save;
let engine: Engine;
let close: (start: boolean) => void;
let changed: () => void;
let dispose: (() => void) | undefined;
let due: Promise<string[]>;
let places: string[];
const buttons = new Map<string, ElementStub>();
const fields = new Map<string, ElementStub>();

class ElementStub extends EventTarget {
  getBoundingClientRect() { return { top: 0, bottom: 0 }; }
  dataset = {};
  classList = { toggle() {}, add() {}, remove() {} };
  style = { setProperty() {} };
  isConnected = true;
  value = "";
  prepend(...children: unknown[]) { this.append(...children); }
  append(...children: unknown[]) {
    if (typeof children[0] === "string") buttons.set(children[0], this);
  }
  replaceChildren() {}
  getContext() { return null; }
  get open() { return false; }
  close() {}
  querySelector() { return null; }
  setAttribute() {}
  animate() {}
  remove() {}
  focus() { Object.assign(document, { activeElement: this }); }
  contains(node: unknown) { return node === this || node === fields.get("sa-ime"); }
  set className(name: string) { fields.set(name, this); }
  click() { this.dispatchEvent(new Event("click")); }
}

vi.mock("../../src/app/storage", () => ({ gameStorage: { getItem: () => JSON.stringify(save), setItem: () => true } }));
vi.mock("../../src/scripture/learn", () => ({
  Learning: class { due() { return due; } send() {} dispose() {} }, learningEvents: () => [],
}));
vi.mock("../../src/scripture/data/load", () => ({
  SHELVES: ["topic", "type", "grammar"], loadLessons: async () => [{ id: 1 }],
  loadLesson: async () => ({ items: ["an", "em", "anh"].map((word, id) => ({ id: String(id), words: [word] })) }),
  loadWords: async () => ({ items: ["an", "em", "up", "go"], offline: false }),
  loadShelf: async () => ({ items: ["go"], offline: false }),
  loadPassages: async () => ({ items: [{ id: "one", words: ["an", "em"] }], offline: false }),
}));
vi.mock("../../src/scripture/data/gloss", () => ({
  NO_GLOSSES: { entries: new Map(), spans: [] }, loadGlosses: async () => ({ entries: new Map(), spans: [] }),
}));
vi.mock("../../src/scripture/ui/settings", () => ({
  SettingsPanel: class {
    open = false;
    constructor(actions: { close: typeof close; changed: typeof changed }) { close = actions.close; changed = actions.changed; }
    show(current: Save) { save = current; this.open = true; }
    hide() { this.open = false; }
  },
}));
vi.mock("../../src/scripture/ui/line", () => ({
  LineView: class { root = {}; setRun(run: Engine) { engine = run; } update() {} },
}));
vi.mock("../../src/scripture/ui/effects", () => ({
  LetterEffects: class { fit() {} choose() {} on() {} clear() {} },
}));
vi.mock("../../src/scripture/ui/meter", () => ({
  goalText: () => "", Meter: class { live() {} paint() {} begin(run: Engine) { engine = run; } },
}));
vi.mock("../../src/scripture/ui/results", () => ({ resultsView: () => null }));
vi.mock("../../src/scripture/ui/sound", () => ({ KeySounds: class { set() {} play() {} wake() {} dispose() {} } }));
vi.mock("../../src/scripture/ui/reader", () => ({ Reader: class { stop() {} dispose() {} read() {} }, pieces: () => [] }));
vi.mock("../../src/scripture/ui/companion", () => ({
  Companion: class {
    lively(on: boolean) { return on; }
    at(place: string) { places.push(place); }
    finale() { return 3600; }
    reset() {} progress() {} says() {} sync() {} commit() {} on() {} warm() {} dispose() {}
  },
}));

const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
async function mount(options: Partial<Options> = {}, needed: string[] = []) {
  const { freshSave } = await import("../../src/scripture/store");
  const { mountScripture } = await import("../../src/scripture/ui/page");
  save = freshSave();
  Object.assign(save.options, { mode: "custom", swordsman: false, ...options });
  save.text = "an em";
  due = Promise.resolve(needed);
  places = [];
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("document", {
    createElement: () => new ElementStub(), hasFocus: () => true,
    fonts: Object.assign(new EventTarget(), { ready: Promise.resolve() }),
  });
  vi.stubGlobal("HTMLButtonElement", class {});
  vi.stubGlobal("matchMedia", () => new EventTarget());
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", () => {});
  dispose = mountScripture(new ElementStub() as unknown as HTMLElement, { onResult() {}, openSettings() {}, exit() {} }).dispose;
  await flush();
}
afterEach(() => {
  dispose?.();
  dispose = undefined;
  vi.unstubAllGlobals();
  buttons.clear();
  fields.clear();
});
function press(key: string, composing = false) {
  const event = Object.assign(new Event("keydown", { cancelable: true }), { key, isComposing: composing, getModifierState: () => false });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}
function change(options: Partial<Options>) {
  buttons.get("Settings")!.click();
  Object.assign(save.options, options);
  changed();
  close(false);
}
function write(text: string) {
  const input = fields.get("sa-ime")!;
  input.value = text;
  input.dispatchEvent(new Event("input"));
}

it("rebuilds the input field when only the language of plain text changes", async () => {
  await mount();
  change({ textLanguage: "vi" });
  expect(engine.config.vietnamese).toBe(true);
});

it("does not keep an invisible hunter when the keyboard replaces the road", async () => {
  await mount({ swordsman: true, role: "bandit" });
  press("a");
  change({ keyboard: true });
  expect(engine.config.flee).toBe(undefined);
});

it("keeps the page when the swordsman comes onto it half way", async () => {
  await mount({ swordsman: false });
  press("a");
  const first = engine;
  change({ swordsman: true });
  expect(engine === first).toBe(true);
});

it("leaves the active place alone until a fresh page", async () => {
  await mount({ swordsman: true, place: "pine" });
  press("a");
  change({ place: "ghost" });
  expect(places.includes("ghost")).toBe(false);
  buttons.get("New page")!.click();
  expect(places.at(-1)).toBe("ghost");
});

it("keeps Tab and Escape inside an active composition even without a key flag", async () => {
  await mount({ textLanguage: "vi", quick: "tab" });
  const input = fields.get("sa-ime")!;
  const first = engine;
  input.dispatchEvent(new Event("compositionstart"));
  expect(press("Tab", true)).toBe(true);
  press("Tab");
  press("Escape");
  input.dispatchEvent(new Event("compositionend"));
  expect(engine === first).toBe(true);
  press("Tab");
  expect(engine === first).toBe(false);
});

it.each([["esc", "Escape"], ["tab", "Tab"], ["enter", "Enter"]] as const)("Quick restart %s: that key alone starts a new page, in the middle of a word too", async (quick, key) => {
  await mount({ quick });
  const first = engine;
  press("a");
  for (const other of ["Escape", "Tab", "Enter"]) if (other !== key && other === "Enter") press(other);
  expect(engine === first).toBe(true);
  expect(press(key)).toBe(true);
  expect(engine === first).toBe(false);
});

it("without Quick restart no single key throws a page away", async () => {
  await mount({});
  const first = engine;
  press("a");
  press("Enter");
  press("Tab");
  expect(engine === first).toBe(true);
});

it("replaying an Everyday part does not skip the next one", async () => {
  await mount({ mode: "everyday", lesson: 1 });
  write("an");
  buttons.get("Same page again")!.click();
  write("an");
  buttons.get("One more page")!.click();
  expect(engine.words[0]?.target).toBe("em");
});

it("keeps a listening page on replay even if the next mode needs a different source", async () => {
  await mount({ mode: "words", practice: "listen", words: 5 });
  const words = engine.config.words;
  for (const c of words.join(" ")) press(c);
  change({ mode: "passage" });
  buttons.get("Same page again")!.click();
  await flush();
  expect(engine.config.words).toEqual(words);
  expect(engine.config.stop).toBe("letter");
});

it("never replaces a new run when an earlier Review request resolves", async () => {
  await mount({ mode: "words" });
  let resolve!: (words: string[]) => void;
  due = new Promise(done => { resolve = done; });
  buttons.get("Review")!.click();
  buttons.get("Words")!.click();
  const latest = engine;
  press(latest.words[0]!.target[0]!);
  resolve(["again"]);
  await flush();
  expect(engine === latest).toBe(true);
});

it("can fill a Review page when every word on a small shelf is due", async () => {
  const shelf = ["an", "em", "up", "go"];
  await mount({ mode: "review" }, shelf);
  expect(engine.config.mode).toBe("review");
  for (const word of shelf) expect(engine.words.filter(item => item.target === word).length).toBe(2);
});

it("Tab cannot bypass the catch scene, even with single-key restart", async () => {
  await mount({ swordsman: true, role: "bandit", quick: "tab" });
  const first = engine;
  for (let i = 0; i < 10; i++) press("x");
  expect(first.ended).toBe(true);
  press("Tab");
  expect(engine === first).toBe(true);
});
