import { filmSafe } from "./skill-films";
import { HABITS } from "../content/data/habits";
import type { BeastState, Habit, HabitState, HabitTell, LiveWord, PointU, World } from "../content/types";
import { insideArena } from "./arena";
import { chargeEnd } from "./bell-wall";
import { emit } from "./events";
import { dist2, mmToU, pm, stepTowards, unitPm, within } from "./fixed";
import { beastDamage, controlled } from "./pressure";
import { survivalDamageTaken } from "./survival-strike";
import { blockHeroMelee } from "./wards";
import { beastAt } from "./world";

const rules = HABITS.rules;
const ref = (b: BeastState) => ({ slot: b.slot, serial: b.serial });
const fresh = (): HabitState => ({ cursor: 0, next: 0, last: null });

function end(w: World, t: HabitTell, stage: "cancel" | "counter" | "strike"): void {
  delete w.habits!.active;
  emit(w, { type: "habit-tell", stage, ...t });
}

/** Devour locks the preceding slot, never a future word. The lateral exit is always available. */
export function habitWord(w: World, word: LiveWord): void {
  if (w.phase !== "wave" || word.kind !== "slot" || !word.slot) return;
  const state = w.habits ??= fresh();
  state.last = word.slot;
  const t = state.active;
  if (t?.rule !== "devour" || t.slot === word.slot || w.tick > t.due) return;
  const wolf = beastAt(w, t.beast);
  if (wolf) wolf.hardUntil = Math.max(wolf.hardUntil, w.tick + rules.devour.stagger);
  end(w, t, wolf ? "counter" : "cancel");
}

function offset(p: PointU, axis: PointU, mm: number): PointU {
  return { x: p.x + pm(mmToU(mm), axis.x), z: p.z + pm(mmToU(mm), axis.z) };
}

function start(w: World, state: HabitState, rule: Habit, hero: PointU): boolean {
  if (rule === "devour" && state.last === null) return false;
  const def = rules[rule];
  let carrier: BeastState | undefined;
  let best = Infinity;
  for (const b of w.beasts.list) {
    const ape = rule === "eye" && b.species === rules.eye.species;
    const swarm = rule === "eye" && b.species === rules.eye.swarm && b.cluster >= 0;
    if (!b.alive || (!swarm && b.species !== def.species) || (!ape && b.elite) || b.summoned || b.general || b.boss || b.habitUsed ||
        filmSafe(w, 0, w.tick, b) || b.wave !== w.waves.index || b.telegraph >= 0 || controlled(w, b) || b.foeTells?.some(t => !t.resolved)) continue;
    const d = dist2(b.x, b.z, hero.x, hero.z);
    if (d < mmToU(HABITS.minMm) * mmToU(HABITS.minMm) || d > mmToU(HABITS.rangeMm) * mmToU(HABITS.rangeMm)) continue;
    if (d < best || (d === best && carrier && b.serial < carrier.serial)) { carrier = b; best = d; }
  }
  if (!carrier) return false;
  const b = carrier;
  const axis = { x: 0, z: 0 };
  unitPm(hero.x - b.x, hero.z - b.z, axis);
  let anchor = { x: hero.x, z: hero.z };
  let partner: BeastState | undefined;
  if (rule === "eye") anchor = offset(hero, axis, -rules.eye.offsetMm);
  if (rule === "relay") {
    partner = w.beasts.list.find(o => o !== b && o.alive && !o.elite && !o.summoned && o.wave === b.wave && o.species === b.species &&
      b.cluster >= 0 && o.cluster === b.cluster && !o.foeTells?.some(t => !t.resolved));
    if (!partner) return false;
    const side = { x: -axis.z, z: axis.x };
    anchor = offset(hero, side, rules.relay.offsetMm);
    if (!insideArena(anchor.x, anchor.z, "open")) anchor = offset(hero, side, -rules.relay.offsetMm);
  }
  if (!insideArena(anchor.x, anchor.z, "open")) return false;
  const t: HabitTell = { rule, beast: ref(b), due: w.tick + def.lead, axis, anchor,
    slot: rule === "devour" ? state.last : null, ...(partner ? { partner: ref(partner) } : {}) };
  state.active = t;
  b.habitUsed = true;
  state.next = t.due + HABITS.gapTicks;
  emit(w, { type: "habit-tell", stage: "warn", ...t });
  return true;
}

