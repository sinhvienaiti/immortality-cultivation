import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { World } from "../../src/content/types";
import { createFx, type FxDeps } from "../../src/view/fx";
import type { Renderer3D } from "../../src/view/renderer";

const mock = vi.hoisted(() => ({
  frost: vi.fn(), formation: vi.fn(), prepare: vi.fn(), ready: vi.fn(), warm: vi.fn(),
  frostDispose: vi.fn(), formationDispose: vi.fn(),
}));
vi.mock("../../src/view/skills/frost-lance", () => ({ FrostLance: class {
  constructor() { mock.frost(); }
  prepare = mock.prepare;
  ready = mock.ready;
  dispose = mock.frostDispose;
} }));
vi.mock("../../src/view/skills/hero-formation-view", () => ({ HeroFormationView: class {
  constructor() { mock.formation(); }
  preload = mock.warm;
  dispose = mock.formationDispose;
} }));
vi.mock("../../src/view/line-volley-fx", () => ({ createLineVolleyFx: () => ({ dispose() {} }) }));
vi.mock("../../src/view/skills/flipbook", () => ({ FlipbookPlayer: class {
  group = new THREE.Group();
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
      await vi.waitFor(() => expect(mock.warm).toHaveBeenCalledOnce());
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
      await vi.waitFor(() => expect(mock.ready).toHaveBeenCalled());
      expect(ready).toBe(false);
      expect(mock.prepare).toHaveBeenCalledWith([0]);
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
