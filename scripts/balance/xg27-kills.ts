import { swordfallGrid } from "../../tests/sim/xg27-grid";
/** One isolated cast per world. Run with node --import tsx scripts/balance/xg27-kills.ts. */
import { writeFileSync } from "node:fs";
import { EVEN_HITS, spreadPct } from "../../src/content/even-hits";
import { CHAN_NGUYEN } from "../../src/content/rules";
import { SKILL_REGISTRY } from "../../src/content/data/skill-registry";
import type { SkillEntry, SkillSet } from "../../src/content/types";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { spawnBeast } from "../../src/sim/spawn";
import { advance, at, castOf, makeWorld, setTamNhan } from "../../tests/sim/combat-fixture";

function measure(entry: SkillEntry, wave: number, count: number, seed: number, even: boolean) {
  const rest = SKILL_REGISTRY.filter(s => !s.hidden && s.id !== entry.id && s.id !== "ngu-kiem-giang");
  const skills: SkillSet = [entry.id, entry.id === "ngu-kiem-giang" ? rest[2]!.id : "ngu-kiem-giang", rest[0]!.id, rest[1]!.id];
  const {world: w, of} = makeWorld({seed, mode:"survival", skills});
  Object.assign(w.header, {iceRain:"lotus", ...(even ? {evenHits:1} : {})});
  setTamNhan(w,false);
  for (const hero of w.heroes ?? []) Object.assign(hero, at(0,0));
  w.waves.index = wave - 1;
  const groups = w.stage.waves[wave - 1]!.groups;
  const rng = w.rng.spawn;
  let cursor = rng.int(0, groups.length - 1);
  const bodies: ReturnType<typeof spawnBeast>[] = [];
  while (bodies.length < count) {
    const group = groups[cursor++ % groups.length]!;
    if (group.count + bodies.length > count) continue; // Never cut a cluster.
    const x = rng.int(-420,420)/100, z = rng.int(-1380,-620)/100;
    const cluster = group.cluster ? w.beasts.nextCluster++ : -1;
    const spread = group.cluster ? 60 : 110;
    for (let k=0; k<group.count; k++) {
      const b = spawnBeast(w,group.species,group.gate,{
        wave: wave - 1, cluster, elite:k===0 ? group.elite ?? null : null, general:group.general,
        ...at(x+rng.int(-spread,spread)/100, z+rng.int(-spread,spread)/100),
      });
      b.bornAt = -6000;
      bodies.push(b);
    }
  }
  w.seats[0]!.chanNguyenPm = CHAN_NGUYEN.full * 1000;
  const cast = (slot: 2|3) => {
    if (!resolveCast(w,castOf(w,slot,{aim:at(0,-10),origin:at(0,0),actionId:999+slot,quality:"good"}))) throw Error(entry.id);
  };
  cast(2);
  const blows = w.skills.forge?.[0]?.blows ?? (entry.def.effect.kind === "forge" ? entry.def.effect.strikes : []);
  if (entry.def.effect.kind === "mirror") { advance(w,120,[stepSkills]); cast(3); }
  advance(w, entry.id==="chuong-ho-the" ? 4800 : 1200, [stepSkills]);
  const hits = of("hit");
  if (even) {
    const refs: string[] = [];
    let areaContacts = 0;
    for (const e of of("skill-fx")) {
      const ref = e.frost?.stage === "frost-hit" ? e.frost.beast
        : e.van?.stage === "van-hit" ? e.van.beast
        : e.aegis?.beast ?? e.array?.beast ?? e.crescent?.beast;
      if (ref) refs.push(e.tick + "/" + ref.serial);
      if (e.stage === "ultimate" || (e.forge?.stage === "forge-strike" && blows[e.forge.k]?.w100 !== 0))
        areaContacts += e.count;
    }
    if (refs.length && refs.sort().join() !== hits.map(h => h.tick + "/" + h.beast.serial).sort().join())
      throw Error("contact mismatch " + [entry.id,wave,count,seed]);
    if (areaContacts && areaContacts !== hits.length) throw Error("area mismatch " + [entry.id,wave,count,seed,areaContacts,hits.length]);
  }
  const hp = bodies.reduce((sum,b) => sum+b.hpMax-b.hp,0);
  if (hits.reduce((sum,h)=>sum+h.amount,0)!==hp) throw Error(entry.id+" hit mismatch");
  const kills = bodies.filter(b=>!b.alive).length;
  const swarms: Record<number, number> = {};
  for (const b of bodies) if (b.cluster >= 0)
    swarms[b.cluster] = (swarms[b.cluster] ?? 0) + b.hpMax - b.hp;
  const swHits: Record<number, number> = {};
  for (const h of hits) {
    const cluster = w.beasts.list[h.beast.slot]!.cluster;
    if (cluster >= 0) swHits[cluster] = (swHits[cluster] ?? 0) + 1;
  }
  return {kills,hp,swarms,swHits,ones:hits.filter(h=>h.amount===1).length,hits:hits.length};
}

