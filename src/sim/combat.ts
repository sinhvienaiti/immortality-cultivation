import { FEEL, autoRange, enabled, feelKill } from "./feel";
// Source: games/dragon-hold/src/sim/combat.ts @06cd4e6 (adapted: the damage part only — canon §7.2 order on whole HP with a half-up mulDiv at each step, typed hits ignore armour, the area cap per swarm cluster, the 4 m / 50 % redirect; no lock protection, no minimum damage; world.ts emits `death`)
/**
 * Damage (canon §7.2, D38): whole HP; order P → × M_q → × M_hệ → × (1 + Σ
 * bucket, ≤ +50 %) → × extra (falloff, pierce, redirect) → × vulnerable (phá
 * thế × 1.5) → armour or resist (non-typed only: G / (G + 100), ≤ 75 %) →
 * cluster cap (one area hit takes ≤ 60 % of a swarm cluster's HP now) → HP
 * left, each step a half-up `mulDiv`. Typed hits ignore armour. A hit whose
 * target died first goes to the nearest live beast within 4 m at 50 %.
 * `damageBeast` sets hp, alive, killedBy and killedBySeat, books the share
 * (effective damage only, shares.ts), emits `hit`, gives typed damage's Thế
 * (posture.ts postureFromTypedHp), skips damage-immune beasts (the Vương's
 * roar) and stamps `lastHitTick` (Hồi Nguyên); world.ts cleanup emits `death`.
 * Đánh nền (`auto`) is checked here: range from `origin`, the school's rate,
 * not while down; it lands +18 ticks later in `stepAutoHits`.
 * Owner: Lane 4.
 */
import { HIT_TIER, SCHOOL_ELEMENT } from "../content/data/school-kiem";
import { skillById } from "../content/data/skill-registry";
import { evenContacts, spreadPct } from "../content/even-hits";
import { DAMAGE, ELEMENT, FORMATION, GRADE, STRENGTH, matchMode } from "../content/rules";
import type { BaseSkillId, BeastRef, BeastState, CardWordEffect, DamageType, Element, FeedbackTier, Grade, HitSource, PendingStrike, PointU, SimCommand, SkillId, World } from "../content/types";
import { emit } from "./events";
import { cardVulnerablePm, onCardHit } from "./card-word";
import { cardDamagePm } from "./card-effects";
import { dist2, mmToU, msToTicks, mulDiv, uToM, within } from "./fixed";
import { damageImmune, isBroken, postureFromTypedHp } from "./posture";
import { onTalismanBossDamage } from "./talismans";
import { bucketAdd } from "./shares";
import { primeGradedArea, speciesDef } from "./targeting";

const CRIT_MARK = { crit: true } as const;
const DOT_MARK = { dot: true } as const;

/** Per-contact result for the original cast budget, before redistribution. */
interface LegacyHit {
  /** Old ceiling (HP), or a separately scaled Van Kiem share before vulnerability. */
  limit?: number;
  amount?: number;
  dealt: number;
}

/** Who dealt a hit (share bucket and reports follow `source`). */
export interface HitBy {
  /** Output for the cast's original budget. Never deducted from actual HP. */
  readonly legacy?: LegacyHit;
  /** Presentation only. Pre-scaled forge shares must not trigger card callbacks. */
  readonly preScaledCrit?: boolean;
  readonly dot?: true;
  readonly cleave?: { readonly launchTick: number; readonly powerPm: number };
  /** NĐ6 identity shared by the victims of one blade/line/beat. */
  readonly strikeId?: string;
  readonly talisman?: boolean;
  readonly card?: CardWordEffect;
  readonly cardSecondary?: boolean;
  readonly seat: number;
  readonly source: HitSource;
  /** The skill behind the hit, copied to the `hit` event; absent for Ấn, Tẩy, cards, mechanisms. */
  readonly skill?: SkillId | BaseSkillId;
  readonly grade: Grade | null;
  /** `amount` already went through P → M_q → M_hệ → bucket (ô 1 splits one word's damage after that part). */
  readonly scaled?: boolean;
  /** Extra factor ‰ after the bucket: ô 2 falloff, ô 1 pierce, the 50 % redirect. */
  readonly factorPm?: number;
  /** One area hit's swarm-cluster cap (createAreaHit); null for single-target hits. */
  readonly area?: AreaHit | null;
  /** At most this much HP from this hit (Lạc Kiếm Trận's 4 W a cast), applied with the cluster cap. */
  readonly limit?: number;
  /** Contacts still sharing this area's cluster cap, including this one. */
  readonly clusterHits?: number;
  /** One HP apiece for later blows sharing the same area budget. */
  readonly clusterReserve?: number;
  /** Forecast within clusterReserve for this particular target. */
  readonly later?: number;
}

