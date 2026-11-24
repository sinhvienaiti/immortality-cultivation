import * as THREE from "three";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { SimEvent } from "../../src/content/types";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { barrageFade, CRESCENT_POOL, CrescentBarrage, type CrescentHost } from "../../src/view/skills/crescent-barrage";
import { heldCrescent, layFlat } from "../../src/view/skills/crescent-parts";
import { FlipbookPlayer, parseFlipbookManifest } from "../../src/view/skills/flipbook";
import { Rand } from "../../src/view/skills/fxkit";
import { at, advance, castOf, makeWorld } from "../sim/combat-fixture";

function makeView() {
  const player = new FlipbookPlayer("/assets/immortality-cultivation/fx/");
  const host: CrescentHost = { flipbooks: player, layer: new THREE.Group(), camera: new THREE.PerspectiveCamera(), rand: new Rand(530), time: 0 };
  host.camera.position.set(0, 20, 10);
  const view = new CrescentBarrage(host);
  const manifest = JSON.parse(readFileSync(new URL("../../public/assets/immortality-cultivation/fx/metal/manifest.json", import.meta.url), "utf8"));
  const metas = parseFlipbookManifest(manifest, player.base + "metal/");
  for (const meta of metas.values()) player.library("metal").add(meta, new THREE.Texture());
  return { view, host, player };
}

function events(): Extract<SimEvent, { type: "skill-fx" }>[] {
  const { world, of } = makeWorld();
  world.seats[0]!.loadout = { ...world.seats[0]!.loadout, slot4: "nguyet-nhan-lien-hoan" };
  expect(resolveCast(world, castOf(world, 4, { aim: at(0, -18), actionId: 530 }))).toBe(true);
  advance(world, 125, [stepSkills]);
  return of("skill-fx");
}

describe("Crescent Barrage game view", () => {
  it("has exactly nine PNG dependencies, no missing atlas, and no sweep-card alpha flag", () => {
    const { view, player } = makeView();
    expect(player.loaded("metal")).toHaveLength(9);
    expect(player.loaded("metal")).toContain("metal-crescent-broad");
    const pool = player.pool("metal", "metal-crescent-broad");
    expect(pool.capacity).toBe(32); // 24 crescents + 8 impact cuts
    expect(pool.mesh.material.forceSinglePass).toBe(true);
    expect(heldCrescent(pool, 0.4)).toEqual({ alpha: 0.4, turn: 0 });
    view.dispose(); player.dispose(); player.library("metal").reset();
  });

  it("adapts ground placement against the game's real vertex anchors", () => {
    const { view, player } = makeView();
    const pool = player.pool("metal", "metal-caster-seal");
    const shader = { vertexShader: pool.mesh.material.vertexShader };
    expect(shader.vertexShader).toContain("vec4 view = modelViewMatrix * vec4(iPos, 1.0);");
    layFlat(pool);
    pool.mesh.material.onBeforeCompile(shader as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);
    expect(shader.vertexShader).toContain("iLift.y");
    expect(shader.vertexShader).toContain("iData.x * uAspect");
    expect(shader.vertexShader).toContain("vWorld = (modelMatrix * vec4(iPos + vec3(corner.x, 0.0, corner.y)");
    view.dispose(); player.dispose(); player.library("metal").reset();
  });

  it("keeps two overlapping casts inside fixed body/trail pools and fades complete bodies and trails together", () => {
    const { view, player, host } = makeView();
    const first = events();
    const second = first.map(e => ({ ...e, tick: e.tick + 20, seat: 1, crescent: { ...e.crescent!, castId: e.crescent!.castId + 1000, castTick: e.crescent!.castTick + 20, launchTick: e.crescent!.launchTick + 20 } }));
    const stream = [...first, ...second].sort((a, b) => a.tick - b.tick);
    let cursor = 0, maxBodies = 0, maxTrails = 0, maxCards = 0, maxCalls = 0, fades = 0;
    const geometries = host.layer.children.filter(c => c.name === "fx-crescent-trail").map(c => (c as THREE.Mesh).geometry);
    for (let frame = 0; frame < 330; frame += 1) {
      host.time = frame / 120;
      while (cursor < stream.length && stream[cursor]!.tick / 60 <= host.time) view.onEvent(stream[cursor++]!);
      view.update(1 / 120); player.update(1 / 120);
      const stats = view.stats();
      if (frame === 72) {
        for (let pause = 0; pause < 100; pause += 1) { view.update(0); player.update(0); }
        expect(view.stats()).toMatchObject({ bodies: stats.bodies, trails: stats.trails });
      }
      maxBodies = Math.max(maxBodies, stats.bodies); maxTrails = Math.max(maxTrails, stats.trails);
      maxCards = Math.max(maxCards, stats.liveCards); maxCalls = Math.max(maxCalls, stats.drawCalls);
      expect(stats.bodies).toBeLessThanOrEqual(CRESCENT_POOL.bodies);
      expect(stats.trails).toBeLessThanOrEqual(CRESCENT_POOL.trails);
      for (const [body, trail] of stats.envelopes) expect(trail).toBe(body);
      const trailMeshes = host.layer.children.filter(c => c.name === "fx-crescent-trail") as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[];
      expect(trailMeshes.map(c => c.geometry)).toEqual(geometries);
      for (const trail of trailMeshes) if (trail.visible) {
        expect(trail.material.forceSinglePass).toBe(true);
        expect(trail.material.uniforms.uFade!.value).toBe(-1);
        expect(trail.material.uniforms.uGain!.value).toBeLessThanOrEqual(0.3);
        if (trail.material.uniforms.uGain!.value > 0 && trail.material.uniforms.uGain!.value < 0.29) fades += 1;
      }
    }
    expect(cursor).toBe(stream.length);
    expect(fades).toBeGreaterThan(0);
    expect(maxBodies).toBeGreaterThan(15);
    expect(maxCalls).toBeLessThanOrEqual(33);
    console.log(`REPORT crescent overlap bodies ${maxBodies}/24 trails ${maxTrails}/24 cards ${maxCards}/288 drawCalls ${maxCalls}/33 recycled ${view.audit.recycled}`);
    view.clear(); player.clear();
    expect(view.stats()).toMatchObject({ bodies: 0, trails: 0, liveCards: 0 });
    view.dispose(); player.dispose(); player.library("metal").reset();
    expect(host.layer.children).toHaveLength(0);
  });

  it("uses a smooth eased whole-image fade for the final 0.4 seconds", () => {
    expect(barrageFade(0.35)).toBe(1);
    expect(barrageFade(0.55)).toBeCloseTo(0.5, 6);
    expect(barrageFade(0.75)).toBe(0);
    const values = Array.from({ length: 97 }, (_, i) => barrageFade(0.35 + i / 240));
    for (let i = 1; i < values.length; i += 1) {
      expect(values[i]).toBeLessThanOrEqual(values[i - 1]!);
      expect(values[i - 1]! - values[i]!).toBeLessThan(0.03);
    }
  });
});
