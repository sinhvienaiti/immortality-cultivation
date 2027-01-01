import * as hud from "../../src/ui/hud";
import * as learning from "../../src/app/learning";
import * as journal from "../../src/app/reward-journal";
import { safeLocalStorage } from "../../src/kit/platform/safe-storage";
import { loadKey } from "../../src/app/storage";
import { planGoals } from "../../src/app/goals";
import { countGoals } from "../../src/app/goal-counter";
import { match as classicMatch, memory, slots } from "./save-never-lost-fixture";
import { waitForReady } from "../limits";
import { createRequire } from "node:module";
import { afterEach, expect, it, vi } from "vitest";
import { createSoundHooks } from "../../src/audio/hooks";
import * as match from "../../src/app/match";
import * as pace from "../../src/app/typing-pace";
import type { LoopHooks } from "../../src/app/loop";
import { startApp, type AppOptions, type IcHandle } from "../../src/app/app";
import { TestDocument, TestNode } from "../ui/word-fx-dom";

// Keep the real app, match runner and slot4 presenter; isolate WebGL and unrelated panels.
const harness = vi.hoisted(() => ({
  quick: null as null | { onPause(): void; onQuit(): void; onPreview(group: string): void; onChange(id: string, value: boolean | number): void },
  results: null as null | { onAgain(): void; onMenu(): void; onSound(id: string): void },
  updateCamera: vi.fn<import("../../src/view/renderer").Renderer3D["updateCamera"]>(),
  show: vi.fn(),
  setPaused: vi.fn(),
  pace: vi.fn(() => new Promise(() => {})),
  hooks: null as LoopHooks | null,
  live: true,
  ui: () => ({ onEvents() {}, frame() {}, dispose() {}, isOpen: false, clear() {}, close() {} }),
}));
vi.mock("../../src/app/skill-loadout", async importOriginal => ({
  ...await importOriginal<typeof import("../../src/app/skill-loadout")>(), get FOUR_SKILLS_LIVE() { return harness.live; },
}));
vi.mock("../../src/app/loop", () => ({
  createLoop: (hooks: LoopHooks) => {
    harness.hooks = hooks;
    return { start() {}, stop() {}, setPaused: harness.setPaused, paused: false, steps: 0 };
  },
}));
vi.mock("../../src/view/renderer", async importOriginal => ({
  ...await importOriginal<typeof import("../../src/view/renderer")>(),
  createRenderer: () => ({
    quality: "low", stage: { renderer: {} }, info: () => ({ gpu: "test" }), setViewInsets() {}, resetMatchResolution() {},
    layers: { actors: {} }, project() {}, updateCamera: harness.updateCamera, render() {}, dispose() {},
  }),
}));
vi.mock("../../src/view/stage", () => ({
  createGreyBoxView: () => ({
    clear() {}, actors: { clearFx() {}, setBossModel() {}, locate() {} }, stage: { highlightSlot() {} }, fx: { playingOut: false },
    presenters: [], dispose() {},
  }),
}));
vi.mock("../../src/ui/skin", async importOriginal => ({
  ...await importOriginal<typeof import("../../src/ui/skin")>(),
  applySkin() {}, watchMotion: () => ({ reduced: false, dispose() {} }),
}));
vi.mock("../../src/app/learning", () => ({
  loadDeckSource: async () => ({ records: [], gloss: new Map(), dueCount: 0, fallback: true }),
  createLearning: () => ({ flush() {}, onEvents() {}, dispose() {} }),
}));
vi.mock("../../src/app/input-router", async importOriginal => ({
  ...await importOriginal<typeof import("../../src/app/input-router")>(),
  createInputRouter: () => ({ stats: {}, releaseArrows() {}, dispose() {} }),
}));
vi.mock("../../src/ui/ime-banner", () => ({ createImeBanner: () => ({ dispose() {} }) }));
vi.mock("../../src/app/quick", async importOriginal => ({
  ...await importOriginal<typeof import("../../src/app/quick")>(),
  createQuickSettings: (options: typeof harness.quick) => {
    harness.quick = options;
    return { blocking: false, panel: null, destroy() {} };
  },
}));
vi.mock("../../src/ui/menu", async importOriginal => ({
  ...await importOriginal<typeof import("../../src/ui/menu")>(),
  createMenu: () => harness.ui(),
}));
vi.mock("../../src/ui/ban-quyet", () => ({ createBanQuyet: () => harness.ui() }));
vi.mock("../../src/ui/hud", () => ({ createHud: () => ({ ...harness.ui(), notify() {} }) }));
vi.mock("../../src/ui/foe-badges", () => ({ createFoeBadges: () => harness.ui() }));
vi.mock("../../src/ui/wave-card", () => ({ createWaveCard: () => harness.ui() }));
vi.mock("../../src/ui/shop-mode", async importOriginal => ({
  ...await importOriginal<typeof import("../../src/ui/shop-mode")>(),
  createShopMode: () => ({ ...harness.ui(), close() {} }),
}));
vi.mock("../../src/ui/shop-strip", () => ({ createShopStrip: () => ({ ...harness.ui(), close() {} }) }));
vi.mock("../../src/ui/review-card", () => ({ createReviewCard: () => harness.ui() }));
vi.mock("../../src/app/pace-card", () => ({ showPaceCard: harness.pace }));
vi.mock("../../src/ui/results", () => ({
  createResults: (_host: unknown, options: typeof harness.results) => {
    harness.results = options;
    return { ...harness.ui(), show(outcome: string) { this.isOpen = true; harness.show(outcome); }, hide() { this.isOpen = false; } };
  },
}));
vi.mock("../../src/audio/hooks", async importOriginal => ({
  ...await importOriginal<typeof import("../../src/audio/hooks")>(),
  createSoundHooks: vi.fn(() => harness.ui()),
}));

