import { createHash } from "node:crypto";
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { createLocal } from "../../src/local/index";
import { hashLocalHex, hashWorldHex } from "../../src/sim/hash";
import { createWorld, stepMatch } from "../../src/sim/world";
import { PresenceKit, type PresenceState } from "../../src/view/presence-kit";
import { testHeader } from "../local/fakes";

const IDLE: PresenceState = { typing01: 0, release: false, element: null };
const ARENA: PresenceState = { ...IDLE, arena: true };
const STEP = 1 / 60;
type FxMesh = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
const kits: PresenceKit[] = [];
beforeEach(() => { vi.spyOn(THREE.TextureLoader.prototype, "load").mockImplementation(() => new THREE.Texture()); });
afterEach(() => { for (const kit of kits.splice(0)) kit.dispose(); vi.restoreAllMocks(); });
function make(parent = new THREE.Group()): PresenceKit {
  const kit = new PresenceKit(parent, "/assets/");
  kits.push(kit);
  return kit;
}
function mesh(kit: PresenceKit, name: string): FxMesh { return kit.group.getObjectByName("presence-kit-" + name) as FxMesh; }
function advance(kit: PresenceKit, frames: number, state = IDLE): void {
  for (let i = 0; i < frames; i += 1) kit.update(STEP, state);
}
const sha = (text: string): string => createHash("sha256").update(text).digest("hex");

