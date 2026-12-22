import { expect, it } from "vitest";
import { emitCast } from "../../src/sim/cast";
import { hashWorldHex } from "../../src/sim/hash";
import { stepSkills } from "../../src/sim/skills";
import { isBanQuyetLive, slotEntry, stepWords, typeKey } from "../../src/sim/words";
import { applyCommand, createWorld } from "../../src/sim/world";
import { addBeast, advance, at, castOf, testHeader, THANH_THACH_AI } from "./combat-fixture";

function run(skillMode: "slots" | "talisman") {
  const header = { ...testHeader({ mode: "survival", seed: 28, kPm: 1000 }), skillMode };
  const world = createWorld(THANH_THACH_AI, header.seed, header);
  world.phase = "wave";
  const origin = at(0, 0), aim = at(0, -6);
  const target = addBeast(world, "phong-lang");
  target.hp = target.hpMax = 1_000_000;
  const seat = world.seats[0]!;
  const talisman = skillMode === "talisman";

  // Start at the resolved-word boundary so different deals use identical inputs.
  for (let i = 1; i <= 20; i++) {
    advance(world, 60, [stepSkills]);
    emitCast(world, castOf(world, 1, {
      actionId: world.casts.nextAction[0]!++, wordId: "clean-" + i,
      quality: i % 2 ? "flash" : "perfect", origin, aim,
    }));
    expect(world.casts.resolved).toBe(i);
    expect(seat.chanNguyenPm).toBe(talisman ? 0 : i * 5000);
    if (talisman) expect(world.talismans?.pityHalf).toBe(i * 2);
  }
  stepWords(world);
  expect(isBanQuyetLive(world, 0)).toBe(true);
  const fifth = slotEntry(world, 0, 5)!;
  if (talisman) {
    expect(fifth.kitSlot).toBe(-1);
    expect(world.casts.prepared[0]).toBeNull();
  } else {
    expect(fifth.kitSlot).toBeGreaterThanOrEqual(0);
    for (const letter of fifth.text) {
      typeKey(world, { type: "key", seat: 0, letter: letter.charCodeAt(0) - 97, ms: world.tick * 16, origin, aim });
      world.tick += 4;
    }
    expect(world.casts.prepared[0]?.slot).toBe(5);
  }
  world.events.drain();
  applyCommand(world, { type: "ultimate", seat: 0, origin, aim });
  const events = world.events.drain();
  const casts = events.filter(e => e.type === "cast");
  const volleys = world.skills.strikes.filter(s => s.source === "slot5");
  expect(world.casts.prepared[0]).toBeNull();
  if (talisman) {
    expect(casts).toHaveLength(0);
    expect(volleys).toHaveLength(0);
    expect(events.some(e => e.type === "skill-fx" && e.stage === "ultimate")).toBe(false);
    expect(seat.chanNguyenPm).toBe(0);
    expect(world.talismans?.pityHalf).toBe(40);
  } else {
    expect(casts).toMatchObject([{ slot: 5, state: "resolved" }]);
    expect(volleys).toHaveLength(3);
    expect(seat.chanNguyenPm).toBeLessThan(100_000);
  }
  return { hash: hashWorldHex(world), events };
}

it("charges only drop pity in talisman mode and releases slot 5 in slots mode for the same clean casts", () => {
  for (const mode of ["talisman", "slots"] as const) expect(run(mode)).toEqual(run(mode));
});
