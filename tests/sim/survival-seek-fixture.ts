import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import type { BeastState, ReplayHeader, SpeciesId, World } from "../../src/content/types";
import { mToU } from "../../src/sim/fixed";
import { spawnBeast } from "../../src/sim/spawn";
import { createWorld, step } from "../../src/sim/world";
import { testHeader } from "../local/fakes";
function setup(header: ReplayHeader = testHeader({ mode: "survival" })) {
  return createWorld(THANH_THACH_AI, header.seed, header);
}

function beastAt(world: World, species: SpeciesId, xM: number, zM: number, cluster = -1): BeastState {
  const hero = world.heroes?.[0] ?? { x: 0, z: 0 };
  return spawnBeast(world, species, "A", { wave: 1, x: hero.x + mToU(xM), z: hero.z + mToU(zM), cluster });
}

function circle(world: World, count: number, mixed = false, radius = 8): void {
  for (let i = 0; i < count; i += 1) {
    const angle = (i * Math.PI * 2) / count;
    const species = !mixed ? "phong-lang" : i % 5 < 2 ? "thach-thu" : i % 5 < 4 ? "phong-lang" : "thiet-giap-tru";
    beastAt(world, species, Math.cos(angle) * radius, Math.sin(angle) * radius, species === "thach-thu" ? Math.floor(i / 10) : -1);
  }
}

function advance(world: World, ticks: number): void {
  for (let i = 0; i < ticks; i += 1) step(world);
}

export { setup, beastAt, circle, advance };
