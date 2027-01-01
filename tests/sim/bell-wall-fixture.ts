import { expect } from "vitest";
import type { BeastState, SkillSet, World } from "../../src/content/types";
import { createLocal } from "../../src/local/player";
import { applyCommand, step } from "../../src/sim/world";
import { addBeast, at, castOf, makeWorld, THANH_THACH_AI } from "./combat-fixture";

const M = 60_000, FOOT = 5.911, BODY: Record<string, number> = { "thach-thu": .35, "phong-lang": .5, "hoa-nha": .5, "thiet-giap-tru": .8 };
const skills: SkillSet = ["nguyet-nhan-lien-hoan", "hoi-kiem-ho-than", "frost-lance", "chuong-ho-the"];
function setup(seats = 1, seed?: number) {
  const match = makeWorld({ mode: "survival", skills, seats, stage: { ...THANH_THACH_AI, arena: "open" }, ...(seed ? { seed } : {}) }), { world } = match; Object.assign(world, { arena: "open" });
  world.heroes!.forEach((h, i) => Object.assign(h, at(i * 12, 0)));
  const local = createLocal(0, world.stage, world.gPm, "survival"); local.x = local.z = 0;
  return { ...match, local };
}
function cast(world: World, seat = 0) {
  world.seats[seat]!.chanNguyenPm = 100_000; world.casts.prepared[seat] = castOf(world, 5, { seat });
  applyCommand(world, { type: "ultimate", seat, origin: at(0, 0), aim: null }); expect(world.casts.prepared[seat]).toBeNull();
}
const far = (b: BeastState, h: { x: number; z: number }) => Math.hypot(b.x - h.x, b.z - h.z) / M;
const tough = (b: BeastState) => { b.hp = b.hpMax = 100_000_000; return b; };
/** Its armour is found by bots; here it holds until the test breaks it. */
const strong = (world: World) => { const wall = world.skills.forge![0]!.wall!; wall.armour = 1e9; return wall; };
const ring = (world: World, species: "thach-thu" | "phong-lang", n: number, r: number, turn = 0) => Array.from({ length: n }, (_, i) => tough(addBeast(world, species, { x: Math.cos(turn + i * 2.399) * (r + i % 5), z: Math.sin(turn + i * 2.399) * (r + i % 5) })));
const run = (world: World, n: number, f?: () => void) => { for (let i = 0; i < n; i++) { step(world, []); f?.(); } };
const inside = (world: World, seat = 0) => world.beasts.list.filter(b => b.alive && far(b, world.heroes![seat]!) < FOOT + (BODY[b.species] ?? .5) - .003);

export { M, FOOT, BODY, setup, cast, far, tough, strong, ring, run, inside };
