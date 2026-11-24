import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HERO_ASSETS } from "../../src/content/hero-assets";
import { CAMERA } from "../../src/content/rules";
import { createLineVolleyFx } from "../../src/view/line-volley-fx";
import * as swordModels from "../../src/view/skills/blades";
import { patchSwordMaterial } from "../../src/view/skills/sword-material";
import { LINE_SWORD } from "../../src/view/swords";

const BLADE_M = 1.1 * 1.55 * 1.5 * 1.3;

function camera(distance = 48, tiltDeg: number = CAMERA.defaultTiltDeg): THREE.PerspectiveCamera {
  const cam = new THREE.PerspectiveCamera(28, 16 / 9, 0.1, 400);
  const tilt = tiltDeg * Math.PI / 180;
  cam.position.set(0, distance * Math.sin(tilt), distance * Math.cos(tilt));
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld(true);
  return cam;
}

function setup(cam = camera()) {
  const layer = new THREE.Group();
  const urls: string[] = [];
  const fx = createLineVolleyFx(layer, (url) => { urls.push(url); return new THREE.Texture(); }, { camera: cam });
  fx.update(0); fx.update(0);
  const mesh = (name: string): THREE.Mesh => layer.getObjectByName(name) as THREE.Mesh;
  const blades = mesh("bladesHero") as THREE.InstancedMesh;
  const count = (name: string): number => (mesh(name).geometry as THREE.InstancedBufferGeometry).instanceCount;
  return { layer, fx, cam, urls, mesh, blades, count };
}

function inventory(layer: THREE.Object3D): unknown[] {
  const items: unknown[] = [];
  layer.traverse((o) => {
    items.push(o);
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    items.push(mesh.geometry, mesh.material);
    for (const attr of Object.values(mesh.geometry.attributes)) items.push(attr, attr.array);
    if ((mesh as THREE.InstancedMesh).isInstancedMesh) items.push((mesh as THREE.InstancedMesh).instanceMatrix.array);
  });
  return items;
}

