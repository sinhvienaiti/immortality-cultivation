import { waitForReady } from "../limits";
import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { World } from "../../src/content/types";
import { createFx, type FxDeps } from "../../src/view/fx";
import type { Renderer3D } from "../../src/view/renderer";

const mock = vi.hoisted(() => ({
  frost: vi.fn(), formation: vi.fn(), ready: vi.fn(), warm: vi.fn(),
  frostDispose: vi.fn(), formationDispose: vi.fn(),
}));
// Ice Meteor Rain v13 replaced the five-fall rain (skills/frost-lance.ts): one instance for every seat, loading from its constructor.
vi.mock("../../src/view/skills/ice-meteor-v13", () => ({ IceMeteorV13Skill: class {
  ready: Promise<void>;
  live = 0;
  constructor() { mock.frost(); this.ready = Promise.resolve(mock.ready()); }
  setReduced() {}
  clear() {}
  dispose = mock.frostDispose;
} }));
vi.mock("../../src/view/skills/hero-formation-view", () => ({ HeroFormationView: class {
  constructor() { mock.formation(); }
  preload = mock.warm;
  clear() {}
  dispose = mock.formationDispose;
} }));
vi.mock("../../src/view/line-volley-fx", () => ({ createLineVolleyFx: () => ({ dispose() {} }) }));
vi.mock("../../src/view/skills/flipbook", () => ({ FlipbookPlayer: class {
  group = new THREE.Group();
  clear() {}
  dispose() {}
} }));

const world = (slot4 = "lac-kiem-tran") => ({ seats: [{ loadout: { slot4 } }] }) as World;
function make() {
  vi.stubGlobal("document", {});
  const renderer = { quality: "high", camera: new THREE.PerspectiveCamera(), stage: { renderer: {} },
    layers: { ground: new THREE.Group(), actors: new THREE.Group(), fx: new THREE.Group() } } as unknown as Renderer3D;
  const disposable = () => ({ show() {}, dispose() {} });
  const deps = { hitFx: disposable, damageNumbers: disposable, inkSmoke: disposable, swords: disposable } as unknown as FxDeps;
  return createFx(renderer, { deps });
}
afterEach(() => { vi.unstubAllGlobals(); vi.resetAllMocks(); });

describe("battle preload across dynamic effect modules", () => {
  it("does not load frost for other loadouts, and holds readiness until formation GPU warmup finishes", async () => {
    let finish!: () => void;
    mock.warm.mockReturnValue(new Promise<void>(resolve => { finish = resolve; }));
    const fx = make();
    try {
      expect(mock.frost).not.toHaveBeenCalled();
      expect(mock.formation).not.toHaveBeenCalled();
      let ready = false;
      const loading = fx.preload!(world()).then(() => { ready = true; });
      await waitForReady(() => expect(mock.warm).toHaveBeenCalledOnce());
      expect(ready).toBe(false);
      expect(mock.frost).not.toHaveBeenCalled();
      finish(); await loading;
      expect(ready).toBe(true);
    } finally { fx.dispose(); }
  });

  it("waits for the selected frost kit and reuses its instance on the next prep", async () => {
    let finish!: () => void;
    mock.ready.mockReturnValue(new Promise<void>(resolve => { finish = resolve; }));
    const fx = make();
    try {
      let ready = false;
      const loading = fx.preload!(world("frost-lance")).then(() => { ready = true; });
      await waitForReady(() => expect(mock.ready).toHaveBeenCalled());
      expect(ready).toBe(false);
      finish(); await loading;
      await fx.preload!(world("frost-lance"));
      expect(mock.frost).toHaveBeenCalledOnce();
      expect(mock.formation).toHaveBeenCalledOnce();
    } finally { fx.dispose(); }
    expect(mock.frostDispose).toHaveBeenCalledOnce();
    expect(mock.formationDispose).toHaveBeenCalledOnce();
  });

  it("cannot attach a late module to a disposed match", async () => {
    const fx = make();
    const loading = fx.preload!(world("frost-lance"));
    fx.dispose(); await loading;
    expect(mock.frost).not.toHaveBeenCalled();
    expect(mock.formation).not.toHaveBeenCalled();
  });
});
