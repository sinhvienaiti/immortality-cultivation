/** Bound expensive asset jobs without serializing independent decode/worker work. */
export async function loadPool<T>(items: readonly T[], concurrency: number, load: (item: T) => Promise<void>): Promise<void> {
  if (!Number.isInteger(concurrency) || concurrency < 1) throw new RangeError("Invalid load concurrency");
  let next = 0;
  let failed = false;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (!failed && next < items.length) {
      const item = items[next++]!;
      try { await load(item); }
      catch (error) { failed = true; throw error; }
    }
  });
  // Drain active work before callers release worker resources on failure.
  const results = await Promise.allSettled(workers);
  for (const result of results) if (result.status === "rejected") throw result.reason;
}
