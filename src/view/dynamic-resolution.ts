import { TT_TIERS, ULTRA_RES } from "../content/rules";
import type { SkillId } from "../content/types";

const FRAME_60_MS = 1000 / 60;
const START_DPR = 1.5;

// M4, High, 1920×1080, 90 beasts (xa206): excess p95 GPU timer at DPR 1,
// in tenths of a ms over idle. Use as relative weights only. Mirror's share
// includes echoes: Mirror + Bladefall minus Bladefall. Unknowns block raises.
export const CAST_COST: Partial<Readonly<Record<SkillId, number>>> = {
  "nhat-tuyen-khai-son": 24,
  "phan-than": 35,
  "nguyet-nhan-man-nguyet": 40,
  "phi-kiem-tran": 41,
  "ngu-kiem-giang": 41,
  "frost-lance": 61,
  "thien-ha-tinh-ha": 120,
};

// xa208 locked runs: ice alone holds 1.5, as does Starfall in xa206.
// Stacked casts above Starfall's weight need 1.25 before the first upload.
function castCeiling(cost: number): number {
  if (cost > 120) return 1.25;
  if (cost >= 60) return 1.5;
  if (cost >= 40) return 1.75;
  return Infinity;
}

export interface DynamicResolutionRule {
  /** Lowest pixel ratio the governor uses. */
  readonly minDpr: number;
  /** Pixel ratio change per step. */
  readonly step: number;
  /** Length of one judging window, ms. */
  readonly windowMs: number;
  /** A frame is late when longer than refresh × this. */
  readonly lateFactor: number;
  /** A third interval above dropMs in dropWindow frames triggers a drop. */
  readonly dropMs: number;
  readonly dropWindow: number;
  /** Share of late frames at or under which a window counts as clean. */
  readonly cleanShare: number;
  /** Clean windows in a row before a step up. */
  readonly raiseAfter: number;
  /** After a step down, no step up for this long, ms. */
  readonly holdAfterDropMs: number;
  /** Frame intervals over this are pauses (hidden tab, breakpoint), not frames. */
  readonly ignoreOverMs: number;
}

export class DynamicResolution {
  private dpr: number;
  private maxDpr: number;
  private windowMs = 0;
  private frames = 0;
  private late = 0;
  private clean = 0;
  private holdMs = 0;
  private opening = false;
  private index = 0;
  private older = -Infinity;
  private newer = -Infinity;
  /** Shortest interval of the last window and the one before (the refresh estimate). */
  private minNow = Infinity;
  private minPrev = Infinity;

  constructor(
    private readonly rule: DynamicResolutionRule,
    maxDpr: number,
    startDpr?: number,
  ) {
    this.maxDpr = Math.max(rule.minDpr, maxDpr);
    this.dpr = this.clamp(startDpr ?? START_DPR);
  }

  get pixelRatio(): number {
    return this.dpr;
  }

  /** A new ceiling (tier or display change); keeps the current ratio when it still fits. */
  setMax(maxDpr: number): void {
    this.maxDpr = Math.max(this.rule.minDpr, maxDpr);
    this.dpr = this.clamp(this.dpr);
    this.resetHistory();
  }

