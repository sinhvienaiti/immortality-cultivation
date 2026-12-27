import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { it, expect } from "vitest";
import { createLoop } from "../../src/app/loop";
import { createMatchRunner, replayCheck } from "../../src/app/match";
import { checkTick } from "../../scripts/fuzz/guards";
import type { LocalInput } from "../../src/content/types";
import { planMovement, play, scenario } from "../../scripts/fuzz/match";
import { spawnBeast } from "../../src/sim/spawn";
import { mmToU } from "../../src/sim/fixed";
import { testHeader } from "../local/fakes";

it("checks 40 seeded matches with saved inputs and world/local replay hashes", async () => {
  // Short two-wave stages, both hunts, team play, cards, paths and talismans.
  const sample = [
    101, 356, 327, 50, 471, 176, 131, 52, 391, 42,
    154, 104, 174, 160, 394, 390, 364, 378, 333, 144,
    153, 225, 412, 807, 1807, 1096, 2060, 669, 1169, 1117,
    1821, 1641, 964, 784, 1778, 783, 2013, 1951, 22, 2208,
  ];
  expect(new Set(sample).size).toBe(40);
  // One native runner keeps the simulation hot for both disjoint batches.
  // Preserve both order/length checks, including any extra lines at the end.
  const batches = [0, 1].map(lane => sample.filter((_, i) => i % 2 === lane));
  const { stdout } = await promisify(execFile)(process.execPath,
    ["--import", "tsx", "scripts/fuzz/match.ts", "--indices", ...batches.flat().map(String)],
    { encoding: "utf8" });
  const all = stdout.trim().split("\n").map(line => JSON.parse(line) as ReturnType<typeof play>);
  for (const [lane, indices] of batches.entries()) {
    const rows = lane === 0 ? all.slice(0, indices.length) : all.slice(batches[0]!.length);
    expect(rows.map(row => row.index)).toEqual(indices);
    for (const row of rows) {
      expect(row.end).not.toBe("quit");
      expect(row.ticks).toBeGreaterThan(0);
      expect(row.noise / row.total).toBeGreaterThanOrEqual(.05);
      expect(row.noise / row.total).toBeLessThanOrEqual(.30);
      expect(row.hash.split("/")).toHaveLength(row.seats + 1);
    }
  }
});

it("injects noise even before an early retreat", () => {
  const row = play(scenario(1263), "scripts/fuzz/retreat-" + process.pid + ".json");
  expect(row.end).toBe("quit");
  expect(row.noise / row.total).toBeGreaterThanOrEqual(.05);
});

it("pauses the app clock mid-wave, resumes and retreats without accepting more input", () => {
  const runner = createMatchRunner(scenario(12).h);
  let fire!: (now:number) => void;
  const loop = createLoop({ step: () => runner.tick(), frame() {} }, {
    scheduler: { request(cb) { fire = cb; return 1; }, cancel() {} },
    onError(e) { throw e; },
  });
  runner.send({type:"start"});
  loop.start();
  try {
    fire(0);
    let time = 0;
    while (runner.world.phase !== "wave" && time < 20_000) fire(time += 50);
    expect(runner.world.phase).toBe("wave");
    const tick = runner.world.tick, before = runner.hashes();
    loop.setPaused(true);
    fire(time += 5000);
    fire(time += 1000);
    expect(runner.world.tick).toBe(tick);
    expect(runner.hashes()).toEqual(before);
    loop.setPaused(false);
    fire(time += 17);
    expect(runner.world.tick).toBe(tick + 1);
    runner.stop();
    expect(runner.send({type:"continue"})).toBe(false);
    fire(time += 50);
    expect(runner.world.tick).toBe(tick + 1);
    expect(replayCheck(runner).same).toBe(true);
  } finally { loop.stop(); }
});

it("detects injected debt, nonfinite movement and a beast escaping the field", () => {
  const { world:w, local:l } = createMatchRunner(testHeader({mode:"survival"}));
  const b = spawnBeast(w,"thiet-giap-tru","A",{wave:1,x:0,z:0});
  const verify = () => checkTick(w,[l]);
  verify();
  const wallet = w.economy.wallets[0]!, gold = wallet.linhSa;
  wallet.linhSa = -1;
  expect(verify).toThrow("gold");
  wallet.linhSa = gold;
  const speed = b.speedPm;
  b.speedPm = NaN;
  expect(verify).toThrow("beast NaN");
  b.speedPm = speed;
  b.z = mmToU(w.stage.field.minZMm)-1;
  expect(verify).toThrow("outside");
});

// #1552: a mobile hand can strand itself far from the only beast biting the heart.
it("sends the stranded hand home after one minute without a kill", () => {
  const { world, local } = createMatchRunner(scenario(1552).h);
  expect(world.survival).toBeFalsy();
  local.x = mmToU(15000);
  local.z = -mmToU(30000);
  spawnBeast(world, "thach-thu", "A", { wave: 1, x: 0, z: 0 });
  const inputs: LocalInput[] = [];
  world.tick = 3600;
  planMovement(world, local, 0, inputs);
  expect(inputs).toContainEqual({ type: "move-to", point: { x: 0, z: 0 } });
});

it("returns to defend the heart when a wave stops progressing", () => {
  const row = play(scenario(1552), "scripts/fuzz/heart-" + process.pid + ".json");
  expect(row.end).not.toBe("quit");
  expect(row.active).toBeLessThanOrEqual(90_000);
});