/** The 60 % swarm-cluster budget of one area hit (canon §7.2, BALANCE §9.1). */
export interface AreaHit {
  readonly clusters: number[];
  readonly left: number[];
  reserve?: Record<number, number>;
  legacyLeft?: Record<number, number>;
  floorRoom?: Record<number, number>;
}

export const createAreaHit = (): AreaHit => ({ clusters: [], left: [] });

/** Instrumentation lives entirely in talisman state; legacy worlds allocate nothing. */
export function nextStrikeId(world: World): string | undefined {
  if (world.talismans) return `hit:${world.talismans.nextStrikeId++}`;
  return undefined;
}

// ── Units and factors ──────────────────────────────────────────────────────

/** HP of W × 100 at the world's realm: W × 90 × g(K) (canon §7.1), half up. */
export function wHpOf(world: World, w100: number): number {
  return mulDiv(w100 * STRENGTH.wHp, world.gPm, 100_000);
}

/** P_ref(K) = 100 × g(K) HP: one ô 1 word of quality 1.00 (canon §7.1, §12.1). */
export function pRefOf(world: World): number {
  return mulDiv(STRENGTH.pRefHp, world.gPm, 1000);
}

/** reduction = G / (G + 100), capped at 75 %, in permille (canon §7.2). */
export function reductionPm(armourG: number): number {
  if (armourG <= 0) return 0;
  const pm = mulDiv(armourG, 1000, armourG + 100);
  const cap = DAMAGE.reductionCapPct * 10;
  return pm > cap ? cap : pm;
}

const TYPED: ReadonlySet<HitSource> = new Set<HitSource>(["slot1", "slot2", "slot3", "slot4", "slot5", "seal", "cleanse"]);
const SKILLS: ReadonlySet<HitSource> = new Set<HitSource>(["slot1", "slot2", "slot3", "slot4", "slot5"]);

/** Hits from words (canon §7.2 "Gõ"). */
export const isTypedSource = (source: HitSource): boolean => TYPED.has(source);

/** M_hệ ‰ (canon §11, D23): counter × 1.30, countered × 0.80, within 0.60–1.60; vô hệ on either side: 1.00. */
export function elementPm(attack: Element | null, target: Element | null): number {
  if (attack === null || target === null) return 1000;
  let pm = 1000;
  if (ELEMENT.counters[attack] === target) pm = ELEMENT.counterPm;
  else if (ELEMENT.counters[target] === attack) pm = ELEMENT.counteredPm;
  return pm > DAMAGE.elementMaxPm ? DAMAGE.elementMaxPm : pm < DAMAGE.elementMinPm ? DAMAGE.elementMinPm : pm;
}

/** The solo Tâm nhãn is lit (not captured): Công, Thủ and Dưỡng work (canon §8.2). */
export function tamNhanOn(world: World): boolean {
  if (matchMode(world.header) === "survival") return true;
  const node = world.formation.nodes[0];
  return node !== undefined && node.on;
}

