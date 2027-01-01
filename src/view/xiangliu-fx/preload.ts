/** Fit a texture inside the limit without changing its aspect ratio. */
export function fitSize(w: number, h: number, max = 2048): { w: number; h: number } {
  const scale = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) };
}

export interface UploadInfo { name: string; w: number; h: number }
export interface SlowUpload extends UploadInfo { ms: number }

/** Upload each resource once, with extra breathing room after a costly upload. */
export async function uploadSpread<T>(
  items: Iterable<T>,
  upload: (t: T) => void | Promise<void>,
  nextFrame: (completed: number) => Promise<void>,
  budgetMs = 6,
  now = () => performance.now(),
  restAfterMs = 40,
  describe: (t: T) => UploadInfo = () => ({ name: "", w: 0, h: 0 }),
): Promise<{ count: number; maxSliceMs: number; maxUploadMs: number; slow: SlowUpload[] }> {
  const seen = new Set<T>();
  const slow: SlowUpload[] = [];
  let count = 0, maxSliceMs = 0, maxUploadMs = 0, start = now();
  for (const item of items) {
    if (seen.has(item)) continue;
    seen.add(item);
    const uploadStart = now();
    await upload(item);
    const ms = now() - uploadStart;
    maxUploadMs = Math.max(maxUploadMs, ms);
    slow.push({ ...describe(item), ms });
    slow.sort((a, b) => b.ms - a.ms);
    if (slow.length > 10) slow.length = 10;
    count += 1;
    const elapsed = now() - start;
    maxSliceMs = Math.max(maxSliceMs, elapsed);
    if (elapsed >= budgetMs || ms > restAfterMs) {
      await nextFrame(count);
      if (ms > restAfterMs) { await nextFrame(count); await nextFrame(count); }
      start = now();
    }
  }
  return { count, maxSliceMs, maxUploadMs, slow };
}
