import { describe, expect, it } from "vitest";
import { BOSSES, OPEN_FRONT_BOSS } from "../../src/content/data/boss";
import { XIANGLIU_POSITION } from "../../src/content/data/boss-position";
import { TAOTIE, TAOTIE_TELEGRAPHS } from "../../src/content/data/taotie";
import { SUMMONED_TELEGRAPHS, TELEGRAPHS } from "../../src/content/data/telegraphs";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import type { EventOf, SimEvent } from "../../src/content/types";
import { createLocal, drainLocalEvents } from "../../src/local/index";
import { strikePlayer } from "../../src/local/zones";
import { stepBoss } from "../../src/sim/boss";
import { hashLocalHex, hashWorldHex, hashedFloats } from "../../src/sim/hash";
import { mToU, msToTicks } from "../../src/sim/fixed";
import { spawnBeast } from "../../src/sim/spawn";
import { cancelSourceTelegraphs, inTelegraph, telegraph } from "../../src/sim/telegraph";
import { createWorld, stepMatch } from "../../src/sim/world";
import { testHeader } from "../local/fakes";

function setup(distance = 7) {
  const header = testHeader({ mode: "survival", preset: "balanced" });
  const world = createWorld(stage, header.seed, header), local = createLocal(0, stage, world.gPm, "survival");
  local.x = 0; local.z = mToU(-5); local.autoNext = 1_000_000;
  Object.assign(world.heroes![0]!, { x: local.x, z: local.z });
  const beast = spawnBeast(world, "taotie", "A", { wave: 0, x: 0, z: local.z - mToU(distance) });
  world.phase = "boss"; world.phaseEndsAt = -1; world.waves.bossStarted = true; stepBoss(world);
  // Other tests isolate hit geometry at a chosen distance after the shared spawn placement.
  beast.x = 0; beast.z = local.z - mToU(distance);
  const events: SimEvent[] = [];
  const step = () => { stepMatch(world, local, [], []); events.push(...world.events.drain(), ...drainLocalEvents(local)); };
  const until = (done: () => boolean, limit = 1200) => { for (let n = 0; n < limit && !done(); n++) step(); expect(done()).toBe(true); };
  const starts = () => events.filter((e): e is EventOf<"telegraph"> => e.type === "telegraph" && e.stage === "start");
  return { world, local, beast, events, step, until, starts };
}

