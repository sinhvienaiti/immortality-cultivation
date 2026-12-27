import { SIM } from "../content/rules";

// §15.3, typing variant. Relative ticks so a host can start after the King's death.
export const TRIAL_TICKS = 75 * SIM.tickHz;
export interface Bolt { readonly text: string; readonly start: number; readonly end: number }

export function lightning(words: readonly string[], wpm: number): Bolt[] {
  if (!words.length || !Number.isSafeInteger(wpm) || wpm <= 0 || words.some(w => !/^[a-z]{3,8}$/.test(w))) return [];
  const speed = Math.max(15, Math.min(120, wpm));
  // Recognition and correction budget, interpolated from xg03's three
  // learning profiles. The required fraction stays the same at every speed.
  const grace = speed <= 25 ? 100 : speed < 35 ? 100 - Math.round((speed - 25) * 44 / 10)
    : speed < 70 ? 56 - Math.round((speed - 35) * 13 / 35) : 43;
  const bolts: Bolt[] = [];
  let start = 0;
  while (start < TRIAL_TICKS) {
    const text = words[bolts.length % words.length]!;
    // Recognition plus time between the first and last letter. Fold a short tail into the last beat.
    const span = grace + Math.ceil(930 * (text.length - 1) / speed);
    let end = start + span;
    if (end + 72 > TRIAL_TICKS) end = TRIAL_TICKS;
    bolts.push({ text, start, end });
    start = end;
  }
  return bolts;
}

export function tribulation(bolts: readonly Bolt[]) {
  if (!bolts.length) throw Error("No weak words");
  const required = Math.ceil(4 * bolts.length / 5);
  const allowance = bolts.length - required;
  let tick = 0, index = 0, typed = 0, power = 100, blocked = 0;
  const current = () => power ? bolts[index] : undefined;
  function status() {
    const bolt = current();
    return { tick, index, bolt, typed, power, blocked, required, state: !power ? "failed" : bolt ? "running" : "passed" };
  }
  function advance(to: number, key = "") {
    if (!Number.isSafeInteger(to) || to < tick || !current()) return status();
    tick = Math.min(to, TRIAL_TICKS);
    while (current() && tick >= bolts[index]!.end) {
      index++;
      const misses = index - blocked;
      power = Math.max(0, 100 - Math.floor(100 * misses / (allowance + 1)));
      typed = 0;
    }
    const bolt = current();
    if (bolt && typed < bolt.text.length && key === bolt.text[typed]) {
      if (++typed === bolt.text.length) blocked++;
    }
    return status();
  }
  return { status, advance };
}
