import { vi } from "vitest";
import { CHAN_NGUYEN } from "../../src/content/rules";
import { SKILL_REGISTRY, BASE_SKILLS } from "../../src/content/data/skill-registry";
import type { SkillEntry, SkillSet, BaseSkillEntry } from "../../src/content/types";
import * as combat from "../../src/sim/combat";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { addBeast, addCluster, advance, at, castOf, makeWorld, setTamNhan } from "./combat-fixture";

export const scenes = [1,5,10,20,50,"boss","swarm"] as const;
export const skills = [...SKILL_REGISTRY.filter(entry => entry.id !== "nhu-lai"), BASE_SKILLS[1]!];
export function sample(entry: SkillEntry | BaseSkillEntry, scene: typeof scenes[number], even: boolean, card?: "ember-ink" | "shatter-armor" | "blood-drinker", swarmZ = -10, quality: "good" | "perfect" = "good", shield = 0) {
  const tail = SKILL_REGISTRY.filter(s=>!s.hidden).map(s => s.id).filter(id => id !== entry.id && id !== "ngu-kiem-giang");
  const loadout: SkillSet = [entry.role === "basic" ? tail[3]! : entry.id, entry.id === "ngu-kiem-giang" ? tail[2]! : "ngu-kiem-giang",tail[0]!,tail[1]!];
  const fx = makeWorld({seed:7, mode:"survival", skills:loadout}), w = fx.world;
  Object.assign(w.header!, {iceRain:"lotus", ...(even ? {evenHits:1} : {})});
  if (card) w.cards!.owned.push(card);
  setTamNhan(w,false);
  for (const hero of w.heroes ?? []) Object.assign(hero, at(0,0));
  const n = typeof scene === "number" ? scene : 1;
  const bodies = scene === "swarm" ? addCluster(w,8,-0.45,swarmZ) : Array.from({length:n},(_,i) => {
    const b = addBeast(w, scene === "boss" ? "thiet-boi-lang-vuong" : "nham-vien");
    Object.assign(b, at(((i%10)-(Math.min(n,10)-1)/2)*2 + (n>=10 && entry.id==="nhat-tuyen-xuyen-van" ? 1 : 0), n<10 ? -10 : -6-Math.floor(i/10)*2));
    b.hp = b.hpMax = 1_000_000;
    return b;
  });
  for (const b of bodies) {
    b.bornAt = -6000;
    if (shield) b.foeShield = shield;
    if (n === 1 && entry.id === "mua-kiem") b.x += at(-9.62,0).x;
  }
  const hp = () => bodies.reduce((s,b) => s+b.hp,0);
  const initial = hp();
  w.seats[0]!.chanNguyenPm = CHAN_NGUYEN.full*1000;
  const cast = (slot: 1|2|3) => {
    if (!resolveCast(w,castOf(w,slot,{aim:at(0,-10),origin:at(0,0),actionId:999+slot,quality,
      card: card ? { actionId:999+slot, letters:6, bonusPm:0, areaPm:1000,
        critPm:card==="shatter-armor" ? 1400 : 1000, perfect:true, clean:true, stormUsed:false } : undefined}))) throw Error(entry.id+" "+scene);
  };
  cast(entry.role==="basic" ? 1 : 2);
  const kind = entry.def.effect.kind;
  // The damage dispatch on a line/sweep is reached even at limit zero.
  // Swordfall used to break out before dispatch, so count its area query instead.
  const area = vi.spyOn(combat,"areaVictims");
  const deal = combat.damageBeast;
  const dispatched: string[] = [];
  let exhaustedFloors = 0;
  const damage = vi.spyOn(combat,"damageBeast").mockImplementation((world,b,hp,type,by)=>{
    dispatched.push(world.tick+"/"+b.serial);
    const dealt = deal(world,b,hp,type,by);
    // Count only floors after a depleted cast pool, never a 1 HP burn tick.
    if (even && by.skill && by.limit !== undefined && by.limit <= 0 && dealt === 1) exhaustedFloors++;
    return dealt;
  });
  let contacts: number, control = 0;
  const blows = w.skills.forge?.[0]?.blows ?? (entry.def.effect.kind === "forge" ? entry.def.effect.strikes : []);
  try {
    if (kind === "mirror") { advance(w,120,[stepSkills]); cast(3); }
    advance(w,entry.id==="chuong-ho-the" ? 4800 : 1200,[stepSkills]);
    const events = fx.of("skill-fx");
    if (kind === "zone") contacts = area.mock.results.reduce((s,r) => s+r.value.length,0);
    else if (kind === "forge" || kind === "mirror") {
      contacts = 0;
      for (const e of events) if (e.forge?.stage==="forge-strike") {
        if (blows[e.forge.k]?.w100 === 0) control += e.count;
        else contacts += e.count;
      }
    }
    else if (kind === "ultimate") contacts = events.reduce((s,e)=>s+(e.stage==="ultimate"?e.count:0),0);
    else if (kind === "ward" || kind === "van-kiem" || kind === "frost-lance")
      contacts = events.filter(e=>["aegis-hit","van-hit","frost-hit"].includes(e.stage)).length;
    else contacts = damage.mock.calls.length;
  } finally { area.mockRestore(); damage.mockRestore(); }
  const hits = fx.of("hit");
  // Compare multisets, not just totals: two hits on the same target in one
  // tick cannot compensate for skipping a different beast on that tick.
  const actual = hits.map(h=>h.tick+"/"+h.beast.serial).sort();
  const expected = fx.of("skill-fx").flatMap(e=>{
    const ref = e.frost?.stage==="frost-hit" ? e.frost.beast
      : e.van?.stage==="van-hit" ? e.van.beast
      : e.aegis?.beast ?? e.array?.beast ?? e.crescent?.beast;
    return ref ? [e.tick+"/"+ref.serial] : [];
  });
  if (even && !card && !shield && (actual.join()!==dispatched.sort().join() || (expected.length && actual.join()!==expected.sort().join())))
    throw Error("contact mismatch: "+entry.id+" / "+scene);
  const sorted = hits.map(h=>h.amount).sort((a,b)=>a-b), m = sorted.length;
  const stats = {id:entry.id, name:entry.shortName, scene, control, contacts, hits:m, hp:initial-hp(), ones:sorted.filter(v=>v===1).length,
    min:sorted[0]??0, median:m ? (sorted[(m-1)>>1]!+sorted[m>>1]!)/2 : 0};
  return {world:w,stats,hits,exhaustedFloors,events:fx.sink.all,bodies};
}
