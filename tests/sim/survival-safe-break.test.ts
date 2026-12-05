import { describe, expect, it, vi } from "vitest";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { SURVIVAL } from "../../src/content/rules";
import { createLocal } from "../../src/local/index";
import { damagePlayer, strikePlayer } from "../../src/local/zones";
import { createWorld, stepMatch } from "../../src/sim/world";
import { spawnBeast } from "../../src/sim/spawn";
import { checkWaves, spawnMs } from "../../src/sim/waves";
import { mmToU, msToTicks, mulDiv } from "../../src/sim/fixed";
import { isBanQuyetLive } from "../../src/sim/words";
import { telegraph, strikeTelegraph } from "../../src/sim/telegraph";
import { survivalTelegraphDef } from "../../src/sim/survival-strike";
import { pushBeast } from "../../src/sim/survival-seek";
import * as rest from "../../src/sim/survival-rest";
import { testHeader } from "../local/fakes";

function setup(mode: "survival" | "heart" = "survival") {
  const header = testHeader({ seed: 80, mode, ...(mode === "survival" ? { arena: "open" as const } : {}),
    deck: ["apple", "birds", "cloud"].map(text => ({ wordId: text, text, group: "known" as const, mastery: 3, recalls: 3, assumed: true })),
    seats: [{ seat: 0, profile: { e: 60, a: 950, cv: 250 }, kPm: 1300 }] });
  const world = createWorld(THANH_THACH_AI, 80, header);
  const local = createLocal(0, world.stage, world.gPm, mode);
  if (world.cards) world.cards.seenWords.push(...header.deck.map(word => ({ seat: 0, wordId: word.wordId })));
  world.phase = "wave";
  world.waves.index = 4;
  world.waves.endedThrough = 3;
  world.waves.startedAt = 0;
  world.waves.groupsTotal = world.waves.groupsSpawned = 1;
  const beast = spawnBeast(world, "phong-lang", "A", { wave: 4, x: local.x, z: local.z - mmToU(20000) });
  world.tick = msToTicks(mulDiv(spawnMs(world, world.stage.waves[3]!.durationMs), SURVIVAL.spawn.durationStretchPm, 1000));
  return { world, local, beast };
}

describe("xa89 safe Survival rest", () => {
  it("seed 80 / 60 WPM: timed wave four keeps survivors stationary and HP safe, then resumes", () => {
    const { world, local, beast } = setup();
    checkWaves(world);
    expect(world.phase).toBe("break");
    expect(world.cardOffer).toBeDefined();
    const position = { x: beast.x, y: beast.y, z: beast.z };
    const hp = local.hp;
    const end = world.phaseEndsAt;
    // The card offer holds the timer, but must never expose the player to attacks.
    for (let i = 0; i < 120; i++) stepMatch(world, local, [], []);
    expect(world.phaseEndsAt).toBe(end + 120);
    expect({ x: beast.x, y: beast.y, z: beast.z }).toEqual(position);
    expect(local.hp).toBe(hp);
    if (world.cardOffer) stepMatch(world, local, [], [{ type: "card", seat: 0, pick: world.cardOffer.pick, choice: "pass" }]);
    while (world.tick < world.phaseEndsAt) {
      expect(isBanQuyetLive(world, 0)).toBe(false);
      stepMatch(world, local, [], []);
      expect({ x: beast.x, y: beast.y, z: beast.z }).toEqual(position);
      expect(local.hp).toBe(hp);
    }
    stepMatch(world, local, [], []);
    expect(world.phase).toBe("warning");
    expect(beast.alive).toBe(true);
    expect({ x: beast.x, z: beast.z }).not.toEqual({ x: position.x, z: position.z });
    while (world.phase === "warning") stepMatch(world, local, [], []);
    expect(world.waves.index).toBe(5);
    expect(beast.alive).toBe(true);
    expect(world.waves.liveByWave[4]).toBe(1);
  });

  it("reproduces unsafe movement and damage with the previous rest rule", () => {
    const legacy = vi.spyOn(rest, "survivalRest").mockReturnValue(false);
    try {
      const { world, local, beast } = setup();
      checkWaves(world);
      const z = beast.z, hp = local.hp;
      stepMatch(world, local, [], []);
      expect(world.phase).toBe("break");
      expect(beast.z).not.toBe(z);
      damagePlayer(local, 100, world);
      expect(local.hp).toBeLessThan(hp);
    } finally { legacy.mockRestore(); }
  });

  it("blocks delayed strikes, repeated damage and knockback during rest", () => {
    const { world, local, beast } = setup();
    const shot = telegraph(world, survivalTelegraphDef("thiet-giap-tru-ram"),
      { slot: beast.slot, serial: beast.serial }, { x: local.x, z: local.z - mmToU(1000) }, { x: local.x, z: local.z });
    strikeTelegraph(world, shot);
    world.events.endTick?.();
    checkWaves(world);
    const hp = local.hp, x = local.x, z = local.z;
    for (let i = 0; i < 60; i++) {
      damagePlayer(local, 100, world, world.tick - 1);
      strikePlayer(local, world, world.events.lastTick());
    }
    expect(local.hp).toBe(hp);
    expect({ x: local.x, z: local.z }).toEqual({ x, z });
    const bx = beast.x;
    pushBeast(world, beast, { x: bx - mmToU(1000), z: beast.z }, mmToU(3000));
    expect(beast.x).toBe(bx);
    world.phase = "warning";
    damagePlayer(local, 100, world);
    expect(local.hp).toBeLessThan(hp);
  });

  it("holds an in-flight enemy attack until the rest ends", () => {
    const { world, local, beast } = setup();
    const shot = telegraph(world, survivalTelegraphDef("nham-vien-throw-heart"),
      beast, { x: local.x, z: local.z }, { x: local.x, z: local.z });
    shot.strikeTick = world.tick + 1;
    beast.telegraph = shot.id;
    checkWaves(world);
    const hp = local.hp;
    for (let i = 0; i < 120; i++) {
      stepMatch(world, local, [], []);
      expect(local.hp).toBe(hp);
      expect(world.events.lastTick().some(e => e.type === "telegraph" && e.stage === "strike")).toBe(false);
    }
    expect(world.telegraphs.active.some(t => t.id === shot.id)).toBe(true);
    world.cardOffer = undefined;
    world.phase = "warning";
    world.phaseEndsAt = world.tick + 300;
    stepMatch(world, local, [], []);
    stepMatch(world, local, [], []);
    expect(local.hp).toBeLessThan(hp);
  });

  it("does not make a heart-mode break invulnerable", () => {
    const { world, local } = setup("heart");
    world.phase = "break";
    const hp = local.hp;
    damagePlayer(local, 100, world);
    expect(local.hp).toBeLessThan(hp);
  });
});

