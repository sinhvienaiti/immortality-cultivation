/** Typing measures (section 5.1). Pure. */

const perMinute = (chars: number, ms: number): number => (ms <= 0 ? 0 : (chars / 5) * (60_000 / ms));

/** `chars`: letters of correct words plus their correct spaces. */
export const wpmOf = (chars: number, ms: number): number => perMinute(chars, ms);
/** `keys`: every character typed, corrected ones included. */
export const rawOf = (keys: number, ms: number): number => perMinute(keys, ms);
/** Percent of character keys that were right; Backspace never repairs it. */
export const accuracyOf = (right: number, total: number): number => (total === 0 ? 0 : (right / total) * 100);

/**
 * 100 × (1 − coefficient of variation of the raw speed per second), 0–100.
 * A last part-second counts from half a second, scaled up to a full one.
 */
export function consistencyOf(keysPerSecond: readonly number[], ms: number): number {
  const full = Math.floor(ms / 1000);
  const rest = ms - full * 1000;
  const rates: number[] = [];
  for (let i = 0; i < full; i += 1) rates.push(keysPerSecond[i] ?? 0);
  if (rest >= 500) rates.push(((keysPerSecond[full] ?? 0) * 1000) / rest);
  if (rates.length === 0) return 0;
  const mean = rates.reduce((a, b) => a + b, 0) / rates.length;
  if (mean === 0) return 0;
  const variance = rates.reduce((a, b) => a + (b - mean) * (b - mean), 0) / rates.length;
  return Math.min(100, Math.max(0, 100 * (1 - Math.sqrt(variance) / mean)));
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}
