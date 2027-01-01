import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { LIFE_VERTEX, LUNGE_PEAK_S, addLifeMasks, fitLife, lifeUniforms, lungeAt } from "../../src/view/beast-life";
import { TAOTIE_BREATH, breathCurve, createBossBreath } from "../../src/view/boss-breath";
import { CLIP, createCrowd, type CrowdInstance } from "../../src/view/crowd";
import type { Renderer3D } from "../../src/view/renderer";
import type { SpeciesId } from "../../src/content/types";

const KINDS: SpeciesId[] = ["phong-lang", "thach-thu", "thiet-giap-tru", "nham-vien", "hoa-nha"];

/** A filled unit body: a grid of points, enough to read every mask. */
function gridBody(): THREE.BufferGeometry {
  const p: number[] = [];
  for (let x = 0; x <= 12; x++) for (let y = 0; y <= 20; y++) for (let z = 0; z <= 20; z++) p.push(x / 12 - 0.5, y / 20, z / 20 - 0.5);
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
}

describe("beast bodies", () => {
  it.each(KINDS)("%s: soles take no breath, look or tail; each part has a mask", (kind) => {
    const g = gridBody();
    addLifeMasks(g, kind);
    const p = g.getAttribute("position"), a = g.getAttribute("aPartA"), b = g.getAttribute("aPartB");
    const top = [0, 0, 0, 0];
    for (let k = 0; k < p.count; k++) {
      for (let c = 0; c < 4; c++) {
        const v = a.getComponent(k, c);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
        top[c] = Math.max(top[c]!, v);
      }
      if (p.getY(k) < 0.1 && kind !== "hoa-nha") expect(a.getX(k) + a.getY(k) + a.getZ(k)).toBe(0);
      expect(b.getX(k)).toBeLessThanOrEqual(1);
    }
    expect(top[0]).toBeGreaterThan(0.9);
    expect(top[1]).toBeGreaterThan(0.9);
    if (kind !== "nham-vien") expect(top[2]).toBeGreaterThan(0.7);
    const u = lifeUniforms();
    expect(fitLife(u, kind, 1, 1, 2)).toBeGreaterThan(0.2);
    expect(u.uBody.value.w).toBe(1);
  });

  it("a body without a rig stays with the simple gait", () => {
    const g = gridBody(), u = lifeUniforms();
    addLifeMasks(g, null);
    expect(Math.max(...(g.getAttribute("aPartA").array as Float32Array))).toBe(0);
    expect(fitLife(u, "taotie", 4, 4, 6)).toBe(0);
    expect(u.uBody.value.w).toBe(0);
  });

  it("the bite starts and ends at rest, peaks on its beat and never jumps", () => {
    expect(lungeAt(0)).toBe(0);
    expect(lungeAt(1)).toBe(0);
    expect(lungeAt(LUNGE_PEAK_S)).toBeCloseTo(1, 6);
    for (let t = 0; t < 1; t += 1 / 144) expect(Math.abs(lungeAt(t + 1 / 144) - lungeAt(t))).toBeLessThan(0.12);
  });

  it("the shader breathes on view time alone", () => {
    expect(LIFE_VERTEX).toContain("uTime * uBreath.x");
    expect(LIFE_VERTEX).not.toContain("NaN");
  });
});

describe("crowd clocks", () => {
  const renderer = { layers: { actors: new THREE.Group() } } as unknown as Renderer3D;
  const at = (x: number, extra: Partial<CrowdInstance> = {}): CrowdInstance => ({ x, y: 0, z: 0, heading: 0, clip: CLIP.move, clipTime: 0, flash: 0, squash: 1, dissolve: 0, tint: 0, size: 1, ...extra });
  /** The layer fitted as if its model had loaded (node has no loader). */
  function crowdWithModel() {
    const crowd = createCrowd(renderer, "procedural", { models: false });
    crowd.add(1, "phong-lang");
    const layer = (crowd as unknown as { layers: Map<string, { strideM: number }> }).layers.get("phong-lang")!;
    layer.strideM = 1.2;
    const mesh = crowd.group.getObjectByName("crowd-phong-lang") as THREE.InstancedMesh;
    return { crowd, life: mesh.geometry.getAttribute("aLife") };
  }
  const walk = (fps: number): number[] => {
    const { crowd, life } = crowdWithModel();
    for (let f = 0; f <= fps * 1.5; f++) { crowd.set(1, at((f / fps) * 2.6)); crowd.update(1 / fps); }
    return [life.getX(0), life.getY(0), life.getW(0)];
  };

  it("steps follow the ground covered, the same at 60 and 144 fps", () => {
    const a = walk(60), b = walk(144);
    expect(Math.abs(a[0]! - b[0]!)).toBeLessThan(1e-3);
    expect(Math.abs(a[1]! - b[1]!)).toBeLessThan(1e-2);
    expect(a[1]).toBeGreaterThan(0.99);
  });

  it("eases walking, bites and stuns; a fake recoil is not a step", () => {
    const { crowd, life } = crowdWithModel();
    let prev = [0, 0, 1];
    const frame = (x: number, extra: Partial<CrowdInstance> = {}): void => {
      crowd.set(1, at(x, extra));
      crowd.update(1 / 60);
      const now = [life.getY(0), life.getZ(0), life.getW(0)];
      now.forEach((v, i) => expect(Math.abs(v - prev[i]!)).toBeLessThan(0.3));
      prev = now;
    };
    let x = 0;
    for (let f = 0; f < 60; f++) frame((x += 2.6 / 60));
    for (let f = 0; f < 15; f++) frame(x, { clip: CLIP.attack, clipTime: f / 60 });
    for (let f = 0; f < 60; f++) frame(x, { clip: CLIP.idle, stride: 0 });
    expect(life.getY(0)).toBeLessThan(0.01);
    expect(Math.abs(life.getZ(0))).toBeLessThan(0.01);
    expect(life.getW(0)).toBeCloseTo(0.35, 1);
    const steps = life.getX(0);
    for (let f = 0; f < 10; f++) frame(x, { clip: CLIP.idle, stride: 0, knockX: f % 2 });
    expect(life.getX(0)).toBe(steps);
  });
});

