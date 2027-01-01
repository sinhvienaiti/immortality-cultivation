import { clampToPlayfield } from "./survival-spawn";
/** Optional Survival encounters. All deadlines are exclusive; no event holds a phase open. */
import { CARDS } from "../content/data/cards";
import { ENCOUNTERS, EVENT_RULES as R, type EncounterId, type EventPlan } from "../content/data/run-events";
import { CHAN_NGUYEN, SIM } from "../content/rules";
import type { BaseCardId, BeastRef, BeastState, HeroHpBand, PointU, World } from "../content/types";
import { grantCard, hasNextBreak } from "./cards";
import { RngStream } from "../kit/platform/rng";
import { earn, spend } from "./economy";
import { emit } from "./events";
import { dist2, mToU, mulDiv, uToM } from "./fixed";

const hz = SIM.tickHz;
export interface RunEventCommand {
  readonly type: "run-event";
  readonly seat: number;
  readonly id: EncounterId;
  readonly choice: "accept" | "pass" | "word";
  readonly word?: string;
}
type Status = "offer" | "start" | "progress" | "won" | "lost" | "passed" | "expired" | "cancelled";
interface Encounter {
  id: EncounterId;
  wave: number;
  until: number;
  accepted: boolean;
  queued?: true;
  suffixFrom?: number;
  fogRemainderPm?: number;
  words: string[];
  stock: BaseCardId[];
  targets: BeastRef[];
  spirit: PointU | null;
  progress: number;
  gold: number;
  qiPm: number;
  bought: BaseCardId | null;
}
export type RunEventNotice = Omit<Encounter, "spirit"> & {
  type: "run-event";
  status: Status;
  line: string;
  group?: EventPlan["group"];
  spirit: { x: number; z: number } | null;
  crossing?: { species: "thach-thu"; from: { x: number; z: number }; to: { x: number; z: number } };
  clearM?: number;
  cost?: number;
};

export function createRunEvents(plan: EventPlan) {
  return { plan, next: 0, cardWave: 0, hpBand: 0 as HeroHpBand, lastWord: "", active: null as Encounter | null };
}

// A non-combat crossing, with no extra spawn, HP, path claim or kill budget.
function crossing(w: World) {
  const hero = w.heroes![0]!;
  const end = (offset: number) => {
    const p = clampToPlayfield(w, hero.x + mToU(offset), hero.z - mToU(6));
    return { x: uToM(p.x), z: uToM(p.z) };
  };
  return { species: "thach-thu" as const, from: end(-12), to: end(12) };
}

function notice(w: World, a: Encounter, status: Status): void {
  emit(w, { ...a, type: "run-event", status, line: ENCOUNTERS[a.id].line,
    words: a.words.slice(), stock: a.stock.slice(), targets: a.targets.map(t => ({ ...t })),
    spirit: a.spirit && { x: uToM(a.spirit.x), z: uToM(a.spirit.z) },
    ...(a.id === "treasure" && status === "start" ? { crossing: crossing(w) } : {}),
    ...(a.id === "seal" ? { group: w.runEvents!.plan.group } : {}),
    ...(a.id === "merchant" ? { cost: R.merchantCost } : {}),
    ...(a.id === "fog" ? { clearM: R.mistM } : {}) });
}

function finish(w: World, a: Encounter, status: Exclude<Status, "offer" | "start" | "progress">): void {
  for (const ref of a.targets) mark(w, a.id, ref, "cancel");
  w.runEvents!.active = null;
  const reward = ENCOUNTERS[a.id].gold;
  if (status === "won" && reward) {
    earn(w, 0, reward, "run-event");
    a.gold += reward;
  }
  notice(w, a, status);
  // Only the detached input buffer needs this distinction. Never persist it in the world.
  if (status === "cancelled") a.suffixFrom = w.tick + 1;
  else if (status === "lost" || status === "expired") a.suffixFrom = a.until;
}

function blocked(w: World): boolean {
  return w.waves.bossStarted || w.survival?.heroDown === true || w.seats[0]!.downUntil >= 0
    || w.beasts.list.some(b => b.alive && b.boss);
}