/**
 * Σ of the seat's same-bucket increases for skill damage, ‰ (canon §7.2: ≤ +50 %):
 * Tâm nhãn Công +8 %, Tích Kiếm −8 % … +24 %, survival cards ≤ +40 %.
 * Classic slot 1 does not receive cards. Soul swords apply their word at contact.
 * Đánh nền, mechanisms and đan phù get none.
 */
export function bucketPm(world: World, seat: number, source: HitSource, word?: CardWordEffect, beast?: BeastState): number {
  if (!SKILLS.has(source)) return 0;
  let pm = tamNhanOn(world) ? FORMATION.tamNhan.attackPct * 10 : 0;
  const state = world.seats[seat];
  if (state !== undefined && state.loadout.tamPhap === "tich-kiem") pm += world.skills.seats[seat]?.tichKiemPm ?? 0;
  pm += cardDamagePm(world, seat, source, word, beast);
  const cap = DAMAGE.bucketCapPct * 10;
  return pm > cap ? cap : pm;
}

/** P → × M_q → × M_hệ → × (1 + Σ bucket) (canon §7.2), half up at each step. */
export function scaleHit(world: World, seat: number, p: number, grade: Grade | null, source: HitSource, target: Element | null, word?: CardWordEffect, beast?: BeastState, attack: Element = SCHOOL_ELEMENT): number {
  let d = p;
  if (grade !== null) d = mulDiv(d, GRADE.mqPm[grade], 1000);
  const element = elementPm(isTypedSource(source) ? attack : null, target);
  if (element !== 1000) d = mulDiv(d, element, 1000);
  const bucket = bucketPm(world, seat, source, word, beast);
  if (bucket !== 0) d = mulDiv(d, 1000 + bucket, 1000);
  const chain = world.souls?.[seat]?.chain;
  if (chain?.damagePm && isTypedSource(source)) d = mulDiv(d, 1000 + chain.damagePm, 1000);
  if (word && source !== "slot1") d = mulDiv(d, word.critPm, 1000);
  return d;
}

/** One ô 1 word's damage, computed once (canon §12.1, D38): P_ref × M_q × M_hệ × (1 + bucket). */
export function wordDamage(world: World, seat: number, grade: Grade, target: Element | null = null): number {
  return scaleHit(world, seat, pRefOf(world), grade, "slot1", target);
}

/** A word's damage over `swords` swords: equal shares, the rest on the last (canon §12.1, D38). */
export function splitWord(total: number, swords: number): number[] {
  const n = swords > 0 ? swords : 1;
  const share = Math.floor(total / n);
  const out: number[] = [];
  for (let k = 0; k < n; k += 1) out.push(k === n - 1 ? total - share * (n - 1) : share);
  return out;
}

// ── Damage to beasts ───────────────────────────────────────────────────────

/** The live beast a ref names, or null (dead, freed, or the slot reused). */
export function beastByRef(world: World, ref: BeastRef): BeastState | null {
  const beast = world.beasts.list[ref.slot];
  return beast !== undefined && beast.alive && beast.serial === ref.serial ? beast : null;
}

/** Forecasts live only for the current batch. No state shared by casts or seats. */
export function evenShare(left: number, contacts: number): number {
  return Math.ceil(Math.max(0, left) / Math.max(1, contacts));
}

/**
 * First-come pools spend the focused part first. The last floor(cap*pct/100)
 * HP are reserved for the forecast. Only actual damage reduces left, so
 * overkill, shield absorption and the single-blow ceiling refund that reserve.
 */
export function splitLimit(skill: NonNullable<HitBy["skill"]>, cap: number, left: number, contacts: number): number {
  const room = Math.max(0, left);
  const reserve = Math.min(room, Math.floor(cap * spreadPct(skill) / 100));
  return room - reserve + evenShare(reserve, contacts);
}

export function clusterHits(victims: readonly BeastState[], index: number): number {
  const cluster = victims[index]!.cluster;
  let n = 1;
  if (cluster >= 0) for (let j = index + 1; j < victims.length; j++)
    if (victims[j]!.alive && victims[j]!.cluster === cluster) n++;
  return n;
}

