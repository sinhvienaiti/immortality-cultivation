import type { GoalId } from "../content/data/goals";
import type { Phase, SimEvent, SpeciesId } from "../content/types";
import type { MatchSummary } from "./progress";

// Keep only evidence for this battle. Never retain the queue, keys or world.
const signals = new Set<SimEvent["type"]>([
  "phase", "wave-start", "wave-end", "word-complete", "cast", "ward", "posture", "hit",
  "golden-done", "spawn", "death", "card-renew", "card-pick", "mechanism", "talisman-pickup", "realm-close", "still-mind",
]);
export function collectGoalEvents(buffer: SimEvent[], events: readonly SimEvent[]): void {
  for (const e of events) {
    if (signals.has(e.type) || (e.type === "golden-progress" && (e.result === "wrong" || e.result === "reveal"))) buffer.push(e);
  }
}

export type Counts = Partial<Record<GoalId, number>>;
export interface Evidence {
  readonly counts: Counts;
  readonly distinct: readonly string[];
}

const numbered = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 5;
const common: SpeciesId[] = ["thach-thu", "phong-lang", "nham-vien", "hoa-nha", "thiet-giap-tru"];

/** xd04 §6. One complete solo event stream, regardless of frame/drain boundaries.
 * Replay and balance tools can measure without ever opening a live settlement. */