function targetCount(id: EncounterId): number {
  return id === "spirit" || id === "strays" || id === "duel" ? R.targets[id] : 0;
}
function mark(w: World, reason: EncounterId, beast: BeastRef, stage: "warn" | "cancel"): void {
  if (reason === "spirit" || reason === "strays" || reason === "duel")
    emit(w, { type: "run-event-mark", stage, reason, beast: { ...beast } });
}
function targets(w: World, id: EncounterId): BeastState[] {
  const n = targetCount(id);
  if (!n) return [];
  const hero = w.heroes![0]!;
  const distance = (b: BeastState) => dist2(hero.x, hero.z, b.x, b.z);
  const live = w.beasts.list.filter(b => b.alive && !b.boss && (id === "duel"
    ? b.wave === w.waves.index && (b.general || b.elite !== null) : !b.general && b.elite === null));
  if (live.length < n) return [];
  live.sort((a,b) => distance(a) - distance(b) || a.serial - b.serial);
  // A local pack, not three unrelated enemies at opposite edges of the field.
  const first = live[0]!;
  const gap = (b: BeastState) => dist2(first.x, first.z, b.x, b.z);
  return [first, ...live.slice(1).sort((a,b) => gap(a) - gap(b) || a.serial - b.serial).slice(0, n - 1)];
}

function stockFor(w: World): BaseCardId[] {
  const pool = R.stock.filter(id => available(w, id));
  const rng = new RngStream(w.header.seed ^ R.stockSalt);
  const draw = () => pool.splice(rng.int(0, pool.length - 1), 1)[0]!;
  return pool.length < 2 ? [] : [draw(), draw()];
}
function available(w: World, id: BaseCardId): boolean {
  if (w.souls && (id === "rest-pavilion" || id === "spirit-reserve") && !hasNextBreak(w)) return false;
  return w.cards!.owned.filter(c => c === id).length < CARDS[id].max;
}

function open(w: World, id: EncounterId): void {
  const state = w.runEvents!, merchant = id === "merchant";
  const stock = merchant ? stockFor(w) : [];
  const words = merchant ? stock.map(id => CARDS[id].name.toLowerCase().replace(/[^a-z]/g, ""))
    : id === "treasure" ? [state.plan.treasure] : id === "seal" ? [...R.groups[state.plan.group]]
    : id === "echo" ? [state.lastWord] : [];
  state.next++;
  state.active = { id, wave: w.waves.index, until: w.tick + (merchant ? ENCOUNTERS.merchant.seconds : R.offerSeconds) * hz,
    accepted: false, words, stock, targets: [], spirit: null, progress: 0, gold: 0, qiPm: 0, bought: null };
  notice(w, state.active, "offer");
}

/** After cleanup: a card, including renewals, has exclusive priority over the merchant. */
export function stepRunEvents(w: World): void {
  const state = w.runEvents!, a = state.active;
  const wave = w.waves.index;
  if (a) {
    if (wave !== a.wave || w.phase !== (a.id === "merchant" ? "break" : "wave") || blocked(w))
      return finish(w, a, "cancelled");
    if (!a.accepted && state.hpBand !== 0) return finish(w, a, "cancelled");
    if (a.queued && w.tick + 1 < a.until) startEncounter(w, a, w.tick + 1);
    if (a.accepted && a.id === "rain" && (a.until - w.tick - 1) % hz === 0) {
      const seat = w.seats[0]!;
      const gain = Math.min(R.rainPm, CHAN_NGUYEN.full * 1000 - seat.chanNguyenPm);
      seat.chanNguyenPm += gain;
      a.qiPm += gain;
      notice(w, a, "progress");
    }
    if (w.tick + 1 >= a.until) {
      if (!a.accepted) return finish(w, a, "expired");
      return finish(w, a, a.id === "moon" || a.id === "fog" || a.id === "rain" ? "won" : "lost");
    }
    return;
  }

  while (state.next < 2 && wave > state.plan.waves[state.next]!) state.next++;
  if (wave !== state.plan.waves[state.next] || state.hpBand !== 0 || w.cardOffer) return;
  const id = state.plan.ids[state.next]!;
  if (id === "merchant") {
    if (state.cardWave !== wave || w.phase !== "break" || w.phaseEndsAt - w.tick < ENCOUNTERS.merchant.seconds * hz
      || w.economy.wallets[0]!.linhSa < R.merchantCost || stockFor(w).length < 2) return;
  } else {
    if (w.phase !== "wave" || w.tick - w.waves.startedAt < R.delaySeconds * hz) return;
    if (id === "echo" && !state.lastWord) return;
    if (targetCount(id) && targets(w, id).length === 0) return;
  }
  if (!blocked(w)) open(w, id);
}

