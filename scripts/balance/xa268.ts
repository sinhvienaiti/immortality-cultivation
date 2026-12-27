/** Paired headless Survival experiments. One row per seed, profile and variant. */
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { FOES } from "../../src/content/data/foes";
import type { FoeRule, LiveWord, World } from "../../src/content/types";
import { answers } from "../../src/sim/foes";
import { runSurvival } from "./survival-bot";

// Only risk delaying a seal for shell or echo. The conservative policy
// also requires fewer keystrokes than the seal it would postpone.
const careful = process.argv.includes("--careful");
const shorter = careful || process.argv.includes("--shorter");
const contest = shorter || process.argv.includes("--contest");
function counterPick(world: World, old: LiveWord): LiveWord {
  if (old.slot === 5 || (old.kind !== "slot" && !(contest && old.kind === "seal"))) return old;
  const tells = world.beasts.list.flatMap(b => b.alive && b.foeTells ? b.foeTells.filter(t => !t.resolved) : [])
    .sort((a,b) => a.due - b.due);
  for (const t of tells) {
    if (old.kind === "seal" && t.rule !== "shell" && t.rule !== "echo") continue;
    if (answers(world, t.rule, old)) return old;
    const next = world.words.live.find(w => w.seat === old.seat && w.kitSlot >= 0 && !w.jammed &&
      w.state === "ready" && answers(world, t.rule, w));
    if (!next) continue;
    // A heavy attack also deals damage, so it can tie the seal for length.
    const allowTie = careful && t.rule === "shell";
    if (shorter && old.kind === "seal" && next.text.length >= old.text.length + Number(allowTie)) continue;
    const cost = 18 + Math.ceil(720 * (next.text.length - 1) / Math.max(1, world.seats[old.seat]!.profile.e));
    // Do not postpone an attack for a ward that takes longer than its pin.
    if (careful && t.rule === "swoop" && old.slot !== 1 && cost > FOES.pin) continue;
    if (t.due - world.tick >= cost) return next;
  }
  return old;
}

function play(seed: number, bot: "child" | "standard" | "fast", variant: FoeRule | "all" | "off", aware: boolean) {
  let choices = 0, changed = 0, warns = 0, counters = 0, strikes = 0, total = 0, kills = 0;
  const live = new Map<number, { at: number; family: string }>();
  const ages: Record<string, number[]> = {};
  const result = runSurvival({
    seed, bot, policy: "mobile", preset: "balanced", arena: "open", skills: DEFAULT_SKILLS, iceRain: "lotus",
    ...(variant === "off" ? {} : { foes: 2 as const, foeOnly: variant === "all" ? undefined : variant }),
    selectWord(world, old) {
      choices++;
      const pick = aware ? counterPick(world, old) : old;
      if (pick.text !== old.text) changed++;
      return pick;
    },
  }, world => {
    for (const e of world.events.lastTick()) {
      if (e.type === "spawn" && (FOES.carriers[e.species] || e.species === "phong-lang" || e.species === "nham-vien")) live.set(e.beast.serial, { at: e.tick, family: e.species });
      if (e.type === "death") {
        const birth = live.get(e.beast.serial);
        if (!birth) continue;
        live.delete(e.beast.serial);
        const age = e.tick - birth.at;
        const pair = ages[birth.family] ??= [0,0];
        pair[0]! += age;
        pair[1]!++;
        total += age;
        kills++;
      }
      if (e.type === "foe-tell") {
        if (e.stage === "warn") {
          if (e.due - e.tick < 60) throw Error("short warning");
          warns++;
        }
        if (e.stage === "counter") counters++;
        if (e.stage === "strike") strikes++;
      }
    }
    return false;
  });
  return {seed,bot,variant,aware,win:+(result.outcome === "victory"), hp:result.hp, tick:result.endTick,
    choices,changed,warns,counters,strikes,total,kills,ages,hash:result.checkpoints.at(-1),rules:result.header.rulesHash};
}

const [file, lane, from, to, ...variants] = process.argv.slice(2).filter(a => a !== "--contest" && a !== "--shorter" && a !== "--careful" && a !== "--aware-only");
const onlyAware = process.argv.includes("--aware-only");
const done = new Set(existsSync(file!) ? readFileSync(file!, "utf8").trim().split("\n").filter(Boolean).map(s => {
  const r = JSON.parse(s);
  return [r.seed,r.bot,r.variant,r.aware].join("/");
}) : []);
for (let seed = Number(from) + Number(lane); seed <= Number(to); seed += 2) {
  for (const bot of ["child","standard","fast"] as const) {
    for (const v of variants) for (const aware of v === "off" ? [false] : onlyAware ? [true] : [false,true]) {
      if (done.has([seed,bot,v,aware].join("/"))) continue;
      const row = play(seed, bot, v as FoeRule, aware);
      appendFileSync(file!, JSON.stringify(row)+"\n");
    }
  }
}
