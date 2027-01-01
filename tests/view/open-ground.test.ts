import * as THREE from "three";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { OPEN_ARENA } from "../../src/content/open-arena";
import type { StageDef } from "../../src/content/types";
import type { FrameInfo } from "../../src/app/contracts";
import { createGround } from "../../src/view/ground";
import { createStageView } from "../../src/view/stage";
import { outline } from "../../src/view/open-rim";
import { OPEN_PROP_URLS, OPEN_LIGHTING, openGroundBrightness, OPEN_DISC_M, OPEN_GROUND_EXTENT, OPEN_GROUND_URLS, OPEN_TILE_M, openFormationPulse, updateOpenGround } from "../../src/view/open-ground";
import { placeOpenArenaCamera, type Renderer3D } from "../../src/view/renderer";
import { makeWorld } from "../sim/combat-fixture";

const stage: StageDef = { ...THANH_THACH_AI, arena: "open" };

describe("615 open-field kit", () => {
  it("loads only existing v2 assets, with PBR data kept linear and released on disposal", () => {
    const textures: THREE.Texture[] = [];
    const load = vi.fn(() => { const texture = new THREE.Texture(); textures.push(texture); return texture; });
    const ground = createGround(stage, { textureLoader: { load } });
    expect(load.mock.calls.flat()).toEqual([...Object.values(OPEN_GROUND_URLS), ...Object.values(OPEN_PROP_URLS)]);
    for (const url of [...Object.values(OPEN_GROUND_URLS), ...Object.values(OPEN_PROP_URLS)]) expect(existsSync(resolve("public", url.slice(1))), url).toBe(true);
    const floor = ground.getObjectByName("ground-field") as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    expect(floor.material).toBeInstanceOf(THREE.MeshStandardMaterial);
    expect(floor.material.normalMap!.colorSpace).toBe(THREE.NoColorSpace);
    expect(floor.material.roughnessMap!.colorSpace).toBe(THREE.NoColorSpace);
    expect(floor.material.map!.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(OPEN_TILE_M).toBe(8);
    const pos = floor.geometry.getAttribute("position"), ids = floor.geometry.index!;
    expect(ids.count/3).toBeLessThan(24000);
    // No folded faces, no distant apron, no lost corner between strips.
    let area = 0, sides = 0;
    for (let i=0; i<ids.count; i+=3) {
      const a = ids.getX(i), b = ids.getX(i+1), c = ids.getX(i+2);
      if (pos.getY(a) || pos.getY(b) || pos.getY(c)) {
        sides++;
        continue;
      }
      const face = (pos.getZ(b)-pos.getZ(a))*(pos.getX(c)-pos.getX(a)) -
        (pos.getX(b)-pos.getX(a))*(pos.getZ(c)-pos.getZ(a));
      if (face <= 0) throw Error("Folded ground at triangle " + i/3);
      for (const [from,to] of [[a,b], [b,c], [c,a]] as const) {
        if (Math.hypot(pos.getX(from)-pos.getX(to),pos.getZ(from)-pos.getZ(to)) > 5)
          throw Error("Stretched slab UV at triangle " + i/3);
      }
      area += face/2;
    }
    const expected = THREE.ShapeUtils.area(outline.map(([x,z]) => new THREE.Vector2(x,z)));
    expect(area).toBeCloseTo(expected, 2);
    expect(sides).toBe(2*outline.length);
    floor.geometry.computeBoundingBox();
    expect(floor.geometry.boundingBox!.min.y).toBeCloseTo(-1.65);
    for (const vertex of OPEN_ARENA.play.vertices) {
      expect(vertex.xMm / 1000 - OPEN_GROUND_EXTENT.minX).toBeGreaterThanOrEqual(4);
      expect(OPEN_GROUND_EXTENT.maxX - vertex.xMm / 1000).toBeGreaterThanOrEqual(4);
      expect(vertex.zMm / 1000 - OPEN_GROUND_EXTENT.minZ).toBeGreaterThanOrEqual(4);
      expect(OPEN_GROUND_EXTENT.maxZ - vertex.zMm / 1000).toBeGreaterThanOrEqual(4);
    }
    const spies = textures.map(t => vi.spyOn(t, "dispose")); floor.material.dispose();
    ground.getObjectByName("open-scatter")!.traverse(o => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; m?.dispose(); });
    for (const spy of spies) expect(spy).toHaveBeenCalledOnce();
  });

  it("keeps the painted 11 m formation flat at hero start, pulses emissive and real lights together", () => {
    const ground = createGround(stage);
    const disc = ground.getObjectByName("open-formation-disc") as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
    expect(disc.position.toArray()).toEqual([0, 0.012, -18]);
    expect(disc.geometry.parameters.width).toBeCloseTo(OPEN_DISC_M);
    expect(disc.geometry.parameters.width * 1900 / 2048).toBeCloseTo(11);
    expect(disc.material.depthWrite).toBe(false);
    const warm = ground.getObjectByName("open-ward-warm") as THREE.PointLight;
    const teal = ground.getObjectByName("open-ward-teal") as THREE.PointLight;
    expect(warm.position.toArray()).toEqual([0, 1.5, -18]); expect(warm.distance).toBe(9);
    expect(warm.castShadow).toBe(false); expect(teal.castShadow).toBe(false);
    for (const time of [0, 0.75, 1.5, 3]) {
      updateOpenGround(ground, time);
      expect(disc.material.emissiveIntensity).toBeCloseTo(OPEN_LIGHTING.ringEmissive * openFormationPulse(time));
      expect(OPEN_LIGHTING.centreEmissive * openFormationPulse(time)).toBeLessThanOrEqual(0.6);
      expect(warm.intensity).toBeCloseTo(24 * openFormationPulse(time));
      expect(teal.intensity).toBeCloseTo(1.5 * openFormationPulse(time));
      expect(warm.intensity).toBeLessThanOrEqual(40); expect(teal.intensity).toBeLessThanOrEqual(2.4);
    }
    expect(openFormationPulse(0)).toBeCloseTo(0.8); expect(openFormationPulse(1.5)).toBeCloseTo(1); expect(openFormationPulse(3)).toBeCloseTo(0.8);
    expect(OPEN_LIGHTING).toEqual({ centreEmissive: 0.35, ringEmissive: 0.8, warm: 24, teal: 1.5 });
    updateOpenGround(ground, 1.5, true); expect(disc.material.emissiveIntensity).toBeCloseTo(0.8 * 0.9);
    const camera = new THREE.PerspectiveCamera(28, 1920/1080); placeOpenArenaCamera(camera);
    const left = new THREE.Vector3(-5.5, 0, -18).project(camera), right = new THREE.Vector3(5.5, 0, -18).project(camera);
    // The 11 m disc at the lab's angle and distance (owner, 27/12/2026).
    expect((right.x - left.x) * 1920 / 2).toBeCloseTo(504.86, 2);
  });

  it("compiles broad stone variation, polygon vignette and the existing emissive art's ring mask", () => {
    const ground = createGround(stage);
    const compile = (name: string) => {
      const material = (ground.getObjectByName(name) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>).material;
      const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms: {} };
      material.onBeforeCompile(shader as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);
      return shader;
    };
    const floor = compile("ground-field");
    const uniforms = floor.uniforms as { openEdges: { value: THREE.Vector3[] }; openCentreDistance: { value: number } };
    expect(uniforms.openEdges.value).toHaveLength(4);
    expect(floor.fragmentShader).toContain("vOpenGround / 16.0");
    expect(floor.fragmentShader).not.toContain("if (openNearest < 0.0) discard;");
    expect(floor.fragmentShader).toContain("vOpenGround / 20.0");
    expect(floor.fragmentShader).toContain("mix(0.85, 1.0, smoothstep(0.0, openCentreDistance, openNearest))");
    const hero = OPEN_ARENA.hero;
    expect(openGroundBrightness(hero.xMm / 1000, hero.zMm / 1000)).toBe(1);
    for (const [i, a] of OPEN_ARENA.play.vertices.entries()) {
      const b = OPEN_ARENA.play.vertices[(i + 1) % 4]!;
      const x = (a.xMm + b.xMm) / 2000, z = (a.zMm + b.zMm) / 2000;
      // Shader plane equations and the distance used for placement share the polygon.
      expect(uniforms.openEdges.value[i]!.dot(new THREE.Vector3(x, z, 1))).toBeCloseTo(0);
      expect(openGroundBrightness(x, z)).toBeCloseTo(0.85);
      expect(openGroundBrightness((x + hero.xMm / 1000) / 2, (z + hero.zMm / 1000) / 2)).toBeGreaterThan(0.85);
    }
    const disc = compile("open-formation-disc");
    expect(disc.fragmentShader).toContain("#include <emissivemap_fragment>");
    expect(disc.fragmentShader).toContain("length(vEmissiveMapUv - vec2(0.5))");
    expect(disc.fragmentShader).toContain("totalEmissiveRadiance *= mix(0.437500, 1.0, openRing)");
  });

  it("keeps legacy and fan meshes unchanged and resolves app's unannotated stage before the first draw", () => {
    for (const arena of [undefined, "fan"] as const) {
      const ground = createGround({ ...THANH_THACH_AI, arena });
      expect(ground.children.map(c => c.name)).toEqual(["ground-field", "ground-border"]);
      expect(ground.getObjectByName("open-ward-warm")).toBeUndefined();
    }
    const world = { ...makeWorld({ mode: "survival", phase: "prep" }).world, arena: "open" as const };
    const renderer = { layers: { ground: new THREE.Group() } } as unknown as Renderer3D;
    const view = createStageView(renderer, THANH_THACH_AI);
    view.frame(world, { dt: 1/60 } as FrameInfo);
    const light = view.group.getObjectByName("open-ward-warm"); expect(light).toBeInstanceOf(THREE.PointLight);
    view.frame(world, { dt: 1/60 } as FrameInfo);
    expect(view.group.getObjectByName("open-ward-warm")).toBe(light);
    expect(view.group.children.filter(c => c.name === "ground")).toHaveLength(1);
    view.dispose();
  });
});
