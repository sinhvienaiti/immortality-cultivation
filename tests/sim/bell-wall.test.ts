/** Round 15b (owner, 26/12/2026): foes are stopped outside the standing Heaven Bell and strike it; the hero loses nothing until it breaks; its ending begins at its minute or when its armour is gone. */
import { describe, expect, it } from "vitest";
import { BURST_AT, END_AT, LAND, SIZE, STAND, tickOf } from "../../src/content/data/bell-clock";
import type { BeastState, SkillSet, World } from "../../src/content/types";
import { createLocal } from "../../src/local/player";
import { BELL_SCALE, BELL_WALL } from "../../src/content/data/heaven-bell";
import { bellStrain } from "../../src/sim/bell-wall";
import { slotEntry } from "../../src/sim/words";
import { banQuyetView } from "../../src/ui/ban-quyet";
import { Side } from "../../src/view/skills/forge/bell/heaven-bell-forms-shape";
import { bellGuards, bellUntil } from "../../src/sim/wards";
import { applyCommand, step, stepMatch } from "../../src/sim/world";
import { clampToArena, insideArena } from "../../src/sim/arena";

import { addBeast, at, castOf, makeWorld, THANH_THACH_AI } from "./combat-fixture";

const M = 60_000, FOOT = 5.911, BODY: Record<string, number> = { "thach-thu": .35, "phong-lang": .5, "hoa-nha": .5, "thiet-giap-tru": .8 };
const skills: SkillSet = ["nguyet-nhan-lien-hoan", "hoi-kiem-ho-than", "frost-lance", "chuong-ho-the"];
function setup(seats = 1, seed?: number) {
  const match = makeWorld({ mode: "survival", skills, seats, stage: { ...THANH_THACH_AI, arena: "open" }, ...(seed ? { seed } : {}) }), { world } = match; Object.assign(world, { arena: "open" });
  world.heroes!.forEach((h, i) => Object.assign(h, at(i * 12, 0)));
  const local = createLocal(0, world.stage, world.gPm, "survival"); local.x = local.z = 0;
  return { ...match, local };
}
function cast(world: World, seat = 0) {
  world.seats[seat]!.chanNguyenPm = 100_000; world.casts.prepared[seat] = castOf(world, 5, { seat });
  applyCommand(world, { type: "ultimate", seat, origin: at(0, 0), aim: null }); expect(world.casts.prepared[seat]).toBeNull();
}
const far = (b: BeastState, h: { x: number; z: number }) => Math.hypot(b.x - h.x, b.z - h.z) / M;
const tough = (b: BeastState) => { b.hp = b.hpMax = 100_000_000; return b; };
/** Its armour is found by bots; here it holds until the test breaks it. */
const strong = (world: World) => { const wall = world.skills.forge![0]!.wall!; wall.armour = 1e9; return wall; };
const ring = (world: World, species: "thach-thu" | "phong-lang", n: number, r: number, turn = 0) => Array.from({ length: n }, (_, i) => tough(addBeast(world, species, { x: Math.cos(turn + i * 2.399) * (r + i % 5), z: Math.sin(turn + i * 2.399) * (r + i % 5) })));
const run = (world: World, n: number, f?: () => void) => { for (let i = 0; i < n; i++) { step(world, []); f?.(); } };
const inside = (world: World, seat = 0) => world.beasts.list.filter(b => b.alive && far(b, world.heroes![seat]!) < FOOT + (BODY[b.species] ?? .5) - .003);

