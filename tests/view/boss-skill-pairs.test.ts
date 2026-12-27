import * as T from "three";
import { afterEach, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import type { SkillId, SkillSet } from "../../src/content/types";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { createLocal } from "../../src/local/player";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { THANH_THACH_AI, addBeast, advance, at, castOf, makeWorld } from "../sim/combat-fixture";
import { arena, baseline, fixtures, type Field } from "./lifecycle/exit";
import { openFilms } from "./lifecycle/films";
import { ids as all, openSkill } from "./lifecycle/open-skill";

/** Only the dev key 6 casts it for now. */
const ids = all.filter(id => id !== "nhu-lai");

fixtures();
afterEach(() => vi.clearAllMocks());

function cast(id: SkillId, { fx, bridge, swords }: ReturnType<typeof openSkill>) {
  const skills = [id, ...DEFAULT_SKILLS.filter(s => s !== id)].slice(0, 4) as unknown as SkillSet;
  const { world, sink } = makeWorld({ mode: "survival", skills });
  world.heroes![0]!.x = world.heroes![0]!.z = 0;
  for (let i = 0; i < 6; i++) addBeast(world, "nham-vien", { x: i % 3 - 1, z: -6 - i });
  world.seats[0]!.chanNguyenPm = 100_000;
  expect(resolveCast(world, castOf(world, 2, { aim: at(0, -10) }))).toBe(true);
  advance(world, 8, [stepSkills]);
  const local = createLocal(0, THANH_THACH_AI, world.gPm, "survival");
  const events = sink.drain(), info = { alpha: 0, local, dt: 8 / 60, worldDt: 8 / 60, now: 8000 / 60 } as FrameInfo;
  for (const e of events) if (e.type === "skill-fx" && e.skill === id) fx.onEvent(e, world);
  if (bridge && swords) { bridge.onEvents(events, world); swords.update(info.dt); bridge.frame(world, info, swords); }
  fx.frame(world, info);
}

// Open the survivor first, then collect the other side in isolation. Compare
// identities before any redraw could hide an accidental release by re-uploading.
async function open(f: Field, id: SkillId, boss: boolean) {
  const { gpu, host } = f, passes = new Set(f.passes);
  const existing = new WeakSet<T.Object3D>();
  host.scene.traverse(o => existing.add(o));
  gpu.existing = existing;
  const used: typeof gpu.live = new Map();
  gpu.record = used;
  try {
    const view = boss ? openFilms(f) : openSkill(f, id);
    await view.ready;
    if ("play" in view) view.play();
    else cast(id, view);
    f.layer.traverse(o => gpu.visit(o, true));
    for (const p of f.passes) if (!passes.has(p)) f.scanPass(p);
    for (const r of used.keys()) if (!gpu.live.has(r)) used.delete(r);
    if (boss || id !== "luu-quang-bo") expect(used.size).toBeGreaterThan(0);
    return { used, close: view.close };
  } finally { gpu.record = undefined; gpu.existing = undefined; }
}

it("covers the full registry", () => expect(ids).toHaveLength(31));
for (const id of ids) it("keeps the survivor when closing either side of Taotie + " + id, async () => {
  for (const boss of [false, true]) {
    const f = arena();
    try {
      const survivor = await open(f, id, boss);
      try {
        const other = await open(f, id, !boss);
        other.close();
        await Promise.resolve();
        const lost = [...survivor.used].filter(([r]) => !f.gpu.live.has(r)).map(([r, at]) => r.constructor.name + " " + at);
        expect(lost, boss ? "film" : id).toEqual([]);
        expect(f.gpu.reloads).toBe(0);
      } finally { survivor.close(); }
    } finally { f.dispose(); }
    await Promise.resolve();
    expect(baseline(f), f.gpu.details().join(", ")).toEqual({ geometry: 0, material: 0, texture: 0, target: 0, programs: 0 });
  }
});
