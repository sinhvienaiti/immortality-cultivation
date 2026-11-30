/** Read-only diagnostics. All counters live here, never in World or its hash. */
import type { BeastState, LocalState, PointU, SimEvent, TalismanId, World } from "../../src/content/types";
import type { HitBy } from "../../src/sim/combat";
import { TALISMANS } from "../../src/content/data/talismans";
import { SCHOOL_KIEM } from "../../src/content/data/school-kiem";
import { SIM, SURVIVAL } from "../../src/content/rules";

const radius = 6 * SIM.uPerM;
const distance2 = (a: PointU, b: PointU) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
const living = (w: World) => w.beasts.list.filter(b => b.alive && b.hp > 0);
const crowd = (w: World, at: PointU) => living(w).filter(b => distance2(at, b) <= radius ** 2).length;
const meters = (a: PointU | null, b: PointU | null) => a && b ? Math.sqrt(distance2(a, b)) / SIM.uPerM : null;
export interface Pack { count: number; anchor: PointU; center: PointU }
/** Count-based comparison, deliberately independent of runtime's W-weighted selector. */
export function densestPack(w: World, from: PointU, range: number): Pack | null {
  const live = living(w);
  let best: Pack | null = null, serial = Infinity;
  for (const b of live) {
    if (distance2(from, b) > range ** 2) continue;
    const members = live.filter(other => distance2(b, other) <= radius ** 2);
    if (!best || members.length > best.count || members.length === best.count && b.serial < serial) {
      serial = b.serial;
      best = { count: members.length, anchor: { x: b.x, z: b.z }, center: {
        x: members.reduce((n, p) => n + p.x, 0) / members.length,
        z: members.reduce((n, p) => n + p.z, 0) / members.length } };
    }
  }
  return best;
}
export interface Episode { seat: number; startTick: number; endTick: number | null }
interface Wait { eligibleTicks: number; waitForCrowdTicks: number; fullPouchBypassTicks: number; tacticalReady: boolean; fullPouchBypass: boolean }
export interface Activation {
  uid: number; seat: number; talisman: TalismanId; openTick: number; castTick: number | null;
  origin: PointU; aim: PointU | null; openHeroCrowd: number; castHeroCrowd: number | null;
  openPack: Pack | null; castPack: Pack | null; aimDistanceM: number | null; endpointDistanceM: number | null;
  eligibleTicks: number; waitForCrowdTicks: number; fullPouchBypassTicks: number;
  tacticalReadyAtOpen: boolean; fullPouchBypassAtOpen: boolean;
}
export interface FunnelStrike { strikeId: string; talisman: TalismanId; seat: number; firstTick: number; contacts: number; damage: number; kills: number; crowdKills: number }
interface TrialOpen { uid: number; tick: number; quick: boolean; talisman: TalismanId; kind: string; expectedMs: number; limitMs: number }
export interface Funnel { opens: Activation[]; casts: Activation[]; episodes: Episode[]; strikes: FunnelStrike[]; trialOpens: TrialOpen[] }
interface State { opens: Activation[]; casts: Activation[]; episodes: Episode[]; strikes: Map<string, FunnelStrike>; waits: Map<string, Wait>; closing: Map<number, number>; trialOpens: TrialOpen[] }
const states = new WeakMap<World, State>();
const key = (seat: number, uid: number) => `${seat}:${uid}`;
const rangeFor = (id: TalismanId) => {
  const e = SCHOOL_KIEM.find(s => s.id === TALISMANS[id].skillId)!.effect;
  return (e.kind === "line" ? e.lengthMm : e.kind === "ultimate" ? SURVIVAL.pushes.ultimate.clusterRangeMm : SURVIVAL.pushes.slot4.clusterRangeMm) * SIM.uPerMm;
};

