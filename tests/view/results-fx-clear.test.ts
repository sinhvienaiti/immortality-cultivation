import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { createFx } from "../../src/view/fx";
import { createDamageNumbers, createHitFx, createInkSmoke } from "../../src/view/hitfx";
import { createSwords } from "../../src/view/swords";
import type { Renderer3D, Overlay } from "../../src/view/renderer";

import { SwordSkillFx, type SwordSkillTextures } from "../../src/view/skills/sword-skills";
import { ElementStage } from "../../src/view/skills/element-stage";
import { debugVisibleCounts } from "../../src/view/skills/fxkit";
import { createTaotieSkillFx } from "../../src/view/taotie-skill-fx";
import { createXiangliuSkillFx } from "../../src/view/xiangliu-fx/skill-fx";
import { createGreyBoxView } from "../../src/view/stage";

function host() {
  const overlays = new Set<Overlay>();
  const renderer = {
    quality: "medium", camera: new THREE.PerspectiveCamera(), stage: { size: { width: 1280, height: 720 } },
    layers: { ground: new THREE.Group(), actors: new THREE.Group(), fx: new THREE.Group() },
    project(_x: number, _y: number, _z: number, out: object) { Object.assign(out, { x: 640, y: 360, visible: true }); },
    addOverlay(o: Overlay) { overlays.add(o); return () => overlays.delete(o); },
  } as unknown as Renderer3D;
  return { renderer, overlays };
}

describe("results effect cleanup", () => {
  it("returns live and queued swords, trails, hits, smoke and numbers to empty pools three times", () => {
    const { renderer, overlays } = host();
    const swords = createSwords(renderer, 300), hits = createHitFx(renderer), smoke = createInkSmoke(renderer), numbers = createDamageNumbers(renderer, 100);
    const baseline = renderer.layers.fx.children.slice();
    for (let replay = 0; replay < 3; replay++) {
      swords.cast(0, 0, 3, -8); swords.update(.01);
      hits.spark(0, 1, 0, 3); hits.update(.01);
      smoke.puff(0, 1, 0, 2); smoke.update(.01);
      numbers.show(1, 200, 0, 1, 0, 3);
      expect([swords.live, hits.live, smoke.live, numbers.live].every(n => n > 0)).toBe(true);
      swords.clear(); hits.clear(); smoke.clear(); numbers.clear();
      expect([swords.live, hits.live, smoke.live, numbers.live]).toEqual([0, 0, 0, 0]);
      swords.update(1); hits.update(.01); smoke.update(.01); numbers.update(.01);
      expect([swords.live, hits.live, smoke.live, numbers.live]).toEqual([0, 0, 0, 0]);
      expect([swords.drawCalls(), hits.drawCalls(), smoke.drawCalls(), numbers.drawCalls()]).toEqual([0, 0, 0, 0]);
      expect(swords.capacity).toBe(300);
      console.log(JSON.stringify({ replay: replay + 1, pools: { swords: swords.live, hits: hits.live, smoke: smoke.live, numbers: numbers.live }, swordCapacity: swords.capacity, sceneObjectsBefore: baseline.length, sceneObjectsAfter: renderer.layers.fx.children.length }));
      expect(renderer.layers.fx.children).toEqual(baseline);
    }
    swords.dispose(); hits.dispose(); smoke.dispose(); numbers.dispose();
    expect(renderer.layers.fx.children).toHaveLength(0); expect(overlays.size).toBe(0);
  });

  it("clears the real effect owner before results and leaves no retained objects on three replays", () => {
    const { renderer, overlays } = host();
    let count = -1;
    for (let replay = 0; replay < 3; replay++) {
      const fx = createFx(renderer);
      if (count < 0) count = renderer.layers.fx.children.length;
      expect(renderer.layers.fx.children).toHaveLength(count);
      fx.swords.cast(0, 0, 2, -8); fx.swords.update(.01);
      expect(fx.swords.live).toBeGreaterThan(0);
      fx.clear(); fx.clear(); fx.dispose();
      expect(fx.swords.live).toBe(0);
      expect(renderer.layers.fx.children).toHaveLength(0);
      expect(overlays.size).toBe(0);
    }
  });
});