class AppNode extends TestNode {
  querySelectorAll(selector: string): TestNode[] {
    if (selector !== ".pi-nav") throw new Error("Unsupported selector: " + selector);
    return this.children.flatMap(child => child.all(node => node.classList.contains("pi-nav")));
  }
  private clickHandler: (() => void) | undefined;
  addEventListener(type: string, callback: () => void): void { if (type === "click") this.clickHandler = callback; }
  removeEventListener(): void {}
  click(): void { this.clickHandler?.(); }
}

class AppDocument extends TestDocument {
  constructor(search = "?wpm=35") {
    super();
    Object.assign(this.defaultView, {
      location: { search }, performance: { now: () => 100 },
      focus() {}, addEventListener() {}, removeEventListener() {}, document: this,
    });
    for (const id of ["ic-canvas", "ic-overlay", "ic-quyet"]) {
      const node = this.createElement("div"); node.id = id; this.head.append(node);
    }
  }
  override createElement(tag: string): AppNode { return new AppNode(this, tag); }
  addEventListener(): void {}
  removeEventListener(): void {}
  hasFocus(): boolean { return true; }
}

afterEach(() => { vi.unstubAllEnvs(); harness.live = true; });

it.each([
  ["survival front", "?mode=survival", "open", "front"],
  ["survival ring", "?mode=survival&spawn=ring", "open", "ring"],
  ["explicit open", "?mode=survival&arena=open", "open", "front"],
  ["fan override", "?mode=survival&arena=fan&spawn=ring", "fan", undefined],
  ["campaign", "", undefined, undefined],
  ["waves", "?mode=heart&arena=open&spawn=ring", undefined, undefined],
] as const)("boots production %s through URL → app → real match runner", async (_name, search, arena, spawn) => {
  vi.stubEnv("DEV", false);
  const create = vi.spyOn(match, "createMatchRunner");
  const doc = new AppDocument(search + (search ? "&" : "?") + "wpm=35&debug=1");
  const app = startApp(doc as unknown as Document);
  try {
    // Observe the actual runner without enabling a debug surface in production.
    await waitForReady(() => expect(create).toHaveReturned());
    expect(doc.defaultView).not.toHaveProperty("__ic");
    const runner = create.mock.results[0]!.value as match.MatchRunner;
    const header = runner.replay().header;
    expect(header.arena).toBe(arena);
    expect(header.spawn).toBe(spawn);
    expect(header.souls).toBe(search.startsWith("?mode=survival") ? 1 : undefined);
    expect(header.devTools).toBeUndefined();
    expect(runner.world.arena).toBe(arena);
    expect(runner.world.phase).toBe("prep");
    expect(runner.send({ type: "start" })).toBe(true);
    harness.hooks!.step();
    expect(runner.world.phase).toBe("warning");
    expect(runner.world.tick).toBe(1);
    const warningEndsAt = runner.world.phaseEndsAt;
    while (runner.world.tick <= warningEndsAt) harness.hooks!.step();
    expect(runner.world.phase).toBe("wave");
    expect(match.replayCheck(runner).same).toBe(true);
  } finally {
    create.mockRestore();
    app.dispose();
  }
});