describe("xa28 Taotie, summoned stationary boss", () => {
  it("shares Xiangliu placement and loads the body at 2.7 times the v1 height", () => {
    expect(BOSSES.taotie.bossAct?.aheadMm).toBe(BOSSES["tuong-lieu"].bossAct?.aheadMm);
    expect(BOSSES.taotie.bossAct?.sideMm).toBe(BOSSES["tuong-lieu"].bossAct?.sideMm);
    expect(XIANGLIU_POSITION).toEqual({ aheadMm: 17000, sideMm: 30000 });
    expect(TAOTIE.heightMm / 4900).toBe(2.7);
  });
  it("keeps other modes' enumerable hash inputs intact", () => {
    expect(Object.keys(BOSSES)).toEqual(["thiet-boi-lang-vuong"]);
    expect(Object.keys(TELEGRAPHS).some(id => id.startsWith("taotie"))).toBe(false);
    expect(Object.keys(OPEN_FRONT_BOSS.defs)).toEqual(["tuong-lieu"]);
    expect(Object.keys(SUMMONED_TELEGRAPHS).some(id => id.startsWith("taotie"))).toBe(false);
  });
  it("waits three seconds, stays rooted, cycles all three moves and is integer deterministic", () => {
    const a = setup(), b = setup(), home = { x: a.beast.x, z: a.beast.z };
    for (let n = 0; n < 1000; n++) { a.step(); b.step(); }
    expect(a.starts().filter(e => TAOTIE.sequence.includes(e.def as typeof TAOTIE.sequence[number])).slice(0, 3).map(e => e.def)).toEqual(TAOTIE.sequence);
    expect(a.starts()[0]!.tick).toBeGreaterThanOrEqual(msToTicks(3000));
    expect({ x: a.beast.x, z: a.beast.z }).toEqual(home);
    expect(hashWorldHex(a.world)).toBe(hashWorldHex(b.world)); expect(hashLocalHex(a.local)).toBe(hashLocalHex(b.local));
    expect(hashedFloats(a.world)).toEqual([]); expect(hashedFloats(a.local)).toEqual([]);
  });
  it("charges exactly 1.5 s; pulls hero and beasts 2.5 m over .5 s, excludes outside 8 m and other bosses", () => {
    const m = setup();
    m.until(() => m.starts().some(e => e.def === TAOTIE.pull));
    const t = m.world.telegraphs.active.find(t => t.def === TAOTIE.pull)!;
    expect(t.strikeTick - t.startTick).toBe(msToTicks(1500));
    const inside = spawnBeast(m.world, "phong-lang", "A", { wave: 0, x: mToU(7), z: m.beast.z });
    const edge = spawnBeast(m.world, "hoa-nha", "A", { wave: 0, x: mToU(-8), z: m.beast.z });
    const outside = spawnBeast(m.world, "hoa-nha", "A", { wave: 0, x: mToU(8) + 1, z: m.beast.z });
    // Hold walking/ordinary attacks so this isolates the displacement of the actual boss step.
    for (const b of [inside, edge, outside]) b.hardUntil = 10000;
    const initialHp = inside.hp, outsideHp = outside.hp, initialZ = m.local.z;
    m.until(() => m.world.tick > t.strikeTick + msToTicks(500) + 1);
    expect(initialZ - m.local.z).toBe(mToU(2.5));
    expect(inside.x).toBe(mToU(4.5)); expect(edge.x).toBe(mToU(-5.5)); expect(outside.x).toBe(mToU(8) + 1);
    expect(inside.hp).toBe(initialHp - 15); expect(outside.hp).toBe(outsideHp);
    expect(m.events.filter((e): e is EventOf<"player-hit"> => e.type === "player-hit" && !e.blocked).map(e => e.amount)).toEqual([15]);
  });
  it("sends exactly three expanding waves, deals 20 each once at the hero's radius, never beyond 8.5 m", () => {
    const m = setup(7); m.world.boss.strikes = 1;
    m.until(() => m.starts().some(e => e.def === TAOTIE.stomp));
    const t = m.world.telegraphs.active.find(t => t.def === TAOTIE.stomp)!;
    expect(t.strikeTick - t.startTick).toBe(msToTicks(2200));
    m.until(() => m.world.tick > t.strikeTick + msToTicks(1950) + 1);
    const waves = m.starts().filter(e => e.def.startsWith("taotie-wave-"));
    expect(waves.map(e => e.def)).toEqual(["taotie-wave-1", "taotie-wave-2", "taotie-wave-3"]);
    expect(waves[1]!.tick - waves[0]!.tick).toBe(msToTicks(650));
    const hits = m.events.filter((e): e is EventOf<"player-hit"> => e.type === "player-hit" && !e.blocked);
    expect(hits.map(e => e.amount)).toEqual([20, 20, 20]);
    expect(hits[0]!.tick).toBeGreaterThan(t.strikeTick);
    const far = createLocal(0, stage, m.world.gPm, "survival"); far.x = t.from.x + mToU(8.501); far.z = t.from.z;
    const hp = far.hp; strikePlayer(far, m.world, m.events); expect(far.hp).toBe(hp);
  });
  it("locks a full 60-degree cone, deals Xiangliu's 60 damage inside, excludes the side and back", () => {
    const m = setup(20); m.world.boss.strikes = 2;
    m.until(() => m.starts().some(e => e.def === TAOTIE.cone));
    const t = m.world.telegraphs.active.find(t => t.def === TAOTIE.cone)!;
    const locked = { ...t.to };
    expect(inTelegraph(t, t.from.x + mToU(5.7), t.from.z + mToU(10))).toBe(true);
    expect(inTelegraph(t, t.from.x + mToU(5.9), t.from.z + mToU(10))).toBe(false);
    expect(inTelegraph(t, t.from.x, t.from.z - mToU(1))).toBe(false);
    m.until(() => m.world.tick > t.strikeTick + 1);
    expect(t.to).toEqual(locked);
    expect(m.events.filter((e): e is EventOf<"player-hit"> => e.type === "player-hit" && !e.blocked).map(e => e.amount)).toEqual([60]);
    expect(TAOTIE_TELEGRAPHS[TAOTIE.cone]!.strike.playerHp).toBe(TELEGRAPHS["tuong-lieu-cuu-dau-kich"]!.strike.playerHp);
  });
  it("keeps the jaw and cone facing the locked direction when a hero is closer than the jaw offset", () => {
    const m=setup(4);m.world.boss.strikes=2;
    m.until(()=>m.starts().some(e=>e.def===TAOTIE.cone));
    const t=m.world.telegraphs.active.find(t=>t.def===TAOTIE.cone)!;
    expect(t.from.z).toBeGreaterThan(m.beast.z);expect(t.to.z).toBeGreaterThan(t.from.z);
  });
  it("pulls cone victims into the jaw over .8 s, consumes them and excludes side, back and other bosses", () => {
    const m = setup(24); m.world.boss.strikes = 2;
    m.until(() => m.starts().some(e => e.def === TAOTIE.cone));
    const t = m.world.telegraphs.active.find(t => t.def === TAOTIE.cone)!;
    expect(t.from.z - m.beast.z).toBe(mToU(TAOTIE.mouthForwardMm / 1000));
    const foe = (x: number, z: number, species: "phong-lang" | "taotie" = "phong-lang") => {
      const f = spawnBeast(m.world, species, "A", {wave:0,x:t.from.x+mToU(x),z:t.from.z+mToU(z)});f.hardUntil=10000;return f;
    };
    const a=foe(2,10), side=foe(6,10), back=foe(0,-2), otherBoss=foe(-2,10,"taotie");
    const initial=a.z, sideHome={x:side.x,z:side.z}, otherHome={x:otherBoss.x,z:otherBoss.z};
    m.until(()=>m.world.tick>t.strikeTick+msToTicks(400));
    expect(a.alive).toBe(true);expect(a.z).toBeLessThan(initial-mToU(4));
    m.until(()=>m.world.tick>t.strikeTick+msToTicks(TAOTIE.swallowMs)+1);
    expect(a.alive).toBe(false);expect(side.alive).toBe(true);expect(back.alive).toBe(true);expect(otherBoss.alive).toBe(true);
    expect({x:side.x,z:side.z}).toEqual(sideHome);expect({x:otherBoss.x,z:otherBoss.z}).toEqual(otherHome);
    expect(m.events.some(e=>e.type==='death' && e.beast.serial===a.serial)).toBe(true);
  });
  it("finishes off-axis devours despite integer rounding near the jaw", () => {
    const m=setup(24);m.local.x=m.beast.x+mToU(30);m.local.z=m.beast.z+mToU(17);m.world.boss.strikes=2;
    m.until(()=>m.starts().some(e=>e.def===TAOTIE.cone));
    const t=m.world.telegraphs.active.find(t=>t.def===TAOTIE.cone)!;
    const dx=t.to.x-t.from.x,dz=t.to.z-t.from.z,len=Math.hypot(dx,dz);
    const victims=[-4,0,4].map(side=>{const f=spawnBeast(m.world,"phong-lang","A",{wave:0,x:t.from.x+Math.round((dx*9+dz*side)/len*mToU(1)),z:t.from.z+Math.round((dz*9-dx*side)/len*mToU(1))});f.hardUntil=10000;return f;});
    m.until(()=>m.world.tick>t.strikeTick+msToTicks(TAOTIE.swallowMs)+1);
    expect(victims.map(f=>f.alive)).toEqual([false,false,false]);
  });
  it("cancels victim windups and never consumes a replacement reusing its pool slot", () => {
    const m=setup(24);m.world.boss.strikes=2;
    m.until(()=>m.starts().some(e=>e.def===TAOTIE.cone));
    const t=m.world.telegraphs.active.find(t=>t.def===TAOTIE.cone)!;
    const victim=spawnBeast(m.world,"phong-lang","A",{wave:0,x:t.from.x,z:t.from.z+mToU(8)});
    const attack=telegraph(m.world,TAOTIE_TELEGRAPHS[TAOTIE.stomp]!,victim,victim,victim);victim.telegraph=attack.id;
    m.until(()=>m.starts().some(e=>e.def==="taotie-swallow"));
    const swallow=m.world.telegraphs.active.find(t=>t.def==="taotie-swallow")!;
    expect(victim.hardUntil).toBeGreaterThanOrEqual(swallow.strikeTick);
    expect(m.world.telegraphs.active.some(t=>t.id===attack.id)).toBe(false);
    const oldSerial=victim.serial,slot=victim.slot;victim.alive=false;victim.hp=0;victim.killedBy="formation";m.step();
    const replacement=spawnBeast(m.world,"phong-lang","A",{wave:0,x:t.from.x,z:t.from.z});replacement.hardUntil=10000;
    expect(replacement.slot).toBe(slot);expect(replacement.serial).not.toBe(oldSerial);
    m.until(()=>m.world.tick>swallow.strikeTick+1);expect(replacement.alive).toBe(true);
  });
  it("cancels a wave when its source dies and never emits a damaging tail", () => {
    const m = setup(); m.world.boss.strikes = 1;
    m.until(() => m.starts().some(e => e.def === "taotie-wave-1"));
    cancelSourceTelegraphs(m.world, m.beast); m.beast.alive = false;
    const n = m.events.length; for (let i = 0; i < 100; i++) m.step();
    expect(m.events.slice(n).filter(e => e.type === "telegraph" && e.stage === "strike" && e.def.startsWith("taotie"))).toEqual([]);
  });
});
