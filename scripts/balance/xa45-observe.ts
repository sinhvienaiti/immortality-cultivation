/** Read-only telemetry, outside replay state. Only the requested final-boss fixture changes content. */
import type { LocalState, SimEvent, World } from "../../src/content/types";
import { FlowMeter } from "../../src/kit/balance/flow";
import { SIM } from "../../src/content/rules";

export type Boss = "tuong-lieu" | "taotie";
export interface BossMetrics {
  spawnedAt: number | null; killedAt: number | null; hpAtSpawn: number | null;
  hpMax: number | null; hpLeft: number | null; dealt: number; hpDamage: number; shieldDamage: number;
  byAttack: Record<string, { hp: number; shield: number; hits: number }>;
  attacks: Record<string, number>; casts: Record<string, number>; bossCasts: Record<string, number>;
  damageToBoss: Record<string, number>; frostDamage: number; frostBossDamage: number; frostHits: number;
  frostFreezeScheduledTicks: number; phases: number[]; minDistanceM: number | null;
}
let requested: Boss | null = null;
let state: { world: World; metrics: BossMetrics; flow: FlowMeter } | undefined;
export function configure(boss: Boss | null): void { requested = boss; state = undefined; }
export function attach(world: World): void {
  if (requested) Object.assign(world, { stage: { ...world.stage, boss: requested } });
  const metrics: BossMetrics = { spawnedAt: null, killedAt: null, hpAtSpawn: null, hpMax: null, hpLeft: null,
    dealt: 0, hpDamage: 0, shieldDamage: 0, byAttack: {}, attacks: {}, casts: {}, bossCasts: {},
    damageToBoss: {}, frostDamage: 0, frostBossDamage: 0, frostHits: 0, frostFreezeScheduledTicks: 0, phases: [], minDistanceM: null };
  state = { world, metrics, flow: new FlowMeter() };
  const push = world.events.push.bind(world.events);
  world.events.push = (event: SimEvent): void => {
    const boss = requested ?? "tuong-lieu";
    if (event.type === "spawn") {
      const b = world.beasts.list[event.beast.slot];
      if (b?.species === boss) { metrics.spawnedAt = event.tick; metrics.hpMax = b.hpMax; }
    }
    if (event.type === "death" && event.species === boss) metrics.killedAt = event.tick;
    if (event.type === "cast" && event.state === "resolved") {
      const slot = String(event.slot);
      metrics.casts[slot] = (metrics.casts[slot] ?? 0) + 1;
      if (metrics.spawnedAt !== null && metrics.killedAt === null) metrics.bossCasts[slot] = (metrics.bossCasts[slot] ?? 0) + 1;
    }
    if (event.type === "hit") {
      const b = world.beasts.list[event.beast.slot];
      const onBoss = b?.serial === event.beast.serial && b.species === boss;
      if (onBoss) metrics.damageToBoss[event.source] = (metrics.damageToBoss[event.source] ?? 0) + event.amount;
      // This matrix equips Frost Lance in slot 4; the control equips Crescent Barrage instead.
      if (event.source === "slot4" && world.seats[0]?.loadout.slot4 === "frost-lance") {
        metrics.frostDamage += event.amount; metrics.frostHits++;
        if (onBoss) metrics.frostBossDamage += event.amount;
      }
    }
    if (event.type === "skill-fx" && event.frost?.stage === "frost-hit")
      metrics.frostFreezeScheduledTicks += event.frost.holdTicks;
    if (event.type === "telegraph" && event.stage === "start" && !event.def.includes("devour")) {
      const b = event.source && world.beasts.list[event.source.slot];
      if (b && b.serial === event.source?.serial && b.species === boss)
        metrics.attacks[event.def] = (metrics.attacks[event.def] ?? 0) + 1;
    }
    push(event);
  };
}

/** Called after the real strike payment; shield absorption is reported separately from HP removed. */
export function noteIncoming(world: World, local: LocalState, def: string, hp: number, shield: number): void {
  if (state?.world !== world || !(def.startsWith("tuong-lieu-") || def.startsWith("taotie-"))) return;
  const hpLost = hp - local.hp, shieldLost = shield - local.shield;
  if (hpLost + shieldLost <= 0) return;
  const m = state.metrics, row = m.byAttack[def] ??= { hp: 0, shield: 0, hits: 0 };
  row.hp += hpLost; row.shield += shieldLost; row.hits++;
  m.hpDamage += hpLost; m.shieldDamage += shieldLost; m.dealt += hpLost + shieldLost;
}

export function sample(world: World, local: LocalState): boolean {
  if (state?.world !== world) throw new Error("xa45: observer not attached");
  const m = state.metrics;
  if (m.spawnedAt !== null && m.hpAtSpawn === null) m.hpAtSpawn = local.hp;
  const boss = world.beasts.list.find(b => b.species === (requested ?? "tuong-lieu"));
  if (boss) {
    m.hpLeft = boss.hp;
    const d = Math.hypot(boss.x - local.x, boss.z - local.z) / SIM.uPerM;
    m.minDistanceM = Math.min(m.minDistanceM ?? Infinity, d);
  }
  if (m.spawnedAt !== null && !m.phases.includes(world.boss.phase)) m.phases.push(world.boss.phase);
  if (world.phase !== "wave" && world.phase !== "lull" && world.phase !== "boss") return false;
  const live = world.words.live.filter(w => w.seat === 0 && w.kitSlot >= 0 && (w.state === "ready" || w.state === "typing"));
  const waiting = world.words.live.filter(w => w.seat === 0 && w.state === "waiting").length;
  const close = world.beasts.list.some(b => b.alive && (b.x - local.x) ** 2 + (b.z - local.z) ** 2 <= (3 * SIM.uPerM) ** 2);
  const danger = world.telegraphs.active.some(t => !t.cancelled && t.strikeTick >= world.tick);
  state.flow.feed({ danger: close || danger, hp: local.hp / local.hpMax, live: live.length,
    capped: live.length >= world.words.liveCap, backlog: waiting, busy: !!world.cardOffer || !!world.talismans?.realm,
    abandons: world.director.abandons });
  return false;
}
export function finish(outcome: "victory" | "defeat" | "timeout") {
  if (!state) throw new Error("xa45: missing observer");
  return { boss: state.metrics, flow: state.flow.summary(outcome === "victory" ? "won" : outcome === "defeat" ? "lost" : "quit") };
}