/** A front can run out between two members of the same swarm. Forecast
 * the old payment in victim order before the first one spends it. This
 * is only a floor reserve; the real legacy ledger owns procs and shields. */
export function reserveFront(world: World, area: AreaHit, victims: readonly BeastState[], budget: number,
  cast: {seat: number; grade: Grade; card?: CardWordEffect; gradeDamagePm?: number; slotDamagePm?: number},
  source: "slot3" | "slot4", base: (b: BeastState) => number): void {
  if (budget <= 0 || !victims.some(b => b.cluster >= 0)) return;
  const projected = createAreaHit();
  const paid = new Map<number, number>();
  for (const b of victims) {
    if (damageImmune(world, b)) continue;
    const id = b.cluster;
    primeGradedArea(world, projected, b, cast.gradeDamagePm ?? cast.slotDamagePm);
    const single = scaleHit(world, cast.seat, base(b), cast.grade, source, speciesDef(b.species).element, cast.card, b);
    const cap = id < 0 ? budget : clusterLeft(world, projected, id);
    const hp = Math.min(b.hp, Math.max(0, Math.min(single, cap, budget) - (b.legacyShield ?? b.foeShield ?? 0)));
    budget -= hp;
    if (id >= 0) {
      clusterTake(projected, id, hp);
      paid.set(id, (paid.get(id) ?? 0) + hp);
    }
    if (budget === 0) {
      const room = area.floorRoom ??= {};
      for (const [cluster, amount] of paid) room[cluster] = Math.floor(amount * 6 / 5);
      break;
    }
  }
}

/** HP this area hit may still take from `cluster`: 60 % of the cluster's HP when the hit first meets it (floor, as Rồng). */
function clusterLeft(world: World, area: AreaHit, cluster: number): number {
  const at = area.clusters.indexOf(cluster);
  if (at >= 0) return area.left[at]!;
  let hp = 0;
  for (const mate of world.beasts.list) if (mate.alive && mate.cluster === cluster) hp += mate.hp;
  const left = Math.floor((hp * DAMAGE.clusterCapPct) / 100);
  area.clusters.push(cluster);
  area.left.push(left);
  return left;
}

/** Reads a cluster's remaining area cap without reserving it. */
export function areaClusterLeft(world: World, area: AreaHit, cluster: number): number {
  const at = area.clusters.indexOf(cluster);
  if (at >= 0) return area.left[at]!;
  let hp = 0;
  for (const mate of world.beasts.list) if (mate.alive && mate.cluster === cluster) hp += mate.hp;
  return Math.floor((hp * DAMAGE.clusterCapPct) / 100);
}

function clusterTake(area: AreaHit, cluster: number, amount: number): void {
  const at = area.clusters.indexOf(cluster);
  if (at >= 0) area.left[at] = area.left[at]! - amount;
}

const tierOf = (source: HitSource, grade: Grade | null): FeedbackTier => {
  const base = HIT_TIER[source];
  return grade === "flash" || grade === "perfect" ? ((base < 5 ? base + 1 : 5) as FeedbackTier) : base;
};

function cardHit(world: World, by: HitBy): boolean {
  if (by.source === "slot1") return !!world.souls && !!by.card;
  return (by.source === "slot2" || by.source === "slot4" || by.source === "slot5") && (!world.talismans || !!by.card?.talisman);
}

/**
 * Deals `amount` (P before multipliers, or a scaled share with `by.scaled`) to
 * `beast`; returns the effective damage (≤ HP left). Sets alive, hp, killedBy,
 * killedBySeat and lastHitTick, emits `hit`; world.ts cleanup emits `death`.
 */
