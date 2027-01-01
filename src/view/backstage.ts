/**
 * Work done behind the live game (the bosses load on the prep screen) shares one slice of main-thread time a frame,
 * however many loaders run: 6 ms, or 2 ms while the player types, moves the pointer or has a panel open. The slice is
 * a task of its own after the frame was drawn, so it never holds a picture back. Giving way adds at most five seconds
 * in all, and stops when the app says the bosses are due (`urgent`).
 */
export const FULL_MS = 6, POLITE_MS = 2, MAX_DELAY_MS = 5000;
/** The part of a 2 ms frame the load loses. Work that waits for other work loses more than the 4 ms: 428 such frames cost 5.7 s. */
export const POLITE_LOSS = .85;
/** Bytes a full slice may hand to the GPU, which copies them on its own time. A 2 ms slice gets a third. */
export const FULL_BYTES = 8 * 1024 * 1024;
/** What one offscreen full-size draw, or one new program, counts for: twelve a frame. The page spends 0.3 ms on either and cannot see what they cost the GPU. */
const JOB_BYTES = FULL_BYTES / 12;
/** A frame this late means the GPU is behind: the next slice is left out once so it can catch up. */
const LATE_MS = 25;

export interface FrameClock {
  /** With a timer in place of rAF, request the next tick only if a slice still has work. */
  onDemand?: boolean;
  now(): number;
  /** The next animation frame. */
  frame(run: (at: number) => void): void;
  /** A fresh task, after the current frame was drawn. */
  task(run: () => void): void;
}

export interface Backstage {
  /** What follows the `await` runs inside the shared slice; keep it short, up to the next await. `first`: at the head of
   * the next frame's slice, for calls that wait until the GPU process has read all it was sent before them. */
  turn(first?: boolean): Promise<void>;
  run<T>(job: () => T | Promise<T>): Promise<T>;
  /** Runs a generator a few steps a frame. Each `yield` is a place to stop; `yield "frame"` goes on in the next frame. */
  steps<T>(job: Iterator<unknown, T, undefined>, first?: boolean): Promise<T>;
  /** Counts bytes on their way to the GPU. */
  send(bytes: number): void;
  /** Counts offscreen draws and new programs. */
  charge(jobs: number): void;
  /** False once this frame's share of the GPU is spent. */
  readonly canSend: boolean;
  /** True while the player needs the frame more. */
  player: () => boolean;
  /** The bosses are due: no more waiting for the player. */
  urgent: boolean;
  /** A new match starts with a fresh allowance. */
  reset(): void;
  readonly stats: { frames: number; polite: number; skipped: number; usedMs: number; maxFrameMs: number; maxJobMs: number; delayedMs: number; sentMB: number; gpuJobs: number; over: number[] };
}

function browserClock(): FrameClock {
  const drawn = typeof requestAnimationFrame !== "undefined";
  let post: ((run: () => void) => void) | undefined;
  return {
    onDemand: !drawn,
    now: () => performance.now(),
    frame: run => { if (typeof requestAnimationFrame !== "undefined") requestAnimationFrame(run); else setTimeout(() => run(performance.now()), 0); },
    task(run) {
      if (!drawn || typeof MessageChannel === "undefined") { setTimeout(run, 0); return; }
      if (!post) {
        const { port1, port2 } = new MessageChannel(), queue: (() => void)[] = [];
        port1.onmessage = () => queue.shift()?.();
        post = next => { queue.push(next); port2.postMessage(0); };
      }
      post(run);
    },
  };
}