export function attachFunnel(w: World): void {
  if (!w.talismans) return;
  if (states.has(w)) throw new Error("583e: duplicate observer");
  const s: State = { opens: [], casts: [], episodes: [], strikes: new Map(), waits: new Map(), closing: new Map(), trialOpens: [] };
  states.set(w, s);
  const push = w.events.push.bind(w.events);
  w.events.push = event => { observeEvent(w, s, event); push(event); };
}
function observeEvent(w: World, s: State, event: SimEvent): void {
  if (event.type === "realm-close") s.closing.set(event.ownerSeat, event.uid);
  if (event.type === "realm-open") {
    const r = w.talismans!.realm!;
    s.trialOpens.push({ uid: r.uid, tick: w.tick, quick: r.quick, talisman: r.talisman, kind: r.kind, expectedMs: r.expectedMs, limitMs: r.limitMs });
  }
  if (event.type === "realm-open" && TALISMANS[event.talisman].kind === "attack") {
    const r = w.talismans!.realm!, hero = w.heroes![r.ownerSeat]!;
    const wait = s.waits.get(key(r.ownerSeat, r.uid));
    s.opens.push({ uid: r.uid, seat: r.ownerSeat, talisman: r.talisman, openTick: w.tick, castTick: null,
      origin: { ...r.origin }, aim: r.aim && { ...r.aim }, openHeroCrowd: crowd(w, hero), castHeroCrowd: null,
      openPack: densestPack(w, hero, rangeFor(r.talisman)), castPack: null, aimDistanceM: null, endpointDistanceM: null,
      eligibleTicks: wait?.eligibleTicks ?? 0, waitForCrowdTicks: wait?.waitForCrowdTicks ?? 0,
      fullPouchBypassTicks: wait?.fullPouchBypassTicks ?? 0, tacticalReadyAtOpen: wait?.tacticalReady ?? false,
      fullPouchBypassAtOpen: wait?.fullPouchBypass ?? false });
    s.waits.delete(key(r.ownerSeat, r.uid));
  }
  if (event.type === "talisman-consumed") {
    const uid = s.closing.get(event.seat);
    const open = [...s.opens].reverse().find(o => o.uid === uid && o.seat === event.seat && o.castTick === null);
    if (!open) return;
    open.castTick = w.tick;
    const pack = densestPack(w, w.heroes![event.seat]!, rangeFor(open.talisman));
    open.castHeroCrowd = crowd(w, w.heroes![event.seat]!); open.castPack = pack;
    open.aimDistanceM = meters(open.aim, pack?.center ?? null);
    // Cloudpiercer's full line endpoint differs from the cursor point; keep both.
    const strike = [...w.skills.strikes].reverse().find(v => v.seat === event.seat && v.talisman === open.talisman);
    open.endpointDistanceM = meters(strike?.to ?? open.aim, pack?.center ?? null);
    s.casts.push(open);
  }
}

/** One sample before each bot step, without consuming RNG or invoking the selector. */
export function sampleFunnel(w: World, local: LocalState, ready: (id: TalismanId) => boolean): void {
  const s = states.get(w); if (!s) return;
  for (const [seat, hero] of w.heroes!.entries()) {
    const active = [...s.episodes].reverse().find(e => e.seat === seat && e.endTick === null);
    if (crowd(w, hero) >= 6) { if (!active) s.episodes.push({ seat, startTick: w.tick, endTick: null }); }
    else if (active) active.endTick = w.tick;
  }
  // ready() uses the given local seat; the gate has a separate remote decision path.
  // Per-open timing/crowd/aim is still captured for every seat; wait counters cover seat 0.
  const t = w.talismans!, pouch = t.pouch[local.seat]!;
  const oldest = pouch.length >= t.pouchSize[local.seat]! ? pouch.filter(p => !TALISMANS[p.talisman].quick).sort((a, b) => a.uid - b.uid)[0] : undefined;
  for (const p of pouch) {
    if (TALISMANS[p.talisman].kind !== "attack") continue;
    const sample = s.waits.get(key(local.seat, p.uid)) ?? { eligibleTicks: 0, waitForCrowdTicks: 0, fullPouchBypassTicks: 0, tacticalReady: false, fullPouchBypass: false };
    s.waits.set(key(local.seat, p.uid), sample);
    sample.tacticalReady = ready(p.talisman); sample.fullPouchBypass = p === oldest && !sample.tacticalReady;
    const word = w.words.live[p.wordIndex];
    if (!t.realm && !w.cardOffer && !local.down && !p.sealed && w.tick >= t.realmCooldownUntil
      && word && word.kitSlot >= 0 && !word.jammed && (word.state === "ready" || word.state === "typing")) {
      sample.eligibleTicks++;
      if (!sample.tacticalReady && p !== oldest) sample.waitForCrowdTicks++;
      if (sample.fullPouchBypass) sample.fullPouchBypassTicks++;
    }
  }
}

/** Called after real damage caps and the real kill snapshot, immediately before HP changes. */
export function recordHit(w: World, beast: BeastState, damage: number, by: HitBy): void {
  const s = states.get(w);
  if (!s || damage <= 0 || !by.talisman || !by.strikeId) return;
  const talisman: TalismanId = by.source === "slot2" ? "cloudpiercer" : by.source === "slot5" ? "celestial-sword-rain"
    : by.strikeId.startsWith("crescent:") ? "crescent-barrage" : "swordfall-formation";
  const row = s.strikes.get(by.strikeId) ?? { strikeId: by.strikeId, talisman, seat: by.seat, firstTick: w.tick, contacts: 0, damage: 0, kills: 0, crowdKills: 0 };
  if (row.talisman !== talisman || row.seat !== by.seat) throw new Error("583e: strike identity collision");
  s.strikes.set(by.strikeId, row); row.contacts++; row.damage += damage;
  if (damage >= beast.hp) {
    row.kills++;
    const kill = w.talismans!.kills[beast.serial];
    if (!kill?.talisman) throw new Error("583e: missing authoritative kill");
    if (kill.crowd >= 6) row.crowdKills++;
  }
}
export function finishFunnel(w: World): Funnel {
  const s = states.get(w);
  if (!s) throw new Error("583e: observer missing");
  return { opens: s.opens, casts: s.casts, episodes: s.episodes, strikes: [...s.strikes.values()], trialOpens: s.trialOpens };
}