export function damageBeast(world: World, beast: BeastState, amount: number, type: DamageType, by: HitBy): number {
  if (!beast.alive || amount <= 0 || world.phase === "victory" || world.phase === "defeat") return 0;
  // The Vương's roar between phases: no damage (canon §10.5).
  if (damageImmune(world, beast)) return 0;
  let d = by.scaled === true ? amount : scaleHit(world, by.seat, amount, by.grade, by.source, speciesDef(beast.species).element, by.card, beast);
  const factor = by.factorPm ?? 1000;
  if (factor !== 1000) d = mulDiv(d, factor, 1000);
  const broken = isBroken(world, beast);
  const punish = broken && isTypedSource(by.source) && enabled(world, FEEL.breach);
  const vulnerable = Math.max(punish ? 750 : broken ? DAMAGE.brokenPm - 1000 : 0, cardVulnerablePm(world, beast));
  if (vulnerable > 0) d = mulDiv(d, 1000 + vulnerable, 1000);
  if (type !== "typed") {
    const tier = type === "physical" ? beast.armour : beast.resist;
    const reduction = reductionPm(DAMAGE.armourG[tier] ?? 0);
    if (reduction > 0) d = mulDiv(d, 1000 - reduction, 1000);
  }
  const contact = evenContacts(world.header.evenHits, by.skill) && type === "typed" && by.skill !== undefined && !by.cardSecondary;
  const uncapped = d;
  // Walk the old caps in victim order, independently of the HP shared by the
  // new rule. Each cast owns its pools, each area owns its cluster allowance.
  const legacy = contact ? by.legacy : undefined;
  let proc = legacy?.amount === undefined ? d : mulDiv(legacy.amount, 1000 + vulnerable, 1000);
  const oldLimit = legacy ? legacy.limit : by.limit;
  if (oldLimit !== undefined) proc = Math.min(proc, oldLimit);
  const area = by.area ?? null;
  let floorFunded = false;
  if (area !== null && beast.cluster >= 0) {
    const left = clusterLeft(world, area, beast.cluster);
    if (contact) {
      const expected = (by.clusterHits ?? 1) + (by.clusterReserve ?? 0);
      const reserve = (area.reserve ??= {})[beast.cluster] ??= Math.floor(left * spreadPct(by.skill!) / 100);
      // Tiny pools cannot promise more than one HP apiece. Book the
      // guaranteed point first, then draw any extra in original order.
      floorFunded = reserve > 0 && reserve <= expected;
      const shared = Math.min(left, reserve);
      d = Math.min(d, left - shared + evenShare(shared, expected));
      const budget = area.legacyLeft ??= {};
      proc = Math.min(proc, budget[beast.cluster] ??= left);
      // Fund future floors from today's shares before spending the 20%
      // margin. Never turn an actual contact into a zero if forecasts miss.
      if (by.clusterReserve !== undefined || area.floorRoom?.[beast.cluster] !== undefined) {
        const room = area.floorRoom ??= {};
        const max = room[beast.cluster] ??= Math.floor(left * 120 / 100);
        // Once the floors alone consume the allowance, no later contact
        // may take a second HP even if subsequent predictions shrink.
        if (max <= expected) room[beast.cluster] = 0;
        const later = by.later ?? 0;
        // Keep future floors on the same target where possible. When the
        // cluster has less than three HP per contact, shave one point off
        // small ticks (at most a quarter of max HP) for later waves.
        if (d < beast.hp && later) {
          d = Math.min(d, beast.hp - later - 1);
          if (expected * 3 > left && reserve > 0 && d * 4 <= beast.hpMax) d = Math.max(1, d - 1);
        }
        // A lethal blow cancels this victim's remaining contacts.
        const needed = d >= beast.hp && max - beast.hp >= expected - later - 1 ? expected - later : expected;
        d = Math.min(d, room[beast.cluster]! - needed + 1);
      }
    } else d = Math.min(d, left);
  }
  // A swarm whose old allowance has run dry must still show each contact,
  // but cannot collect another beast's share of the remaining cast.
  if (beast.cluster >= 0 && (legacy?.limit ?? 1) <= 0) d = Math.min(d, 1);
  if (by.limit !== undefined && d > by.limit) d = by.limit;
  // Before the shield: a fully absorbed strike must still do zero. Never revive a dead target.
  if (contact && d <= 0) d = beast.boss ? Math.max(1, Math.floor(uncapped / 20)) : 1;
  if (world.header.evenHits === 1 && (beast.legacyShield !== undefined || beast.foeShield)) {
    const shield = beast.legacyShield ?? beast.foeShield!;
    // Non-skill hits wear both shells, even after one shell has gone.
    beast.legacyShield = Math.max(0, shield - Math.max(0, contact ? proc : d));
    if (contact) proc -= shield;
  }
  proc = contact ? Math.max(0, Math.min(beast.hp, proc)) : d;
  if (legacy) legacy.dealt = proc;
  if (contact && area && beast.cluster >= 0) area.legacyLeft![beast.cluster]! -= proc;
  // A one-use shell is separate from armour, including for typed hits.
  if (beast.foeShield && d > 0) {
    const blocked = Math.min(d, beast.foeShield);
    beast.foeShield -= blocked;
    d -= blocked;
  }
  if (d > beast.hp) d = beast.hp;
  if (d <= 0) {
    // The earlier rules may already have broken this shell. Preserve the
    // paid callback without inventing a real hit or showing a damage number.
    if (contact && proc > 0) {
      if (cardHit(world, by))
        onCardHit(world, beast, by.seat, proc, by.card, by.cardSecondary);
      postureFromTypedHp(world, beast, proc, by.source);
    }
    return 0;
  }
  const trigger = !contact || proc > 0;
  const triggerHp = contact ? proc : d;
  if (trigger && world.talismans) {
    const state = world.talismans;
    const id = by.strikeId ?? nextStrikeId(world)!;
    // A parent hit may already have reduced HP to zero before a card callback.
    const snapshot = state.strikeSnapshot[id] ??= world.beasts.list
      .filter(b => b.alive && b.hp > 0).map(b => ({ x: b.x, z: b.z }));
    if (d >= beast.hp) {
      const radius = mmToU(6000);
      state.kills[beast.serial] = {
        talisman: by.strikeId !== undefined && by.talisman === true,
        crowd: snapshot.filter(b => within(b.x, b.z, beast.x, beast.z, radius)).length,
      };
    }
  }
  if (world.feel) {
    world.feel.lastHit = world.tick;
    if (punish) world.feel.breaches++;
  }
  beast.hp -= d;
  if (trigger) onTalismanBossDamage(world, beast);
  beast.lastHitTick = world.tick;
  if (area !== null && beast.cluster >= 0) {
    clusterTake(area, beast.cluster, contact ? Math.min(d, clusterLeft(world, area, beast.cluster)) : d);
    if (contact) {
      const remaining = area.reserve!;
      remaining[beast.cluster] = Math.min(clusterLeft(world, area, beast.cluster), remaining[beast.cluster]! - Number(floorFunded));
    }
    if (area.floorRoom?.[beast.cluster] !== undefined) area.floorRoom[beast.cluster] = Math.max(0, area.floorRoom[beast.cluster]! - d);
  }
  bucketAdd(world, by.source, d);
  emit(world, {
    type: "hit",
    ...(by.cleave ? { cleave: by.cleave } : {}),
    beast: { slot: beast.slot, serial: beast.serial },
    amount: d,
    damageType: type,
    bucket: isTypedSource(by.source) ? "typed" : by.source === "auto" ? "auto" : by.source === "mechanism" ? "mechanism" : by.source === "consumable" ? "consumable" : "formation",
    source: by.source,
    ...(by.skill !== undefined ? { skill: by.skill } : {}),
    seat: by.seat,
    grade: by.grade,
    tier: tierOf(by.source, by.grade),
    x: uToM(beast.x),
    z: uToM(beast.z),
    hpLeft: beast.hp,
    ...(world.header.evenHits === 1 && (by.preScaledCrit || ((world.souls || by.source !== "slot1") && (by.card?.critPm ?? 1000) > 1000)) ? CRIT_MARK : undefined),
    ...(world.header.evenHits === 1 && by.dot ? DOT_MARK : undefined),
  });
  if (trigger && type === "typed" && cardHit(world, by)) onCardHit(world, beast, by.seat, triggerHp, by.card, by.cardSecondary);
  if (beast.hp > 0) {
    // Each whole W of typed damage takes 1 Thế (canon §10.7).
    if (trigger && type === "typed") postureFromTypedHp(world, beast, triggerHp, by.source);
    return d;
  }
  beast.alive = false;
  beast.hp = 0;
  beast.killedBy = by.source;
  beast.killedBySeat = by.seat;
  return d;
}

