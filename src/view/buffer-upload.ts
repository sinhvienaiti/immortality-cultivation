import type { BufferAttribute } from "three";

const ranges = new WeakMap<BufferAttribute, { start: number; count: number }>();

/** Keep capacity resident; submit only the packed prefix that this draw can read. */
export function uploadLivePrefix(attribute: BufferAttribute, items: number): void {
  if (items === 0) return;
  let range = ranges.get(attribute);
  if (!range) { range = { start: 0, count: 0 }; ranges.set(attribute, range); }
  range.count = items * attribute.itemSize;
  attribute.clearUpdateRanges();
  attribute.updateRanges.push(range);
  attribute.needsUpdate = true;
}

/** Consecutive writes to a ring. Three consumes the ranges only when it draws
 * the object, so include the previous unconsumed tail in the next submission. */
export function uploadRing(attributes: readonly BufferAttribute[], next: number, written: number): void {
  if (!written) return;
  for (const a of attributes) {
    const { count: capacity, itemSize: stride } = a;
    let count = written;
    for (const range of a.updateRanges) count += range.count / stride;
    a.clearUpdateRanges();
    if (count >= capacity) {
      // An explicit full range survives another flush before the draw.
      a.addUpdateRange(0, capacity * stride);
    } else {
      const start = (next + capacity - count) % capacity;
      const tail = Math.min(count, capacity - start);
      a.addUpdateRange(start * stride, tail * stride);
      if (tail < count) a.addUpdateRange(0, (count - tail) * stride);
    }
    a.needsUpdate = true;
  }
}