export function createBackstage(clock: FrameClock = browserClock()): Backstage {
  const waiting: (() => void)[] = [], later: (() => void)[] = [], early: (() => void)[] = [];
  let ticking = false, posted = false, running = false, open = false, skipped = false, polite = false;
  let limit = FULL_MS, used = 0, sent = 0, sliceStart = 0, frameAt = -1, delayed = 0;
  const stats: Backstage["stats"] = { frames: 0, polite: 0, skipped: 0, usedMs: 0, maxFrameMs: 0, maxJobMs: 0, delayedMs: 0, sentMB: 0, gpuJobs: 0, over: [] };
  const left = (): number => limit - used - (clock.now() - sliceStart);

  /** Once a frame while there is work. */
  function tick(at: number): void {
    const gap = frameAt < 0 ? 0 : at - frameAt, work = waiting.length + later.length + early.length > 0;
    frameAt = at;
    // What the player's share of the last frame added to the load.
    if (polite && work) { delayed += Math.min(gap, 50) * POLITE_LOSS; stats.delayedMs = Math.round(delayed); }
    // The last slice may still wait behind the player's own events: its frame goes on.
    if (posted || running) { clock.frame(tick); return; }
    open = polite = false;
    if (!work) { ticking = false; frameAt = -1; return; }
    if (!clock.onDemand) clock.frame(tick);
    if (!clock.onDemand && gap > LATE_MS && !skipped) { skipped = true; stats.skipped++; return; }
    skipped = false; open = true; used = sent = 0;
    waiting.unshift(...early.splice(0)); waiting.push(...later.splice(0));
    polite = !share.urgent && delayed < MAX_DELAY_MS && share.player();
    limit = polite ? POLITE_MS : FULL_MS;
    stats.frames++; if (polite) stats.polite++;
    posted = true; clock.task(slice);
  }
  function schedule(): void {
    if (!ticking) { ticking = true; clock.frame(tick); }
    // Work that arrives while this frame's slice has time left need not wait for the next one.
    if (waiting.length && open && !posted && !running && limit - used > 1) { posted = true; clock.task(slice); }
  }
  async function slice(): Promise<void> {
    posted = false; running = true; sliceStart = clock.now();
    let first = used === 0;
    // A job of unknown length starts only with a millisecond in hand.
    while (waiting.length && (first || left() > 1)) {
      first = false;
      const at = clock.now();
      waiting.shift()!();
      // The waiter goes on in a microtask. Some more turns of that queue cover the callers it returns to.
      for (let hop = 0; hop < 24; hop++) await null;
      stats.maxJobMs = Math.max(stats.maxJobMs, clock.now() - at);
    }
    const ms = clock.now() - sliceStart;
    used += ms; stats.usedMs += ms; stats.maxFrameMs = Math.max(stats.maxFrameMs, used);
    if (used > FULL_MS + 2 && stats.over.length < 200) stats.over.push(+used.toFixed(1));
    running = false;
    if (clock.onDemand) {
      open = false;
      ticking = waiting.length + early.length + later.length > 0;
      if (ticking) clock.frame(tick);
      else frameAt = -1;
    }
  }
  const share: Backstage = {
    turn: first => new Promise<void>(resolve => { (first ? early : waiting).push(resolve); schedule(); }),
    run: job => share.turn().then(job),
    async steps(job, first) {
      for (;;) {
        await share.turn(first);
        for (let at = clock.now(); ;) {
          const step = job.next();
          if (step.done) return step.value;
          if (step.value === "frame") { await new Promise<void>(resolve => { later.push(resolve); schedule(); }); break; }
          // Stop before a step as long as this one would run over.
          const now = clock.now();
          if (left() < Math.max(.1, now - at)) break;
          at = now;
        }
      }
    },
    send(bytes) { sent += bytes; stats.sentMB += bytes / 1048576; },
    charge(jobs) { sent += jobs * JOB_BYTES; stats.gpuJobs += jobs; },
    get canSend() { return sent < FULL_BYTES * limit / FULL_MS; },
    player: () => false,
    urgent: false,
    reset() { delayed = 0; polite = false; share.urgent = false; },
    stats,
  };
  return share;
}

/** The one slice every background loader takes turns in. */
export const backstage = createBackstage();