describe("the wall of Heaven Bell", () => {
  it("lets no living foe inside from the landing's push to the burst, and all in again after it", () => {
    const { world } = setup(), foes = ring(world, "phong-lang", 30, 11); tough(addBeast(world, "hoa-nha", { x: 9, z: 9 })); tough(addBeast(world, "thiet-giap-tru", { x: -9, z: 8 }));
    cast(world); run(world, 150);
    run(world, 26); let most = 0;
    while (world.tick < 3599) { step(world, []); world.skills.forge![0]!.wall!.armour = 1e9; most = Math.max(most, inside(world).length); }
    expect(most).toBe(0); expect(bellGuards(world, 0)).toBe(true);
    run(world, 200); expect(foes.some(b => far(b, world.heroes![0]!) < 4)).toBe(true);
  }, 60_000);

  it("carries those inside out over 0.4 s, slow at both ends, never in one bound", () => {
    const { world } = setup(), foes = [[0, 0], [1.4, 0], [-3, 1], [0, 5]].map(([x, z]) => tough(addBeast(world, "phong-lang", { x: x!, z: z! })));
    cast(world); while (world.tick < 150) { step(world, []); foes.forEach((b, i) => Object.assign(b, at([0, 1.4, -3, 0][i]!, [0, 0, 1, 5][i]!))); }
    const was = foes.map(b => ({ x: b.x, z: b.z })), steps: number[][] = foes.map(() => []);
    run(world, 25, () => foes.forEach((b, i) => { steps[i]!.push(Math.hypot(b.x - was[i]!.x, b.z - was[i]!.z) / M); was[i] = { x: b.x, z: b.z }; }));
    expect(inside(world)).toEqual([]);
    for (const list of steps) { expect(Math.max(...list)).toBeLessThan(.45); expect(list[0]!).toBeLessThan(.1); }
    expect(steps[0]!.filter(x => x > .02).length).toBeGreaterThan(15);
  });

  it("is a ring of foes, not a heap: two hundred of them stand apart round it", () => {
    const { world } = setup(); cast(world); run(world, 180); const foes = ring(world, "thach-thu", 200, 8); let slow = 0;
    run(world, 900, () => { world.skills.forge![0]!.wall!.armour = 1e9; });
    const from = performance.now(); run(world, 120, () => { world.skills.forge![0]!.wall!.armour = 1e9; }); slow = (performance.now() - from) / 120;
    expect(inside(world)).toEqual([]);
    const hero = world.heroes![0]!, front = foes.filter(b => far(b, hero) < FOOT + .35 + .3), sides = new Set(front.map(b => Math.floor((Math.atan2(b.z - hero.z, b.x - hero.x) + Math.PI) / (Math.PI / 6))));
    expect(front.length).toBeGreaterThan(30); expect(sides.size).toBeGreaterThanOrEqual(12);
    let close = 0; for (let i = 0; i < foes.length; i++) for (let j = i + 1; j < foes.length; j++) if (Math.hypot(foes[i]!.x - foes[j]!.x, foes[i]!.z - foes[j]!.z) / M < .35) close++;
    expect(close).toBeLessThan(20); expect(slow).toBeLessThan(4);
  }, 60_000);

  it("goes with him: walking into a crowd moves it before the wall, and never out of the court", () => {
    const { world } = setup(), hero = world.heroes![0]!; ring(world, "phong-lang", 40, 10); cast(world); run(world, 180);
    let most = 0, pinched = 0, out = 0; for (let i = 0; i < 900; i++) { const way = Math.floor(i / 225) % 4, dx = [1, 0, -1, 0][way]! * 5000, dz = [0, 1, 0, -1][way]! * 5000; clampToArena(hero.x + dx, hero.z + dz, hero as { x: number; z: number }, "open"); step(world, []); world.skills.forge![0]!.wall!.armour = 1e9;
      for (const b of inside(world)) { const deep = FOOT + (BODY[b.species] ?? .5) - far(b, hero); if (i > 140) pinched = Math.max(pinched, deep); else most = Math.max(most, deep); } out += world.beasts.list.filter(b => b.alive && !insideArena(b.x, b.z, "open")).length; }
    // Between the wall and the edge of the court they slide out along the edge at a run, never in a bound.
    expect(most).toBeLessThan(.01); expect(pinched).toBeLessThan(.5); expect(out).toBe(0);
  }, 60_000);

  it("at the edge of the court they slide along it until they are out", () => {
    const { world } = setup(), hero = world.heroes![0]!; const edge = clampToArena(1e9, 0, undefined, "open").x;
    Object.assign(hero, { x: edge - 3 * M, z: 0 }); cast(world); run(world, 150); const foe = tough(addBeast(world, "phong-lang", { x: (edge - M) / M, z: .2 })); let was = { x: foe.x, z: foe.z }, bound = 0;
    run(world, 60, () => { bound = Math.max(bound, Math.hypot(foe.x - was.x, foe.z - was.z) / M); was = { x: foe.x, z: foe.z }; });
    expect(inside(world)).toEqual([]); expect(insideArena(foe.x, foe.z, "open")).toBe(true); expect(bound).toBeLessThan(.5);
  });

  it("lets the other hero pass and stops only foes", () => {
    const { world } = setup(2); cast(world); run(world, 180); Object.assign(world.heroes![1]!, at(2, 0)); const foe = tough(addBeast(world, "phong-lang", { x: 12, z: 0 })); run(world, 400);
    expect(world.heroes![1]).toMatchObject(at(2, 0)); expect(far(foe, world.heroes![0]!)).toBeGreaterThan(FOOT + .49);
  });
});

