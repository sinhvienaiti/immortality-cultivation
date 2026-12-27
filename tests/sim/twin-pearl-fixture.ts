import { expect } from "vitest";
import type { BeastState, Cast, StageDef, World } from "../../src/content/types";
import { mToU } from "../../src/sim/fixed";
import { createSkillsState, resolveCast } from "../../src/sim/skills";
import { spawnBeast } from "../../src/sim/spawn";
import type { TwinPearlCast } from "../../src/sim/twin-pearl";
import { at, castOf, makeWorld, THANH_THACH_AI } from "./combat-fixture";
function twinWorld(options: Parameters<typeof makeWorld>[0] = {}) {
  const made = makeWorld(options);
  (made.world as { header: World["header"] }).header = { ...made.world.header, swordKey2: "twin-pearl" };
  (made.world as { skills: World["skills"] }).skills = createSkillsState({ ...made.world, seats: made.world.seats.length });
  return made;
}

const ARENA: StageDef = { ...THANH_THACH_AI, id: "test-arena", field: { ...THANH_THACH_AI.field, minXMm: -20_000, maxXMm: 20_000, minZMm: -20_000, maxZMm: 20_000, mechSlots: [], pillars: [] } };
type Layout = "two" | "one" | "three" | "arena" | "behind" | "beast" | "crow" | "empty";
const LAYOUTS: Layout[] = ["two", "one", "three", "arena", "behind", "beast", "crow", "empty"];
type Position = { x: number; z: number; y: number };

/** Exact §9.8 creation order, metres until spawning. */
function layoutPoints(layout: Layout): Position[] {
  const out: Position[] = [];
  const ground = (x: number, z: number): void => { out.push({ x, z, y: 0 }); };
  const crow = (x: number, z: number): void => { out.push({ x, z, y: 4 }); };
  const stream = (ax: number, az: number, bx: number, bz: number, n: number): void => {
    for (let k = 0; k < n; k += 1) { const t = k / (n - 1); ground(ax + (bx - ax) * t + 0.5 * (k % 3 - 1), az + (bz - az) * t); }
  };
  if (layout === "two") { stream(-15, -17.5, -1.8, -2.2, 19); stream(15, -17.5, 1.8, -2.2, 19); crow(-19, -17); crow(19, -17); }
  if (layout === "one") { for (let k = 0; k < 38; k += 1) ground(0.6 * (k % 5 - 2), -17.5 + 15 * Math.floor(k / 5) / 7); crow(-1.5, -16); crow(1.5, -16); }
  if (layout === "three") { stream(-19.5, -6, -2.2, -1, 13); stream(0, -17.5, 0, -2.2, 13); stream(19.5, -6, 2.2, -1, 13); crow(-19, -17); crow(0, -17); crow(19, -17); }
  if (layout === "arena") {
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) for (const r of [5, 8, 11, 14, 17]) ground(x! * r, z! * r);
    crow(15, 0); crow(-15, 0); crow(0, 15); crow(0, -15);
  }
  if (layout === "behind") { for (let k = 0; k < 38; k += 1) ground(-18 + 3 * (k % 13), 4 + 1.5 * Math.floor(k / 13)); crow(-17, 7); crow(17, 7); }
  if (layout === "beast") ground(0, -12);
  if (layout === "crow") crow(-10, -12);
  return out;
}

function populate(world: World, layout: Layout, transform = (p: Position): Position => p): BeastState[] {
  return layoutPoints(layout).map((point) => {
    const p = transform(point);
    return spawnBeast(world, p.y === 0 ? "phong-lang" : "hoa-nha", p.y === 0 ? "A" : "sky", { wave: 0, x: mToU(p.x), z: mToU(p.z) });
  });
}
const request = (world: World, options: Partial<Cast> = {}): Cast => castOf(world, 2, { origin: at(0, 3), ...options });
function castNow(world: World, options: Partial<Cast> = {}): TwinPearlCast {
  expect(resolveCast(world, request(world, options))).toBe(true);
  return world.skills.twinPearl!.casts.at(-1)!;
}
const slot2Hits = (of: ReturnType<typeof makeWorld>["of"], beast: BeastState) => of("hit").filter((hit) => hit.source === "slot2" && hit.beast.slot === beast.slot && hit.beast.serial === beast.serial);
const durable = (beasts: BeastState[]): void => { for (const b of beasts) b.hp = b.hpMax = 100_000; };

export { twinWorld, ARENA, type Layout, LAYOUTS, type Position, layoutPoints, populate, request, castNow, slot2Hits, durable };