/** The nearest live beast within 4 m of (x, z) (canon §7.2 redirect), ties to the smaller beastId. */
export function redirectTarget(world: World, x: number, z: number): BeastState | null {
  const radius = mmToU(DAMAGE.redirectMm);
  let best: BeastState | null = null;
  let bestD = 0;
  for (const beast of world.beasts.list) {
    if (!beast.alive) continue;
    const d = dist2(beast.x, beast.z, x, z);
    if (d > radius * radius) continue;
    if (best === null || d < bestD || (d === bestD && beast.serial < best.serial)) {
      best = beast;
      bestD = d;
    }
  }
  return best;
}

/**
 * Live beasts within `radiusU` of (cx, cz) for one area hit, nearest the centre
 * first (ties: smaller beastId), so a capped cluster loses its nearest members.
 */
export function areaVictims(world: World, cx: number, cz: number, radiusU: number, keep: (beast: BeastState) => boolean = () => true): BeastState[] {
  const out: BeastState[] = [];
  for (const beast of world.beasts.list) if (beast.alive && within(beast.x, beast.z, cx, cz, radiusU) && keep(beast)) out.push(beast);
  out.sort((a, b) => dist2(a.x, a.z, cx, cz) - dist2(b.x, b.z, cx, cz) || a.serial - b.serial);
  return out;
}

