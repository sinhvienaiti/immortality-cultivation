import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { OPEN_ARENA as OPEN } from "../../src/content/open-arena";
import { offscreenFoeDirections, offscreenArrowArt } from "../../src/view/offscreen-foe-arrows";
import { placeFrontCamera, placeOpenArenaCamera, projectPoint, VIEW } from "../../src/view/renderer";
import { makeWorld } from "../sim/combat-fixture";
import { spawnBeast } from "../../src/sim/spawn";
import { mmToU } from "../../src/sim/fixed";
import { FRONT_SPAWN_BAND, selectSurvivalSpawn } from "../../src/sim/survival-spawn";
import { createWorld } from "../../src/sim/world";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { testHeader } from "../local/fakes";

describe("647h front camera and edge arrows", () => {
  it("projects (0,0,0) through the front camera matrices to y=760–800 px in a 1920×1080 viewport", () => {
    const camera = new THREE.PerspectiveCamera(28, 1920 / 1080, 1, 400);
    placeFrontCamera(camera);
    const point = new THREE.Vector4(0, 0, 0, 1).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
    const yPx = (1 - point.y / point.w) * 1080 / 2;
    expect(yPx).toBeGreaterThanOrEqual(760);
    expect(yPx).toBeLessThanOrEqual(800);
    expect(yPx).toBeCloseTo(1080 * .71469, 1);
    const projected = projectPoint(camera, 1920, 1080, 0, 0, 0, { x: 0, y: 0, visible: false }, new THREE.Vector3());
    expect(projected).toEqual({ x: 960, y: yPx, visible: true });
  });

  it("projects every member of actual front spawns at or just above the top edge, across its visible width", () => {
    const camera = new THREE.PerspectiveCamera(28, 16 / 9, 1, 400);
    placeOpenArenaCamera(camera);
    const world = createWorld(THANH_THACH_AI, 647, testHeader({ mode: "survival", arena: "open", seed: 647 }));
    let inside = 0;
    for (let i = 0; i < 1000; i++) {
      const group = selectSurvivalSpawn(world, { species: i % 2 ? "hoa-nha" : "phong-lang", gate: "A", count: 7, cluster: i % 2 === 0 });
      for (const point of group.points) {
        const projected = projectPoint(camera, 1920, 1080, point.x / mmToU(1000), 0, point.z / mmToU(1000), { x: 0, y: 0, visible: false }, new THREE.Vector3());
        expect(projected.y).toBeLessThanOrEqual(0);
        expect(projected.y).toBeGreaterThanOrEqual(-75);
        // The lab's nearer camera shows about two thirds of the strip; packs past the sides get an edge arrow.
        expect(Math.abs(projected.x - 960)).toBeLessThanOrEqual(1500);
        if (projected.x >= 0 && projected.x <= 1920) inside++;
      }
    }
    expect(inside).toBeGreaterThan(3500);
  });

  it.each([16/9, 4/3, 9/16, 32/9])("projects the hero/formation at 70–75%% height, the lab's tilt, with the front strip just above the frame (%s)", aspect => {
    const camera = new THREE.PerspectiveCamera(28, aspect, 1, 400);
    placeOpenArenaCamera(camera);
    expect(-camera.rotation.x * 180 / Math.PI).toBeCloseTo(VIEW.tiltDeg);
    const hero = new THREE.Vector3(OPEN.hero.xMm / 1000, 0, OPEN.hero.zMm / 1000).project(camera);
    const y = (1 - hero.y) / 2;
    expect(y).toBeGreaterThanOrEqual(.70); expect(y).toBeLessThanOrEqual(.75);
    expect(hero.x).toBeCloseTo(0);
    for (const z of [FRONT_SPAWN_BAND.minZMm, FRONT_SPAWN_BAND.maxZMm]) {
      const p = new THREE.Vector3(0, 0, z / 1000).project(camera);
      expect((1 - p.y) / 2).toBeLessThan(0);
      expect((1 - p.y) / 2).toBeGreaterThan(-.07);
    }
  });

  it("retains approved arrows for offscreen front packs, elites and bosses in the upper half", () => {
    const base = makeWorld({ mode: "survival" }).world;
    const world = { ...base, stage: { ...base.stage, arena: "open" as const }, arena: "open" as const };
    world.heroes = [{ x: 0, z: mmToU(OPEN.hero.zMm) }];
    for (const [x, species, elite] of [[-70000, "phong-lang", null], [0, "phong-lang", "cuong"], [70000, "thiet-boi-lang-vuong", null]] as const) {
      spawnBeast(world, species, "A", { wave: 1, x: mmToU(x), z: mmToU(FRONT_SPAWN_BAND.minZMm), elite });
    }
    const camera = new THREE.PerspectiveCamera(28, 16/9, 1, 400); placeOpenArenaCamera(camera);
    const scratch = new THREE.Vector3();
    const project = (x: number, y: number, z: number, out: { x: number; y: number; visible: boolean }) => projectPoint(camera, 1920, 1080, x, y, z, out, scratch);
    const arrows = offscreenFoeDirections(world, project, 1920, 1080, 900);
    expect(arrows).toHaveLength(3); expect(arrows.map(a => a.kind).sort()).toEqual(["boss", "elite", "normal"]);
    for (const p of arrows) { expect(p.y).toBeLessThan(540); expect(p.count).toBe(1); }
    expect(offscreenArrowArt(56, 2)).toBe("/assets/immortality-cultivation/ui/offscreen-arrow/arrow-final-96.v2.png");
  });
});
