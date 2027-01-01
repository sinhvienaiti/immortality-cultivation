import { DAILY_TRIAL, SHORT_TEXT, TWIN_TIDE, type ShortActivity, type Threshold } from "../content/data/short-modes";
import type { SimEvent, World } from "../content/types";
import type { Outcome } from "../ui/results";

export interface WaveCount {
  good: number;
  total: number;
  slots: number[];
}

export function earnsSeal(w: WaveCount, threshold: Threshold): boolean {
  return w.total >= DAILY_TRIAL.minWords && w.good * 100 >= w.total * threshold;
}

export function scoreShort(activity: ShortActivity, waves: readonly WaveCount[], outcome: Outcome, ended: number) {
  const twin = activity.id === "twin-tide";
  const missed: string[] = [];
  let seals = 0, slots = 0, good = 0, total = 0;
  const rows = waves.map((w, i) => {
    good += w.good;
    total += w.total;
    slots += w.slots.length;
    const met = twin ? w.slots.length >= TWIN_TIDE.minSlots : earnsSeal(w, activity.threshold);
    if (i < ended && !twin && met) seals++;
    if (i < ended && twin && !met) missed.push(TWIN_TIDE.text.missed.replace("{wave}", String(i + 1)));
    return { ...w, slots: w.slots.slice(), met, complete: i < ended };
  });
  const passed = outcome === "victory" && ended === waves.length &&
    (twin ? !missed.length : seals >= DAILY_TRIAL.minSeals);
  const text = (twin ? TWIN_TIDE : DAILY_TRIAL).text;
  const bonus = passed && (twin ? waves.every(w => w.slots.length >= TWIN_TIDE.bonusSlots) : seals === waves.length);
  const message = outcome !== "victory" ? SHORT_TEXT[outcome] : passed ? text.passed :
    twin ? missed.join(". ") : DAILY_TRIAL.text.missed;
  return { activity, waves: rows, outcome, passed, bonus, title: bonus ? text.title : null, message, seals, slots, good, total };
}

export type ShortResult = ReturnType<typeof scoreShort>;

/** Once per completed step, before the frame drains events. Held ultimates count on typing. */
export function createWaveScore(length: number, seat: number) {
  const waves: WaveCount[] = Array.from({ length },
    () => ({ good: 0, total: 0, slots: [] }));
  function count(phase: World["phase"], index: number, events: readonly SimEvent[]) {
    const w = waves[index - 1];
    if (phase !== "wave" || !w) return;
    for (const e of events) {
      if (e.type !== "word-complete" || e.activity !== "typing-skill" || e.seat !== seat) continue;
      w.total++;
      if (e.grade !== "good" && e.grade !== "perfect" && e.grade !== "flash") continue;
      w.good++;
      if (typeof e.slot === "number" && e.slot >= 1 && e.slot <= 5 && !w.slots.includes(e.slot)) w.slots.push(e.slot);
    }
  }
  return {
    waves, count,
    afterStep(world: World) { count(world.phase, world.waves.index, world.events.lastTick()); },
  };
}

export function createShortScore(activity: ShortActivity, seat: number) {
  const score = createWaveScore(activity.id === "twin-tide" ? TWIN_TIDE.waves.length : DAILY_TRIAL.even.length, seat);
  const { waves } = score;
  return { ...score, activity,
    result(outcome: Outcome, ended: number) { return scoreShort(activity, waves, outcome, ended); },
  };
}
