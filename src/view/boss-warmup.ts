/** One idle job per match. The wave clock can promote it without starting a second load. */
export function bossWarmup(load: () => Promise<void>, available: () => boolean) {
  let running: Promise<void> | undefined;
  let cancelled = false;
  let cancelWait: (() => void) | undefined;
  let urgent = false, settled = false;
  function promote(): Promise<void> {
    urgent = true;
    cancelWait?.();
    return start();
  }
  function start(): Promise<void> {
    if (cancelled) return running ?? Promise.resolve();
    return running ??= load().finally(() => { settled = true; });
  }
  function schedule(): void {
    if (cancelled || running || cancelWait) return;
    const run = () => {
      cancelWait = undefined;
      if (cancelled || running) return;
      if (available()) void start();
      else schedule();
    };
    if (typeof requestIdleCallback === "function") {
      const id = requestIdleCallback(run, { timeout: 200 });
      cancelWait = () => cancelIdleCallback(id);
    } else {
      const id = setTimeout(run, 40);
      cancelWait = () => clearTimeout(id);
    }
  }
  return {
    schedule, promote,
    get settled() { return settled; },
    get urgent() { return urgent; },
    cancel() { cancelled = true; cancelWait?.(); },
  };
}