function poses(mesh: THREE.InstancedMesh): THREE.Vector3[] {
  const matrix = new THREE.Matrix4();
  return Array.from({ length: mesh.count }, (_, i) => {
    mesh.getMatrixAt(i, matrix);
    return new THREE.Vector3().setFromMatrixPosition(matrix);
  });
}

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("563: slot-1 view uses pooled, parallel swords and one cold impact accent", () => {
  it("keeps the same Three.js objects, geometries, materials and attribute arrays after 200 five-sword casts", () => {
    const s = setup();
    const before = inventory(s.layer), children = s.layer.children.length;
    for (let cast = 0; cast < 200; cast += 1) {
      s.fx.release(0, 0, 0, -1);
      for (let j = 0; j < 5; j += 1) s.fx.launch((j - 2) * 0.5, 0, (j - 2) * 0.5, -20, LINE_SWORD.flightS, LINE_SWORD.overrun);
      for (let frame = 0; frame < 65; frame += 1) {
        if (frame === 10) for (let j = 0; j < 10; j += 1) s.fx.impact((j - 5) * 0.1, 1, -8, 0, -1);
        s.fx.update(1 / 60);
      }
    }
    const after = inventory(s.layer);
    expect(s.layer.children.length).toBe(children);
    expect(after.length).toBe(before.length);
    after.forEach((item, i) => expect(item, `identity ${i}`).toBe(before[i]));
    expect(s.blades.count).toBe(0);
    expect(s.urls.map(url => url.split("/").pop())).toEqual(["circle_05.png", "star_07.png", "trace_06.png", "circle_02.png"]);
    s.fx.dispose();
    expect(s.layer.children).toHaveLength(0);
  });

  it("10 same-frame contacts draw exactly 4 full cuts/rings; 6 overflow contacts get only small glints", () => {
    const s = setup();
    for (let j = 0; j < 10; j += 1) s.fx.impact(j, 1, -8, 3, -4);
    s.fx.update(0);
    expect(s.count("slot1-cut")).toBe(4);
    expect(s.count("slot1-ring")).toBe(4);
    expect(s.count("slot1-star")).toBe(4 * 3 + 6);
    expect(s.count("slot1-glow")).toBe(0);
    const cut = s.mesh("slot1-cut").geometry;
    const pos = cut.getAttribute("iPos"), col = cut.getAttribute("iCol"), vel = cut.getAttribute("iVel");
    expect(pos.getX(0)).toBeCloseTo(0.65 * 0.6);
    expect(pos.getZ(0)).toBeCloseTo(-8 - 0.65 * 0.8);
    expect(vel.getX(0) / vel.getZ(0)).toBeCloseTo(3 / -4);
    for (let i = 0; i < 4; i += 1) {
      expect(Math.max(col.getX(i), col.getY(i), col.getZ(i))).toBeLessThanOrEqual(0.9);
      expect(col.getZ(i)).toBeGreaterThan(col.getX(i));
    }
    s.fx.dispose();
  });

  it("shares the 4-impact budget across sim events and passing beasts, and refreshes it on the next frame", () => {
    const s = setup();
    s.fx.launch(0, 0, 0, -20, 0.25, 2.2);
    s.fx.update(0.001);
    s.fx.impact(0, 1, -1, 0, -1);
    s.fx.impact(0, 1, -2, 0, -1);
    const zs = Float32Array.from([-3, -4, -5, -6, -7, -8, -9, -10]);
    s.fx.setBeasts(new Float32Array(8), new Float32Array(8).fill(1), zs, 8);
    s.fx.update(0.13);
    expect(s.count("slot1-cut")).toBe(4);
    expect(s.count("slot1-ring")).toBe(4);
    expect(s.count("slot1-star")).toBeGreaterThanOrEqual(18);
    s.fx.setBeasts(new Float32Array(0), new Float32Array(0), new Float32Array(0), 0);
    s.fx.update(0.4);
    for (let i = 0; i < 10; i += 1) s.fx.impact(0, 1, -10, 0, -1);
    s.fx.update(0);
    expect(s.count("slot1-cut")).toBe(4);
    s.fx.dispose();
  });

  it.each([[0, -1], [0.6, -0.8], [1, 0], [-0.8, 0.6]])("keeps all five lanes exactly 0.5 m apart in direction %s,%s", (dx, dz) => {
    const s = setup();
    for (let j = 0; j < 5; j += 1) {
      const off = (j - 2) * 0.5, ox = -dz * off, oz = dx * off;
      s.fx.launch(ox, oz, dx * 20 + ox, dz * 20 + oz, 0.25, 2.2);
    }
    let frames = 0;
    for (let f = 0; f < 240; f += 1) {
      s.fx.update(1 / 240);
      if (s.blades.count < 5) break;
      const p = poses(s.blades);
      expect(p).toHaveLength(5);
      for (let j = 1; j < 5; j += 1) {
        const across = -(p[j]!.x - p[j - 1]!.x) * dz + (p[j]!.z - p[j - 1]!.z) * dx;
        expect(across).toBeCloseTo(0.5, 4);
        expect(across).toBeGreaterThan(0);
      }
      frames += 1;
    }
    expect(frames).toBeGreaterThan(130);
    s.fx.dispose();
  });

  it("flies at 80 m/s before and after a hit, keeps going after 20 m, and is pooled only off screen", () => {
    const s = setup();
    s.fx.launch(0, 0, 0, -20, LINE_SWORD.flightS, LINE_SWORD.overrun);
    s.fx.setBeasts(Float32Array.of(0), Float32Array.of(1), Float32Array.of(-8), 1);
    let lastZ: number | undefined;
    for (let f = 0; f < 30; f += 1) {
      if (f === 9) s.fx.impact(0, 1, -8, 0, -1);
      s.fx.update(1 / 60);
      expect(s.blades.count).toBe(1);
      const z = poses(s.blades)[0]!.z;
      if (lastZ !== undefined) expect(lastZ - z).toBeCloseTo(80 / 60, 4);
      lastZ = z;
    }
    // Last visible record at 40 m, well past the target range; neither contact source holds it.
    expect(lastZ!).toBeLessThan(-38);
    for (let f = 0; f < 120 && s.blades.count > 0; f += 1) s.fx.update(1 / 60);
    expect(s.blades.count).toBe(0);
    s.fx.launch(0, 0, 0, -20, 0.25, 2.2);
    s.fx.update(0.01);
    expect(s.blades.count).toBe(1);
    s.fx.dispose();
  });

  it("retains a blade still inside a wide camera after the nominal 44 m overrun", () => {
    const s = setup(camera(200));
    s.fx.launch(0, 0, 20, 0, 0.25, 2.2);
    s.fx.update(0.56);
    expect(s.blades.count).toBe(1);
    for (let f = 0; f < 240 && s.blades.count > 0; f += 1) s.fx.update(1 / 60);
    expect(s.blades.count).toBe(0);
    s.fx.dispose();
  });

  it.each([CAMERA.defaultTiltDeg, 55])("gives each sword a short separate fading wake and a stable, blade-only sheath at %s°", (tiltDeg) => {
    const s = setup(camera(48, tiltDeg));
    for (let j = 0; j < 5; j += 1) s.fx.launch((j - 2) * 0.5, 0, (j - 2) * 0.5, -20, 0.25, 2.2);
    let oldAlpha = 0;
    for (let f = 0; f < 25; f += 1) {
      s.fx.update(1 / 120);
      expect(s.count("slot1-sheath")).toBe(5);
      const g = s.mesh("slot1-sheath").geometry;
      const p = g.getAttribute("iPos"), rot = g.getAttribute("iRot"), col = g.getAttribute("iCol");
      expect(rot.getX(0)).toBe(0);
      expect(col.getW(0)).toBeGreaterThanOrEqual(oldAlpha - 1e-6);
      oldAlpha = col.getW(0);
      expect(oldAlpha).toBeLessThanOrEqual(0.120001);
      // Reconstruct the painted card's endpoints along the flight at both play and ticket camera tilts.
      const half = p.getW(0) / (2 * Math.sin(tiltDeg * Math.PI / 180));
      const guardZ = poses(s.blades)[0]!.z;
      expect(p.getZ(0) + half).toBeLessThan(guardZ);
      expect(p.getZ(0) - half).toBeGreaterThan(guardZ - BLADE_M);
    }
    const wake = s.mesh("slot1-wake").geometry;
    const p = wake.getAttribute("position"), c = wake.getAttribute("aCol"), t = wake.getAttribute("aT");
    expect((s.mesh("slot1-wake").material as THREE.ShaderMaterial).fragmentShader).toContain("(1.0 - vT)");
    for (let j = 0; j < 5; j += 1) {
      const head = j * 8, tail = head + 6;
      expect(Math.abs(p.getZ(head) - p.getZ(tail))).toBeCloseTo(80 / 30, 4);
      expect(Math.abs(p.getX(head) - p.getX(head + 1))).toBeLessThan(0.15);
      // Tail erosion/fade is applied by the existing ribbon shader, not baked into aCol.
      expect(c.getW(tail) * (1 - t.getX(tail))).toBeLessThan(c.getW(head) * (1 - t.getX(head)));
      if (j > 0) expect(p.getX(head) - p.getX(head - 8)).toBeCloseTo(0.5, 4);
    }
    const cutScene = setup();
    cutScene.fx.impact(0, 1, -6, 0, -1);
    let alpha = 1;
    for (let f = 0; f < 20; f += 1) {
      cutScene.fx.update(0.01);
      const next = cutScene.mesh("slot1-cut").geometry.getAttribute("iCol").getW(0);
      expect(next).toBeLessThanOrEqual(alpha);
      expect(alpha - next).toBeLessThan(0.3);
      alpha = next;
    }
    cutScene.fx.dispose(); s.fx.dispose();
  });

  it("a lane-seam beast receives one hit-through and a large time step still catches the end of the line", () => {
    const s = setup();
    for (const x of [0, 0.5]) s.fx.launch(x, 0, x, -20, 0.25, 2.2);
    s.fx.setBeasts(Float32Array.of(0.25), Float32Array.of(1), Float32Array.of(-19), 1);
    s.fx.update(0.26);
    expect(s.count("slot1-cut")).toBe(1);
    s.fx.update(0);
    expect(s.count("slot1-cut")).toBe(1);
    s.fx.dispose();
  });

  it("loads HERO_ASSETS.sword and changes only its own copy's width, thickness and hilt emission", async () => {
    const base = swordModels.standInModel();
    const material = base.material.clone();
    const map = new THREE.Texture();
    material.map = map;
    const full = { ...base, material, geometry: base.geometry.clone(), real: true, source: HERO_ASSETS.sword };
    const oldColor = material.color.clone(), oldPositions = Float32Array.from(full.geometry.getAttribute("position").array);
    const loader = vi.spyOn(swordModels, "loadSwordModels").mockResolvedValue({ full, lod: full });
    vi.stubGlobal("document", {});
    const layer = new THREE.Group();
    const fx = createLineVolleyFx(layer, () => new THREE.Texture());
    vi.unstubAllGlobals();
    await Promise.resolve();
    expect(loader).toHaveBeenCalledWith({ model: HERO_ASSETS.sword });
    const mesh = layer.getObjectByName("bladesHero") as THREE.InstancedMesh;
    expect(mesh.material).not.toBe(material);
    expect((mesh.material as THREE.MeshStandardMaterial).map).toBe(map);
    expect(material.color.equals(oldColor)).toBe(true);
    expect(full.geometry.getAttribute("position").array).toEqual(oldPositions);
    const own = mesh.geometry.getAttribute("position");
    const original = full.geometry.getAttribute("position");
    for (let i = 0; i < own.count; i += 1) {
      expect(own.getX(i)).toBeCloseTo(original.getX(i) * 1.4);
      expect(own.getY(i)).toBeCloseTo(original.getY(i));
      expect(own.getZ(i)).toBeCloseTo(original.getZ(i) * 1.2);
    }
    const shader = compile(mesh.material as THREE.MeshStandardMaterial);
    expect(shader.uniforms.uSwHiltEmission!.value).toBe(0.18);
    expect(shader.uniforms.uSwHiltEmission!.value).toBeLessThanOrEqual(0.25);
    expect(shader.fragmentShader).toContain("totalEmissiveRadiance *= mix(uSwHiltEmission, 1.0, smoothstep(uSwBladeFrom, uSwBladeFrom + 0.04, vSwP.y))");
    fx.dispose(); full.geometry.dispose(); material.dispose(); map.dispose();
  });
});