/** A slow refreshed each tick lasts this long after its source lets go (it binds the next tick's move). */
export const SLOW_LINGER_TICKS = 2;

/**
 * Slows `beast` by `pct` from `source` (canon §7.2: same source keeps the
 * strongest, sources multiply in beasts.ts slowFactorPm, ≤ 60 % in all); one
 * entry per source, refreshed in place.
 */
export function addSlow(world: World, beast: BeastState, source: string, pct: number, ticks: number = SLOW_LINGER_TICKS): void {
  const until = world.tick + ticks;
  for (const slow of beast.slows) {
    if (slow.source !== source) continue;
    if (slow.until <= world.tick || pct > slow.pct) slow.pct = pct;
    if (until > slow.until) slow.until = until;
    return;
  }
  beast.slows.push({ source, pct, until });
}

// ── Pending strikes (đánh nền here, Kiếm skills in skills.ts) ──────────────

/** Queues a strike on `world.skills.strikes` with the next id (creation order = landing order within a tick). */
export function queueStrike(world: World, strike: Omit<PendingStrike, "id">): PendingStrike {
  const skills = world.skills;
  const queued = { id: skills.nextId, ...strike } as PendingStrike;
  skills.nextId += 1;
  skills.strikes.push(queued);
  return queued;
}

/** Where a strike's target was: the dead beast while its slot still holds it, else the point saved at launch. */
function lastPoint(world: World, strike: PendingStrike): PointU {
  const ref = strike.target;
  if (ref !== null) {
    const old = world.beasts.list[ref.slot];
    if (old !== undefined && old.serial === ref.serial) return { x: old.x, z: old.z };
  }
  return strike.to;
}

