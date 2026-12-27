import { beforeEach, vi } from "vitest";

vi.mock("../../src/sim/words", async () => (await import("../local/fakes")).words());
vi.mock("../../src/sim/cast", async () => (await import("../local/fakes")).cast());
vi.mock("../../src/sim/skills", async () => (await import("../local/fakes")).skills());
vi.mock("../../src/sim/wards", async () => (await import("../local/fakes")).wards());
vi.mock("../../src/sim/formation", async () => (await import("../local/fakes")).formation());
vi.mock("../../src/sim/mechanisms", async () => (await import("../local/fakes")).mechanisms());
vi.mock("../../src/sim/economy", async () => (await import("../local/fakes")).economy());
vi.mock("../../src/sim/shop", async () => (await import("../local/fakes")).shop());
vi.mock("../../src/sim/consumables", async () => (await import("../local/fakes")).consumables());
vi.mock("../../src/sim/shares", async () => (await import("../local/fakes")).shares());
vi.mock("../../src/sim/combat", async () => (await import("../local/fakes")).combat());
vi.mock("../../src/sim/telegraph", async () => (await import("../local/fakes")).telegraph());
vi.mock("../../src/sim/boss", async () => (await import("../local/fakes")).boss());
vi.mock("../../src/sim/beasts", async () => (await import("../local/fakes")).beasts());
vi.mock("../../src/sim/pressure", async () => (await import("../local/fakes")).pressure());
vi.mock("../../src/sim/posture", async () => (await import("../local/fakes")).posture());
vi.mock("../../src/sim/elites", async () => (await import("../local/fakes")).elites());
vi.mock("../../src/sim/targeting", async () => (await import("../local/fakes")).targeting());
vi.mock("../../src/content/data/telegraphs", async () => (await import("../local/fakes")).telegraphData());
vi.mock("../../src/content/data/consumables", async () => (await import("../local/fakes")).consumableData());
vi.mock("../../src/content/data/school-kiem", async () => (await import("../local/fakes")).schoolData());

import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { SIM } from "../../src/content/rules";
import type { LocalInput, LocalState, ReplayEntry, ReplayHashes, ReplayHeader, SimCommand, SimEvent, StageDef, World } from "../../src/content/types";
import { createLocal, drainLocalEvents } from "../../src/local/index";
import { hashLocalHex, hashWorldHex } from "../../src/sim/hash";
import { createWorld, stepMatch } from "../../src/sim/world";
import { resetFake } from "../local/fakes";

beforeEach(() => resetFake());

interface Played {
  readonly world: World;
  readonly local: LocalState;
  readonly events: SimEvent[];
  readonly hashes: ReplayHashes[];
  readonly log: ReplayEntry[];
  maxLive: number;
}

/** Plays the M0a stage tick by tick through stepMatch, recording the replay body and both hashes every 600 ticks and at the end. */
function play(header: ReplayHeader, options: { until?: number; stage?: StageDef; commands?: (world: World) => SimCommand[]; inputs?: (world: World) => LocalInput[]; each?: (world: World) => void } = {}): Played {
  const stage = options.stage ?? THANH_THACH_AI;
  const world = createWorld(stage, header.seed, header);
  const local = createLocal(header.seats[0]!.seat, stage, world.gPm);
  const out: Played = { world, local, events: [], hashes: [], log: [], maxLive: 0 };
  const until = options.until ?? 60 * 60 * 15;
  while (world.tick < until && world.phase !== "victory" && world.phase !== "defeat") {
    stepMatch(world, local, options.inputs?.(world) ?? [], options.commands?.(world) ?? [], out.log);
    out.events.push(...world.events.drain(), ...drainLocalEvents(local));
    if (world.beasts.live > out.maxLive) out.maxLive = world.beasts.live;
    options.each?.(world);
    if (world.tick % SIM.hashEveryTicks === 0) out.hashes.push({ tick: world.tick, world: hashWorldHex(world), local: hashLocalHex(local) });
  }
  out.hashes.push({ tick: world.tick, world: hashWorldHex(world), local: hashLocalHex(local) });
  return out;
}

export { play };
