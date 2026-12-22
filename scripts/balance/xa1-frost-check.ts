/** Twelve stationary beasts in three groups across 10 m, one genuine resolveCast per fresh world. No dev commands. */
import { survivalHeader } from "./survival-bot";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { FROST_LANCE } from "../../src/content/data/frost-lance";
import type { Slot4Choice } from "../../src/content/types";
import { mmToU } from "../../src/sim/fixed";
import { resolveCast } from "../../src/sim/skills";
import { spawnBeast } from "../../src/sim/spawn";
import { createWorld, step } from "../../src/sim/world";
import { testHeader } from "../../tests/local/fakes";
import { castOf } from "../../tests/sim/combat-fixture";

const base = { seed: 1, preset: "balanced", bot: "standard", policy: "stand" } as const;
const centre = { x: 0, z: mmToU(-8000) };
// Three groups of four, centred at (-5,-6), (0,-9), (5,-6) m; identical for every skill/mode.
const offsets = [[-5500, -6500], [-4500, -6500], [-5500, -5500], [-4500, -5500],
  [-500, -9500], [500, -9500], [-500, -8500], [500, -8500],
  [4500, -6500], [5500, -6500], [4500, -5500], [5500, -5500]] as const;
const layouts = [{ name: "three-clusters", offsets }, { name: "heart-lane", offsets: Array.from({length:10}, (_,i) => [0, -6000 - Math.round(i * 10000 / 9)] as const) }];
/** Same layout, seed and 760-tick loop, measured on the retired five-fall Frost Lance before the ice meteor rain (22/12/2026). */
const FIVE_FALL_SURVIVAL = 1231;
const rows: { layout: string; mode: string; slot4: Slot4Choice; damage: number; ticks: number; ended: boolean; survivors: number }[] = [];
let passed = true;
for (const layout of layouts) for (const mode of ["heart", "survival"] as const) {
  if (layout.name === "heart-lane" && mode !== "heart") continue;
  for (const slot4 of ["lac-kiem-tran", "nguyet-nhan-lien-hoan", "frost-lance"] as const satisfies readonly Slot4Choice[]) {
    const header = mode === "heart" ? { ...testHeader(), seed: base.seed } : survivalHeader(base);
    const world = createWorld(THANH_THACH_AI, base.seed, header);
    world.phaseEndsAt = -1;
    const beasts = layout.offsets.map(([x, z], i) => spawnBeast(world, "nham-vien", "A", { wave: 1, cluster: Math.floor(i / 4), x: mmToU(x), z: mmToU(z) }));
    const start = beasts.map(b => ({ x: b.x, z: b.z, hp: b.hp }));
    world.seats[0]!.loadout = { guard: "ward", tamPhap: "kiem-tam", ...(slot4 === "lac-kiem-tran" ? {} : { slot4 }) };
    if (!resolveCast(world, castOf(world, 4, { aim: centre, actionId: 1001, quality: "good" }))) throw new Error("cast rejected: " + mode + "/" + slot4);
    let ended = false, ticks = 0, frostEnd = false;
    for (; ticks < 760; ticks++) {
      step(world, []);
      const events = world.events.drain();
      frostEnd ||= events.some(e => e.type === "skill-fx" && e.stage === "frost-end");
      beasts.forEach((b, i) => { if (b.alive) { b.x = start[i]!.x; b.z = start[i]!.z; } });
      if (world.beasts.list.some(b => b.alive && b.wave > 1) || world.beasts.list.filter(b => b.alive).length !== beasts.filter(b => b.alive).length) throw new Error("unexpected spawns");
      ended = slot4 === "frost-lance" ? frostEnd && world.skills.frostLances?.length === 0
        : slot4 === "nguyet-nhan-lien-hoan" ? !world.skills.crescents?.length
        : world.skills.zones.length === 0 && !world.skills.strikes.some(s => s.kind === "zone");
      if (ended) break;
    }
    rows.push({ layout: layout.name, mode, slot4, damage: beasts.reduce((sum, b, i) => sum + start[i]!.hp - b.hp, 0), ticks: ticks + 1, ended, survivors: beasts.filter(b => b.alive).length });
  }
}
for (const layout of layouts) for (const mode of ["heart", "survival"] as const) {
  if (layout.name === "heart-lane" && mode !== "heart") continue;
  const damage = (slot4: Slot4Choice) => rows.find(r => r.layout === layout.name && r.mode === mode && r.slot4 === slot4)!.damage;
  const frost = damage("frost-lance");
  if (mode === "heart") {
    const ratio = frost / damage("nguyet-nhan-lien-hoan") * 100;
    passed &&= ratio >= 70 && ratio <= 110;
    console.log(layout.name + "/heart Frost/Crescent: " + ratio.toFixed(2) + "% (70–110)");
  } else {
    // Survival: the Crescent's wide sweeps deal 0 to this pinned layout, so the five-fall Frost it replaced is the yardstick.
    const ratio = frost / FIVE_FALL_SURVIVAL * 100;
    passed &&= ratio >= 85 && ratio <= 115;
    console.log(layout.name + "/survival Frost/five-fall Frost (" + FIVE_FALL_SURVIVAL + "): " + ratio.toFixed(2) + "% (85–115); Frost/Lạc Kiếm Trận: "
      + (frost / damage("lac-kiem-tran") * 100).toFixed(2) + "% (information)");
  }
}
console.log(JSON.stringify({ seed: base.seed, species: "nham-vien", layoutMm: offsets, clusters: [0, 1, 2], effect: FROST_LANCE.effect, rows }, null, 2));
if (!passed || rows.some(r => !r.ended)) process.exitCode = 1;
