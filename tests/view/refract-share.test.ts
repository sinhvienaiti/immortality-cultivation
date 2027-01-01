/** The refraction pass every light-sword cast shares: its place in the chain, its cost by tier, its camera. */
import * as THREE from "three";
import type { Pass } from "three/examples/jsm/postprocessing/Pass.js";
import { describe, expect, it } from "vitest";
import type { Quality } from "../../src/content/types";
import { LAMPS, REFRACT_TIERS, RefractShare } from "../../src/view/skills/light-sword/refract";
import { createTone } from "../../src/view/skills/light-sword/tone";

function chain(quality: Quality = "high") {
  const part = (name: string) => ({ name, enabled: true }) as unknown as Pass;
  const passes = [part("render"), part("bloom"), part("screen"), part("output"), part("impact")], bloom = passes[1]!;
  const composer = { passes, insertPass(pass: Pass, i: number) { passes.splice(i, 0, pass); }, removePass(pass: Pass) { const i = passes.indexOf(pass); if (i >= 0) passes.splice(i, 1); } };
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 16 / 9, 1, 400), now = { quality };
  const make = () => new RefractShare({ composer, bloom, scene, camera, quality: () => now.quality });
  /** A boss's heat haze: always put at 1 (xiangliu-boss.ts). */
  const haze = () => composer.insertPass(part("haze"), 1);
  const names = () => passes.map(p => (p as unknown as { name?: string }).name ?? "refract");
  return { composer, passes, scene, camera, make, haze, names, now };
}
const a = new THREE.Vector3(0, 1, 0), b = new THREE.Vector3(0, 1, -5);

describe("RefractShare", () => {
  it("sits after the scene and a boss's haze, before bloom, whichever came first; dispose leaves the chain as it was", () => {
    const want = ["render", "haze", "refract", "bloom", "screen", "output", "impact"];
    const before = chain(); before.haze(); const one = before.make(); expect(before.names()).toEqual(want);
    const after = chain(), two = after.make(); after.haze(); expect(after.names()).toEqual(want);
    one.dispose(); two.dispose();
    for (const c of [before, after]) { expect(c.names()).toEqual(want.filter(n => n !== "refract")); expect(c.scene.children).toHaveLength(0); }
  });

  it("is off with nobody shown; Medium runs it at a quarter with 6 taps, Low never", () => {
    expect(REFRACT_TIERS).toEqual({ ultra: { divide: 2, taps: 10 }, high: { divide: 2, taps: 10 }, medium: { divide: 4, taps: 6 }, low: null });
    const c = chain("medium"), share = c.make(), cast = share.join(createTone("gold"));
    share.frame(); expect(share.enabled).toBe(false);
    cast.shown = true; share.frame();
    expect([share.enabled, share.pass!.divide, share.pass!.material.uniforms.uTaps!.value]).toEqual([true, 4, 6]);
    share.pass!.setSize(1920, 1080); expect([share.pass!.target.width, share.pass!.target.height]).toEqual([480, 270]);
    c.now.quality = "low"; share.frame(); expect(share.enabled).toBe(false);
    c.now.quality = "ultra"; share.frame(); expect([share.enabled, share.pass!.divide]).toEqual([true, 2]);
    cast.leave(); expect(share.enabled).toBe(false); expect(share.pass!.scene.children).toHaveLength(0);
    share.dispose();
  });

  it("merges two casts: each lamp keeps its own tint, the stronger blur wins, a cast has 8 lamps", () => {
    const share = chain().make(), gold = share.join(createTone("gold")), galaxy = share.join(createTone("galaxy")), u = share.pass!.material.uniforms;
    for (const cast of [gold, galaxy]) { cast.shown = true; cast.begin(); }
    for (let i = 0; i < LAMPS; i++) expect(gold.lamp(a, b, 2, 1)).toBe(true);
    expect(gold.lamp(a, b, 2, 1)).toBe(false);
    galaxy.lamp(b, a, 3, 2); gold.blur(.02, .1, .2); galaxy.blur(.05, .6, .7); share.frame();
    const tint = u.uTint!.value as THREE.Vector3[];
    expect(u.uLamps!.value).toBe(LAMPS + 1);
    expect(tint[0]!.toArray()).toEqual([1, .74, .42]); expect(tint[LAMPS]!.toArray()).toEqual([.66, .84, 1]);
    expect(u.uBlur!.value).toBe(.05); expect((u.uAt!.value as THREE.Vector2).toArray()).toEqual([.6, .7]); expect(u.uLemon!.value).toBe(1);
    gold.leave(); expect(u.uLamps!.value).toBe(1); expect((u.uTint!.value as THREE.Vector3[])[0]!.toArray()).toEqual([.66, .84, 1]); expect(u.uLemon!.value).toBe(0);
    galaxy.begin(); share.frame(); expect(u.uLamps!.value).toBe(0);
    share.dispose();
  });

  it("reads the camera as the scene drew it: a shake or zoom put back before the pass runs is still seen", () => {
    const c = chain(), share = c.make(), cast = share.join(createTone("gold")); cast.shown = true; share.frame();
    const marker = c.scene.getObjectByName("refract-camera") as THREE.Mesh, camera = c.camera;
    expect(marker.visible).toBe(true);
    camera.position.set(0, 60, 40); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
    camera.projectionMatrix.elements[8] = .03;
    const shaken = camera.projectionMatrix.clone();
    marker.onBeforeRender(null as never, c.scene, camera, marker.geometry, marker.material as THREE.Material, null as never);
    camera.updateProjectionMatrix();
    expect(share.pass!.camera.projectionMatrix.equals(shaken)).toBe(true); expect(share.pass!.camera.projectionMatrix.equals(camera.projectionMatrix)).toBe(false);
    expect(share.pass!.camera.matrixWorld.equals(camera.matrixWorld)).toBe(true);
    share.dispose();
  });

  it("gives working clients that draw nothing where there is no post chain", () => {
    const share = new RefractShare({ quality: () => "high" }), cast = share.join(createTone("gold"));
    cast.shown = true; cast.begin(); expect(cast.lamp(a, b, 1, 1)).toBe(true); cast.warp.add(new THREE.Object3D()); share.frame();
    expect(share.pass).toBeNull(); expect(share.enabled).toBe(false); cast.leave(); share.dispose();
  });
});