export function countGoals(events: readonly SimEvent[], outcome: MatchSummary["outcome"], seat = 0, shadow = false, souls = false): Evidence {
  const c: Counts = {};
  if (outcome !== "victory" && outcome !== "defeat") return { counts: c, distinct: [] };
  // A command may complete a word before a phase transition on the same tick.
  const phases = new Map<number, Phase>();
  for (const e of events) if (e.type === "phase") phases.set(e.tick, e.phase);
  let phase: Phase = "prep";
  const words = new Set<string>(), long = new Set<string>(), skills = new Set<string>();
  const actions = new Set<number>(), slots = new Set<number>(), wards = new Set<number>();
  const summoned = new Set<string>(), dead = new Set<string>(), species = new Set<SpeciesId>();
  const picked = new Set<number>(), cards = new Set<string>(), renewed = new Set<number>();
  const built = new Map<number, string>(), upgraded = new Set<number>(), charms = new Set<number>();
  const missedGold = new Set<number>();
  const lengths = new Set<number>();
  let blocked = false, seal = false;
  let wave: { id: number; good: number; words: number; streak: number; clean: number; recovery: number;
    recent: number[]; slots: Set<number> } | undefined;
  const add = (id: GoalId) => { c[id] = (c[id] ?? 0) + 1; };
  const best = (id: GoalId, n: number) => { c[id] = Math.max(c[id] ?? 0, n); };
  for (const e of events) {
    phase = phases.get(e.tick) ?? phase;
    if (("seat" in e && e.seat !== seat) || ("ownerSeat" in e && e.ownerSeat !== seat)) continue;
    switch (e.type) {
      case "wave-start":
        wave = { id: e.wave, good: 0, words: 0, streak: 0, clean: 0, recovery: -1, recent: [], slots: new Set() };
        break;
      case "wave-end":
        if (wave?.id === e.wave) {
          if (wave.good >= 2) add("D08");
          if (wave.slots.size >= 2) add("W04");
          if (wave.words) add("W05");
          wave = undefined;
        }
        break;
      case "word-complete": {
        if (e.channel !== "typing") break;
        if (e.activity === "typing-elite") add("A15");
        if (e.activity === "typing-boss" && phase === "boss" && !shadow) add("A16");
        if (e.activity !== "typing-skill" || phase !== "wave") break;
        const good = e.grade === "good" || e.grade === "perfect" || e.grade === "flash";
        const len = e.text.length;
        words.add(e.wordId);
        add("A01");
        if (e.errors === 0) add("A02");
        if (e.grade === "perfect") add("A04");
        if (e.grade === "flash") add("A05");
        if (len >= 6) {
          add("A06");
          if (good) long.add(e.wordId);
        }
        if (good && len >= 5) add("W03");
        lengths.add(len);
        if (!wave) break;
        wave.words++;
        if (good) wave.good++;
        wave.streak = good ? wave.streak + 1 : 0;
        best("A11", wave.streak);
        wave.clean = e.errors === 0 ? wave.clean + 1 : 0;
        if (wave.clean >= 10) best("A12", 2);
        if (e.errors > 0) wave.recovery = 0;
        else if (wave.recovery >= 0) best("A12", Math.min(2, ++wave.recovery));
        // Soul words share one synthetic card slot. Vary spelling length instead.
        const key = souls ? len : e.slot;
        if (good && typeof key === "number" && (souls || numbered(key))) {
          const last = wave.recent.indexOf(key);
          if (last >= 0) wave.recent.splice(0, last + 1);
          wave.recent.push(key);
          best("A14", wave.recent.length);
        } else wave.recent.length = 0;
        break;
      }
      case "cast":
        if (e.state !== "resolved" || actions.has(e.actionId)) break;
        actions.add(e.actionId);
        if (blocked && e.slot === 1) add("A19");
        blocked = false;
        if (e.slot === "seal") seal = true;
        if (numbered(e.slot) && !(souls && e.slot === 1)) {
          slots.add(e.slot);
          wave?.slots.add(e.slot);
        }
        break;
      case "ward":
        if (e.stage === "block") {
          add("A08");
          wards.add(e.wardId);
          blocked = true;
        }
        break;
      case "posture": if (e.stage === "break") add("A09"); break;
      case "hit": if (e.amount > 0 && e.skill) skills.add(e.skill); break;
      case "spawn": if (e.summoned) summoned.add(e.beast.slot + ":" + e.beast.serial); break;
      case "death": {
        const key = e.beast.slot + ":" + e.beast.serial;
        if (dead.has(key)) break;
        dead.add(key);
        species.add(e.species);
        if (e.clusterDone) add("A21");
        if (e.species === "hoa-nha" && /^slot[1-5]$/.test(e.by) && (!souls || e.by !== "slot1")) add("A22");
        if (summoned.has(key)) add("A24");
        break;
      }
      case "card-renew": renewed.add(e.pick); break;
      case "card-pick":
        if (e.merchant) break;
        picked.add(e.pick);
        cards.add(e.id);
        if (renewed.has(e.pick)) add("A30");
        break;
      case "mechanism":
        if (e.stage === "built") built.set(e.slot, e.mech);
        if (e.stage === "sold") built.delete(e.slot);
        if (e.stage === "trigger" && built.get(e.slot) === e.mech) add("A31");
        if (e.stage === "upgraded") upgraded.add(e.slot);
        break;
      case "golden-progress":
        if (souls && (e.result === "wrong" || e.result === "reveal")) missedGold.add(e.id);
        break;
      case "golden-done":
        if (!souls) break;
        add("A33");
        if (e.tier === "Swift") add("A34");
        if (!e.hiddenErrors && !missedGold.has(e.id)) add("A35");
        break;
      case "talisman-pickup": charms.add(e.uid); break;
      case "realm-close":
        if (charms.delete(e.uid)) add("A33");
        if (e.accBps === 10000) add("A35");
        break;
      case "still-mind": if (e.stage === "pulse") add("A34"); break;
    }
  }
  const won = outcome === "victory";
  const king = (id: SpeciesId) => Number(won && species.has(id));
  return { distinct: [...words], counts: {
    ...c, A03: words.size, A07: slots.size, A10: Number(won), A13: long.size,
    A17: Number(seal) + Number(!!c.A09), A18: skills.size, A20: wards.size,
    A23: Number(species.has("nham-vien")) + Number(species.has("thiet-giap-tru")),
    A25: common.filter(id => species.has(id)).length,
    A26: king("lang-dau-dan"), A27: king("thiet-boi-lang-vuong"), A28: king("tuong-lieu"),
    A29: cards.size, A32: upgraded.size,
    D01: c.A01, D02: words.size, D03: c.A02, D04: Math.min(2, lengths.size),
    D05: slots.size, D06: c.A08, D07: picked.size,
    W01: words.size, W02: c.A02, W06: c.A09, W07: c.A08, W08: picked.size,
  } };
}
