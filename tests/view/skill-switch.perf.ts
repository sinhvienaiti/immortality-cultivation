import { bellPlates } from "../../src/view/skills/forge/bell/heaven-bell-court";
import { plates } from "../../src/view/skills/forge/decree/fire-write-court";
import { expect, it } from "vitest";
import { cpuMs } from "../perf";
import { flatSteps, volumeSteps, cloudSteps } from "../../src/view/skills/forge/grain-data";
import { cut } from "../../src/view/skills/forge/bell/heaven-bell-shards";
import { SIZE } from "../../src/view/skills/forge/bell/heaven-bell-clock";
import { Side } from "../../src/view/skills/forge/bell/heaven-bell-forms-shape";
import { inkSteps } from "../../src/view/skills/forge/decree/fire-write-ink";
import { dragonSteps } from "../../src/view/skills/forge/coiling-dragon-form";
import { crustSteps } from "../../src/view/skills/forge/coiling-dragon-sea";
import { stoneSteps } from "../../src/view/skills/forge/meteor/stone-data";
import { foamSteps } from "../../src/view/skills/forge/water/water-froth";
import { earthBlocks, splitSteps, toothGeometry, ring } from "../../src/view/skills/forge/earth/earth-rock";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { addBeast, advance, at, castOf, makeWorld, THANH_THACH_AI } from "../sim/combat-fixture";
import { createLocal } from "../../src/local/player";
import type { FrameInfo } from "../../src/app/contracts";
import { field, installFiles } from "./lifecycle/field";
import { openSkill } from "./lifecycle/open-skill";

// A single next() cannot be interrupted by the shared 6 ms scheduler.
// Lock the longest CPU step including the final conversion to typed arrays.
const jobs = {
  grain: () => flatSteps(256), volume: volumeSteps, clouds: cloudSteps, bell: () => cut(new Side(), SIZE),
  bellPlates, earthBlocks, plates, teeth: () => toothGeometry(ring(5)), ink: inkSteps, dragon: dragonSteps, crust: crustSteps, stones: stoneSteps, foam: foamSteps, earth: splitSteps,
};
for (const [name, make] of Object.entries(jobs)) it(name + " yields before 50 ms of CPU", () => {
  const job = make();
  let count = 0, peak = 0;
  for (;;) {
    const start = cpuMs();
    const step = job.next();
    peak = Math.max(peak, cpuMs() - start);
    if (step.done) break;
    count++;
  }
  expect(count).toBeGreaterThan(1);
  expect(peak).toBeLessThan(50);
});

// This locks the presenter, not the GL driver. The separate real-asset matrix
// includes parsing, image decoding and the preparation path before the cast.
it("Storm Swords stays below 50 ms on every frame of its first second", async () => {
  const restore = installFiles(), f = field(), id = "mua-kiem";
  const view = openSkill(f, id);
  try {
    await view.ready;
    const { world, sink } = makeWorld({ mode: "survival", skills: [id, DEFAULT_SKILLS[1], DEFAULT_SKILLS[2], DEFAULT_SKILLS[3]] });
    world.heroes![0]!.x = world.heroes![0]!.z = 0;
    for (let i = 0; i < 6; i++) {
      const b = addBeast(world, "nham-vien", { x: i % 3 - 1, z: -6 - i });
      b.hp = b.hpMax = 1_000_000;
    }
    world.seats[0]!.chanNguyenPm = 100_000;
    expect(resolveCast(world, castOf(world, 2, { aim: at(0, -10) }))).toBe(true);
    const local = createLocal(0, THANH_THACH_AI, world.gPm, "survival");
    let peak = 0, active = false;
    for (let i = 1; i <= 60; i++) {
      advance(world, 1, [stepSkills]);
      const info = { alpha: 0, local, dt: 1 / 60, worldDt: 1 / 60, now: i * 1000 / 60 } as FrameInfo;
      const start = cpuMs();
      for (const event of sink.drain()) {
        if (event.type === "skill-fx" && event.skill === id) view.fx.onEvent(event, world);
        if (event.type === "hit" && event.skill === id) view.fx.onHit?.(event, 1);
      }
      view.fx.frame(world, info);
      view.fx.frameCamera?.(f.host.camera, world, 0);
      f.stage.frame();
      f.draw();
      peak = Math.max(peak, cpuMs() - start);
      active ||= view.fx.live;
    }
    expect(active).toBe(true);
    expect(peak).toBeLessThan(50);
  } finally {
    view.close();
    f.dispose();
    restore();
  }
});

// Exercise the same import order as the picker before timing the CPU-only meshes.
it("slices the two Void Sword floors, the bell wall and the One Thought fracture below 50 ms", async () => {
  await import("../../src/view/skills/forge/void-look");
  const { spaceFloor } = await import("../../src/view/skills/forge/space/element-space");
  const { veilWall } = await import("../../src/view/skills/forge/bell/heaven-bell-veil");
  const { OneThought } = await import("../../src/view/skills/forge/thought/one-thought");
  for (const job of [spaceFloor(), veilWall(new Side()), OneThought.ground()]) {
    let count = 0;
    for (;;) {
      const start = cpuMs();
      const step = job.next();
      expect(cpuMs() - start).toBeLessThan(50);
      if (step.done) break;
      count++;
    }
    expect(count).toBeGreaterThan(1);
  }
});