/**
 * Lands a single-target strike (đánh nền, an ô 1 sword) on its target, or at
 * 50 % on the nearest beast within 4 m of where the target died (canon §7.2).
 * Returns the beast it hit, or null.
 */
export function landTargeted(world: World, strike: PendingStrike, type: DamageType, scaled: boolean, skill?: SkillId | BaseSkillId): BeastState | null {
  let beast = strike.target === null ? null : beastByRef(world, strike.target);
  let factorPm = 1000;
  if (beast === null) {
    const from = lastPoint(world, strike);
    beast = redirectTarget(world, from.x, from.z);
    if (beast === null) return null;
    factorPm = DAMAGE.redirectPct * 10;
  }
  damageBeast(world, beast, strike.amount, type, { seat: strike.seat, source: strike.source, grade: strike.grade, scaled, factorPm, ...(skill !== undefined ? { skill } : {}) });
  return beast;
}

const reject = (world: World, reason: string): void => emit(world, { type: "rejected", command: "auto", reason });

/** `auto` from `local`: the school's rate, range from `origin`, not while down; lands at +18 ticks (canon §9.3, §12.1). */
export function applyAuto(world: World, command: Extract<SimCommand, { type: "auto" }>): void {
  const seat = world.seats[command.seat];
  const skills = world.skills.seats[command.seat];
  if (seat === undefined || skills === undefined) return reject(world, "seat");
  if (seat.downUntil > world.tick) return reject(world, "down");
  if (world.tick < skills.autoReadyAt) return reject(world, "cooldown");
  const def = skillById("phi-kiem").def;
  if (def.effect.kind !== "auto") return reject(world, "skill");
  const beast = beastByRef(world, command.beast);
  if (beast === null) return reject(world, "target");
  if (!within(beast.x, beast.z, command.origin.x, command.origin.z, mmToU(autoRange(world, def.effect.rangeMm)))) return reject(world, "range");
  const boosted = world.feel?.primed;
  if (boosted) { world.feel!.primed = false; world.feel!.doubles++; }
  if (world.feel && !within(beast.x, beast.z, command.origin.x, command.origin.z, mmToU(def.effect.rangeMm))) world.feel.longShots++;
  skills.autoReadyAt = world.tick + msToTicks(def.effect.everyMs);
  queueStrike(world, {
    tick: world.tick + def.effect.hitTick,
    seat: command.seat,
    skill: def.id,
    source: "auto",
    actionId: -1,
    target: { slot: beast.slot, serial: beast.serial },
    at: { x: command.origin.x, z: command.origin.z },
    amount: wHpOf(world, def.effect.w100) * (boosted ? 2 : 1),
    grade: null,
    posture: 0,
    kind: "auto",
    launchTick: world.tick,
    to: { x: beast.x, z: beast.z },
    bandLast: false,
    part: 0,
  });
  emit(world, { type: "skill-fx", seat: command.seat, skill: def.id, stage: "auto", x: uToM(command.origin.x), z: uToM(command.origin.z), toX: uToM(beast.x), toZ: uToM(beast.z), count: 1 });
}

/** Lands đánh nền hits on their tick (physical: armour applies, canon §9.3). */
export function stepAutoHits(world: World): void {
  const strikes = world.skills.strikes;
  let keep = 0;
  for (let index = 0; index < strikes.length; index += 1) {
    const strike = strikes[index]!;
    if (strike.kind === "auto" && strike.tick <= world.tick) {
      landTargeted(world, strike, "physical", false, "phi-kiem");
      continue;
    }
    strikes[keep] = strike;
    keep += 1;
  }
  strikes.length = keep;
}

/** Cleanup: kill consequences of combat (stats; Linh Sa and Thú Hạch are economy.ts). */
export function onBeastKilled(world: World, _beast: BeastState): void {
  world.stats.kills += 1;
  if (world.feel) feelKill(world);
}