describe("xa129 retained skill pools", () => {
  it("synchronizes blades, ribbon history and rain cards immediately and reuses them three times", () => {
    const layer = new THREE.Group(), camera = new THREE.PerspectiveCamera();
    const texture = new THREE.Texture();
    const textures = Object.fromEntries(["glow", "flare", "star", "spark", "trace", "slash", "mote", "smoke", "splash", "scorch", "ring", "shock", "halo", "twirl"].map(k => [k, texture])) as unknown as SwordSkillTextures;
    const fail = () => { throw Error("View cleanup must not invoke combat"); };
    const fx = new SwordSkillFx({ layer, camera,
      targets: { size: 0, hit: fail, nearest: fail, alive: () => false, x: () => 0, z: () => -8, midY: () => 1, radius: () => 1, tier: () => 1, inCircle: fail, inCapsule: fail },
      hand: out => { out.set(0, 1.2, 0); }, caster: out => { Object.assign(out, { x: 0, z: 0, fx: 0, fz: -1 }); },
      flash() {}, impulse() {}, hitStop() {}, play: fail, moveCaster: fail,
    }, textures, "medium", { externalSwords: 1 });
    const stage = new ElementStage({ layer, camera, textures, texture: () => texture, quality: "medium", vfxBase: "/unused/" });
    const children = layer.children.slice();
    let resourceDisposals = 0;
    layer.traverse(o => {
      if (o instanceof THREE.Mesh) {
        o.geometry.addEventListener("dispose", () => resourceDisposals++);
        for (const material of Array.isArray(o.material) ? o.material : [o.material]) material.addEventListener("dispose", () => resourceDisposals++);
      }
    });
    const capacity = debugVisibleCounts(layer).capacity;
    for (let replay = 0; replay < 3; replay++) {
      fx.releaseWorld("k5", 1);
      fx.updateWorld(1 / 60, () => {
        fx.swordWorld(0, "k5", 0, 1.2, -2, 0, 0, -1, 1.1, 0, true, 1, 1 / 60);
        fx.rainWorld(0, -8, 9, 1, false);
      });
      expect(debugVisibleCounts(layer).live).toBeGreaterThan(0);
      expect(stage.debugPoolCounts().live).toBeGreaterThan(0);
      fx.reset(); stage.reset(); fx.reset(); stage.reset();
      expect(debugVisibleCounts(layer)).toEqual({ live: 0, capacity, kind: "visible" });
      expect(stage.debugPoolCounts().live).toBe(0);
      expect(layer.children).toEqual(children);
      expect(resourceDisposals).toBe(0);
    }
    fx.disposeWorld(); stage.flipbooks.dispose(); texture.dispose();
  });

  it("clears every published counters and retains the real FX owner until teardown", () => {
    const { renderer } = host();
    const view = createGreyBoxView(renderer);
    const dispose = vi.spyOn(view.fx, "dispose");
    const counts = (): Record<string, { live: number; capacity: number; kind: string }> => ({ ...view.fx.debugPoolCounts(), ...view.actors.debugPoolCounts(), ...view.player.debugPoolCounts() });
    const names = ["swords", "hits", "smoke", "numbers", "trails", "lineVolley", "beastMotes", "screenFx", "flipbook", "swordFxBridge", "elementStage", "formation", "crescent", "taotieFx", "xiangliuFx", "healthBars", "presence"];
    const initial = counts();
    expect(Object.keys(initial).sort()).toEqual(names.sort());
    for (let replay = 0; replay < 3; replay++) {
      view.fx.swords.cast(0, 0, 2, -8); view.fx.swords.update(.01);
      expect(counts().swords!.live).toBeGreaterThan(0);
      view.clear(); view.clear();
      for (const name of names) {
        expect(counts()[name]!.live, name).toBe(0);
        expect(counts()[name]!.capacity, name).toBe(initial[name]!.capacity);
      }
      expect(dispose).not.toHaveBeenCalled();
    }
    view.dispose();
    expect(dispose).toHaveBeenCalledTimes(1);
  });
});


describe("xa129 boss pool cleanup", () => {
  it.each(["taotie", "xiangliu"] as const)("clears active %s art without disposing and reuses its capacity", async boss => {
    const loader = vi.spyOn(THREE.TextureLoader.prototype, "load").mockImplementation((url, onLoad) => {
      const texture = new THREE.Texture(); texture.name = String(url);
      queueMicrotask(() => onLoad?.(texture)); return texture;
    });
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ cols: 8, rows: 4, frames: 32, fps: 12 }) })));
    try {
      const { renderer } = host();
      Object.assign(renderer, { scene: new THREE.Scene() });
      Object.assign(renderer.stage, { renderer: { compile() {}, initTexture() {} } });
      const taotie = boss === "taotie" ? await createTaotieSkillFx(renderer) : null;
      const fx = taotie?.kit ?? await createXiangliuSkillFx("", async () => new THREE.Texture(), renderer.camera);
      const capacity = fx.debugPoolCounts().capacity;
      const dispose = vi.spyOn(fx, "dispose");
      const at = new THREE.Vector3(0, 6, 0);
      for (let replay = 0; replay < 3; replay++) {
        taotie?.look("lob");
        fx.begin(.1); fx.charge(at, .3, 0, 1, false); fx.impact(at, .05, 7, "hit-" + replay); fx.end();
        expect(fx.debugPoolCounts().live).toBeGreaterThan(0);
        fx.clear(); fx.clear();
        expect(fx.debugPoolCounts()).toEqual({ live: 0, capacity, kind: "visible" });
        expect(dispose).not.toHaveBeenCalled();
      }
      if (taotie) taotie.dispose(); else fx.dispose();
      expect(dispose).toHaveBeenCalledTimes(1);
    } finally { loader.mockRestore(); vi.unstubAllGlobals(); }
  });
});
