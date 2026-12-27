import { LOOKUP_MAX_IDS } from "../kit/learning/contract";
import { contentHash, TINH_TU } from "../content/rules";
import { pathResult, playablePath, validPathRun, type PathRun } from "./path-run";
import { hasSettled, settle, type Settlement, type SaveV2 } from "./progress";
import type { GoalResult } from "./goals";
import { lookupSpirits, type BattleTicket } from "./reward-battle";
import { award, capReason, credit, type RewardEvent } from "./rewards";
import { commitProgress, loadKey, rewardStore, withSaveLock, type KeyStore } from "./storage";
import { packBook, inspectBook, validCode, validTime, type Snapshot, type SpiritBook } from "./word-spirits";

type Listener = (match: string, event: RewardEvent) => void;
const published = new WeakMap<object, string>();
const listeners = new Set<Listener>();
export function onReward(listener: Listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function publish(id: string, events: RewardEvent[]) {
  for (const event of events) for (const notify of listeners) {
    try { notify(id, event); } catch { /* A presenter cannot invalidate a committed result. */ }
  }
}

type IO = ReturnType<typeof rewardStore>;

function intent(io: IO, key: string, text: string) {
  return io.write(key, text) || io.read(key) === text;
}

export const saveWarning = "Progress not saved. Keep this tab open while we retry.";
// Keep the original operation until a durable commit. No timer or unload hook in Node.
function retrySave(run: () => Promise<boolean>) {
  const page = typeof window !== "undefined" && typeof window.addEventListener === "function" ? window : null;
  function warn(e: BeforeUnloadEvent) {
    e.preventDefault();
    e.returnValue = true;
  }
  page?.addEventListener("beforeunload", warn);
  async function attempt(): Promise<boolean> {
    const ok = await run().catch(() => false);
    if (ok) page?.removeEventListener("beforeunload", warn);
    else if (page) setTimeout(attempt, 5000);
    return ok;
  }
  return attempt();
}

interface Mastery { id: string; name: string; at: number }
const masteryKey = "reward-mastery";

function readMastery(io: IO): Mastery[] | "future" | null {
  const raw = io.read(masteryKey);
  if (raw === undefined) return null;
  if (!raw) return [];
  try {
    const { v, rows, checksum } = JSON.parse(raw);
    if (Number.isInteger(v) && v > 1) return "future";
    if (v === 1 && Array.isArray(rows) && rows.every(m => validCode(m?.id) && typeof m.name === "string" &&
      validTime(m.at)) && contentHash([rows]) === checksum) return rows;
  } catch { /* Archive the exact bytes below. */ }
  return io.archive(masteryKey, raw) && io.write(masteryKey, "") ? [] : null;
}

async function payMastery(store?: KeyStore, added?: Mastery) {
  const io = rewardStore(store);
  if (added) await withSaveLock(() => {
    const rows = readMastery(io);
    if (!Array.isArray(rows) || rows.some(row => row.id === added.id)) return;
    rows.push(added);
    intent(io, masteryKey, JSON.stringify({ v: 1, rows, checksum: contentHash([rows]) }));
  });
  if (!added) {
    const raw = io.read(masteryKey);
    if (raw === undefined) return false;
    if (!raw || isNewer(raw)) return true;
  }
  let events: RewardEvent[] = [];
  let clear = false;
  const ok = await commitProgress(save => {
    events = [];
    const queue = readMastery(io);
    if (!queue) return null;
    // A newer queue belongs to its writer. A new award can still commit directly.
    clear = queue !== "future" && queue.length > 0;
    const rows = queue === "future" ? [] : queue;
    if (added && !rows.some(row => row.id === added.id)) rows.push(added);
    for (const { id, name, at } of rows) {
      const code = "art-" + id;
      const old = save.rewards;
      if (old?.owned.includes(code) || save.congPhap.some(a => a.id === id && a.points >= TINH_TU.full)) continue;
      const { paid, ...cap } = credit(old, Math.floor(at / 86400000), 5);
      const rewards = { ...old, ...cap, lines: [], owned: [...(old?.owned ?? []), code], count: old?.count ?? 0,
        latest: [code], match: code, book: old?.book ?? null };
      events.push({ type: "reward-line", layer: "battle", code, name: "Ink Qi", amount: paid,
        reason: "You mastered " + name + "." + (cap.days[0]!.raw > 300 ? " " + capReason(cap.quarter) : "") });
      save = { ...save, rewards, vanKhi: save.vanKhi + paid };
    }
    return save;
  }, store, () => {
    if (clear) io.write(masteryKey, "");
    io.replenish();
  });
  if (ok) for (const event of events) if (event.type === "reward-line") publish(event.code, [event]);
  return ok;
}

export function masterTechnique(id: string, name: string, at: number, store?: KeyStore) {
  return retrySave(() => payMastery(store, { id, name, at }));
}

interface Receipt {
  summary: Settlement;
  ticket: BattleTicket;
  room?: { before: PathRun; next: PathRun };
  /** Freeze the confirmed result before waiting for the cross-window lock. */
  after?: Snapshot | null;
  /** Current words in rejected batches, distinct from a successful empty response. */
  deferred?: string[];
}

const slots = ["spirits", "spirits.bak"] as const;
const inbox = Array.from({ length: 8 }, (_, i) => "reward-pending." + i);

// Called only by a locked settlement. Never treat a failed read as corruption.
const pairArchive = "spirits-pairs.quarantine";
function archivePair(io: IO, a: string, b: string) {
  const key = pairArchive;
  const text = io.read(key);
  if (text === undefined) return false;
  try {
    const previous = text ? JSON.parse(text) : [];
    if (!Array.isArray(previous)) return false;
    const last = previous.at(-1);
    if (Array.isArray(last) && last[0] === a && last[1] === b) return true;
    const packed = JSON.stringify([...previous.slice(-1), [a, b]]);
    return io.write(key, packed) && io.read(key) === packed;
  } catch { return false; }
}

// A crash can leave the uncommitted replacement in slot zero and the archived
// damage still in slot one. Only that same receipt may rebuild from the archive.
function interruptedReset(io: IO, b: string) {
  try {
    const pairs = JSON.parse(io.read(pairArchive) ?? "null");
    const pair = Array.isArray(pairs) && pairs.at(-1);
    return Array.isArray(pair) && pair[1] === b && typeof pair[0] === "string" &&
      !isNewer(pair[0]) && !inspectBook(pair[0]);
  } catch { return false; }
}

function readBook(save: SaveV2, store?: KeyStore, repairMatch?: string) {
  const io = rewardStore(store);
  const key = save.rewards?.book;
  const [a, b] = slots.map(name => io.read(name));
  const copies = [a, b].flatMap((text, slot) => {
    const name = slots[slot]!;
    const row = text && inspectBook(text);
    if (!row || !text) return [];
    if (row.repaired) io.archive(name, text);
    return [{ ...row, slot }];
  });
  const prior = copies.find(c => c.key === key) ??
    copies.filter(c => {
      // A verified new book may be staged ahead of its settlement. A missing
      // progress file alone is not proof that a book is uncommitted.
      if (!c.match || hasSettled(save, c.match)) return true;
      return !inbox.some(slot => decodeReceipt(io.read(slot))?.summary.id === c.match);
    }).sort((a, b) => b.revision - a.revision)[0];
  const blocked = a === undefined || b === undefined || !!(a && isNewer(a)) || !!(b && isNewer(b));
  if (prior) return { ...prior, missing: !!key && prior.key !== key, blocked, reset: false };
  const reset = !!(repairMatch && !blocked && (copies.length === 0
    ? (a || b ? archivePair(io, a ?? "", b ?? "") : !!key)
    : copies.length === 1 && copies[0]?.slot === 0 && copies[0].match === repairMatch &&
      (!b || interruptedReset(io, b))));
  return { book: {} as SpiritBook, slot: 1, key: null, reset, blocked,
    missing: !reset && (!!key || (!copies.length && !!(a || b))) };
}

export function loadSpirits(store?: KeyStore): SpiritBook | null {
  const row = readBook(loadKey("save", store).value, store);
  return row.missing && !row.key ? null : row.book;
}

function stage(name: string, next: string, store?: KeyStore, archived = false) {
  const io = rewardStore(store);
  const text = io.read(name);
  if (text === undefined || (text && isNewer(text))) return false;
  if (text && !archived) {
    const previous = inspectBook(text);
    if ((!previous || previous.repaired) && !io.archive(name, text)) return false;
  }
  return io.write(name, next);
}

function applyRoom(before: SaveV2, next: SaveV2, room?: Receipt["room"]): SaveV2 {
  // A stale room can still settle. Never rewind the route of a different journey.
  if (!room || before === next) return next;
  const paths = JSON.stringify(before.paths) === JSON.stringify(room.before) ? room.next : before.paths;
  const unlocks = pathResult(room.next).bonus && !next.unlocks.includes("trailblazer")
    ? [...next.unlocks, "trailblazer"] : next.unlocks;
  return { ...next, paths, unlocks };
}

export function saveResult(summary: Settlement, store?: KeyStore, goals?: GoalResult, room?: Receipt["room"]) {
  let first = true;
  return retrySave(() => {
    const pending = commitProgress(current => applyRoom(current, settle(current, summary, goals), room), store, first);
    first = false;
    return pending;
  });
}

async function finish(receipt: Receipt, slot: string | undefined, text: string, store: KeyStore | undefined,
  lookup: typeof lookupSpirits, live = false) {
  const io = rewardStore(store);
  const { summary, ticket, room } = receipt;
  const { goals } = ticket;
  const data = ticket.data;
  async function checkpoint(next: Receipt) {
    if (!slot) return;
    const updated = encodeReceipt(next);
    await withSaveLock(() => {
      if (io.read(slot) === text && io.write(slot, updated)) text = updated;
    });
  }
  let after = receipt.after ?? null;
  const deferred = new Set(receipt.deferred);
  const opened = loadKey("save", store).value;
  if (slot && data.online && receipt.after === undefined && !hasSettled(opened, summary.id)) {
    const current = new Set(data.words.map(w => w.name));
    const names = [...new Set([...current, ...opened.rewards?.debt ?? []])];
    for (let i = 0; i < names.length; i += LOOKUP_MAX_IDS) {
      const batch = names.slice(i, i + LOOKUP_MAX_IDS);
      let part: Snapshot | null;
      try { part = await lookup(batch, summary.endedMs); } catch { part = null; }
      if (part) {
        after ??= {};
        for (const id of batch) if (Object.hasOwn(part, id)) after[id] = part[id]!;
      } else {
        for (const id of batch) if (current.has(id)) deferred.add(id);
      }
    }
    await checkpoint({ ...receipt, after, ...(deferred.size && after ? { deferred: [...deferred] } : {}) });
  }
  let events: RewardEvent[] = [];
  let mirror: (() => boolean) | undefined;
  const ok = await commitProgress(current => {
    if (hasSettled(current, summary.id)) {
      const rewards = current.rewards;
      if (live && rewards?.match === summary.id) {
        events = rewards.latest.flatMap(code => rewards.lines?.filter(l => l.code === code) ?? []);
      }
      // Only the initial generation has no predecessor. Retry its interrupted mirror.
      const prior = readBook(current, store);
      const other = slots[1 - prior.slot]!;
      const original = io.read(slots[prior.slot]!);
      if (prior.key && !prior.missing && original && !io.read(other)) mirror = () => stage(other, original, store);
      return current;
    }
    const settled = settle(current, summary, goals);
    if (settled === current) return current;
    const prior = readBook(current, store, slot ? summary.id : undefined);
    const debt = new Set(current.rewards?.debt);
    const firstDue = new Set(current.rewards?.firstDue);
    // An uncompleted spelling must survive a lost receipt without becoming payable yet.
    const firstMissed = new Set(current.rewards?.firstMissed);
    const waiting = !slot || prior.blocked || (prior.missing && (!prior.key || !debt.size));
    const reviews = summary.effort ? 0 : data.reviews;
    const catchingUp = !waiting && data.online && after !== null;
    const carried = current.rewards?.pointsDue ?? 0;
    let pointsDue = catchingUp ? 0 : carried + (data.online ? reviews : 0);
    // A first spelling is paid only against a known ledger. Keep the names until a
    // successful lookup can reconcile the restored copy or its verified predecessor.
    // On a total outage advanceBook still records the initial sighting without paying.
    const words = waiting ? [] : after ? data.words.filter(w => !deferred.has(w.name)) : data.words;
    for (const w of data.words) {
      if (!data.online || w.seenOnly || (catchingUp && !deferred.has(w.name))) continue;
      const first = !prior.book[w.name]?.paid && (w.fresh || firstMissed.has(w.name) || prior.book[w.name]?.awaitingFirst);
      if (!first && w.clean && w.before?.due) pointsDue++;
      if (!waiting && !after) continue; // The book keeps awaitingFirst until the next clean spelling.
      debt.add(w.name);
      if (first) {
        if (w.clean) {
          firstMissed.delete(w.name);
          firstDue.add(w.name);
        } else if (!firstDue.has(w.name)) firstMissed.add(w.name);
      }
    }
    const catchUp = [];
    if (!waiting && after) for (const name of debt) {
      if (!Object.hasOwn(after, name)) continue;
      debt.delete(name);
      const clean = firstDue.delete(name) && !prior.book[name]?.paid;
      const missed = firstMissed.delete(name) && !prior.book[name]?.paid;
      if (!clean && !missed && words.some(w => w.name === name)) continue;
      catchUp.push({ name, clean, missed: missed || !!prior.book[name]?.missed, fresh: clean || missed, corrected: false,
        meaning: "", firstMs: summary.endedMs, before: null });
    }
    // Harvest reviews belong to cultivation. Ward blocks already earn A08.
    const distinct = { ...data, words: [...catchUp, ...words], reviews: catchingUp ? reviews + carried : 0,
      saves: Math.max(0, data.saves - (goals.evidence.counts.A08 ?? 0)) };
    const result = award(current, settled, summary, goals.plan.day, distinct, prior.book, after);
    if (pointsDue) result.save.rewards.pointsDue = pointsDue;
    else delete result.save.rewards.pointsDue;
    if (firstDue.size) result.save.rewards.firstDue = [...firstDue];
    else delete result.save.rewards.firstDue;
    if (firstMissed.size) result.save.rewards.firstMissed = [...firstMissed];
    else delete result.save.rewards.firstMissed;
    if (debt.size) result.save.rewards.debt = [...debt];
    else delete result.save.rewards.debt;
    if (prior.reset || result.book !== prior.book) {
      const packed = packBook(result.book, current.revision + 1, summary.id);
      if (!stage(slots[1 - prior.slot]!, packed.text, store, prior.reset)) return null;
      result.save.rewards.book = packed.key;
      if (!prior.key) mirror = () => stage(slots[prior.slot]!, packed.text, store, prior.reset);
    }
    events = result.events;
    return applyRoom(current, result.save, room);
  }, store, () => {
    if (mirror && !mirror()) return;
    if (slot && io.read(slot) === text) io.write(slot, "");
    io.replenish();
  });
  if (ok && events.length) {
    const owner = store ?? listeners;
    if (published.get(owner) !== summary.id) publish(summary.id, events);
    published.set(owner, summary.id);
  }
  return ok;
}

function encodeReceipt(receipt: Receipt) {
  return JSON.stringify({ v: 1, receipt, checksum: contentHash([receipt]) });
}

function validCounts(counts: unknown) {
  return !!counts && typeof counts === "object" && !Array.isArray(counts) &&
    Object.entries(counts).every(([id, value]) => validCode(id) && validTime(value));
}

function decodeReceipt(text: string | null | undefined): Receipt | undefined {
  if (!text) return;
  try {
    const row = JSON.parse(text);
    const r: Receipt = row?.receipt;
    if (row?.v !== 1 || !r || row.checksum !== contentHash([r])) return;
    const { summary: m, ticket: t, room } = r;
    if (!validCode(m?.id) || !validCode(m.mode) || !validCode(m.stage) ||
        !["victory", "defeat", "retreat"].includes(m.outcome) || !Array.isArray(m.skills) ||
        ![m.words, m.kills, m.endedMs, m.waves, m.thuHach, m.ticks].every(validTime)) return;
    if (r.deferred !== undefined && (!Array.isArray(r.deferred) || !r.deferred.every(validCode))) return;
    const data = t?.data, goals = t?.goals;
    if (m.effort && (!validTime(m.effort.reviews) || !validCounts(m.effort.paths) || !validCounts(m.effort.skills))) return;
    if (t?.opening !== undefined || !validTime(t?.countAtOpen) || !validTime(goals?.playedAtOpen) || !validTime(goals.plan?.day) ||
        !goals.plan.access || !Array.isArray(goals.plan.daily) || !Array.isArray(goals.plan.weekly) ||
        !validCounts(goals.evidence?.counts) || !Array.isArray(goals.evidence.distinct) || !goals.evidence.distinct.every(validCode) ||
        !Array.isArray(data?.words) || !data.words.every(w => validCode(w?.name) && validTime(w.firstMs)) ||
        ![data.reviews, data.saves, data.streak].every(validTime)) return;
    if (room && ![room.before, room.next].every(run => validPathRun(run, true) || playablePath(run))) return;
    return r;
  } catch { return; }
}

function isNewer(text: string): boolean {
  try {
    const version = JSON.parse(text)?.v;
    return Number.isInteger(version) && version > 1;
  } catch { return false; }
}

// Claim a slot under the same lock as settlement. Portal I/O never holds it.
export function commitBattle(receipt: Receipt, store?: KeyStore, lookup = lookupSpirits): Promise<boolean> {
  const io = rewardStore(store);
  return retrySave(async () => {
    // An opening promise cannot be serialized. Resolve it before another tab
    // can drain a half-filled ticket, and reuse the answer on quota retries.
    const { opening, ...ticket } = receipt.ticket;
    if (opening) {
      const before = await opening().catch(() => null);
      if (before) ticket.data = { ...ticket.data, online: true, words: ticket.data.words.map(w => ({
        ...w, before: before[w.name] ?? null, fresh: w.fresh && !before[w.name],
      })) };
      receipt = { ...receipt, ticket };
    }
    const claim = await withSaveLock(() => {
      let free: string | undefined;
      for (const slot of inbox) {
        const raw = io.read(slot);
        if (raw === null || raw === "") free ??= slot;
        const pending = decodeReceipt(raw);
        if (raw && pending?.summary.id === receipt.summary.id) return { receipt: pending, slot, text: raw };
      }
      const text = encodeReceipt(receipt);
      const slot = free && intent(io, free, text) ? free : undefined;
      return { receipt, slot, text };
    });
    return finish(claim.receipt, claim.slot, claim.text, store, lookup, true);
  });
}

async function drain(store: KeyStore | undefined, lookup: typeof lookupSpirits) {
  const io = rewardStore(store);
  let ok = await payMastery(store);
  for (const slot of inbox) {
    const text = io.read(slot);
    if (text === undefined) ok = false;
    if (!text) continue;
    const receipt = decodeReceipt(text);
    if (!receipt) {
      if (isNewer(text)) continue;
      if (!await withSaveLock(() => io.read(slot) !== text || (io.archive(slot, text) && io.write(slot, "")))) ok = false;
      continue;
    }
    if (!await finish(receipt, slot, text, store, lookup)) ok = false;
  }
  if (ok) await withSaveLock(() => io.replenish());
  return ok;
}

export function resumeRewards(store?: KeyStore, lookup = lookupSpirits) {
  return retrySave(() => drain(store, lookup));
}