function leap(b: BeastState, to: PointU, mm: number): void {
  stepTowards(b.x, b.z, to.x, to.z, mmToU(mm), b);
  b.cell = -1;
}

/** Locked footprints. Never home on a new position after the warning. */
function resolve(w: World, t: HabitTell, b: BeastState, hero: PointU): boolean {
  const { anchor: a, axis } = t;
  const near = (mm: number) => within(hero.x, hero.z, a.x, a.z, mmToU(mm));
  const side = Math.abs((hero.x - a.x) * axis.z - (hero.z - a.z) * axis.x);
  switch (t.rule) {
    case "pounce": {
      const stop = chargeEnd(w, b, b, a);
      leap(b, stop, rules.pounce.leapMm);
      if (stop.x === a.x && stop.z === a.z && side <= mmToU(rules.pounce.widthMm) * 1000) return true;
      b.hardUntil = w.tick + rules.pounce.stumble;
      return false;
    }
    case "tunnel": {
      if (!near(rules.tunnel.radiusMm)) {
        b.slows.push({ source: "tunnel", pct: rules.tunnel.slowPct, until: w.tick + rules.tunnel.slowTicks });
        return false;
      }
      const exit = offset(a, axis, rules.tunnel.behindMm);
      const point = insideArena(exit.x, exit.z, "open") ? exit : a;
      const stop = chargeEnd(w, b, b, point);
      b.x = stop.x; b.z = stop.z; b.cell = -1;
      return stop.x === point.x && stop.z === point.z;
    }
    case "eye": {
      if (near(rules.eye.radiusMm) || !near(rules.eye.outerMm)) return false;
      if (filmSafe(w, 0)) return true;
      const hp = beastDamage(w, rules.eye.hp);
      if (blockHeroMelee(w, 0, b, survivalDamageTaken(w, 0, hp))) return false;
      emit(w, { type: "hero-strike", seat: 0, hp, species: b.species, source: t.beast, kind: "melee" });
      return true;
    }
    case "relay":
      if (near(rules.relay.radiusMm)) return false;
      w.habits!.sprint = { beast: t.partner!, until: w.tick + rules.relay.duration };
      return true;
    case "devour":
      if (side > mmToU(rules.devour.widthMm) * 1000) return false;
      b.chargedBiteUntil = w.tick + rules.devour.duration;
      return true;
  }
}

/** Called after cleanup, including the last tick of a wave. Only replayed Survival coordinates enter. */
export function stepHabits(w: World): void {
  const state = w.habits ??= fresh();
  const hero = w.heroes![0]!;
  const active = w.phase === "wave" && !w.cardOffer && w.seats[0]!.downUntil <= w.tick;
  if (state.sprint && (!active || w.tick >= state.sprint.until || !beastAt(w, state.sprint.beast))) delete state.sprint;
  if (!active) state.last = null;
  const t = state.active;
  if (t) {
    const b = beastAt(w, t.beast);
    if (!active || !b || (t.partner && !beastAt(w, t.partner)) || controlled(w, b)) end(w, t, "cancel");
    else if (w.tick >= t.due) end(w, t, resolve(w, t, b, hero) ? "strike" : "counter");
    return;
  }
  if (!active || w.tick < state.next || w.tick % HABITS.scanTicks) return;
  if (w.header.habitOnly) { start(w, state, w.header.habitOnly, hero); return; }
  for (let i = 0; i < HABITS.order.length; i++) {
    const index = (state.cursor + i) % HABITS.order.length;
    if (start(w, state, HABITS.order[index]!, hero)) {
      state.cursor = (index + 1) % HABITS.order.length;
      break;
    }
  }
}