describe("564 pre-change heart baselines (measured before editing the kit)", () => {
  it("keeps constructor materials, shaders, transforms and uniforms unchanged", () => {
    const kit = make();
    const meshes = kit.group.children.filter((child): child is FxMesh => child instanceof THREE.Mesh);
    expect(meshes.map(m => ({ name: m.name, position: m.position.toArray(), scale: m.scale.toArray(),
      rotation: [m.rotation.x, m.rotation.y, m.rotation.z], visible: m.visible, order: m.renderOrder,
      blending: m.material.blending, depthTest: m.material.depthTest, depthWrite: m.material.depthWrite,
      toneMapped: m.material.toneMapped, polygonOffset: m.material.polygonOffset,
      uniforms: Object.fromEntries(Object.entries(m.material.uniforms).map(([key, u]) => [key,
        u.value instanceof THREE.Texture ? "texture" : u.value instanceof THREE.Color ? u.value.toArray() : u.value])),
      vertex: sha(m.material.vertexShader), fragment: sha(m.material.fragmentShader),
    }))).toEqual([
      { name: "presence-kit-backing", position: [0, 0.055, 0], scale: [1, 1, 1], rotation: [-Math.PI / 2, 0, 0], visible: true, order: 2,
        blending: 1, depthTest: true, depthWrite: false, toneMapped: false, polygonOffset: false, uniforms: { uAlpha: 0 },
        vertex: "061295d7c27b902583e56ec47a5fb139ad136364ca1751b0502b3965933b64e0", fragment: "2354e3d2585a5b0ceca86cb13e124f9f3bec1eb920b76235d8aadeddf74218bb" },
      { name: "presence-kit-sigil", position: [0, 0.06, 0], scale: [5.184, 5.184, 1], rotation: [-Math.PI / 2, 0, 0], visible: true, order: 3,
        blending: 2, depthTest: true, depthWrite: false, toneMapped: false, polygonOffset: false,
        uniforms: { map: "texture", uAmt: 0, uRot: 0, uTint: [1, 0.92, 0.78], uFlare: 0 },
        vertex: "061295d7c27b902583e56ec47a5fb139ad136364ca1751b0502b3965933b64e0", fragment: "962473a2631cecbe2f52b1409f5d8f4cdb07219f73b8099f09232dba79cec890" },
      ...[-1, 1].map((side, i) => ({ name: "presence-kit-wisp", position: [0, 0, 0], scale: [1, 1, 1], rotation: [0, 0, 0], visible: false, order: 5,
        blending: 2, depthTest: true, depthWrite: false, toneMapped: false, polygonOffset: false,
        uniforms: { map: "texture", uAmt: 0, uFrame: i * 7, uTint: [0.9, 0.828, 0.702], uSide: side, uHeight: 1.8 },
        vertex: "097c9e10585ab7934a902436b9d0d916720727dcf8825b154cc6b07a1a8582ad", fragment: "034c52a3ac0b7bc2db3e469c8ae351d398de6b5f43ebb471e738d72ef2c2876c" })),
    ]);
    const rim = kit.group.getObjectByName("presence-kit-rim") as THREE.PointLight;
    expect([rim.position.toArray(), rim.color.toArray(), rim.intensity, rim.distance, rim.decay, rim.castShadow])
      .toEqual([[-0.45, 1.8900000000000001, -0.8], [0.55, 0.72, 0.9], 0.18, 3, 2, false]);
  });

  it.each([undefined, false])("keeps the fixed 180-frame sequence with arena=%s", (arena) => {
    const parent = new THREE.Group(); parent.position.set(3, 0, -4); parent.rotation.y = 0.7;
    const kit = make(parent);
    for (let i = 0; i < 180; i += 1) kit.update(STEP, { typing01: i < 60 ? 0 : i < 120 ? 0.8 : 0,
      release: i === 120, element: i < 60 ? null : "kim", arena });
    expect(kit.sigilAmount).toBeCloseTo(0.46199022765652087, 12);
    expect(kit.sigilFlare).toBeCloseTo(0.0018700653338417964, 12);
    expect(mesh(kit, "sigil").scale.x).toBeCloseTo(5.184804186376042, 12);
    expect(mesh(kit, "backing").scale.x).toBeCloseTo(5.444044395694845, 12);
    expect(mesh(kit, "backing").material.uniforms.uAlpha!.value).toBe(0.4);
    expect(mesh(kit, "sigil").material.uniforms.uRot!.value).toBeCloseTo(0.3599999999999993, 12);
    const wisp = mesh(kit, "wisp");
    expect(wisp.material.uniforms.uAmt!.value).toBeCloseTo(0.0009318009047331149, 12);
    expect(wisp.material.uniforms.uFrame!.value).toBeCloseTo(7.999999999999954, 12);
    expect(kit.wispTint.toArray()).toEqual([0.12000002324581147, 0.6200000061988831, 0.8999999940991402]);
    expect(kit.group.position.toArray()).toEqual([0, 0, 0]);
    expect(kit.group.quaternion.y).toBeCloseTo(-0.34289780745545134, 12);
    expect((kit.group.getObjectByName("presence-kit-rim") as THREE.PointLight).intensity).toBeCloseTo(0.180855330782653, 12);
  });

  it("keeps the pre-change world/local hashes after 600 heart ticks", () => {
    const header = testHeader({ deck: ["apple", "beacon", "cloud", "dream", "eagle", "flame", "grace", "heart"]
      .map(text => ({ wordId: text, text, group: "known", mastery: 0, recalls: 0, assumed: true })) });
    const world = createWorld(stage, header.seed, header);
    const local = createLocal(0, stage, world.gPm);
    const kit = make();
    for (let i = 0; i < 600; i += 1) {
      const word = world.words.live.find(w => w.state === "typing") ?? world.words.live.find(w => w.state === "ready");
      stepMatch(world, local, i === 30 ? [{ type: "arrows", mask: 8 }] : i === 120 ? [{ type: "arrows", mask: 0 }] : [],
        i === 0 ? [{ type: "start" }] : i % 6 === 0 && word ? [{ type: "key", seat: 0, letter: word.text.charCodeAt(word.typed) - 97,
          ms: i * 17, origin: { x: local.x, z: local.z }, aim: null }] : []);
      kit.update(STEP, { ...IDLE, release: i === 120, arena: false });
    }
    expect(hashWorldHex(world)).toBe("48b764d1");
    expect(hashLocalHex(local)).toBe("c9b3348b");
  });
});

