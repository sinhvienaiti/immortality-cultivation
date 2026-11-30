/** Settle an in-flight pose over 180 ms; reversing a choice starts at the current weight. */
export class MotionBlend {
  private target: number | null = null;
  private from = 0;
  private at = 0;

  reset(): void { this.target = null; }

  sample(reduced: boolean, now: number): number {
    const next = reduced ? 0 : 1;
    if (this.target === null) { this.target = this.from = next; this.at = now; }
    const p = Math.max(0, Math.min(1, (now - this.at) / 180));
    const value = this.from + (this.target - this.from) * p * p * (3 - 2 * p);
    if (next !== this.target) { this.from = value; this.at = now; this.target = next; }
    return value;
  }
}

/** View time and cadence only; never changes learning data or dispatches input. */
export const TYPING_HINTS = {
  idlePx: 1.5, idleMs: 3600, fadeMs: 180, resumeMs: 1200,
  cursorMs: 1800, slideMs: 65, sweepMs: 650, sweepEveryMs: 4200,
  minimumMs: 950, maximumMs: 1600, multiplier: 4.5, warmMs: 280,
} as const;
const clamp = (p: number): number => Math.max(0, Math.min(1, p));

/** One clock / ten-interval ring per local seat, shared by all word cells. */
export class TypingHintClock {
  now = 0;
  paused = false;
  lastActivityAt = -Infinity;
  private previous: number | null = null;
  private wasPaused = false;
  private lastKeyAt = -Infinity;
  private readonly intervals = new Float64Array(10);
  private count = 0;
  private cursor = 0;
  private thresholdMs: number = TYPING_HINTS.minimumMs;

  frame(now: number, paused: boolean): void {
    if (this.previous === null) this.now = now;
    else if (!paused && !this.wasPaused) this.now += Math.max(0, now - this.previous);
    if (paused || this.wasPaused) this.lastKeyAt = -Infinity;
    this.previous = now; this.wasPaused = paused; this.paused = paused;
  }

  activity(): void { if (!this.paused) this.lastActivityAt = this.now; }

  recordKey(): void {
    if (this.paused) return;
    const interval = this.now - this.lastKeyAt;
    // Multiple progress events can share one presenter frame. Do not invent zero IKIs.
    if (Number.isFinite(interval) && interval > 0) {
      this.intervals[this.cursor] = interval;
      this.cursor = (this.cursor + 1) % this.intervals.length;
      this.count = Math.min(this.count + 1, this.intervals.length);
      const sorted = Array.from(this.intervals.subarray(0, this.count)).sort((a, b) => a - b);
      const mid = Math.floor(this.count / 2);
      const median = this.count % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
      this.thresholdMs = Math.max(TYPING_HINTS.minimumMs, Math.min(TYPING_HINTS.maximumMs, median * TYPING_HINTS.multiplier));
    }
    this.lastKeyAt = this.now; this.activity();
  }

  get threshold(): number {
    return this.thresholdMs;
  }
}

/** Per-cell poses; glyph layout remains untouched by idle animation. */
export class WordIdleHints {
  private readonly motion = new MotionBlend();
  private identity = "";
  private typed = 0;
  private active = false;
  private enteredAt = 0;
  private waitAt = 0;
  private inputAt = -Infinity;
  private fadeFrom = 0;
  private cursorFrom = NaN;
  private cursorTo = NaN;
  private slideAt = 0;

  sync(identity: string, typed: number, active: boolean, clock: TypingHintClock): void {
    const replaced = identity !== this.identity || active && !this.active;
    const changed = typed !== this.typed;
    if (replaced) {
      this.motion.reset();
      this.identity = identity; this.enteredAt = this.waitAt = clock.now;
      this.inputAt = clock.lastActivityAt; this.fadeFrom = 0;
      this.cursorFrom = this.cursorTo = NaN;
    }
    this.active = active;
    if (active && ((!replaced && changed) || replaced && typed > 0)) {
      if (typed > (replaced ? 0 : this.typed)) clock.recordKey();
      this.press(clock);
    }
    this.typed = typed;
  }

