/** Small timing helpers used by live quality hints as well as diagnostics. */
// Synchronous scratch: callers retain their samples, never this work buffer.
const selection: number[] = [];

/** The p-th percentile (0–1) of `values` (0 for none), without sorting every frame. */
export function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) return 0;
  selection.length = values.length;
  for (let i = 0; i < values.length; i++) selection[i] = values[i]!;
  const k = Math.min(values.length - 1, Math.max(0, Math.floor(values.length * p)));
  let left = 0, right = selection.length - 1;
  while (left < right) {
    const pivot = selection[(left + right) >>> 1]!;
    let i = left, j = right;
    while (i <= j) {
      while (selection[i]! < pivot) i++;
      while (selection[j]! > pivot) j--;
      if (i <= j) {
        const value = selection[i]!;
        selection[i++] = selection[j]!;
        selection[j--] = value;
      }
    }
    if (k <= j) right = j;
    else if (k >= i) left = i;
    else break;
  }
  return selection[k]!;
}

export function mean(values: readonly number[]): number {
  return values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Keeps the last `cap` numbers. */
export function pushCapped(list: number[], value: number, cap: number): void {
  list.push(value);
  if (list.length > cap) list.splice(0, list.length - cap);
}
