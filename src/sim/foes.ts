import { canStartAttack, filmSafe } from "./skill-films";
import { FOES } from "../content/data/foes";
import { skillIn, PRIORITY_SLOTS } from "../content/data/skill-registry";
import { CHAN_NGUYEN } from "../content/rules";
import type { BeastState, FoeRule, FoeTell, LiveWord, World } from "../content/types";
import { damageBeast } from "./combat";
import { pressureHeld } from "./forge-pressure";
import { emit } from "./events";
import { cancelSourceTelegraphs } from "./telegraph";

function signal(world: World, b: BeastState, t: FoeTell, stage: "warn" | "counter" | "strike" | "cancel"): void {
  emit(world, { type: "foe-tell", beast: { slot: b.slot, serial: b.serial }, stage, rule: t.rule, due: t.due });
}

export function warnFoe(world: World, b: BeastState): void {
  if (world.header.foes !== 2 || !world.survival || world.arena !== "open" || b.boss) return;
  const seen = world.foeWaves ??= {};
  if (!canStartAttack(world, b)) {
    if (b.elite || FOES.carriers[b.species]) b.warningPending = true;
    return;
  }
  delete b.warningPending;
  let rules: readonly FoeRule[];
  if (b.elite) {
    // Do not advance any of the wave or word generators.
    const mix = Math.imul(world.header.seed ^ Math.imul(b.serial, 0x9e3779b1), 0x85ebca6b) >>> 0;
    const family = b.species === "hoa-nha" || b.species === "thiet-giap-tru" || b.species === "thach-thu"
      ? b.species : "ground";
    rules = FOES.pairs[family][mix >>> 31]!;
  } else {
    const first = FOES.carriers[b.species];
    if (!first || seen[first] === b.wave) return;
    seen[first] = b.wave;
    rules = [first];
  }
  const slowest = Math.min(...world.seats.map(s => s.kPm));
  const lead = FOES.windup + Math.max(0, Math.round((1000 - slowest) * (FOES.slowWindup - FOES.windup) / 250));
  for (const [index, rule] of rules.entries()) {
    if (world.header.foeOnly && rule !== world.header.foeOnly) continue;
    const tells = b.foeTells ??= [];
    const tell = { rule, due: world.tick + lead + index * FOES.secondDelay, resolved: false };
    tells.push(tell);
    signal(world, b, tell, "warn");
  }
}

/** Read only the word face and equipped skills. A custom kit can lack a ward or an attack. */
export function answers(world: World, rule: FoeRule, word: LiveWord): boolean {
  const slot = word.slot;
  if (word.kind !== "slot" || !slot) return false;
  const loadout = world.seats[word.seat]!.loadout;
  switch (rule) {
    case "shell": {
      const heavy = PRIORITY_SLOTS.filter(s => skillIn(loadout, s).role === "attack").at(-1);
      return heavy ? slot === heavy : word.text.length >= 5;
    }
    case "swoop": return PRIORITY_SLOTS.some(s => skillIn(loadout, s).role === "guard")
      ? slot !== 1 && skillIn(loadout, slot).role === "guard" : word.text.length === 3;
    case "nest": return word.text.length <= FOES.short + (world.seats[word.seat]!.profile.e >= FOES.longDeckWpm ? 1 : 0);
    case "echo": return new Set(word.text).size < word.text.length;
  }
}

/** Swarms share a cluster. An elite guards up to two ordinary packmates. */
function brood(world: World, b: BeastState): BeastState[] {
  return world.beasts.list.filter(other => other !== b && other.alive && !other.elite && !other.boss && !other.general &&
    (b.cluster >= 0 ? other.cluster === b.cluster : other.wave === b.wave && other.species === b.species))
    .sort((a, c) => a.serial - c.serial).slice(0, b.cluster >= 0 ? 6 : 2);
}

export function counterFoes(world: World, word: LiveWord): void {
  if (!world.foeWaves || !word.slot) return;
  for (const b of world.beasts.list) {
    if (!b.alive || !b.foeTells) continue;
    for (const t of b.foeTells) {
      if (t.resolved || world.tick > t.due || !answers(world, t.rule, word)) continue;
      t.resolved = true;
      signal(world, b, t, "counter");
      const hit = (target: BeastState, pct: number) => damageBeast(world, target, Math.ceil(target.hpMax * pct / 100), "typed",
        { seat: word.seat, source: `slot${word.slot!}`, grade: null, scaled: true, cardSecondary: true });
      if (t.rule === "swoop") {
        cancelSourceTelegraphs(world, b);
        b.attackAt = Math.max(b.attackAt, world.tick + FOES.pin);
      }
      if (t.rule === "nest") for (const other of brood(world, b)) hit(other, FOES.splash);
      if (t.rule === "echo") b.hardUntil = Math.max(b.hardUntil, world.tick + FOES.pin);
      hit(b, b.elite ? FOES.eliteHit : b.general ? FOES.generalHit : 100);
      break; // One completion cannot solve both tells of the same elite.
    }
  }
}

function strike(world: World, b: BeastState, rule: FoeRule): void {
  const shield = (target: BeastState) => {
    target.foeShield = Math.ceil(target.hpMax * FOES.shieldPct / 100);
    if (world.header.evenHits === 1) target.legacyShield = target.foeShield;
  };
  switch (rule) {
    case "shell": shield(b); break;
    case "nest":
      shield(b);
      for (const other of brood(world, b)) shield(other);
      break;
    case "swoop": b.longDive = true; break;
    case "echo":
      for (const seat of world.seats) if (!filmSafe(world, seat.seat) && seat.chanNguyenPm < CHAN_NGUYEN.full * 1000)
        seat.chanNguyenPm = Math.max(0, seat.chanNguyenPm - FOES.drain);
      break;
  }
}

export function stepFoes(world: World): void {
  if (!world.foeWaves) return;
  for (const b of world.beasts.list) {
    if (b.warningPending && b.alive) warnFoe(world, b);
    if (!b.foeTells) continue;
    for (const t of b.foeTells) {
      if (t.resolved || (b.alive && world.tick < t.due)) continue;
      t.resolved = true;
      const active = b.alive && !pressureHeld(world, b);
      if (active) strike(world, b, t.rule);
      signal(world, b, t, active ? "strike" : "cancel");
    }
  }
}