// Use --check for the selected ratios or --sweep to try all six. The override
// lives only in this measurement process. Echoes use the skill being copied.
const [file, mode, filter] = process.argv.slice(2);
const gate = file === "--check" || file === "--sweep";
const rows = [];
let failures = 0;
for (const entry of SKILL_REGISTRY) {
  if (filter && !filter.split(",").includes(entry.id)) continue;
  const cases = [];
  for (const wave of [2, 4, 6]) for (const n of [10, 24, 50]) for (let seed = 1; seed <= 20; seed++) {
    const scene = { id: entry.id, name: entry.shortName, wave, n, seed };
    if (gate) cases.push({ ...scene, before: measure(entry, wave, n, seed, false) });
    else rows.push({ ...scene, ...measure(entry, wave, n, seed, mode !== "old") });
  }
  if (!gate) continue;
  const selected = spreadPct(entry.id);
  const previous = EVEN_HITS.bySkill[entry.id];
  const passing = [];
  for (const pct of file === "--sweep" ? [30, 25, 20, 15, 10, 5] : [selected]) {
    EVEN_HITS.bySkill[entry.id] = pct;
    let passed = true;
    for (const wave of [2, 4, 6]) for (const n of [10, 24, 50]) {
      let oldKills = 0, kills = 0;
      for (const scene of cases) {
        if (scene.wave !== wave || scene.n !== n) continue;
        const after = measure(entry, wave, n, scene.seed, true);
        oldKills += scene.before.kills;
        kills += after.kills;
        // Never exclude more than the number of extra contacts or extra 1 HP hits.
        const floors = Math.max(0, Math.min(after.ones - scene.before.ones, after.hits - scene.before.hits));
        if ((after.hp - floors) * 10 > scene.before.hp * 11) passed = false;
        // A mixed wave can contain a cluster the old cast never paid.
        // If the contacts alone exceed 120%, every one must be exactly 1.
        for (const key of Object.keys(after.swarms)) {
          const id = Number(key);
          const allowance = Math.floor(scene.before.swarms[id]! * 6 / 5);
          if (after.swarms[id]! > Math.max(allowance, after.swHits[id] ?? 0)) passed = false;
        }
        rows.push({ ...scene, pct, after });
      }
      if (oldKills >= 20 ? 100 * kills < 85 * oldKills : Math.abs(kills - oldKills) > 6) passed = false;
    }
    if (entry.id === "lac-kiem-tran") {
      const old = swordfallGrid(false), now = swordfallGrid(true);
      if (now.kills * 100 < old.kills * 85 || now.hp * 10 > old.hp * 11 || now.touched !== 24) passed = false;
    }
    if (passed) passing.push(pct);
  }
  if (previous === undefined) delete EVEN_HITS.bySkill[entry.id];
  else EVEN_HITS.bySkill[entry.id] = previous;
  if (passing[0] !== selected) failures++;
  console.log(entry.shortName, selected, passing.length ? passing.join(", ") : "FAIL");
}
writeFileSync(file === "--check" ? ".xg27-check.json" : gate ? ".xg27-kills.json" : file ?? ".xg27-kills.json", JSON.stringify(rows));
if (failures) throw Error(failures + " skill(s) outside the selected kill or HP gate");
