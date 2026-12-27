/**
 * The lab's camera shake (screen-fx.ts `shake` and `rumble`) for a skill the owner approved with it: every blow names
 * its own length, where the kit's Trauma falls at one fixed rate and smears close blows into one long shake.
 * Same envelope, same noise; the output is CSS px of the 3D view (fx.ts moves the projection, never the camera).
 */

/** Largest shake (px at 1080p) trauma 1 stands for (screen-fx.ts MAX_PX). */
const MAX_PX = 18;

function hash(i: number, seed: number): number {
  let h = (i * 374761393 + seed * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return ((h >>> 0) / 4294967295) * 2 - 1;
}
function vnoise(t: number, seed: number): number {
  const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f);
  return hash(i, seed) * (1 - u) + hash(i + 1, seed) * u;
}
const traumaOf = (px: number): number => Math.sqrt(Math.max(0, Math.min(MAX_PX, px)) / MAX_PX);

export class LabShake {
  private trauma = 0;
  private rate = 0;
  private rollPeak = 0;
  private rumbleLevel = 0;
  private rumbleLeft = 0;
  private time = 0;
  /** This frame's envelope, px at 1080p. */
  px = 0;
  /** CSS px and radians. */
  offsetX = 0;
  offsetY = 0;
  roll = 0;

  /** `px` at 1080p, gone in `seconds`, rolling up to `rollDeg` at its peak. */
  shake(px: number, seconds: number, rollDeg = 0): void {
    const add = traumaOf(px), left = this.rate > 0 ? this.trauma / this.rate : 0;
    this.trauma = Math.min(1, this.trauma + add);
    this.rate = this.trauma / Math.max(seconds, left, 1e-3);
    if (rollDeg > this.rollPeak || this.trauma - add <= 0.01) this.rollPeak = rollDeg;
  }
  /** The lab's `jolt`: raises the shake to `px` and no further, gone in `seconds`; a shower of blows reads as one jolt each. */
  jolt(px: number, seconds: number, rollDeg = 0): void {
    const level = traumaOf(px);
    if (level <= this.trauma) return;
    if (rollDeg > this.rollPeak || this.trauma <= 0.01) this.rollPeak = rollDeg;
    this.trauma = level;
    this.rate = level / Math.max(seconds, 1e-3);
  }
  /** At least `px` for `seconds`; many small blows never stack. */
  rumble(px: number, seconds: number): void {
    const level = traumaOf(px);
    if (level >= this.rumbleLevel || this.rumbleLeft <= 0) this.rumbleLevel = level;
    this.rumbleLeft = Math.max(this.rumbleLeft, seconds);
  }
  /** Real seconds (it plays through a hit stop); `height`: the view's CSS height. */
  update(dt: number, height: number): void {
    this.time += dt;
    this.trauma = Math.max(0, this.trauma - this.rate * dt);
    if (this.trauma === 0) this.rate = this.rollPeak = 0;
    this.rumbleLeft = Math.max(0, this.rumbleLeft - dt);
    const level = Math.max(this.trauma, this.rumbleLeft > 0 ? this.rumbleLevel : 0), t = this.time * 22;
    this.px = level * level * MAX_PX;
    const css = this.px * height / 1080;
    this.offsetX = (vnoise(t, 11) * 0.7 + vnoise(t * 2.3, 13) * 0.3) * css;
    this.offsetY = (vnoise(t, 17) * 0.7 + vnoise(t * 2.3, 19) * 0.3) * css;
    this.roll = this.rollPeak * Math.PI / 180 * this.trauma * this.trauma * vnoise(t * 0.8, 23);
  }
  clear(): void {
    this.trauma = this.rate = this.rollPeak = this.rumbleLevel = this.rumbleLeft = 0;
    this.px = this.offsetX = this.offsetY = this.roll = 0;
  }
}