describe("564 survival presence", () => {
  it("doubles the sigil and follows root translation and turns exactly, with texture backing first", () => {
    const parent = new THREE.Group(); const kit = make(parent); const heart = make();
    const at = new THREE.Vector3(); const base = new THREE.Vector3();
    for (let i = 0; i < 100; i += 1) {
      parent.position.set(i * 0.13, 0, -i * 0.21); parent.rotation.y = i * 0.11;
      kit.update(STEP, ARENA); heart.update(STEP, IDLE);
      expect(mesh(kit, "sigil").scale.x).toBe(mesh(heart, "sigil").scale.x * 2);
      mesh(kit, "sigil").getWorldPosition(at); parent.getWorldPosition(base);
      expect(Math.abs(at.x - base.x)).toBeLessThan(1e-6);
      expect(Math.abs(at.z - base.z)).toBeLessThan(1e-6);
      expect(at.y).toBeCloseTo(0.028, 12);
    }
    const backing = mesh(kit, "backing"), sigil = mesh(kit, "sigil");
    expect(backing.position.y).toBeLessThan(sigil.position.y);
    expect(backing.renderOrder).toBeLessThan(sigil.renderOrder);
    expect(backing.material.uniforms.map!.value).toBe(sigil.material.uniforms.map!.value);
    expect(backing.material.blending).toBe(THREE.NormalBlending);
    expect(backing.material.fragmentShader).toContain("texture2D(map, uv, min(5.0, maxLod - lod))");
    // xa22 clips the sampled painting at the quad border, including its coarse mips.
    expect(backing.material.fragmentShader).toContain("1.0 - smoothstep(0.88, 0.96, length(vUv - 0.5) * 2.0)");
    expect(backing.material.fragmentShader).toContain("uAlpha * coverage * edge");
    for (const material of [backing.material, sigil.material]) {
      expect(material.depthWrite).toBe(false); expect(material.polygonOffset).toBe(true);
    }
  });

  it("keeps all soft light and elemental tint channels at or below 0.9 in every state", () => {
    const kit = make();
    for (const element of [null, "kim", "moc", "thuy", "hoa", "tho"] as const) {
      for (let i = 0; i < 180; i += 1) {
        kit.update(STEP, { ...ARENA, element, typing01: i < 60 ? 0 : 1, release: i === 120 });
        const rim = kit.group.getObjectByName("presence-kit-rim") as THREE.PointLight;
        const tint = mesh(kit, "sigil").material.uniforms.uTint!.value as THREE.Color;
        for (const n of [...kit.wispTint.toArray(), ...tint.toArray(), ...rim.color.toArray()]) expect(n).toBeLessThanOrEqual(0.9);
        expect(rim.intensity).toBeLessThanOrEqual(0.9);
        expect(mesh(kit, "wisp").material.uniforms.uAmt!.value).toBeLessThanOrEqual(0.5);
      }
    }
    expect(mesh(kit, "sigil").material.fragmentShader).toContain("min(body, vec3(0.9))");
    expect(mesh(kit, "wisp").material.fragmentShader).toContain("min(uTint * a * edge * uAmt, vec3(0.9))");
    expect(mesh(kit, "wisp").material.fragmentShader).toContain("max(ink.r, max(ink.g, ink.b)) * ink.a");
    const rim = kit.group.getObjectByName("presence-kit-rim") as THREE.PointLight;
    expect(rim.intensity).toBeGreaterThan(0.5);
    expect(kit.wispTint.r).toBeGreaterThan(kit.wispTint.b); // Earth is amber, never neutral grey.
  });

  it("breathes slowly, stays readable at idle, and bounds random-dt steps outside the release attack", () => {
    const kit = make(); advance(kit, 180, ARENA);
    let seed = 564, time = 0, last = kit.sigilAmount, lastDelta = 0, lastTurn = -Infinity, turns = 0;
    const samples: number[] = [];
    for (let i = 0; i < 600; i += 1) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const dt = (8 + seed % 33) / 1000; time += dt;
      kit.update(dt, ARENA);
      const delta = kit.sigilAmount - last;
      expect(Math.abs(delta)).toBeLessThanOrEqual(0.08);
      if (delta * lastDelta < 0) { expect(time - lastTurn).toBeGreaterThanOrEqual(1.25); lastTurn = time; turns += 1; }
      if (Math.abs(delta) > 1e-10) lastDelta = delta;
      last = kit.sigilAmount; samples.push(last);
    }
    expect(Math.min(...samples)).toBeGreaterThan(0.65);
    expect(turns).toBeGreaterThanOrEqual(6);
    expect((Math.max(...samples) - Math.min(...samples)) / 2 / 0.72).toBeLessThanOrEqual(0.15);
    // A held release has one peak; its eased decay also obeys the same step bound.
    let releaseAge = 0, previousAge = 0, peaks = 0, rising = false;
    last = kit.sigilAmount;
    for (let i = 0; i < 600; i += 1) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const dt = (8 + seed % 33) / 1000; previousAge = releaseAge; releaseAge += dt;
      const previousFlare = kit.sigilFlare;
      kit.update(dt, { ...ARENA, release: true });
      if (previousAge >= 0.06) expect(Math.abs(kit.sigilAmount - last)).toBeLessThanOrEqual(0.08);
      if (kit.sigilFlare > previousFlare) rising = true;
      else if (rising) { peaks += 1; rising = false; }
      last = kit.sigilAmount;
    }
    expect(peaks).toBe(1); expect(kit.sigilFlare).toBe(0);
  });

  it("reaches the release peak within 80 ms, decays over 400–700 ms and ignores frame partition", () => {
    const a = make(), b = make(); advance(a, 180, ARENA); advance(b, 180, ARENA);
    const idle = a.sigilAmount;
    for (let i = 0; i < 3; i += 1) a.update(0.02, { ...ARENA, release: true });
    b.update(0.06, { ...ARENA, release: true });
    expect(a.sigilFlare).toBeCloseTo(1, 12); expect(b.sigilFlare).toBeCloseTo(a.sigilFlare, 12);
    expect(a.sigilAmount).toBeGreaterThan(idle + 0.5);
    a.update(0.4, { ...ARENA, release: true }); expect(a.sigilFlare).toBeGreaterThan(0);
    a.update(0.16, { ...ARENA, release: true }); expect(a.sigilFlare).toBe(0);
    a.update(STEP, ARENA); a.update(0.06, { ...ARENA, release: true }); expect(a.sigilFlare).toBeCloseTo(1, 12);
  });

  it("keeps reduced motion static and restores the exact heart materials when the flag is cleared", () => {
    const kit = make(); const original = kit.group.children.filter((o): o is FxMesh => o instanceof THREE.Mesh).map(o => o.material);
    for (let i = 0; i < 120; i += 1) kit.update(STEP, { ...ARENA, reduced: true, typing01: 0.8, release: i === 30 });
    expect(mesh(kit, "sigil").scale.x).toBe(1.8 * 2.88 * 2);
    expect(mesh(kit, "sigil").material.uniforms.uRot!.value).toBe(0);
    expect(kit.group.children.filter((o): o is FxMesh => o.name === "presence-kit-wisp").map(o => o.material.uniforms.uFrame!.value)).toEqual([0, 7]);
    const arenaMaterials = kit.group.children.filter((o): o is FxMesh => o instanceof THREE.Mesh).map(o => o.material);
    kit.update(STEP, IDLE);
    expect(kit.group.children.filter((o): o is FxMesh => o instanceof THREE.Mesh).map(o => o.material)).toEqual(original);
    expect(mesh(kit, "sigil").position.y).toBe(0.06); expect(mesh(kit, "backing").position.y).toBe(0.055);
    const disposal = [...original, ...arenaMaterials].map(m => vi.spyOn(m, "dispose"));
    kit.dispose(); kit.dispose();
    for (const spy of disposal) expect(spy).toHaveBeenCalledTimes(1);
  });
});
