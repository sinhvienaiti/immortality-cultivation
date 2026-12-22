/** Small timing helpers used by live quality hints as well as diagnostics. */
// Synchronous scratch: callers retain their samples, never this work buffer.
const selection: number[] = [];

/** The p-th percentile (0–1) of `values` (0 for none), without sorting every frame. */
export function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) return 0;
  selection.length = values.length;
  for (let i = 0; i < values.length; i++) selection[i] = values[i]!;
  return selectPercentile(p);
}

function selectPercentile(p: number): number {
  const k = Math.min(selection.length - 1, Math.max(0, Math.floor(selection.length * p)));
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

/** Fixed rolling window. Only values() exposes a copy of the samples. */
export class SampleRing {
  private readonly data: Float64Array;
  private next = 0;
  private count = 0;

  constructor(capacity: number) {
    if (!Number.isInteger(capacity) || capacity < 1) throw new RangeError("Expected a positive integer capacity");
    this.data = new Float64Array(capacity);
  }

  get length(): number { return this.count; }

  push(value: number): void {
    this.data[this.next] = value;
    if (++this.next === this.data.length) this.next = 0;
    if (this.count < this.data.length) this.count++;
  }

  private get oldest(): number { return this.count === this.data.length ? this.next : 0; }

  private copyTo(out: number[]): void {
    out.length = this.count;
    let index = this.oldest;
    for (let i = 0; i < this.count; i++) {
      out[i] = this.data[index]!;
      if (++index === this.data.length) index = 0;
    }
  }

  values(): number[] {
    const result: number[] = [];
    this.copyTo(result);
    return result;
  }

  percentile(p: number): number {
    if (!this.count) return 0;
    this.copyTo(selection);
    return selectPercentile(p);
  }

  mean(): number {
    // Preserve the original addition order even after wrapping.
    let sum = 0, index = this.oldest;
    for (let i = 0; i < this.count; i++) {
      sum += this.data[index]!;
      if (++index === this.data.length) index = 0;
    }
    return this.count ? sum / this.count : 0;
  }

  max(): number {
    let result = -Infinity;
    for (let i = 0; i < this.count; i++) result = Math.max(result, this.data[i]!);
    return this.count ? result : 0;
  }
}
