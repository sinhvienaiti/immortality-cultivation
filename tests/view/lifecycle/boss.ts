import { beforeAll, expect, vi } from "vitest";
import type { BossPresentationId } from "../../../src/content/boss-assets";
import { createActors } from "../../../src/view/actors";
import type { BossModel } from "../../../src/view/boss-model";
import { makeWorld } from "../../sim/combat-fixture";
import { exits } from "./exit";

// A GLB can finish after teardown without ever reaching the GPU. Check the
// actual model handoff too, even for the five rigs with no shader warmup.
let releases: number[] = [];
function watch<T extends BossModel>(model: T): T {
  const counts = releases, index = counts.push(0) - 1, dispose = model.dispose.bind(model);
  model.dispose = () => { counts[index]!++; dispose(); };
  return model;
}
beforeAll(async () => {
  const rigs = await import("../../../src/view/boss-model");
  const load = rigs.loadBossModel;
  vi.spyOn(rigs, "loadBossModel").mockImplementation(async (...args) => watch(await load(...args)));
});

export function bossExit(id: BossPresentationId) {
  if (id === "xiangliu") beforeAll(async () => {
    const xl = await import("../../../src/view/xiangliu-boss");
    const load = xl.loadXiangliuModel;
    vi.spyOn(xl, "loadXiangliuModel").mockImplementation(async (...args) => watch(await load(...args)));
  });
  exits(id, f => {
    releases = [];
    const actors = createActors(f.renderer, { capacity: 8, hitReactions: false, mode: "procedural" });
    actors.setBossModel(id);
    const ready = actors.preloadBoss!(makeWorld().world, id === "taotie" ? "taotie" : "tuong-lieu");
    return {
      ready,
      close() { f.stage.dispose(); actors.dispose(); },
      verify() { expect(releases, id + " body").toEqual([1]); },
    };
  });
}
