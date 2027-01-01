import { waitForReady } from "../limits";
import * as THREE from "three";
import { createFx } from "../../src/view/fx";
import type { GreyBoxView } from "../../src/view/stage";
import type { Renderer3D } from "../../src/view/renderer";
import { afterEach, expect, it, vi } from "vitest";
import type { LoopHooks } from "../../src/app/loop";
import { emit } from "../../src/sim/events";
import { startApp, type AppOptions, type IcHandle } from "../../src/app/app";
import { TestDocument, TestNode } from "../ui/word-fx-dom";

// Keep the real app, match runner and slot4 presenter; isolate WebGL and unrelated panels.
const harness = vi.hoisted(() => ({
  hooks: null as LoopHooks | null,
  scenes: [] as GreyBoxView[],
  ui: () => ({ onEvents() {}, frame() {}, dispose() {}, clear() {}, isOpen: false, close() {}, show() {}, hide() {} }),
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
    quality: "medium", info: () => ({ gpu: "test" }), setViewInsets() {}, resetMatchResolution() {},
    camera: new THREE.PerspectiveCamera(), stage: { size: { width: 1280, height: 720 } },
    layers: { ground: new THREE.Group(), actors: new THREE.Group(), fx: new THREE.Group() },
    project() {}, addOverlay() { return () => {}; }, updateCamera() {}, render() {}, dispose() {},
  }),
}));
vi.mock("../../src/view/stage", async original => {
  const module = await original<typeof import("../../src/view/stage")>();
  return { ...module, createGreyBoxView: (renderer: Renderer3D) => {
    const scene = module.createGreyBoxView(renderer);
    harness.scenes.push(scene);
    return scene;
  } };
});
vi.mock("../../src/ui/skin", async importOriginal => ({
  ...await importOriginal<typeof import("../../src/ui/skin")>(),
  applySkin() {}, watchMotion: () => ({ reduced: false, dispose() {} }),
}));
vi.mock("../../src/app/learning", () => ({
  loadDeckSource: async () => ({ records: [], gloss: new Map(), dueCount: 0, fallback: true }),
  createLearning: () => ({ onEvents() {}, dispose() {}, flush() {}, matchWords: () => [], queue: { sent: 0, blocked: 0 } }),
}));
vi.mock("../../src/app/input-router", async original => ({
  ...await original<typeof import("../../src/app/input-router")>(),
  createInputRouter: () => ({ stats: {}, dispose() {} }),
}));
vi.mock("../../src/ui/ime-banner", () => ({ createImeBanner: () => ({ dispose() {} }) }));
vi.mock("../../src/app/quick", () => ({ createQuickSettings: () => ({ blocking: false, panel: null, destroy() {} }) }));
vi.mock("../../src/ui/menu", () => ({ createMenu: () => harness.ui() }));
vi.mock("../../src/ui/ban-quyet", () => ({ createBanQuyet: () => harness.ui() }));
vi.mock("../../src/ui/hud", () => ({ createHud: () => ({ ...harness.ui(), notify() {} }) }));
vi.mock("../../src/ui/foe-badges", () => ({ createFoeBadges: () => harness.ui() }));
vi.mock("../../src/ui/wave-card", () => ({ createWaveCard: () => harness.ui() }));
vi.mock("../../src/ui/shop-mode", () => ({ createShopMode: () => harness.ui() }));
vi.mock("../../src/ui/shop-strip", () => ({ createShopStrip: () => harness.ui() }));
vi.mock("../../src/ui/review-card", () => ({ createReviewCard: () => harness.ui() }));
vi.mock("../../src/ui/results", () => ({ createResults: () => ({ ...harness.ui(), onEvents(events: { type: string }[]) { if (events.some(e => e.type === "defeat" || e.type === "victory")) this.isOpen = true; } }) }));
vi.mock("../../src/audio/hooks", async importOriginal => ({ ...await importOriginal<typeof import("../../src/audio/hooks")>(), createUiAudio: () => ({ mixer: {}, screenAmbience() {}, playUi() {}, preview() {}, setLevels() {}, setKeySounds() {}, pause() {}, resume() {}, dispose() {} }), createSoundHooks: () => harness.ui() }));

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

afterEach(() => vi.unstubAllEnvs());


function renderer(): Renderer3D {
  return { quality: "medium", camera: new THREE.PerspectiveCamera(), stage: { size: { width: 1280, height: 720 } },
    layers: { ground: new THREE.Group(), actors: new THREE.Group(), fx: new THREE.Group() },
    addOverlay() { return () => {}; }, project() {},
  } as unknown as Renderer3D;
}
it("clear retains capacity and reusable effects; dispose detaches the group and is idempotent", () => {
  const host = renderer(), fx = createFx(host);
  const group = host.layers.fx.getObjectByName("fx-ours")!;
  const before = fx.debugPoolCounts();
  for (let i = 0; i < 2; i++) {
    fx.swords.cast(0, 0, 2, -8); fx.swords.update(.01);
    expect(fx.swords.live).toBeGreaterThan(0);
    fx.clear();
    for (const [name, count] of Object.entries(fx.debugPoolCounts())) {
      expect(count.live, name).toBe(0);
      expect(count.capacity, name).toBe(before[name]!.capacity);
    }
    expect(fx.disposed).toBe(false);
    expect(group.parent).toBe(host.layers.fx);
  }
  fx.dispose();
  expect(fx.disposed).toBe(true);
  expect(group.parent).toBeNull();
  expect(() => fx.dispose()).not.toThrow();
});

