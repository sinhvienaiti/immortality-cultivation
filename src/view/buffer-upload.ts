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