  press(clock: TypingHintClock): void {
    if (!this.active || clock.paused) return;
    this.fadeFrom = this.floatingY(clock);
    this.inputAt = this.waitAt = clock.now;
    clock.activity();
  }

  idleY(clock: TypingHintClock, reduced: boolean): number {
    const motion = this.motion.sample(reduced, clock.now);
    return motion === 0 ? 0 : this.floatingY(clock) * motion;
  }

  private floatingY(clock: TypingHintClock): number {
    if (!this.active) return 0;
    const age = clock.now - this.inputAt;
    if (age < TYPING_HINTS.fadeMs) return this.fadeFrom * (1 - clamp(age / TYPING_HINTS.fadeMs));
    if (age < TYPING_HINTS.resumeMs) return 0;
    const origin = Number.isFinite(this.inputAt) ? this.inputAt + TYPING_HINTS.resumeMs : this.enteredAt;
    return TYPING_HINTS.idlePx * Math.sin((clock.now - origin) * 2 * Math.PI / TYPING_HINTS.idleMs);
  }

  warm(clock: TypingHintClock): number {
    if (!this.active) return 0;
    const p = clamp((clock.now - this.waitAt - clock.threshold) / TYPING_HINTS.warmMs);
    return 1 - (1 - p) ** 3;
  }

  sweep(clock: TypingHintClock, reduced: boolean): { progress: number; alpha: number } {
    const motion = this.motion.sample(reduced, clock.now);
    const origin = Number.isFinite(this.inputAt) ? this.inputAt + TYPING_HINTS.resumeMs : this.enteredAt;
    const age = clock.now - origin;
    if (!this.active || motion === 0 || age < TYPING_HINTS.sweepEveryMs) return { progress: 0, alpha: 0 };
    const progress = (age % TYPING_HINTS.sweepEveryMs) / TYPING_HINTS.sweepMs;
    if (progress >= 1) return { progress: 1, alpha: 0 };
    return { progress, alpha: .1 * Math.sin(progress * Math.PI) * motion };
  }

  private cursorX(now: number): number {
    const p = clamp((now - this.slideAt) / TYPING_HINTS.slideMs);
    if (p === 0) return this.cursorFrom;
    if (p === 1) return this.cursorTo;
    // Solve x(t), then y(t), for cubic-bezier(0.22,1,0.36,1).
    let lo = 0, hi = 1;
    for (let i = 0; i < 24; i += 1) {
      const t = (lo + hi) / 2;
      const x = 3 * (1 - t) ** 2 * t * .22 + 3 * (1 - t) * t * t * .36 + t ** 3;
      if (x < p) lo = t; else hi = t;
    }
    const ease = 1 - (1 - (lo + hi) / 2) ** 3;
    return this.cursorFrom + (this.cursorTo - this.cursorFrom) * ease;
  }

  cursor(target: number, clock: TypingHintClock, reduced: boolean): { x: number; y: number; alpha: number } {
    const motion = this.motion.sample(reduced, clock.now);
    if (!Number.isFinite(this.cursorTo)) this.cursorFrom = this.cursorTo = target;
    if (target !== this.cursorTo) {
      this.cursorFrom = this.cursorX(clock.now); this.cursorTo = target; this.slideAt = clock.now;
      if (motion === 0 && reduced) this.cursorFrom = target;
    }
    const wave = Math.sin((clock.now - this.enteredAt) * 2 * Math.PI / TYPING_HINTS.cursorMs);
    const low = .6 - .2 * this.warm(clock);
    return { x: this.cursorX(clock.now), y: motion === 0 ? 0 : 1.5 * wave * motion, alpha: this.active ? low + (.9 - low) * (wave + 1) / 2 : 0 };
  }
}
