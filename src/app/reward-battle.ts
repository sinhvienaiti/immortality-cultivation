import { GAME_ID } from "../content/rules";
import type { ReplayHeader, SimEvent, StageDef } from "../content/types";
import { createLearningBridge } from "../kit/learning/bridge";
import { collectGoalEvents, countGoals } from "./goal-counter";
import { eligibleBattle, goalAccess, planGoals, type GoalResult } from "./goals";
import { parseLookup, type GlossOf } from "./learning";
import { playedCount, type MatchSummary } from "./progress";
import type { BattleEvidence } from "./rewards";
import { gameStorage, loadKey } from "./storage";
import type { Encounter, Snapshot } from "./word-spirits";

export function snapshot(response: unknown, now: number): Snapshot | null {
  const payload = response as { items?: unknown; records?: unknown } | null;
  const records = payload?.records;
  const rows = Array.isArray(response) ? response : payload?.items ??
    (records && typeof records === "object" && !Array.isArray(records)
      ? Object.entries(records).map(([entityId, row]) => ({ entityId, ...row })) : null);
  if (!Array.isArray(rows)) return null;
  const core = parseLookup(response, now);
  const out: Snapshot = {};
  for (const row of rows) {
    const name = row?.entityId ?? row?.wordKey;
    const record = core.get(name);
    if (!record || !Number.isFinite(row.mastery)) return null;
    const dueMs = typeof row.nextReviewAt === "string" ? Date.parse(row.nextReviewAt) : NaN;
    const wrong = typeof row.lastWrongAt === "string" ? Date.parse(row.lastWrongAt) : NaN;
    const correct = typeof row.lastCorrectAt === "string" ? Date.parse(row.lastCorrectAt) : NaN;
    const retry = Number.isFinite(wrong) && (!Number.isFinite(correct) || wrong > correct);
    out[name] = { ...record, dueMs: Number.isFinite(dueMs) ? Math.max(0, dueMs) : null, ...(retry ? { retry: true } : {}) };
  }
  return out;
}

/** Missing record in a successful lookup means new. A missing lookup never means new. */
export async function lookupSpirits(ids: readonly string[], now: number): Promise<Snapshot | null> {
  if (!ids.length) return null;
  const bridge = createLearningBridge({ gameId: GAME_ID, storage: gameStorage });
  try {
    return snapshot(await bridge.lookup(ids), now);
  } catch { return null; }
  finally { bridge.dispose(); }
}

export interface BattleTicket {
  goals: GoalResult;
  countAtOpen: number;
  data: BattleEvidence;
  /** Only for an immediate finish while the opening lookup is in flight. Never serialized. */
  opening?: () => Promise<Snapshot | null>;
}

export function battleEvidence(events: readonly SimEvent[], seat: number, before: Snapshot | null,
  freshIds: ReadonlySet<string>, gloss: GlossOf, firstSeen: ReadonlyMap<string, number>, opened: number): BattleEvidence {
  const words = new Map<string, Encounter>();
  let streak = 0, run = 0, saves = 0, reviews = 0, inWave = false;
  for (const e of events) {
    if ("seat" in e && e.seat !== seat) continue;
    if (e.type === "wave-start" || e.type === "wave-end") {
      run = 0;
      inWave = e.type === "wave-start";
    }
    if (e.type === "linh-sa" && e.reason === "review-card" && e.delta > 0) reviews++;
    if ((e.type === "ward" && e.stage === "block") ||
        (e.type === "cast" && e.state === "resolved" && e.slot === "cleanse")) saves++;
    if (e.type !== "word-complete" || e.channel !== "typing") continue;
    const clean = e.errors === 0;
    if (inWave) {
      run = clean ? run + 1 : 0;
      streak = Math.max(streak, run);
    }
    const name = e.wordId;
    if (!/^[a-z]{3,8}$/.test(name) || name !== e.text) continue;
    const previous = words.get(name);
    const record = before?.[name] ?? null;
    words.set(name, { name, meaning: gloss(name)?.vi ?? "", firstMs: firstSeen.get(name) ?? opened,
      clean: clean || !!previous?.clean, missed: !clean,
      corrected: !!previous?.corrected || (clean && !!previous?.missed),
      fresh: !record && freshIds.has(name), before: record });
  }
  // Keep first sightings even if the player never finished the word in this battle.
  for (const [name, firstMs] of firstSeen) {
    if (!words.has(name) && /^[a-z]{3,8}$/.test(name)) {
      words.set(name, { name, firstMs, meaning: gloss(name)?.vi ?? "", before: before?.[name] ?? null,
        clean: false, missed: false, corrected: false, fresh: !before?.[name] && freshIds.has(name), seenOnly: true });
    }
  }
  return { words: [...words.values()], reviews, streak, saves, online: before !== null };
}

export function openBattle(header: ReplayHeader, stage: StageDef, seat: number, opened: number, gloss: GlossOf,
  source: Parameters<typeof eligibleBattle>[1], fallback: boolean) {
  if (!eligibleBattle(header, source)) return;
  const save = loadKey("save").value;
  const plan = planGoals(save.goals, opened, goalAccess(header, stage));
  const events: SimEvent[] = [];
  const seen = new Map<string, number>();
  const fresh = new Set(header.deck.filter(w => w.group === "new" && !w.assumed).map(w => w.wordId));
  let before: Snapshot | null | undefined = fallback ? null : undefined;
  const ready = fallback ? Promise.resolve(null) : lookupSpirits(header.deck.map(w => w.wordId), opened);
  void ready.then(value => { before = value; });
  return {
    collect(batch: readonly SimEvent[]) {
      collectGoalEvents(events, batch);
      for (const e of batch) {
        if (e.type === "linh-sa" && e.reason === "review-card") events.push(e);
        if ((e.type === "word-first-seen" || e.type === "word-assigned" || e.type === "word-complete") &&
            e.seat === seat && !seen.has(e.wordId)) seen.set(e.wordId, Date.now());
      }
    },
    close(outcome: MatchSummary["outcome"]): BattleTicket {
      return { goals: { plan, playedAtOpen: playedCount(save), evidence: countGoals(events, outcome, seat, plan.access.boss === "chap-anh") },
        countAtOpen: save.rewards?.count ?? 0, data: battleEvidence(events, seat, before ?? null, fresh, gloss, seen, opened),
        ...(before === undefined ? { opening: () => ready } : {}) };
    },
  };
}