describe("a king's breath", () => {
  /** Taotie's joints (metres), by name. */
  function rig(): THREE.Group {
    const root = new THREE.Group();
    const joints: [string, string, number, number, number][] = [
      ["pelvis", "", 0, 6.15, -3.92], ["spine_01", "pelvis", 0, 6.22, -2.3], ["spine_02", "spine_01", 0, 6.35, -0.68], ["spine_03", "spine_02", 0, 6.35, 0.95],
      ["neck_01", "spine_03", 0, 6.35, 2.7], ["head", "neck_01", 0, 6.29, 4.33], ["jaw", "head", 0, 5.47, 4.8],
      ["tail_01", "pelvis", 0, 5.81, -5.14], ["tail_02", "tail_01", 0, 4.73, -5.74], ["tail_03", "tail_02", 0, 3.65, -6.08],
      ...["l", "r"].flatMap((s): [string, string, number, number, number][] => { const k = s === "l" ? 1 : -1; return [
        ["upperarm_" + s, "spine_03", 2.7 * k, 5.95, 2.7], ["lowerarm_" + s, "upperarm_" + s, 2.91 * k, 3.92, 2.16], ["hand_" + s, "lowerarm_" + s, 3.08 * k, 0.95, 3.31],
        ["thigh_" + s, "pelvis", 2.84 * k, 5.95, -3.38], ["calf_" + s, "thigh_" + s, 3.18 * k, 4.06, -3.18], ["foot_" + s, "calf_" + s, 3.38 * k, 2.57, -4.46]]; }),
    ];
    const world = new Map<string, THREE.Vector3>(), bones = new Map<string, THREE.Object3D>();
    for (const [name, parent, x, y, z] of joints) {
      const b = new THREE.Bone(); b.name = name;
      const p = new THREE.Vector3(x, y, z); world.set(name, p); bones.set(name, b);
      b.position.copy(p).sub(parent ? world.get(parent)! : new THREE.Vector3());
      (parent ? bones.get(parent)! : root).add(b);
    }
    root.add(new THREE.Mesh(new THREE.BoxGeometry(6, 13.23, 12)));
    root.updateMatrixWorld(true);
    return root;
  }
  const place = (root: THREE.Object3D, name: string): THREE.Vector3 => root.getObjectByName(name)!.getWorldPosition(new THREE.Vector3());

  it("goes in quicker than out, pauses, and never jumps", () => {
    expect(breathCurve(0)).toBe(0);
    expect(breathCurve(0.4)).toBe(1);
    expect(breathCurve(0.95)).toBe(0);
    for (let c = 0; c < 2; c += 0.002) expect(Math.abs(breathCurve(c + 0.002) - breathCurve(c))).toBeLessThan(0.01);
  });

  it("lifts the chest where it can be seen, keeps the paws planted and gives the clip its pose back", () => {
    const root = rig();
    root.position.set(4, 0, -7);
    root.rotation.y = 0.7;
    root.updateMatrixWorld(true);
    const breath = createBossBreath(root, TAOTIE_BREATH)!;
    const paws = TAOTIE_BREATH.limbs.map((l) => l[2]);
    const start = new Map(paws.map((n) => [n, place(root, n)]));
    const pose = TAOTIE_BREATH.spine.map((n) => root.getObjectByName(n)!.quaternion.toArray());
    let lo = Infinity, hi = -Infinity, prev: THREE.Vector3 | null = null;
    for (let f = 0; f < 60 * 12; f++) {
      breath.restore();
      breath.apply(f / 60, 1 / 60, 1.35, 1);
      root.updateMatrixWorld(true);
      for (const n of paws) expect(place(root, n).distanceTo(start.get(n)!)).toBeLessThan(0.02); // under a pixel, at the deepest breath
      const chest = place(root, "spine_03"), head = place(root, "head");
      lo = Math.min(lo, chest.y); hi = Math.max(hi, chest.y);
      if (prev) expect(head.distanceTo(prev)).toBeLessThan(0.05);
      prev = head;
    }
    // The authored Idle moves it 0.09 m; 41 px a metre at 1080p.
    expect(hi - lo).toBeGreaterThan(0.25);
    expect(hi - lo).toBeLessThan(0.8);
    breath.restore();
    TAOTIE_BREATH.spine.forEach((n, i) => expect(root.getObjectByName(n)!.quaternion.toArray()).toEqual(pose[i]));
  });

  it("is skipped on a rig without its joints", () => {
    expect(createBossBreath(new THREE.Group(), TAOTIE_BREATH)).toBeNull();
  });
});
