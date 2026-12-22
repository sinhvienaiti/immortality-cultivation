// xa87: rebaseline after the approved 6 m -> 11 m radius in 0c5514c; see ../xa87-evidence.md.
/** 602: opt-in fan geometry, placement, movement and replay contracts. */
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { BEASTS } from "../../src/content/data/beasts";
import { BOSSES } from "../../src/content/data/boss";
import { stepBeasts } from "../../src/sim/beasts";
import { stepBoss } from "../../src/sim/boss";
import { stepBeastAttacks } from "../../src/sim/pressure";
import { telegraph, telegraphDef } from "../../src/sim/telegraph";
import { groundPoint, onField } from "../../src/sim/skills";
import { sampleRoute } from "../../src/sim/twin-pearl";
import { cleanseNode } from "../../src/sim/formation";
import { fanGateMarkdown, key } from "../../scripts/balance/survival-gates";
import { FAN_ARENA } from "../../src/content/fan-arena";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { FIELD, SURVIVAL } from "../../src/content/rules";
import type { ReplayHeader } from "../../src/content/types";
import { arenaSpawnPoints, clampToArena, insideArena } from "../../src/sim/arena";
import { blockedCells, cellAt, gridGeometry } from "../../src/sim/field";
import { dist2, mmToU } from "../../src/sim/fixed";
import { HASH_SKIP, hashLocalHex, hashWorldHex, hashedFloats } from "../../src/sim/hash";
import { createWorld, runLog, step } from "../../src/sim/world";
import { insideField } from "../../src/sim/beasts";
import { spawnBeast } from "../../src/sim/spawn";
import { clampToPlayfield, selectSurvivalSpawn } from "../../src/sim/survival-spawn";
import { createMatchRunner, rebuild, stageOf } from "../../src/app/match";
import { createReplayHeader, loadMatch, matchRulesHash, optionsFromUrl, type MatchRequest } from "../../src/app/app";
import { createLocal, moveBody, resolveBody, startDash, stepMove } from "../../src/local/player";
import { createNavGrid, findPath } from "../../src/local/nav";
import { survivalHeader } from "../../scripts/balance/survival-bot";
import { testHeader } from "../local/fakes";
import { coldDeck } from "../typing/world-fixture";

const header = (extra: Partial<ReplayHeader> = {}) => testHeader({ mode: "survival", arena: "fan", deck: coldDeck(), ...extra });
const setup = (h = header()) => createWorld(stage, h.seed, h);
const group = { species: "phong-lang", gate: "A", count: 7, cluster: true } as const;
const u = mmToU;
const request: MatchRequest = { seed: 1, mode: "survival", arena: "fan", stage, preset: "balanced", pacing: true, loadout: { guard: "ward", tamPhap: "kiem-tam" }, profile: { e: 35, a: 950, cv: 250 }, records: [], level: 2, dueCount: 0, nowMs: 0 };

