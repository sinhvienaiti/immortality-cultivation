import { resolveCast, stepSkills } from "../../src/sim/skills";
import { addBeast, advance, at, castOf, makeWorld, setTamNhan } from "./combat-fixture";

/** The original report: nine kills became zero despite the same 2,938 HP. */
export function swordfallGrid(even: boolean) {
  const {world, of} = makeWorld({ seed: 7, mode: "survival",
    skills: ["lac-kiem-tran", "hoi-kiem-ho-than", "frost-lance", "van-kiem"] });
  Object.assign(world.header, { iceRain: "lotus", ...(even ? {evenHits: 1} : {}) });
  setTamNhan(world, false);
  for (const hero of world.heroes ?? []) Object.assign(hero, at(0, 0));
  const targets = Array.from({length: 24}, (_, i) => {
    const b = addBeast(world, "nham-vien", {x: 2 * (i % 8) - 7, z: -12 + 2 * Math.floor(i / 8)});
    b.bornAt = -6000;
    return b;
  });
  if (!resolveCast(world, castOf(world, 2, {origin: at(0,0), aim: at(0,-10), quality: "good"})))
    throw Error("Swordfall cast");
  advance(world, 1200, [stepSkills]);
  const hits = of("hit");
  return {
    kills: targets.filter(b => !b.alive).length,
    hp: targets.reduce((n,b) => n + b.hpMax - b.hp, 0),
    total: hits.reduce((n,h) => n + h.amount, 0),
    touched: new Set(hits.map(h => h.beast.serial)).size,
  };
}

/** Six swarms of eight, already hurt: Swordfall must still finish them (review of 28/12: 42 kills had become 24). */
export function swordfallHurtSwarms(even: boolean, hp: number) {
  const { world } = makeWorld({ seed: 7, mode: "survival", skills: ["lac-kiem-tran", "hoi-kiem-ho-than", "frost-lance", "van-kiem"] });
  if (even) Object.assign(world.header, { evenHits: 1 });
  setTamNhan(world, false);
  for (const hero of world.heroes ?? []) Object.assign(hero, at(0, 0));
  const targets = Array.from({ length: 48 }, (_, i) => {
    const swarm = Math.floor(i / 8);
    const b = addBeast(world, "thach-thu", { x: (swarm % 3) * 3 - 3 + (i % 4) * .3, z: -11.5 + Math.floor(swarm / 3) * 3 + Math.floor(i % 8 / 4) * .3, cluster: 100 + swarm });
    b.bornAt = -6000; b.hp = Math.min(b.hp, hp);
    return b;
  });
  if (!resolveCast(world, castOf(world, 2, { origin: at(0, 0), aim: at(0, -10), quality: "good" }))) throw Error("Swordfall cast");
  advance(world, 1200, [stepSkills]);
  return targets.filter(b => !b.alive).length;
}