// A kill between the offer and Enter can thin a pack. Remember the decision until a fresh pack arrives.
function startEncounter(w: World, a: Encounter, startTick: number): void {
  const pack = targets(w, a.id);
  if (pack.length !== targetCount(a.id)) {
    a.queued = true;
    return;
  }
  delete a.queued;
  a.targets = pack.map(({ slot, serial }) => ({ slot, serial }));
  if (a.id === "spirit") a.spirit = {
    x: Math.round(pack.reduce((n, b) => n + b.x, 0) / pack.length),
    z: Math.round(pack.reduce((n, b) => n + b.z, 0) / pack.length),
  };
  if (a.id === "echo") a.words = [w.runEvents!.lastWord];
  a.accepted = true;
  a.until = startTick + ENCOUNTERS[a.id].seconds * hz;
  for (const ref of a.targets) mark(w, a.id, ref, "warn");
  notice(w, a, "start");
}

export function chooseRunEvent(w: World, c: RunEventCommand): boolean {
  const state = w.runEvents, a = state?.active;
  if (!state || !a || a.id !== c.id || c.seat !== 0 || w.cardOffer || w.tick >= a.until || blocked(w)
    || w.waves.index !== a.wave || w.phase !== (a.id === "merchant" ? "break" : "wave")) return false;
  if (c.choice === "pass" && (!a.accepted || a.words.length)) {
    finish(w, a, "passed");
    return true;
  }
  if (!a.accepted && state.hpBand !== 0) return false;
  if (a.id === "merchant") {
    const index = c.choice === "word" && c.word ? a.words.indexOf(c.word) : -1;
    const id = a.stock[index];
    if (!id || !available(w, id) || !spend(w, 0, R.merchantCost, "run-event")) return false;
    grantCard(w, c.seat, id, w.cards!.pick);
    a.accepted = true;
    a.bought = id;
    a.gold = -R.merchantCost;
    finish(w, a, "won");
    return true;
  }
  if (c.choice === "accept" && !a.accepted) {
    if (a.queued) return false;
    startEncounter(w, a, w.tick);
    if (a.queued) notice(w, a, "progress");
    return true;
  }
  if (c.choice !== "word" || !a.accepted || !c.word || c.word !== a.words[a.progress]) return false;
  if (++a.progress === a.words.length) finish(w, a, "won");
  else notice(w, a, "progress");
  return true;
}

export function eventSpeed(w: World, beast: BeastState, speed: number): number {
  const a = w.runEvents?.active;
  if (!a?.accepted || beast.boss) return speed;
  if (a.id === "moon") return mulDiv(speed, R.moonSpeedPm, 1000);
  if (a.id === "strays" && a.targets.some(t => t.serial === beast.serial)) return mulDiv(speed, R.straySpeedPm, 1000);
  return speed;
}

/** Body visibility only. Targeting, telegraphs and all word layers remain intact. */
export function inEventFog(w: World, beast: BeastState): boolean {
  const a = w.runEvents?.active;
  if (!a?.accepted || a.id !== "fog" || beast.boss) return false;
  const hero = w.heroes![0]!, r = mToU(R.mistM);
  return dist2(hero.x, hero.z, beast.x, beast.z) > r * r;
}

/** Called exactly once per kill, after ordinary cluster payouts and card multipliers. */
export function eventKill(w: World, beast: BeastState, paid: number): void {
  const a = w.runEvents!.active;
  if (!a?.accepted || beast.boss || w.tick >= a.until) return;
  if (a.id === "moon" || a.id === "fog") {
    if (!paid) return;
    let bonus: number;
    if (a.id === "fog") {
      // Keep fractional gold in the hashed encounter until another kill pays it out.
      const totalPm = paid * R.fogBonusPm + (a.fogRemainderPm ?? 0);
      bonus = Math.floor(totalPm / 1000);
      a.fogRemainderPm = totalPm % 1000;
    } else bonus = mulDiv(paid, R.moonBonusPm, 1000);
    if (!bonus) return;
    earn(w, 0, bonus, "run-event");
    a.gold += bonus;
  } else {
    const index = a.targets.findIndex(t => t.slot === beast.slot && t.serial === beast.serial);
    if (index < 0) return;
    mark(w, a.id, a.targets[index]!, "cancel");
    a.targets.splice(index, 1);
    a.progress++;
    if (!a.targets.length) return finish(w, a, "won");
  }
  notice(w, a, "progress");
}