describe("602 fan arena", () => {
  it("blocks outside cells only when requested; legacy option is byte-identical", () => {
    const fan = stageOf(header());
    const g = gridGeometry(fan);
    const blocked = blockedCells(fan, 0, { lane: false, pillars: false, arena: "fan" });
    for (const [x, z, expected] of [[0, -30000, 0], [18000, -19000, 1], [0, -43000, 1], [0, -16000, 1], [0, -18000, 0]] as const) {
      expect(blocked[cellAt(g, u(x), u(z))]).toBe(expected);
    }
    expect(blockedCells(stage, 400, { lane: false })).toEqual(blockedCells(stage, 400, { lane: false, arena: undefined }));
    expect(createNavGrid(fan, true).blocked).toEqual(blockedCells(fan, 400, { lane: false, pillars: false, arena: "fan" }));
  });

  it("uses the measured native table: 8 arc + 3 left + 3 right", () => {
    const points = arenaSpawnPoints();
    expect([points.arc.length, points.left.length, points.right.length]).toEqual([8, 3, 3]);
    // Rounded mm from 595, after subtracting 10 450 mm from measured z.
    const native = [
      [-20029, -29563], [-15730, -34953], [-10034, -38837], [-3447, -40869],
      [3447, -40869], [10034, -38837], [15730, -34953], [20029, -29563],
      [-5007, -20891], [-10014, -23782], [-15021, -26673],
      [5007, -20891], [10014, -23782], [15021, -26673],
    ];
    expect([...FAN_ARENA.spawns.arc, ...FAN_ARENA.spawns.left, ...FAN_ARENA.spawns.right]).toEqual(native.map(([xMm, zMm]) => ({ xMm, zMm })));
    for (const p of [...points.arc, ...points.left, ...points.right]) expect(insideArena(p.x, p.z)).toBe(true);
  });

  it("clamps integer coordinates by angle and radius, including the 500 mm rear margin", () => {
    for (let x = -30000; x <= 30000; x += 1573) for (let z = -50000; z <= 5000; z += 2213) {
      const p = clampToArena(u(x), u(z));
      expect(insideArena(p.x, p.z)).toBe(true);
      expect(clampToArena(p.x, p.z)).toEqual(p);
      expect(Number.isSafeInteger(p.x) && Number.isSafeInteger(p.z)).toBe(true);
    }
    expect(insideArena(0, u(-17500))).toBe(true);
    expect(insideArena(0, u(-17499))).toBe(false);
    expect(clampToArena(0, u(-50000))).toEqual({ x: 0, z: u(-41127) });
  });

  it("is seeded, preserves group size and weights arc:wall about 2:1", () => {
    const a = setup(), b = setup();
    let walls = 0;
    for (let i = 0; i < 600; i += 1) {
      const p = selectSurvivalSpawn(a, group);
      expect(selectSurvivalSpawn(b, group)).toEqual(p);
      expect(p.points).toHaveLength(group.count);
      for (const at of p.points) expect(insideArena(at.x, at.z)).toBe(true);
      if (p.source === "wall") walls += 1;
    }
    expect(walls).toBeGreaterThan(160);
    expect(walls).toBeLessThan(240);
    expect(hashedFloats(a, HASH_SKIP)).toEqual([]);
  });

  it("filters against every hero after clamping each member, including sky and hoa-nha", () => {
    const w = setup(header({ seats: [...header().seats, { ...header().seats[0]!, seat: 1 }] }));
    w.heroes![0] = { x: u(-10000), z: u(-27000) };
    w.heroes![1] = { x: u(10000), z: u(-27000) };
    for (let i = 0; i < 200; i += 1) {
      const p = selectSurvivalSpawn(w, { ...group, gate: i % 2 ? "sky" : "B", species: i % 2 ? "hoa-nha" : "phong-lang" });
      for (const at of p.points) for (const hero of w.heroes!) expect(dist2(at.x, at.z, hero.x, hero.z)).toBeGreaterThanOrEqual(u(SURVIVAL.spawn.minDistMm) * u(SURVIVAL.spawn.minDistMm));
    }
  });

  it("falls back from unavailable walls, then to the farthest arc without dropping members", () => {
    const pts = arenaSpawnPoints();
    const h = header();
    const heroes = [...pts.left, ...pts.right, ...pts.arc];
    const w = setup({ ...h, seats: heroes.map((_, i) => ({ ...h.seats[0]!, seat: i })) });
    w.heroes!.splice(0, w.heroes!.length, ...heroes);
    const p = selectSurvivalSpawn(w, group);
    expect(p.fallback).toBe(true);
    expect(p.source).toBe("arc");
    expect(p.points).toHaveLength(group.count);
    const nearest = (at: { x: number; z: number }) => Math.min(...w.heroes!.map(h => dist2(at.x, at.z, h.x, h.z)));
    expect(nearest(p)).toBe(Math.max(...pts.arc.map(nearest)));
    expect(p.points.every(p => insideArena(p.x, p.z))).toBe(true);
    const wallsOnly = setup();
    wallsOnly.heroes!.splice(0, 1, ...pts.left, ...pts.right);
    for (let i = 0; i < 80; i += 1) expect(selectSurvivalSpawn(wallsOnly, { ...group, count: 1 }).source).toBe("arc");
  });

  it("takes wall beasts into the field toward the nearest hero for 600 ticks", () => {
    const points = arenaSpawnPoints();
    for (const at of [...points.left, ...points.right]) {
      const w = setup();
      const b = spawnBeast(w, "phong-lang", "A", { wave: 1, x: at.x, z: at.z });
      const hero = w.heroes![0]!;
      const before = dist2(b.x, b.z, hero.x, hero.z);
      for (let tick = 0; tick < 600; tick += 1) {
        step(w);
        expect(insideArena(b.x, b.z)).toBe(true);
        expect(w.field.blocked[cellAt(w.field, b.x, b.z)]).toBe(0);
        if (tick === 59) expect(dist2(b.x, b.z, hero.x, hero.z)).toBeLessThan(before);
      }
      expect(dist2(b.x, b.z, hero.x, hero.z)).toBeLessThan(u(3000) * u(3000));
    }
  });

  it("keeps flying, retreating, elite, general and boss bodies inside for 600 ticks", () => {
    const w = setup();
    const points = arenaSpawnPoints();
    const species = ["thach-thu", "phong-lang", "hoa-nha", "nham-vien", "thiet-giap-tru", "lang-dau-dan", "thiet-boi-lang-vuong"] as const;
    for (let i = 0; i < species.length; i += 1) {
      const p = [...points.left, ...points.right, points.arc[0]!][i]!;
      spawnBeast(w, species[i]!, "A", { wave: 1, x: p.x, z: p.z, elite: "cuong", general: species[i] === "lang-dau-dan" });
    }
    for (let i = 0; i < 600; i += 1) {
      step(w);
      for (const b of w.beasts.list) if (b.alive) expect(insideArena(b.x, b.z)).toBe(true);
    }
    expect(hashedFloats(w, HASH_SKIP)).toEqual([]);
  });

  it("bounds arrows, right-click paths, dash, pushes and explicit spawn/loot points", () => {
    const w = setup(), s = w.stage, local = createLocal(0, s, w.gPm, "survival");
    for (const mask of [8, 1, 4, 2]) {
      local.arrows = mask;
      for (let tick = 0; tick < 400; tick += 1) { local.tick += 1; stepMove(local, s, true); expect(insideArena(local.x, local.z)).toBe(true); }
    }
    for (const at of [{ x: u(60000), z: u(30000) }, { x: u(-60000), z: u(-60000) }]) {
      moveBody(local, s, at.x, at.z, true);
      expect(insideArena(local.x, local.z)).toBe(true);
      resolveBody(s, at.x, at.z, local, true);
      expect(insideArena(local.x, local.z)).toBe(true);
      local.facingX = 1000; local.facingZ = 1000; startDash(local);
      for (let i = 0; i < 20; i += 1) { local.tick += 1; stepMove(local, s, true); expect(insideArena(local.x, local.z)).toBe(true); }
      for (const p of findPath(createNavGrid(s, true), local, at)) expect(insideArena(p.x, p.z)).toBe(true);
      const bounded = insideField(w, at.x, at.z);
      expect(insideArena(bounded.x, bounded.z)).toBe(true);
      const loot = clampToPlayfield(w, at.x, at.z);
      expect(insideArena(loot.x, loot.z)).toBe(true);
      const b = spawnBeast(w, "thiet-boi-lang-vuong", "B", { wave: 1, x: at.x, z: at.z });
      expect(insideArena(b.x, b.z)).toBe(true);
    }
  });

  it("settles a melee ring clipped by the fan and seeks the nearest of two heroes", () => {
    const w = setup(header({ seats: [header().seats[0]!, { ...header().seats[0]!, seat: 1 }] }));
    w.heroes![1] = { x: u(10000), z: u(-28000) };
    const b = spawnBeast(w, "phong-lang", "A", { wave: 1, x: u(10500), z: u(-32000) });
    for (let i = 0; i < 300; i += 1) { w.tick = i; stepBeasts(w); }
    expect(w.survival!.claims[b.slot]!.hero).toBe(1);
    expect(dist2(b.x, b.z, w.heroes![1]!.x, w.heroes![1]!.z)).toBeLessThan(u(2000) * u(2000));
    expect(b.mode).toBe("bite");
    const edge = setup();
    const bite = spawnBeast(edge, "phong-lang", "A", { wave: 1, x: u(1000), z: u(-18000) });
    let settled = false;
    for (let i = 0; i < 300; i += 1) { edge.tick = i; stepBeasts(edge); if (bite.mode === "bite") settled = true; }
    expect(settled).toBe(true);
    expect(insideArena(bite.x, bite.z)).toBe(true);
  });

  it("bounds ram/boss strike destinations, ground aims, sampled chi routes and formation pushes", () => {
    for (const species of ["thiet-giap-tru", "thiet-boi-lang-vuong"] as const) {
      const w = setup();
      const b = spawnBeast(w, species, "A", { wave: 1, x: u(3000), z: u(-24000) });
      const id = species === "thiet-giap-tru" ? BEASTS[species].act!.heartAttack! : BOSSES[species].bossAct!.charge;
      const t = telegraph(w, telegraphDef(id), { slot: b.slot, serial: b.serial }, b, { x: u(40000), z: u(20000) });
      b.telegraph = t.id; w.tick = t.strikeTick;
      if (b.boss) { w.boss.beast = { slot: b.slot, serial: b.serial }; w.boss.phase = 2; stepBoss(w); }
      else stepBeastAttacks(w);
      expect(insideArena(b.x, b.z)).toBe(true);
    }
    const w = setup();
    const outside = { x: u(20000), z: u(-18000) };
    expect(onField(w, outside)).toBe(false);
    const aim = groundPoint(w, outside, w.heroes![0]!, u(30000), u(2000))!;
    expect(insideArena(aim.x, aim.z)).toBe(true);
    const route = sampleRoute([0, u(-18000), u(30000), u(-10000), 0, u(-50000)], 1, stage.field, "fan");
    expect(route.sx.length).toBeGreaterThan(10);
    for (let i = 0; i < route.sx.length; i += 1) expect(insideArena(route.sx[i]!, route.sz[i]!)).toBe(true);
    const b = spawnBeast(w, "phong-lang", "A", { wave: 1, x: 0, z: u(-17500) });
    const node = w.formation.nodes[0]!;
    node.on = false; node.capturedBy = { slot: b.slot, serial: b.serial };
    expect(cleanseNode(w, node.id)).toBe(true);
    expect(insideArena(b.x, b.z)).toBe(true);
  });

  it("reports incomplete gate matrices honestly and keeps fan keys separate", () => {
    const text = fanGateMarkdown([], [], [], [], 4, 0);
    expect(text).toContain("Sân cũ 0/200; quạt 0/200");
    expect(text).toContain("CB1");
    expect(text).toContain("CB9");
    expect(text).toContain("CB10");
    expect(text).not.toContain("· PASS");
    const options = { seed: 1, preset: "balanced", bot: "standard", policy: "stand" } as const;
    expect(key({ ...options, arena: "fan" })).not.toBe(key(options));
  });

  it.each([undefined, "slots", "talisman"] as const)("replays live/runLog/rebuild identically for %s", skillMode => {
    const h = header({ skillMode });
    const live = createMatchRunner(h);
    live.send({ type: "start" });
    for (let tick = 0; tick < 600; tick += 1) {
      if (tick % 100 === 0) live.input({ type: "arrows", mask: [1, 8, 4, 2][Math.floor(tick / 100) % 4]! });
      live.tick();
    }
    const copy = rebuild(h, live.log, 600, false), replay = runLog(h, live.log, 600);
    expect(copy.hashes()).toEqual(live.hashes());
    expect({ world: hashWorldHex(replay.world), local: hashLocalHex(replay.local) }).toEqual(live.hashes());
    expect(live.world.arena).toBe("fan");
    expect(live.stage.arena).toBe("fan");
    expect(hashedFloats(live.world, HASH_SKIP)).toEqual([]);
  });

  it("rejects fan without survival at all header entry points", () => {
    const invalid = header({ mode: "heart" });
    const error = "match: arena fan needs survival";
    expect(() => stageOf(invalid)).toThrow(error);
    expect(() => createMatchRunner(invalid, stage)).toThrow(error);
    expect(() => loadMatch({ ...request, mode: "heart" })).toThrow(error);
    expect(() => createReplayHeader({ ...request, mode: undefined }, [], 0, 1000, "hash")).toThrow(error);
  });

  // Tickets 612/614/614b/622 change the talisman rules digest; xa90 also changes the shared skill table and both header pins.
  it("pins xa166 no-flag header JSON and isolates the arena rules table", () => {
    for (const [skillMode, sha] of [[undefined, "6891ba09a1acb05a2caf1b5507660022ba5ca83d4820192184a969561967a59b"], ["slots", "6891ba09a1acb05a2caf1b5507660022ba5ca83d4820192184a969561967a59b"], ["talisman", "8a3c9d2db1be3946410c2f4b6d6d574786c582c14187aa9bfd55d212a2be20d0"]] as const) {
      const h = survivalHeader({ seed: 1, preset: "balanced", bot: "standard", policy: "stand", skillMode });
      expect(createHash("sha256").update(JSON.stringify(h)).digest("hex")).toBe(sha);
      expect(Object.hasOwn(setup(h), "arena")).toBe(false);
      expect(matchRulesHash(stage, { mode: "survival", skillMode, arena: "fan" })).not.toBe(h.rulesHash);
    }
    expect(matchRulesHash(stage)).toBe(matchRulesHash(stage, { arena: undefined }));
    expect(optionsFromUrl("?mode=survival&arena=fan", true).arena).toBe("fan");
    expect(optionsFromUrl("?mode=survival&arena=fan", false).arena).toBe("fan");
    expect(optionsFromUrl("?arena=fan", true).arena).toBeUndefined();
    expect(createReplayHeader(request, [], 0, 1000, "hash").arena).toBe("fan");
    expect(FIELD.cellMm).toBe(500);
  });
});
