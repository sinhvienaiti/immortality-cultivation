import * as THREE from "three";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { SimEvent } from "../../src/content/types";
import { barrageFade, CRESCENT_POOL, CrescentBarrage, type CrescentHost } from "../../src/view/skills/crescent-barrage";
import { heldCrescent, layFlat } from "../../src/view/skills/crescent-parts";
import { FlipbookPlayer, parseFlipbookManifest } from "../../src/view/skills/flipbook";
import { Rand } from "../../src/view/skills/fxkit";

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

/** v13 left the game on 16/12/2026 (w1 replaced it) and stays in the library: its own event stream, as the sim sent it. */
function events(): Extract<SimEvent, { type: "skill-fx" }>[] {
  const waves = [
    { launchTicks: [15, 18, 20, 23], angles: [-71, -38, -9, 24] }, { launchTicks: [33, 35, 38, 40, 43], angles: [75, 47, 18, -15, -52] },
    { launchTicks: [49, 51, 53, 55], angles: [-62, 70, -27, 33] }, { launchTicks: [64, 66, 69, 71, 73, 76, 78], angles: [0, -22, 22, -44, 44, -66, 66] },
  ];
  const make = (stage: "crescent-charge" | "crescent-launch" | "crescent-end", tick: number, shot: number, wave: number, angle: number, launchTick: number): Extract<SimEvent, { type: "skill-fx" }> => {
    const r = angle * Math.PI / 180;
    return { type: "skill-fx", tick, seat: 0, skill: "nguyet-nhan-lien-hoan", stage, x: 0, z: 0, toX: 18 * Math.sin(r), toZ: -18 * Math.cos(r), count: shot < 0 ? 20 : 1,
      crescent: { castId: 1, castTick: 0, shot, wave, angleMdeg: angle * 1000, launchTick, widthMm: wave === 3 ? 2200 : 2000, sizePm: 1000, dirX1e6: 0, dirZ1e6: -1_000_000 } };
  };
  const out = [make("crescent-charge", 0, -1, -1, 0, 15)];
  let shot = 0;
  waves.forEach((w, wave) => w.launchTicks.forEach((tick, k) => {
    out.push(make("crescent-launch", tick, shot, wave, w.angles[k]!, tick), make("crescent-end", tick + 45, shot, wave, w.angles[k]!, tick));
    shot += 1;
  }));
  return out.sort((x, y) => x.tick - y.tick);
}

describe("Crescent Barrage v13 (library)", () => {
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