  /** Apply one combined decision before submitting this draw. */
  frame(intervalMs: number, castCost = 0, opening = false): boolean {
    // The first warning lasts five seconds. Never bank its clean frames for
    // battle. Hold the initial reduction from native through the opening wave's
    // first eight seconds, including on restart. Casts may still lower it.
    const before = this.dpr;
    if (opening && !this.opening) {
      this.dpr = this.clamp(START_DPR);
      this.resetHistory();
      this.holdMs = this.dpr < this.maxDpr ? this.rule.holdAfterDropMs : 0;
    }
    this.opening = opening;
    const valid = intervalMs > 0 && intervalMs <= this.rule.ignoreOverMs;
    let target = castCeiling(castCost);
    if (valid && !opening) {
      this.index++;
      if (intervalMs > this.rule.dropMs) {
        // The oldest of the three must be in this rolling window, inclusive.
        if (this.index - this.older < this.rule.dropWindow) target = this.rule.minDpr;
        this.older = this.newer;
        this.newer = this.index;
      }
    }
    if (this.dpr > Math.max(this.rule.minDpr, target)) {
      this.dpr = this.clamp(target);
      this.resetHistory();
      this.holdMs = this.rule.holdAfterDropMs;
      return true;
    }
    if (opening || !valid) return this.dpr !== before;
    this.minNow = Math.min(this.minNow, intervalMs);
    const refresh = Math.min(this.minNow, this.minPrev, FRAME_60_MS);
    this.frames += 1;
    if (intervalMs > refresh * this.rule.lateFactor) this.late += 1;
    this.windowMs += intervalMs;
    this.holdMs = Math.max(0, this.holdMs - intervalMs);
    if (this.windowMs >= this.rule.windowMs) {
      const share = this.late / this.frames;
      this.minPrev = this.minNow;
      this.resetWindow();
      this.clean = share <= this.rule.cleanShare ? this.clean + 1 : 0;
    }
    // A promotion earned during a cast can take effect on its first clear
    // frame. Do not round the end of a cast or the hold up to another second.
    if (castCost === 0 && this.clean >= this.rule.raiseAfter && this.holdMs === 0 && this.late === 0 && this.dpr < this.maxDpr) {
      this.resetWindow();
      this.dpr = this.clamp(this.dpr + this.rule.step);
      this.clean = 0;
      return true;
    }
    return false;
  }

  private resetHistory(): void {
    this.resetWindow();
    this.minPrev = Infinity;
    this.clean = 0;
    this.index = 0;
    this.older = this.newer = -Infinity;
  }

  private resetWindow(): void {
    this.windowMs = 0;
    this.frames = 0;
    this.late = 0;
    this.minNow = Infinity;
  }

  private clamp(v: number): number {
    const snapped = Math.round(v / this.rule.step) * this.rule.step;
    return Math.min(this.maxDpr, Math.max(this.rule.minDpr, snapped));
  }
}

/** Both axes must fit, including on a tall or ultrawide display. */
export function ultraMaxDpr(width: number, height: number, deviceDpr: number): number {
  return Math.min(deviceDpr, TT_TIERS.ultra.dpr, ULTRA_RES.width / width, ULTRA_RES.height / height);
}

/** One instance per match. A pending drop survives the rest of the cast. */
export class UltraResolution {
  private elapsed = 0;
  private frames = 0;
  private late = 0;
  private streak = 0;
  private dropped = false;

  constructor(private maxDpr: number) {}

  get lowered(): boolean { return this.dropped; }
  get pixelRatio(): number {
    return this.dropped ? Math.min(this.maxDpr, ULTRA_RES.fallbackDpr) : this.maxDpr;
  }

  reset(): void {
    this.dropped = false;
    this.elapsed = this.frames = this.late = this.streak = 0;
  }

  setMax(max: number): void {
    if (this.maxDpr === max) return;
    this.maxDpr = max;
    this.elapsed = this.frames = this.late = this.streak = 0;
  }

  frame(ms: number, castCost = 0): boolean {
    if (this.dropped || this.maxDpr <= ULTRA_RES.fallbackDpr || ms <= 0) return false;
    if (this.streak < ULTRA_RES.windows) {
      this.frames++;
      if (ms > ULTRA_RES.lateMs) this.late++;
      this.elapsed += ms;
      if (this.elapsed >= ULTRA_RES.windowMs) {
        this.streak = this.late > this.frames * ULTRA_RES.lateShare ? this.streak + 1 : 0;
        this.elapsed %= ULTRA_RES.windowMs;
        this.frames = this.late = 0;
      }
    }
    if (this.streak < ULTRA_RES.windows || castCost !== 0) return false;
    this.dropped = true;
    return true;
  }
}
