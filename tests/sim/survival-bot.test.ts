import { describe, expect, it } from "vitest";
import { chooseWord, mobileArrows, runSurvival, shopCommand, survivalHeader } from "../../scripts/balance/survival-bot";
import { evaluate, matrix } from "../../scripts/balance/survival-gates";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { CHAN_NGUYEN, SIM } from "../../src/content/rules";
import { createLocal } from "../../src/local/index";
import { stockModel } from "../../src/sim/shop-ranks";
import { spawnBeast } from "../../src/sim/spawn";
import { applyCommand, createWorld, stepMatch } from "../../src/sim/world";

const options = { seed: 1, preset: "balanced", bot: "standard", policy: "stand" } as const;
const setup = () => {
  const world = createWorld(THANH_THACH_AI, 1, survivalHeader(options));
  const local = createLocal(0, THANH_THACH_AI, world.gPm, "survival");
  return { world, local };
};

describe("survival bot policies and gate accounting", () => {
  it("keeps the selected habit in the twin-pearl replay hash", () => {
    const header = survivalHeader({ ...options, arena: "open", habits: 1, habitOnly: "eye", swordKey2: "twin-pearl" });
    expect(header).toMatchObject({ habits: 1, habitOnly: "eye", swordKey2: "twin-pearl" });
    expect(createWorld(THANH_THACH_AI, header.seed, header).header.habitOnly).toBe("eye");
  });
  it.each([[150, "buy"], [1000, "place"]] as const)("spends %i Gold against actual ranked offers (%s)", (money, type) => {
    const header = survivalHeader({ ...options, shop: 2, stock: 2 });
    const world = createWorld(THANH_THACH_AI, header.seed, header);
    world.shop.stalls![0]!.ranks.fill("Epic");
    const wallet = world.economy.wallets[0]!;
    wallet.linhSa = money;
    const command = shopCommand(world, 0);
    expect(command).toMatchObject({ type, offer: expect.any(Number) });
    if (command?.type !== "place" && command?.type !== "buy") throw Error("Missing purchase");
    const item = stockModel(world, 0).items[command.offer!]!;
    expect(item.id).toBe(command.type === "place" ? command.mech : command.item);
    expect(item.state.available).toBe(true);
    applyCommand(world, command);
    expect(wallet.linhSa).toBe(money - item.price);
  });
  it("no-type never types, moves, spends or releases an ultimate", () => {
    const run = runSurvival({ ...options, bot: "no-type", policy: "no-type", maxTicks: 3600, minTicks: 3600 });
    expect(run.outcome).toBe("defeat");
    expect(run.stats.keys).toBe(0);
    expect(run.stats.movedTicks).toBe(0);
    expect(run.stats.ultimates).toBe(0);
    expect(run.economy.spent).toBe(0);
    expect(run.endWave).toBeLessThanOrEqual(3);
  });
  it("uses real keys, buys in prep, and never emits an invalid shop command", () => {
    let sawOffer = false;
    const run = runSurvival({ ...options, maxTicks: 3600 }, (world) => {
      if (world.cardOffer && !sawOffer) {
        sawOffer = true;
        expect(shopCommand(world, 0)).toBeUndefined();
      }
      return false;
    });
    expect(sawOffer).toBe(true);
    expect(run.stats.words).toBeGreaterThan(0);
    expect(run.stats.wrongKeys).toBeGreaterThan(0);
    expect(run.economy.spent).toBeGreaterThan(0);
    expect(run.stats.rejected).toEqual({});
    expect(run.stats.movedTicks).toBe(0);
  });
  it("types and dodges deterministically through the same hashes as a split profiler", () => {
    const moving = { ...options, seed: 2, policy: "mobile", maxTicks: 3600 } as const;
    const a = runSurvival(moving);
    const b = runSurvival({ ...moving, profileStep: true });
    expect(a.stats.movedTicks).toBeGreaterThan(0);
    expect(a.checkpoints).toEqual(b.checkpoints);
    expect(a.damage).toEqual(b.damage);
    expect(a.stats).toEqual(b.stats);
    expect(b.timing.reduce((sum, w) => sum + w.samples, 0)).toBe(3600);
  });
  it("selects a real unjammed kit entry, with slot 5 first when full", () => {
    const { world, local } = setup();
    stepMatch(world, local, [], [{ type: "start" }]);
    for (let i = 0; i < 310; i += 1) stepMatch(world, local, [], []);
    const live = world.words.live.filter((w) => w.kitSlot >= 0);
    expect(live.length).toBeGreaterThan(1);
    // Only this decision's inputs are arranged; hands still read real entries and kit slots.
    const first = live[0]!;
    const second = live[1]!;
    first.slot = 5;
    world.seats[0]!.chanNguyenPm = CHAN_NGUYEN.full * 1000;
    expect(chooseWord(world, 0)).toBe(first);
    first.jammed = true;
    expect(chooseWord(world, 0)).not.toBe(first);
    second.kind = "seal";
    expect(chooseWord(world, 0)).toBe(second);
  });
  it("moves away from a dense ring, and releases arrows after escaping", () => {
    const { world, local } = setup();
    expect(mobileArrows(world, local)).toBe(0);
    for (let i = 0; i < 4; i += 1) spawnBeast(world, "phong-lang", "A", { wave: 1, x: local.x + 2 * SIM.uPerM, z: local.z });
    expect(mobileArrows(world, local)).not.toBe(0);
    for (const b of world.beasts.list) if (b.alive) b.x = local.x + 10 * SIM.uPerM;
    expect(mobileArrows(world, local)).toBe(0);
  });
  it("shops only while open and stops buying a full pill stack", () => {
    const { world } = setup();
    world.economy.wallets[0]!.linhSa = 100;
    expect(shopCommand(world, 0)?.type).toBe("buy");
    for (let i = 0; i < 3; i += 1) applyCommand(world, { type: "buy", seat: 0, item: "hoi-xuan-dan" });
    world.economy.wallets[0]!.linhSa = 100;
    expect(shopCommand(world, 0)).toBeUndefined();
    world.phase = "wave";
    world.economy.wallets[0]!.linhSa = 10_000;
    expect(shopCommand(world, 0)).toBeUndefined();
  });
  it("never passes an empty matrix, and counts early deaths as zero HP for CB10", () => {
    expect(matrix()).toHaveLength(200);
    expect(evaluate([]).every((g) => !g.pass)).toBe(true);
    const run = runSurvival({ ...options, maxTicks: 600 });
    const lines = evaluate([{ ...run, outcome: "defeat", hp: 0, waveHp: [] }], 1);
    expect(lines.find((g) => g.id === "CB10 · Sinh lực đợt 6")).toMatchObject({ pass: false });
    expect(lines.find((g) => g.id === "CB9 · Cân bằng")).toMatchObject({ pass: false });
  });
});
