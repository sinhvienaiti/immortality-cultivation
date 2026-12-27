import { swordfallGrid, swordfallHurtSwarms } from "./xg27-grid";
import { writeFileSync } from "node:fs";
import { expect,it } from "vitest";
import { scenes,skills,sample } from "./xg27-cases";
import { addBeast, makeWorld, advance, at, castOf } from "./combat-fixture";
import { createAreaHit, damageBeast } from "../../src/sim/combat";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { setup } from "./realm-fixture";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";

it("checks every registered skill plus Sword Command with and without evenHits",()=>{
  expect(skills).toHaveLength(32);
  const rows = skills.flatMap(entry=>scenes.map(scene=>{
    const old = sample(entry,scene,false), now = sample(entry,scene,true);
    const label = entry.id + " / " + scene;
    expect(now.stats.hits,label).toBe(now.stats.contacts);
    expect(now.hits.reduce((n,h)=>n+h.amount,0),label).toBe(now.stats.hp);
    expect(10*(now.stats.hp-now.stats.ones),label).toBeLessThanOrEqual(11*old.stats.hp);
    if (scene==="swarm") expect(5*now.stats.hp,label).toBeLessThanOrEqual(6*old.stats.hp);
    if (scene===1) expect(now.hits.map(h=>[h.tick,h.amount]),label).toEqual(old.hits.map(h=>[h.tick,h.amount]));
    return {before:old.stats,after:now.stats};
  }));
  if (process.env.XG27_REPORT) writeFileSync(".xg27-matrix.json",JSON.stringify(rows));
});

it("does not pierce a roar or a shell with the minimum, and keeps 5% on a capped boss",()=>{
  const {world:w,of} = makeWorld();
  Object.assign(w.header,{evenHits:1});
  const b = addBeast(w,"thiet-boi-lang-vuong");
  const capped = () => damageBeast(w,b,100,"typed",{source:"slot5",skill:"van-kiem",grade:"good",seat:0,scaled:true,limit:0});
  b.mode = "roar"; b.modeUntil = 10;
  expect(capped()).toBe(0);
  w.tick=11; b.foeShield=5;
  expect(capped()).toBe(0);
  expect(capped()).toBe(5);
  expect(of("hit")).toHaveLength(1);
  const area=createAreaHit(), mate=addBeast(w,"thach-thu",{cluster:0});
  area.clusters.push(0); area.left.push(0);
  expect(damageBeast(w,mate,120,"typed",{source:"slot4",skill:"frost-lance",grade:"good",seat:0,area})).toBe(1);
  expect(area.left).toEqual([0]);
});

it("includes late arrivals and keeps concurrent seats' rain pools independent",()=>{
  const {world:w,of} = makeWorld({seats:2,mode:"survival",skills:DEFAULT_SKILLS});
  Object.assign(w.header,{evenHits:1,iceRain:"lotus"});
  const add = (x:number) => {
    const b=addBeast(w,"nham-vien",{x,z:-10});
    b.hp=b.hpMax=100000;
    return b;
  };
  for (let i=0;i<10;i++) add(i-5);
  for (const seat of [0,1]) expect(resolveCast(w,castOf(w,4,{seat,aim:at(0,-10),quality:"good"}))).toBe(true);
  advance(w,300,[stepSkills]);
  const late=add(0);
  advance(w,500,[stepSkills]);
  for (const seat of [0,1]) {
    const hits=of("hit").filter(h=>h.seat===seat);
    expect(hits.some(h=>h.beast.serial===late.serial && h.amount>1)).toBe(true);
    expect(hits.reduce((n,h)=>n+h.amount,0)).toBeGreaterThan(1000);
  }
});

it("only a contact funded by the original pool can trigger talismans or posture", () => {
  const w = setup();
  Object.assign(w.header, { evenHits: 1 });
  const boss = addBeast(w, "thiet-boi-lang-vuong");
  boss.hpMax = 1000;
  boss.hp = 661;
  const before = { ...boss.posture! };
  const by = { seat: 0, source: "slot4", grade: "good", skill: "frost-lance",
    talisman: true, scaled: true, strikeId: "floor" } as const;
  expect(damageBeast(w, boss, 100, "typed", { ...by, limit: 3, legacy: { limit: 0, dealt: 0 } })).toBe(3);
  expect(boss.posture).toEqual(before);
  expect(w.talismans!.strikeSnapshot.floor).toBeUndefined();
  expect(w.talismans!.ground).toHaveLength(0);
  damageBeast(w, boss, 100, "typed", { ...by, strikeId: "paid", legacy: { limit: 100, dealt: 0 } });
  expect(w.talismans!.ground).toHaveLength(1);
  expect(w.talismans!.strikeSnapshot.paid).toBeDefined();
  expect(boss.posture).not.toEqual(before);
});

it("reserves later swarm floors across the aiming range", () => {
  const rows = [];
  for (const entry of skills) for (let z = -4; z >= -17; z--) {
    const before = sample(entry, "swarm", false, undefined, z).stats;
    const after = sample(entry, "swarm", true, undefined, z).stats;
    const cap = Math.floor(1.2 * before.hp);
    expect(after.hits).toBe(after.contacts);
    // Impossible cases are explicit: 80 positive whole numbers cannot sum to 68.
    if (after.hits > cap) {
      expect(entry.id).toBe("van-kiem");
      expect(after.hp).toBe(after.hits);
    } else expect(after.hp, entry.id + " / " + z).toBeLessThanOrEqual(cap);
    rows.push({ id: entry.id, z, before: before.hp, cap, hits: after.hits, after: after.hp });
  }
  if (process.env.XG27_REPORT) writeFileSync(".xg27-swarm.json", JSON.stringify(rows));
});

it("retains Swordfall kills in the reported 24-beast grid", () => {
  const old = swordfallGrid(false), now = swordfallGrid(true);
  expect(old).toMatchObject({ kills: 9, hp: 2938 });
  expect(now.kills * 100).toBeGreaterThanOrEqual(old.kills * 85);
  expect(now.hp * 10).toBeLessThanOrEqual(old.hp * 11);
  expect(now.total).toBe(now.hp);
  expect(now.touched).toBe(24);
});

it("finishes swarms that are already hurt", () => {
  for (const hp of [4, 8, 12, 16]) {
    const old = swordfallHurtSwarms(false, hp), now = swordfallHurtSwarms(true, hp);
    console.log("hurt swarms", hp, old, now);
    expect(now * 100, `${hp} HP: ${old} -> ${now}`).toBeGreaterThanOrEqual(old * 85);
  }
});
