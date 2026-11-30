/** Dev-only recipe; the game typing model and words are never imported. */
export const CYCLE_MS = 12_000;
export const COMPLETE_MS = 1200;
export const BURST_MS = 250;
export const PULSE_MS = 1400;
export const ERROR_MS = 200;
export const SHAKE_MS = 120;
export const FADE_IN_MS = 60;
export const FADE_OUT_MS = 120;
export const KEY_GLINT_MS = 200;
export const COMPLETE_GLINT_MS = 280;
export const SEAL_IN_MS = 180;
export const SEAL_OUT_MS = 250;
export const FLASH_RING_MS = 80;
export const SECONDARY_ALPHA = .28;
export const UNDERLINE_MS = 300;
export const WORD_FLASH_MS = 80;
export const IDLE_SHIMMER_MS = 2500;
export type Word = "blade" | "thunder" | "jade";
export interface KeyEvent { at: number; key: string }
export interface Take { word: Word; resetAt: number; wpm: number; events: readonly KeyEvent[] }

const keys = (start: number, wpm: number, text: readonly string[]): KeyEvent[] =>
  text.map((key, index) => ({ at: start + index * 12_000 / wpm, key }));
export const TAKES: readonly Take[] = [
  { word: "blade", resetAt: 0, wpm: 35, events: keys(1000, 35, ["b", "l", "x", "Backspace", "a", "d", "e"]) },
  { word: "thunder", resetAt: 4700, wpm: 60, events: keys(5100, 60, [..."thunder"]) },
  { word: "jade", resetAt: 8200, wpm: 60, events: keys(8600, 60, [..."jade"]) },
];
export interface WordState {
  time: number; word: Word; wpm: number; typed: number; error: boolean;
  typedAt: readonly number[]; burstIndex: number; burstAge: number; completeAge: number; errorAge: number;
}
export function stateAt(elapsedMs: number): WordState {
  const remainder = elapsedMs % CYCLE_MS;
  const time = remainder < 0 ? remainder + CYCLE_MS : remainder;
  const take = [...TAKES].reverse().find(t => time >= t.resetAt)!;
  let typed = 0, error = false, burstAt = -Infinity, burstIndex = -1, completeAt = -Infinity, errorAt = -Infinity;
  const typedAt: number[] = [];
  for (const event of take.events) {
    if (event.at - time > 1e-7) break;
    if (event.key === "Backspace") { if (error) { error = false; errorAt = -Infinity; } else { typed = Math.max(0, typed - 1); typedAt.length = typed; } }
    else if (!error && event.key === take.word[typed]) {
      typedAt[typed] = event.at; burstIndex = typed++; burstAt = event.at;
      if (typed === take.word.length) completeAt = event.at;
    } else { error = true; errorAt = event.at; }
  }
  return { time, word: take.word, wpm: take.wpm, typed, typedAt, error, burstIndex,
    errorAge: Math.round((time - errorAt) * 1e6) / 1e6,
    burstAge: Math.round((time - burstAt) * 1e6) / 1e6, completeAge: Math.round((time - completeAt) * 1e6) / 1e6 };
}
export interface LetterLayers {
  material: "letter-gold-material" | "letter-gold-material-lit";
  pulse: number; arcs: number; arcAlpha: number; burst: boolean; caret: boolean;
  error: boolean; errorFlash: number; underlineAlpha: number; offsetX: number; idleShimmer: number;
  caretAlpha: number; caretFade: number;
}
/** Linear edges shared by every sprite layer; seeking never depends on a previous render. */
export function layerFade(age: number, duration: number): number {
  if (!Number.isFinite(age) || age < 0 || age >= duration) return 0;
  return Math.max(0, Math.min(1, age / FADE_IN_MS, (duration - age) / FADE_OUT_MS));
}
/** One completion impulse: every accent starts together and only decays. */
export function completionFade(age: number, duration: number): number {
  return Number.isFinite(age) && age >= 0 && age < duration ? (1 - age / duration) ** 2 : 0;
}
export function takeAt(state: WordState) { return TAKES.find(t => t.word === state.word)!; }
export function takeEnd(state: WordState) {
  const index = TAKES.indexOf(takeAt(state));
  return TAKES[index + 1]?.resetAt ?? CYCLE_MS;
}
export function caretWindow(state: WordState, index: number) {
  const take = takeAt(state);
  let typed = 0, start = take.resetAt;
  for (const event of take.events) {
    if (event.key !== take.word[typed]) continue;
    if (typed === index) return { start, end: event.at };
    typed++; start = event.at;
  }
  return { start, end: start };
}
/** Seeded integer mixing chooses variants independently of render order and time. */
export function loopVariant(index: number): number {
  let seed = Math.imul(index + 1, 0x45d9f3b);
  seed = Math.imul(seed ^ seed >>> 16, 0x45d9f3b);
  return ((seed ^ seed >>> 16) >>> 0) % 3 + 1;
}
export function letterLayers(state: WordState, index: number, reduced: boolean): LetterLayers {
  const lit = index < state.typed;
  const error = state.error && index === state.typed;
  const errorActive = state.error && state.errorAge < ERROR_MS;
  const flashing = error && errorActive;
  const typedAt = state.typedAt[index] ?? Infinity;
  const caret = caretWindow(state, index);
  const caretFade = index === state.typed ? layerFade(state.time - caret.start, caret.end - caret.start) : 0;
  return {
    material: lit ? "letter-gold-material-lit" : "letter-gold-material",
    // Keep the face opaque; only the surrounding jade light breathes.
    pulse: lit && !reduced ? .925 + .075 * Math.sin(2 * Math.PI * state.time / PULSE_MS - index * .85) : 1,
    arcs: lit ? 3 : 0,
    arcAlpha: lit ? SECONDARY_ALPHA * layerFade(state.time - typedAt, takeEnd(state) - typedAt)
      * (Number.isFinite(state.completeAge) ? Math.max(0, 1 - state.completeAge / 160) : 1) : 0,
    burst: state.burstIndex === index && state.burstAge < BURST_MS && !errorActive,
    caret: index === state.typed,
    caretFade, caretAlpha: caretFade * (reduced ? 1 : .9 + .1 * Math.cos(2 * Math.PI * state.time / 600)),
    error, errorFlash: flashing ? 1 : 0,
    idleShimmer: !lit && !error && !reduced ? .03 * Math.pow(Math.max(0, Math.cos(2 * Math.PI * state.time / IDLE_SHIMMER_MS - index * .7)), 8) : 0,
    underlineAlpha: error && state.errorAge < UNDERLINE_MS ? 1 - .35 * state.errorAge / UNDERLINE_MS : 0,
    offsetX: flashing && !reduced && state.errorAge < SHAKE_MS
      ? 3 * Math.sin(4 * Math.PI * state.errorAge / SHAKE_MS) * (1 - state.errorAge / SHAKE_MS) ** 2 : 0,
  };
}
export function completeLayers(state: WordState, reduced: boolean) {
  const active = state.completeAge >= 0 && state.completeAge < COMPLETE_MS;
  const age = state.completeAge;
  const enter = Math.max(0, Math.min(1, age / SEAL_IN_MS));
  const exit = Math.max(0, Math.min(1, (age - COMPLETE_MS + SEAL_OUT_MS) / SEAL_OUT_MS));
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const visibility = active ? smooth(enter) * (1 - smooth(exit)) : 0;
  return { active, seal: active, sealAlpha: visibility,
    sealScale: .85 + .15 * smooth(enter),
    flash: active && !reduced && age < WORD_FLASH_MS };
}
export function percentile(values: readonly number[], fraction: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)]!;
}