it("runs app finish and restart with a fresh real GreyBoxView for three matches", async () => {
  harness.scenes.length = 0;
  const doc = new AppDocument();
  const app = startApp(doc as unknown as Document, { seed: 7, quality: "medium", debug: true, review: false });
  const handle = (doc.defaultView as unknown as { __ic: IcHandle }).__ic;
  let baseline: Record<string, number> | undefined;
  try {
    for (let replay = 0; replay < 3; replay++) {
      await waitForReady(() => expect(handle.ready).toBe(true));
      expect(harness.scenes).toHaveLength(replay + 1);
      const scene = harness.scenes[replay]!;
      const capacity = () => Object.fromEntries(Object.entries(handle.debugFxPoolCounts()).map(([name, c]) => [name, c.capacity]));
      baseline ??= capacity();
      expect(capacity()).toEqual(baseline);
      const telegraphDispose = vi.spyOn(scene.telegraphs, "dispose");
      const portalDispose = vi.spyOn(scene.spawnPortals, "dispose");
      scene.fx.swords.cast(0, 0, 2, -8); scene.fx.swords.update(.01);
      expect(scene.fx.swords.live).toBeGreaterThan(0);
      handle.world()!.formation.heart = 0;
      harness.hooks!.step();
      harness.hooks!.frame({ dt: 0, worldDt: 0, alpha: 0, now: 100 });
      expect(handle.state().panel).toBe("results");
      expect(Object.keys(handle.debugFxPoolCounts())).toHaveLength(17);
      for (const count of Object.values(handle.debugFxPoolCounts())) expect(count.live).toBe(0);
      expect(capacity()).toEqual(baseline);
      expect(scene.fx.disposed).toBe(false);
      expect(telegraphDispose).not.toHaveBeenCalled();
      expect(portalDispose).toHaveBeenCalledTimes(1);
      if (replay < 2) handle.restart(); else app.dispose();
      expect(scene.fx.disposed).toBe(true);
      scene.dispose();
      expect(telegraphDispose).toHaveBeenCalledTimes(1);
      expect(portalDispose).toHaveBeenCalledTimes(1);
    }
  } finally { app.dispose(); }
});

it("a win tells the scene so, and the app keeps an ice rain's aftermath moving behind the results", async () => {
  harness.scenes.length = 0;
  const doc = new AppDocument();
  const app = startApp(doc as unknown as Document, { seed: 7, quality: "medium", debug: true, review: false });
  const handle = (doc.defaultView as unknown as { __ic: IcHandle }).__ic;
  try {
    await waitForReady(() => expect(handle.ready).toBe(true));
    const scene = harness.scenes[0]!, clear = vi.spyOn(scene, "clear"), playOut = vi.spyOn(scene.fx, "playOut").mockImplementation(() => {}), frame = vi.spyOn(scene.fx, "frame");
    let live = true;
    vi.spyOn(scene.fx, "playingOut", "get").mockImplementation(() => live);
    const world = handle.world()!;
    const blow = { stage: "frost-impact", castId: 1, castTick: 0, k: 5, x: 0, z: 0, radiusMm: 16000 } as const;
    emit(world, { type: "skill-fx", seat: 0, skill: "frost-lance", stage: "frost-impact", x: 0, z: 0, toX: 0, toZ: 0, count: 0, frost: blow });
    world.phase = "victory"; emit(world, { type: "victory", stars: 3 });
    harness.hooks!.frame({ dt: 1 / 60, worldDt: 0, alpha: 0, now: 100 });
    expect(clear).toHaveBeenCalledExactlyOnceWith(true);
    expect(playOut).toHaveBeenCalledTimes(1); expect(frame).not.toHaveBeenCalled();
    // The finishing blow that won the match reaches fx, after the clear.
    expect(playOut.mock.calls[0]![2]!.some(e => e.type === "skill-fx" && e.frost === blow)).toBe(true);
    expect(clear.mock.invocationCallOrder[0]!).toBeLessThan(playOut.mock.invocationCallOrder[0]!);
    live = false;
    harness.hooks!.frame({ dt: 1 / 60, worldDt: 0, alpha: 0, now: 117 });
    expect(playOut).toHaveBeenCalledTimes(1);
  } finally { app.dispose(); }
});
