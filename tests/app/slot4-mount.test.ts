import { afterEach, expect, it, vi } from "vitest";
import type { LoopHooks } from "../../src/app/loop";
import { startApp, type AppOptions, type IcHandle } from "../../src/app/app";
import { TestDocument, TestNode } from "../ui/word-fx-dom";

// Keep the real app, match runner and slot4 presenter; isolate WebGL and unrelated panels.
const harness = vi.hoisted(() => ({
  hooks: null as LoopHooks | null,
  ui: () => ({ onEvents() {}, frame() {}, dispose() {}, isOpen: false, close() {} }),
}));
vi.mock("../../src/app/loop", () => ({
  createLoop: (hooks: LoopHooks) => {
    harness.hooks = hooks;
    return { start() {}, stop() {}, setPaused() {}, paused: false, steps: 0 };
  },
}));
vi.mock("../../src/view/renderer", async importOriginal => ({
  ...await importOriginal<typeof import("../../src/view/renderer")>(),
  createRenderer: () => ({
    quality: "low", info: () => ({ gpu: "test" }), setViewInsets() {},
    layers: { actors: {} }, project() {}, updateCamera() {}, render() {}, dispose() {},
  }),
}));
vi.mock("../../src/view/stage", () => ({
  createGreyBoxView: () => ({
    actors: { setBossModel() {}, locate() {} }, stage: { highlightSlot() {} },
    presenters: [], dispose() {},
  }),
}));
vi.mock("../../src/ui/skin", async importOriginal => ({
  ...await importOriginal<typeof import("../../src/ui/skin")>(),
  applySkin() {}, watchMotion: () => ({ reduced: false, dispose() {} }),
}));
vi.mock("../../src/app/learning", () => ({
  loadDeckSource: async () => ({ records: [], gloss: new Map(), dueCount: 0, fallback: true }),
  createLearning: () => ({ onEvents() {}, dispose() {} }),
}));
vi.mock("../../src/app/input-router", () => ({
  createInputRouter: () => ({ stats: {}, dispose() {} }),
}));
vi.mock("../../src/ui/ime-banner", () => ({ createImeBanner: () => ({ dispose() {} }) }));
vi.mock("../../src/app/quick", () => ({ createQuickSettings: () => ({ blocking: false, panel: null, destroy() {} }) }));
vi.mock("../../src/ui/menu", () => ({ createMenu: () => harness.ui() }));
vi.mock("../../src/ui/ban-quyet", () => ({ createBanQuyet: () => harness.ui() }));
vi.mock("../../src/ui/hud", () => ({ createHud: () => harness.ui() }));
vi.mock("../../src/ui/foe-badges", () => ({ createFoeBadges: () => harness.ui() }));
vi.mock("../../src/ui/wave-card", () => ({ createWaveCard: () => harness.ui() }));
vi.mock("../../src/ui/shop-mode", () => ({ createShopMode: () => harness.ui() }));
vi.mock("../../src/ui/shop-strip", () => ({ createShopStrip: () => harness.ui() }));
vi.mock("../../src/ui/review-card", () => ({ createReviewCard: () => harness.ui() }));
vi.mock("../../src/ui/results", () => ({ createResults: () => harness.ui() }));
vi.mock("../../src/audio/hooks", () => ({ createSoundHooks: () => harness.ui() }));

class AppNode extends TestNode {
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

afterEach(() => vi.unstubAllEnvs());

it.each([
  ["survival front", "?mode=survival", "open", "front"],
  ["survival ring", "?mode=survival&spawn=ring", "open", "ring"],
  ["explicit open", "?mode=survival&arena=open", "open", "front"],
  ["fan override", "?mode=survival&arena=fan&spawn=ring", "fan", undefined],
  ["campaign", "", undefined, undefined],
  ["waves", "?mode=heart&arena=open&spawn=ring", undefined, undefined],
] as const)("boots production %s through URL → app → real match runner", async (_name, search, arena, spawn) => {
  vi.stubEnv("DEV", false);
  const doc = new AppDocument(search + (search ? "&" : "?") + "wpm=35&debug=1");
  const app = startApp(doc as unknown as Document);
  const handle = (doc.defaultView as unknown as { __ic: IcHandle }).__ic;
  try {
    await vi.waitFor(() => expect(handle.ready).toBe(true));
    const header = handle.replay()!.header;
    expect(header.arena).toBe(arena);
    expect(header.spawn).toBe(spawn);
    expect(header.devTools).toBeUndefined();
    expect(handle.world()!.arena).toBe(arena);
    expect(handle.world()!.phase).toBe("prep");
    expect(handle.send({ type: "start" })).toBe(true);
    harness.hooks!.step();
    expect(handle.world()!.phase).toBe("warning");
    expect(handle.world()!.tick).toBe(1);
    const warningEndsAt = handle.world()!.phaseEndsAt;
    while (handle.world()!.tick <= warningEndsAt) harness.hooks!.step();
    expect(handle.world()!.phase).toBe("wave");
    expect(handle.replayCheck()!.same).toBe(true);
  } finally {
    app.dispose();
  }
});

it("defaults programmatic survival startup to open/front too", async () => {
  vi.stubEnv("DEV", false);
  const doc = new AppDocument();
  const options: AppOptions = { mode: "survival", seed: 7, quality: "low", debug: true };
  const app = startApp(doc as unknown as Document, options);
  const handle = (doc.defaultView as unknown as { __ic: IcHandle }).__ic;
  try {
    await vi.waitFor(() => expect(handle.ready).toBe(true));
    expect(handle.replay()!.header).toMatchObject({ mode: "survival", arena: "open", spawn: "front" });
  } finally {
    app.dispose();
  }
});

it("mounts slot4 in prep, logs its click through app.send, updates it and disposes it with the match", async () => {
  const doc = new AppDocument();
  const app = startApp(doc as unknown as Document, { seed: 7, quality: "low", debug: true });
  const handle = (doc.defaultView as unknown as { __ic: IcHandle }).__ic;
  try {
    await vi.waitFor(() => expect(handle.ready).toBe(true));
    const overlay = doc.getElementById("ic-overlay")!;
    const panels = () => overlay.all(node => node.className.split(" ").includes("ic-slot4-choice"));
    const frame = () => harness.hooks!.frame({ dt: 0, worldDt: 0, alpha: 0, now: 100 });
    frame();
    const panel = panels()[0]!;
    expect(panels()).toHaveLength(1);
    expect(handle.world()!.phase).toBe("prep");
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
    expect(panels()[0]!.hidden).toBe(false);
    app.dispose();
    expect(panels()).toHaveLength(0);
  } finally {
    app.dispose();
  }
});