it.each(["survival", "heart"] as const)("reuses camera options across consecutive %s frames", async mode => {
  const doc = new AppDocument();
  const app = startApp(doc as unknown as Document, { mode, seed: 7, quality: "low", debug: true });
  const handle = (doc.defaultView as unknown as { __ic: IcHandle }).__ic;
  try {
    await waitForReady(() => expect(handle.ready).toBe(true));
    harness.updateCamera.mockClear();
    const frame = (now: number) => harness.hooks!.frame({ dt: .016, worldDt: .016, alpha: .5, now });
    frame(100);
    const first = harness.updateCamera.mock.calls[0]![1];
    const { follow, bounds } = first;
    expect(first.followReset).toBe(true);
    expect(first.arena).toBe(mode === "survival" ? "open" : undefined);
    if (mode === "survival") expect(follow).toBeTruthy();
    else expect(follow).toBeNull();
    expect(bounds).toBeDefined();
    frame(116);
    const second = harness.updateCamera.mock.calls[1]![1];
    expect(second).toBe(first);
    expect(second.follow).toBe(follow);
    expect(second.bounds).toBe(bounds);
    expect(second.followReset).toBe(false);
  } finally {
    app.dispose();
  }
});

it("defaults programmatic survival startup to open/front too", async () => {
  vi.stubEnv("DEV", false);
  const create = vi.spyOn(match, "createMatchRunner");
  const doc = new AppDocument();
  const options: AppOptions = { mode: "survival", seed: 7, quality: "low", debug: true };
  const app = startApp(doc as unknown as Document, options);
  try {
    // Observe the actual runner without enabling a debug surface in production.
    await waitForReady(() => expect(create).toHaveReturned());
    expect(doc.defaultView).not.toHaveProperty("__ic");
    const runner = create.mock.results[0]!.value as match.MatchRunner;
    expect(runner.replay().header).toMatchObject({ mode: "survival", arena: "open", spawn: "front" });
  } finally {
    create.mockRestore();
    app.dispose();
  }
});

// Since 22/12/2026 the player's four slots are live: this panel is left to matches without `skills` (talisman mode).
it("mounts slot4 in prep of a match without four skills, logs its click through app.send, updates it and disposes it with the match", async () => {
  harness.live = false;
  const doc = new AppDocument();
  const app = startApp(doc as unknown as Document, { seed: 7, quality: "low", debug: true });
  const handle = (doc.defaultView as unknown as { __ic: IcHandle }).__ic;
  try {
    await waitForReady(() => expect(handle.ready).toBe(true));
    const overlay = doc.getElementById("ic-overlay")!;
    const panels = () => overlay.all(node => node.className.split(" ").includes("ic-slot4-choice"));
    const frame = () => harness.hooks!.frame({ dt: 0, worldDt: 0, alpha: 0, now: 100 });
    frame();
    const panel = panels()[0]!;
    expect(panels()).toHaveLength(1);
    expect(handle.world()!.phase).toBe("prep");
    expect(panel.hidden).toBe(true);
    const trigger = () => overlay.find(node => node.className === "ic-change-skill") as AppNode;
    trigger().click();
    expect(panel.hidden).toBe(false);
    const buttons = panel.all(node => node.tag === "button") as AppNode[];
    buttons[1]!.click(); frame();
    expect(handle.world()!.seats[0]!.loadout.slot4).toBe("nguyet-nhan-lien-hoan");
    expect(buttons[1]!.getAttribute("aria-pressed")).toBe("true");
    expect(handle.replay()!.body).toMatchObject([{ tick: 0, command: { type: "loadout", slot4: "nguyet-nhan-lien-hoan" } }]);
    expect(Object.keys(handle.replay()!.header.loadout)).toEqual(["guard", "tamPhap"]);
    handle.send({ type: "start" }); frame();
    expect(panel.hidden).toBe(true);
    handle.restart(); frame();
    expect(panel.parent).toBeNull();
    expect(panels()).toHaveLength(1);
    expect(panels()[0]).not.toBe(panel);
    expect(panels()[0]!.hidden).toBe(true);
    expect(trigger().hidden).toBe(false);
    app.dispose();
    expect(panels()).toHaveLength(0);
  } finally {
    app.dispose();
  }
});