describe("the armour of Heaven Bell", () => {
  it("takes the bites: the hero loses nothing, the picture hears of four a second at most", () => {
    const { world, local, of } = setup(); ring(world, "phong-lang", 24, 9); cast(world); const wall = strong(world);
    for (let i = 0; i < 900; i++) stepMatch(world, local, [], []);
    expect(wall.armour).toBeLessThan(1e9); expect(local.hp).toBe(local.hpMax); expect(of("hero-strike").filter(e => e.tick >= 150)).toEqual([]);
    const told = of("skill-fx").filter(e => e.stage === "forge-block"); expect(told.length).toBeGreaterThan(10); told.forEach((e, i) => { if (i) expect(e.tick - told[i - 1]!.tick).toBeGreaterThanOrEqual(15); });
  });

  it("takes the strikes from afar by what he would have lost, and dives and charges end at the wall", () => {
    const { world, local, of } = setup(); cast(world); while (world.tick < 200) stepMatch(world, local, [], []);
    const pig = tough(addBeast(world, "thiet-giap-tru", { x: 9.5, z: 0 })), bird = tough(addBeast(world, "hoa-nha", { x: -10, z: 0 })), wall = strong(world); const seen: number[] = []; let last = wall.armour, ram = false;
    for (let i = 0; i < 900; i++) { stepMatch(world, local, [], []); if (wall.armour < last) seen.push(last - wall.armour); last = wall.armour; ram ||= pig.mode === "ram"; expect(far(pig, world.heroes![0]!)).toBeGreaterThan(FOOT + .79); }
    expect(ram).toBe(true); expect(of("telegraph").some(e => e.stage === "strike" && e.source?.serial === bird.serial)).toBe(true);
    expect(seen.some(x => x >= 80)).toBe(true); expect(local.hp).toBe(local.hpMax); expect(far(bird, world.heroes![0]!)).toBeGreaterThan(FOOT + .49);
  });

  it("gone early, it begins the whole ending at once, locked, and guards him to the burst", () => {
    const { world, of } = setup(), foe = tough(addBeast(world, "phong-lang", { x: 8, z: 0 })); cast(world); const wall = strong(world); run(world, 1600); wall.armour = wall.full; wall.owed = 0;
    applyCommand(world, { type: "bell-hit", seat: 0, hp: wall.armour }); expect(wall.armour).toBe(0);
    const begun = world.tick; run(world, 1); expect(of("skill-fx").filter(e => e.stage === "forge-siege").map(e => [e.tick, (e.forge as { skip: number }).skip])).toEqual([[begun, tickOf(STAND.to) - begun]]);
    expect(bellUntil(world, 0)).toBe(begun + tickOf(END_AT) - tickOf(STAND.to));
    const burst = begun + tickOf(BURST_AT) - tickOf(STAND.to); while (world.tick < burst) { expect(bellGuards(world, 0)).toBe(true); expect(far(foe, world.heroes![0]!)).toBeGreaterThan(FOOT + .49); step(world, []); }
    expect(bellGuards(world, 0)).toBe(false); run(world, 300);
    expect(of("skill-fx").filter(e => e.stage === "forge-strike" && e.skill === "chuong-ho-the").map(e => e.tick)).toEqual([tickOf(LAND), burst - 104, burst]);
    expect(bellUntil(world, 0)).toBe(0);
  });

  it("however many strike it, it holds 25 s and wears evenly until then; what a small crowd takes is taken at once", () => {
    const { world, of } = setup(); cast(world); run(world, 600); const wall = world.skills.forge![0]!.wall!, small = Math.round(wall.full * .1);
    applyCommand(world, { type: "bell-hit", seat: 0, hp: small }); expect(wall.armour).toBe(wall.full - small);
    applyCommand(world, { type: "bell-hit", seat: 0, hp: wall.full * 9 }); let last = wall.armour, most = 0; expect(last).toBeGreaterThan(wall.full * .6);
    while (wall.skip === 0) { run(world, 1); most = Math.max(most, last - wall.armour); last = wall.armour; }
    expect(most).toBeLessThanOrEqual(Math.ceil(wall.full / 1000)); expect(of("skill-fx").filter(e => e.stage === "forge-siege").length).toBe(1); expect(Math.abs(world.tick - BELL_WALL.holdTicks)).toBeLessThanOrEqual(1);
    expect(of("skill-fx").filter(e => e.stage === "forge-crack").map(e => (e.forge as { level: number }).level)).toEqual([1, 2, 3]);
  });

  it("untouched, it stands its whole minute; once the ending has begun its armour is locked", () => {
    const { world, of } = setup(); cast(world); run(world, tickOf(STAND.to) + 5); const wall = world.skills.forge![0]!.wall!; expect(wall.skip).toBe(0); wall.armour = 40;
    applyCommand(world, { type: "bell-hit", seat: 0, hp: 500 }); expect(wall.armour).toBe(40); run(world, 400);
    expect(of("skill-fx").filter(e => e.stage === "forge-siege")).toEqual([]); expect(of("skill-fx").filter(e => e.forge?.stage === "forge-strike" && e.forge.great).map(e => e.tick)).toEqual([tickOf(BURST_AT)]);
  });

  it("shows on its slot whichever ends it sooner: its time, or its armour", () => {
    const { world } = setup(); cast(world); run(world, 600); const entry = slotEntry(world, 0, 5)!; Object.assign(entry, { state: "cooldown", until: -1 });
    const note = () => banQuyetView(world, 0).slots.find(c => c.key === "slot-5")!.note, wall = world.skills.forge![0]!.wall!; expect(note()).toBe("Cooldown 54 s");
    wall.armour = Math.round(wall.full * .3); expect(note()).toBe("Armour 30%"); expect(bellStrain(world.skills.forge![0]!, world.tick)).toBe(700);
  });

  it("stands where its picture stands", () => { expect(BELL_WALL.radiusMm).toBe(Math.round(new Side().R(0) * SIZE * BELL_SCALE * 1000)); });

  it("plays the same twice", () => {
    const once = () => { const { world, local } = setup(1, 77); ring(world, "thach-thu", 60, 7); addBeast(world, "thiet-giap-tru", { x: 9, z: 3 }); cast(world); for (let i = 0; i < 2000; i++) stepMatch(world, local, i % 7 === 0 ? [{ type: "arrows", mask: [8, 1, 2, 4][Math.floor(i / 300) % 4]! }] : [], []); return JSON.stringify([world.beasts.list, world.skills.forge!.map(c => c.wall), local.x, local.z, local.hp]); };
    expect(once()).toBe(once());
  }, 60_000);
});