function compile(material: THREE.MeshStandardMaterial) {
  const shader = {
    uniforms: {} as Record<string, { value: number }>,
    vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader,
  };
  material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);
  return shader;
}

describe("slot-1 hilt emission opt-in preserves shared sword materials", () => {
  it("leaves lab, hand, myriad and rain shaders on their original default program", () => {
    const m = new THREE.MeshStandardMaterial();
    patchSwordMaterial(m, { bladeFrom: 0.08, jade: [0.2, 0.5, 0.3] });
    const shader = compile(m);
    expect(m.customProgramCacheKey()).toBe("real-sword");
    expect(shader.uniforms.uSwHiltEmission).toBeUndefined();
    expect(shader.fragmentShader).not.toContain("uSwHiltEmission");
    expect(shader.fragmentShader).toContain("totalEmissiveRadiance += swJadeE;");
    m.dispose();
  });

  it("caps even an excessive opt-in hilt emission at 0.25 and separates its shader cache", () => {
    const m = new THREE.MeshStandardMaterial();
    patchSwordMaterial(m, { bladeFrom: 0.08, jade: [0, 0, 0], hiltEmission: 2 });
    expect(compile(m).uniforms.uSwHiltEmission!.value).toBe(0.25);
    expect(m.customProgramCacheKey()).toBe("real-sword-slot1-hilt");
    m.dispose();
  });
});