it.each(["receipt", "ram", "settled", "after-all", "other page", "other store"])(
  "checks the Classic save warning when the HUD opens (%s)", async path => {
    const { store, data } = memory();
    const page = new EventTarget();
    vi.useFakeTimers();
    vi.stubGlobal("window", page);
    vi.stubGlobal("navigator", { locks: { request: (_: string, fn: () => unknown) => Promise.resolve(fn()) } });
    vi.stubGlobal("localStorage", store);
    let blocked = true;
    const ram = path === "ram" || path.startsWith("other");
    const write = vi.spyOn(safeLocalStorage, "commitItem").mockImplementation((key, value) =>
      !(blocked && (slots.includes(key) || (ram && key.includes(".reward-pending.")))) && store.setItem(key, value));
    const plan = planGoals(undefined, Date.now(), { shortWords: true, longWords: true, ward: true, picks: 3,
      mechanisms: 2, talisman: false, posture: true, numbered: true, boss: null });
    const summary = classicMatch(1);
    const ticket = { goals: { plan, playedAtOpen: 0, evidence: countGoals([], summary.outcome) }, countAtOpen: 0,
      data: { words: [], reviews: 0, saves: 0, streak: 0, online: false } };
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const load = learning.loadDeckSource;
    const deck = vi.spyOn(learning, "loadDeckSource").mockImplementationOnce(async (...args) => {
      await gate;
      return load(...args);
    });
    const resume = vi.spyOn(journal, "resumeRewards");
    const create = hud.createHud, notify = vi.fn();
    const mount = vi.spyOn(hud, "createHud").mockImplementation((...args) => ({ ...create(...args), notify }));
    let app: ReturnType<typeof startApp> | undefined;
    try {
      const other = path === "other store" ? memory().store : undefined;
      if (other) other.blocked = () => blocked;
      expect(await journal.commitBattle({ summary, ticket }, other)).toBe(false);
      expect([...data.keys()].some(k => k.includes(".reward-pending."))).toBe(!ram);
      await vi.advanceTimersByTimeAsync(4500);
      if (path === "other page") vi.stubGlobal("window", new EventTarget());
      app = startApp(new AppDocument("?mode=survival&wpm=35") as unknown as Document);
      expect(await resume.mock.results[0]!.value).toBe(ram);
      if (path === "settled" || path === "after-all") {
        blocked = false;
        await vi.advanceTimersByTimeAsync(path === "settled" ? 500 : 5001);
        expect(loadKey("save").value.settledIds).toContain(summary.id);
        expect(page.dispatchEvent(new Event("beforeunload", { cancelable: true }))).toBe(path === "after-all");
      }
      expect(mount).not.toHaveBeenCalled();
      release();
      await waitForReady(() => expect(mount).toHaveReturned());
      expect(notify.mock.calls).toEqual(path === "ram" || path === "receipt" ? [[journal.saveWarning, "warn"]] : []);
    } finally {
      release();
      app?.dispose();
      blocked = false;
      vi.stubGlobal("window", page);
      await vi.advanceTimersByTimeAsync(10000);
      mount.mockRestore();
      resume.mockRestore();
      deck.mockRestore();
      write.mockRestore();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

it("settles Quick Settings quit once and waits for Results Menu before showing pace", async () => {
  const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
  const { window } = new JSDOM('<div id="ic-canvas"></div><div id="ic-overlay"></div><div id="ic-quyet"></div>',
    { url: "https://example.test/?wpm=35&debug=1" });
  window.focus = () => {};
  window.document.hasFocus = () => true;
  const finishMatch = vi.spyOn(pace, "finishMatch");
  const app = startApp(window.document);
  const handle = window.__ic as IcHandle;
  try {
    await waitForReady(() => expect(handle.ready).toBe(true));
    expect(handle.send({ type: "start" })).toBe(true);
    harness.hooks!.step();
    const frame = () => harness.hooks!.frame({ dt: 0, worldDt: 0, alpha: 0, now: 100 });
    frame();
    expect(harness.setPaused).toHaveBeenLastCalledWith(false);
    harness.quick!.onPause();
    harness.quick!.onQuit();
    frame();
    expect(harness.setPaused).toHaveBeenLastCalledWith(true);
    expect(harness.show).toHaveBeenCalledExactlyOnceWith("retreat");
    expect(finishMatch).toHaveBeenCalledTimes(1);
    expect(harness.pace).not.toHaveBeenCalled();
    expect(handle.world()).not.toBeNull();
    harness.results!.onMenu();
    expect(harness.pace).toHaveBeenCalledTimes(1);
    expect(handle.world()).toBeNull();
    expect(finishMatch).toHaveBeenCalledTimes(1);
  } finally {
    app.dispose();
    finishMatch.mockRestore();
    window.close();
  }
});

it("Play again cancels only future skill starts on the old audio clock", async () => {
  const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
  const { window } = new JSDOM('<div id="ic-canvas"></div><div id="ic-overlay"></div><div id="ic-quyet"></div>',
    { url: "https://example.test/?mode=survival&wpm=35" });
  window.focus = () => {};
  window.document.hasFocus = () => true;
  const real = await vi.importActual<typeof import("../../src/audio/hooks")>("../../src/audio/hooks");
  const sounds: ReturnType<typeof createSoundHooks>[] = [];
  const takes: { id: string; at: number; stopped: boolean }[] = [];
  let audioTime = 0;
  vi.mocked(createSoundHooks).mockImplementation(options => {
    const sound = real.createSoundHooks({ ...options, audio: {
      preload() {}, dispose() {},
      play(card, cue) {
        // The UI take is still decoding when onAgain tears down this match.
        const at = audioTime + (card.bus === "ui" ? .1 : cue?.delaySeconds ?? 0);
        const take = { id: card.id, at, stopped: false };
        takes.push(take);
        return Object.assign(() => { take.stopped = true; }, {
          isPending: () => audioTime < at, isActive: () => !take.stopped && audioTime < at + card.lengthMs / 1000,
        });
      },
    } });
    sounds.push(sound);
    return sound;
  });
  vi.useFakeTimers();
  vi.spyOn(window.performance, "now").mockImplementation(() => performance.now());
  const create = vi.spyOn(match, "createMatchRunner");
  const app = startApp(window.document);
  try {
    await waitForReady(() => expect(sounds).toHaveLength(1));
    for (const offset of [-.001, 0, .001]) {
      const sound = sounds.at(-1)!;
      const { world, local } = create.mock.results.at(-1)!.value as match.MatchRunner;
      const info = { dt: 0, worldDt: 0, alpha: 0, now: performance.now(), local };
      sound.onEvents([{ type: "skill-fx", tick: 0, seat: 0, skill: "hoi-kiem-ho-than", stage: "aegis-open",
        x: 0, z: 0, toX: 0, toZ: -11, count: 1, aegis: { castId: 1, castTick: 0, k: 0 } }], world);
      for (world.tick = 1; world.tick <= 484; world.tick++) {
        audioTime += 1 / 60;
        sound.frame(world, info);
      }
      world.phase = "victory";
      sound.clear(484);
      sound.frame(world, info);
      const tail = takes.slice().reverse().find(t => t.id.endsWith(":ult-close-tail"))!;
      expect(tail.at).toBe(audioTime + 32 / 60);
      expect(tail.stopped).toBe(false);
      audioTime = tail.at + offset;
      vi.advanceTimersByTime(260);
      window.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", code: "Enter" }));
      harness.results!.onSound("ui-confirm");
      const ui = takes.at(-1)!;
      expect(ui.id).toBe("menu-select");
      expect(ui.at).toBeGreaterThan(audioTime);
      harness.results!.onAgain();
      expect(sounds.at(-1)).not.toBe(sound);
      expect(ui.stopped).toBe(false);
      expect(tail.stopped).toBe(offset < 0);
    }
  } finally {
    create.mockRestore();
    app.dispose();
    window.close();
    vi.useRealTimers();
    vi.mocked(createSoundHooks).mockReset();
  }
});

it("routes UI once across Start, 20 retries and Return, retaining only the 650 ms tail", async () => {
  const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
  const { window } = new JSDOM('<div id="ic-canvas"></div><div id="ic-overlay"></div><div id="ic-quyet"></div><button>Menu</button>',
    { url: "https://example.test/?debug=1" });
  window.focus = () => {};
  window.document.hasFocus = () => true;
  vi.stubGlobal("window", window);
  const real = await vi.importActual<typeof import("../../src/audio/hooks")>("../../src/audio/hooks");
  vi.mocked(createSoundHooks).mockImplementation(real.createSoundHooks);
  const active = new Set<object>();
  const starts: { context: object; file: string }[] = [];
  vi.stubGlobal("fetch", async (file: string) => ({ ok: true, arrayBuffer: async () => file }));
  vi.stubGlobal("AudioContext", class {
    state = "running";
    currentTime = 0;
    destination = {};
    constructor() { active.add(this); }
    async close() { this.state = "closed"; active.delete(this); }
    async decodeAudioData(file: string) { return { file, duration: .65, numberOfChannels: 0 }; }
    createGain() {
      return { gain: { value: 1, cancelScheduledValues() {}, setTargetAtTime() {} }, connect() {}, disconnect() {} };
    }
    createBufferSource() {
      const context = this;
      return { buffer: { file: "" }, playbackRate: { value: 1 }, start() { starts.push({ context, file: this.buffer.file }); },
        connect() {}, disconnect() {}, stop() {} };
    }
  });
  let pick!: (value: unknown) => void;
  harness.pace.mockImplementationOnce(() => new Promise(resolve => { pick = resolve; }));
  // Drive the 60 ms click guard and 650 ms cleanup with the same virtual clock.
  vi.useFakeTimers();
  vi.spyOn(window.performance, "now").mockImplementation(() => performance.now());
  const app = startApp(window.document);
  const handle = window.__ic as IcHandle;
  const click = () => window.document.querySelector("button").dispatchEvent(new window.MouseEvent("click", { bubbles: true, detail: 1 }));
  const frame = () => harness.hooks!.frame({ dt: 0, worldDt: 0, alpha: 0, now: performance.now() });
  try {
    await waitForReady(() => expect(handle.state().paceCard).toBe(true));
    expect(active.size).toBe(0);
    click();
    await waitForReady(() => expect(starts).toHaveLength(1));
    const menu = starts[0]!.context;
    expect(starts[0]!.file).toMatch(/\/xs13\/select-[12]\.ogg$/);
    harness.quick!.onChange("muted", true);
    harness.quick!.onPreview("ui");
    expect(starts).toHaveLength(1);
    harness.quick!.onChange("muted", false);
    harness.quick!.onChange("ui", 0);
    harness.quick!.onPreview("ui");
    expect(starts).toHaveLength(1);
    harness.quick!.onChange("ui", 50);
    await vi.advanceTimersByTimeAsync(70);
    const button = window.document.querySelector("button");
    button.className = "ic-pace__row";
    button.onclick = () => pick(pace.paceChoices().choices[0]);
    click();
    await waitForReady(() => expect(handle.ready).toBe(true));
    expect(starts).toHaveLength(2);
    expect(starts[1]!.context).toBe(menu);
    frame();
    for (let i = 0; i < 20; i++) {
      handle.restart();
      frame();
      expect(active.size).toBe(2);
      expect(active.has(menu)).toBe(true);
    }
    await vi.advanceTimersByTimeAsync(0);
    const count = starts.length;
    harness.quick!.onPreview("effects");
    expect(starts).toHaveLength(count + 1);
    expect(starts.at(-1)!.context).not.toBe(menu);
    harness.results!.onSound("ui-back");
    harness.results!.onMenu();
    // The close variant decodes on demand. Keep the 650 ms tail on the same clock.
    await vi.advanceTimersByTimeAsync(0);
    expect(starts).toHaveLength(count + 2);
    expect(starts.at(-1)!.file).toMatch(/\/xs13\/close-[12]\.ogg$/);
    expect(starts.at(-1)!.context).not.toBe(menu);
    expect(active.size).toBe(2);
    harness.quick!.onPreview("voice");
    // The voice sample is read on demand (xg49), so let its fetch and decode settle; no clock time passes.
    await vi.advanceTimersByTimeAsync(0);
    expect(starts.at(-1)!.context).toBe(menu);
    expect(starts.at(-1)!.file).toContain("scribe-voice");
    await vi.advanceTimersByTimeAsync(649);
    expect(active.size).toBe(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(active.size).toBe(1);
    expect(active.has(menu)).toBe(true);
    app.dispose();
    expect(active.size).toBe(0);
  } finally {
    app.dispose();
    window.close();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.mocked(createSoundHooks).mockReset();
  }
});
