import { afterEach, expect, it, vi } from "vitest";
import { Engine } from "../../src/scripture/sim/engine";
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
async function mount(options: Partial<Options> = {}, needed: string[] = [], text = "an em") {
  const { freshSave } = await import("../../src/scripture/store");
  const { mountScripture } = await import("../../src/scripture/ui/page");
  save = freshSave();
  Object.assign(save.options, { mode: "custom", swordsman: false, ...options });
  save.text = text;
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
function press(key: string, composing = false, code = "", shiftKey = false) {
  const event = Object.assign(new Event("keydown", { cancelable: true }), { key, code, shiftKey, isComposing: composing, getModifierState: () => false });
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

function sample(mode: "words" | "time" = "words") {
  return new Engine({ ...engine.config, mode, size: 30, words: Array<string>(30).fill("calm"), stop: "off" });
}

async function sampleLine(rows = 3, tape: Options["tape"] = "off") {
  const { LineView } = await vi.importActual<typeof import("../../src/scripture/ui/line")>("../../src/scripture/ui/line");
  // One word per row, with the next row already built.
  vi.stubGlobal("getComputedStyle", () => ({ lineHeight: "40px", fontSize: "24px" }));
  document.createElement = (() => Object.assign(new ElementStub(), {
    clientWidth: 300, offsetLeft: 0, offsetWidth: 10,
    getContext: () => ({ measureText: (s: string) => ({ width: 10 * s.length }) }),
    append(...children: unknown[]) {
      for (const child of children) {
        if (child instanceof ElementStub) Object.assign(child, { parentElement: this });
        else if (typeof child === "string") Object.assign(this, { textContent: child });
      }
    },
  })) as unknown as typeof document.createElement;
  const run = sample();
  const line = new LineView();
  line.tape = tape;
  line.setRun(run, rows, null, 4);
  const type = (s: string) => {
    for (const c of s) { run.input({ k: "char", c, t: 0 }); line.update(); }
  };
  return { line, type };
}

it("keeps a listening exercise free of the copy rules", async () => {
  await mount({ mode: "words", practice: "listen", quickEnd: true, wipe: true, minBurst: 90 });
  expect(engine.config).toMatchObject({ stop: "letter", quickEnd: false, wipe: false, minBurst: 0 });
});

it("refuses same-hand capitals and symbols but accepts the middle keys and the other Shift", async () => {
  await mount({ oppositeShift: true }, [], "ABY^ ?x");
  const release = (code: string) => window.dispatchEvent(Object.assign(new Event("keyup"), { key: "Shift", code }));
  press("Shift", false, "ShiftLeft", true);
  press("A", true, "KeyA", true);
  expect(engine.started).toBe(false);
  press("A", false, "KeyA", true);
  expect(engine.words[0]).toMatchObject({ typed: "", errors: 1 });
  release("ShiftLeft");
  press("Shift", false, "ShiftRight", true);
  press("A", false, "KeyA", true);
  press("B", false, "KeyB", true);
  press("Y", false, "KeyY", true);
  press("^", false, "Digit6", true);
  press(" ", false, "Space", true);
  expect(engine.words[0]).toMatchObject({ typed: "ABY^", correct: true, errors: 1 });
  press("?", false, "Slash", true);
  expect(engine.words[1]).toMatchObject({ typed: "", errors: 1 });
  release("ShiftRight");
  press("Shift", false, "ShiftLeft", true);
  press("?", false, "Slash", true);
  expect(engine.words[1]!.typed).toBe("?");
});

it("leaves Vietnamese input to the field even with all three key rules enabled", async () => {
  await mount({ textLanguage: "vi", oppositeShift: true, quickEnd: true, wipe: true });
  expect(engine.config).toMatchObject({ vietnamese: true, quickEnd: false, wipe: false });
  press("Shift", false, "ShiftLeft", true);
  press("A", false, "KeyA", true);
  expect(engine.started).toBe(false);
  write("an ");
  write("ex");
  expect(engine.ended).toBe(false);
  expect(engine.words[1]!.typed).toBe("ex");
});

it("keeps every row in sight built on a full page, and no more", async () => {
  vi.stubGlobal("getComputedStyle", () => ({ lineHeight: "40px", fontSize: "24px" }));
  await mount({ rows: "all" });
  expect(fields.get("sa")!.dataset).toMatchObject({ rows: "all" });
  const { line, type } = await sampleLine(8);
  expect(line.spot(8, 0)).not.toBeNull();
  expect(line.spot(9, 0)).toBeNull();
  type("calm ".repeat(4));
  expect(line.spot(11, 0)).not.toBeNull();
});

it("changes row motion without moving the caret setting or replacing the page", async () => {
  await mount({ glide: "slow" });
  const first = engine;
  const app = fields.get("sa")!;
  expect(app.dataset).toMatchObject({ lift: "smooth" });
  change({ lift: "jump" });
  expect(app.dataset).toMatchObject({ lift: "jump", glide: "slow" });
  expect(engine).toBe(first);
});

it.each([true, false])("pauses on blur with the away reminder set to %s", async (away) => {
  await mount({ away });
  press("a");
  expect(engine.running).toBe(true);
  const focus = vi.spyOn(document, "hasFocus").mockReturnValue(false);
  window.dispatchEvent(new Event("blur"));
  expect(engine.running).toBe(false);
  expect(fields.get("sa-veil")).toMatchObject({ hidden: !away });
  focus.mockReturnValue(true);
  window.dispatchEvent(new Event("focus"));
  expect(fields.get("sa-veil")).toMatchObject({ hidden: true });
  focus.mockRestore();
});

it("points to the next letter and counts ahead across rows", async () => {
  await mount({ highlight: "letter" });
  const app = fields.get("sa")!;
  expect(app.dataset).toMatchObject({ highlight: "letter" });
  change({ highlight: "two" });
  expect(app.dataset).toMatchObject({ highlight: "two" });
  change({ highlight: "three" });
  expect(app.dataset).toMatchObject({ highlight: "three" });
  const { line, type } = await sampleLine();
  const ahead = (i: number) => line.spot(i, 0)!.node.parentElement!.dataset.ahead;
  type("c");
  expect(fields.get("sa-next-letter")).toBe(line.spot(0, 1)!.node);
  expect([ahead(1), ahead(2), ahead(3)]).toEqual(["1", "2", "3"]);
  type("alm ");
  expect([ahead(1), ahead(2), ahead(3)]).toEqual([undefined, "1", "2"]);
});

it("keeps the original glyphs for dots and distinguishes a wrong word", async () => {
  await mount({ done: "dots" });
  expect(fields.get("sa")!.dataset).toMatchObject({ done: "dots" });
  const { line, type } = await sampleLine();
  const first = line.spot(0, 0)!.node;
  type("calm xalm ");
  expect(first.textContent).toBe("c");
  expect(fields.get("sa-word sa-done")).toBe(first.parentElement);
  expect(fields.get("sa-word sa-done sa-bad")).toBe(line.spot(1, 0)!.node.parentElement);
});

it("keeps both the slip and its target until corrected", async () => {
  await mount({ typos: "both" });
  expect(fields.get("sa")!.dataset).toMatchObject({ typos: "both" });
  const { line, type } = await sampleLine();
  type("x");
  expect(line.spot(0, 0)!.node.dataset).toMatchObject({ slip: "x", target: "c" });
});

it("runs a tape on one row and never lets two rows meet", async () => {
  await mount({ tape: "letter" });
  expect(fields.get("sa")!.dataset).toMatchObject({ tape: "letter" });
  const { line, type } = await sampleLine(1, "letter");
  const moved: number[] = [];
  line.onLift = (px, side) => { expect(px).toBe(0); moved.push(side); };
  type("calm ");
  expect(moved.length).toBeGreaterThan(0);
});

async function sampleMeter(mode: "time" | "words" = "words") {
  const { Meter } = await vi.importActual<typeof import("../../src/scripture/ui/meter")>("../../src/scripture/ui/meter");
  const meter = new Meter(document.createElement("div"));
  const run = sample(mode);
  meter.live(save.options);
  meter.begin(run, 0, null);
  return { meter, run };
}

it("shows the last word's speed only after a space, in the chosen unit and size", async () => {
  await mount({ wordSpeed: true, numberSize: "large", unit: "wps" });
  expect(fields.get("sa")!.dataset).toMatchObject({ wordSpeed: "on", numberSize: "large" });
  const { meter, run } = await sampleMeter();
  const cell = fields.get("sa-cell sa-live sa-live-word")!;
  const speed = fields.get("sa-word-speed")!;
  expect(cell.style).toMatchObject({ visibility: "hidden" });
  let t = 0;
  for (const c of "calm ") {
    run.input({ k: "char", c, t });
    meter.paint();
    t += 250;
  }
  expect(cell.style).toMatchObject({ visibility: "" });
  expect(speed).toMatchObject({ textContent: "1.0" });
  for (const c of "calm ") {
    t += 350;
    run.input({ k: "char", c, t });
    meter.paint();
  }
  expect(speed).toMatchObject({ textContent: "0.5" });
  meter.begin(sample(), 0, null);
  expect(cell.style).toMatchObject({ visibility: "hidden" });
});

it.each(["time", "words"] as const)("reserves the count between flashes and holds the last five in %s", async (mode) => {
  await mount({ leftStyle: "flash", showLeft: true });
  expect(fields.get("sa")!.dataset).toMatchObject({ leftStyle: "flash" });
  const { meter, run } = await sampleMeter(mode);
  const cell = fields.get("sa-cell")!;
  expect(cell).toMatchObject({ hidden: false, style: { visibility: "hidden" } });
  expect(fields.get("sa-vessel sa-rail")).toMatchObject({ hidden: true });
  const at = (ms: number, words: number) => {
    run.activeMs = ms;
    run.index = words;
    meter.paint();
    return cell.style;
  };
  const checkpoint = mode === "time" ? 15000 : 12000;
  const count = mode === "time" ? 7 : 10;
  expect(at(checkpoint - 1, count - 1)).toMatchObject({ visibility: "hidden" });
  expect(at(checkpoint, count)).toMatchObject({ visibility: "" });
  expect(at(checkpoint + 1499, count + 1)).toMatchObject({ visibility: "" });
  expect(at(checkpoint + 1500, count + 1)).toMatchObject({ visibility: "hidden" });
  expect(at(mode === "time" ? 25000 : 22000, mode === "time" ? 18 : 25)).toMatchObject({ visibility: "" });
  expect(fields.get("sa-left")).toMatchObject({ textContent: "5" });
  expect(at(28000, 28)).toMatchObject({ visibility: "" });
});

it("rebuilds the input field when only the language of plain text changes", async () => {
  await mount();
  change({ textLanguage: "vi" });
  expect(engine.config.vietnamese).toBe(true);
});

it("does not keep an invisible hunter when the swordsman leaves the road; the keyboard leaves him there", async () => {
  await mount({ swordsman: true, role: "bandit" });
  press("a");
  change({ keyboard: true });
  expect(engine.config.flee).not.toBe(undefined);
  change({ swordsman: false });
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
