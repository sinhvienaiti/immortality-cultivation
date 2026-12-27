// Source: docs/work/tasks/chu-song-9-kieu/mau.html. Time in seconds, em down, degrees clockwise.
import { LIVELY, type LivelyKind, type LivingTextSetting } from "../app/storage";
import type { TextPose } from "./living-text";

const kinds = new Set<LivingTextSetting>(LIVELY);
export function isLively(kind: LivingTextSetting): kind is LivelyKind { return kinds.has(kind); }

const TAU = 2 * Math.PI, DEG = 180 / Math.PI;
const cycle = (t: number, period: number) => ((t % period) + period) % period;
function smooth(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}
function spring(t: number, hz: number, decay: number): number {
  return t < 0 ? 0 : Math.exp(-decay * t) * Math.sin(TAU * hz * t);
}
function jitter(step: number, channel: number): number {
  const v = Math.sin(step * 12.9 + channel * 78.2) * 43758.5;
  return v - Math.floor(v) - .5;
}

/** Start at rest. The three sliced faces use the very same time and gain in the ink pass. */
export function animate(kind: LivelyKind, t: number, i: number, n: number, p: TextPose): void {
  switch (kind) {
    case "hop": {
      const u = cycle(t - i * .13, n * .13 + .62);
      if (u < .14) {
        const k = smooth(u / .14);
        p.sx += .20 * k; p.sy -= .30 * k;
      } else if (u < .52) {
        const k = (u - .14) / .38, speed = Math.abs(1 - 2 * k);
        p.y = -.62 * 4 * k * (1 - k);
        p.sx -= .15 * speed; p.sy += .26 * speed;
        p.rot = .16 * Math.sin(k * TAU) * (i % 2 ? DEG : -DEG);
      } else {
        const q = spring(u - .52 + .06, 3.4, 7);
        p.sx += .26 * q; p.sy -= .38 * q;
      }
      break;
    }
    case "jelly": {
      const hit = 1 + cycle(Math.floor(t / 1.45) * 3, Math.max(1, n - 1));
      const d = Math.abs(i - hit), u = cycle(t, 1.45) - d * .09, a = 1 / (1 + .45 * d);
      const q = spring(u, 2.7, 2.7) * a;
      p.sx += .34 * q; p.sy -= .32 * q;
      p.skew = -.42 * spring(u - .05, 2.2, 2.6) * a;
      break;
    }
    case "dragon": {
      const h = t * 3.1 - i * .95;
      p.x = .05 * Math.cos(h); p.y = -.25 * Math.sin(h) * (i === 1 ? .75 : 1);
      p.rot = .36 * Math.cos(h) * DEG; p.sx += .06 * Math.sin(h);
      break;
    }
    case "swing": {
      const a = .34 * Math.sin(t * 3 - i * .7) * (i === 1 ? .7 : 1);
      p.x = .34 * Math.sin(a); p.y = Math.cos(a) - 1; p.rot = -a * DEG;
      break;
    }
    case "spin": {
      const k = Math.min(1, cycle(t - i * .17, n * .17 + .55) / .62);
      const c = Math.cos(TAU * (k < .5 ? 4 * k ** 3 : 1 - 4 * (1 - k) ** 3));
      p.sx = Math.sign(c || 1) * Math.max(.14, Math.abs(c));
      p.y = -.16 * Math.sin(k * Math.PI);
      p.dark = c < 0 ? .45 : .16 * (1 - Math.abs(c));
      break;
    }
    case "shock": {
      const u = cycle(t, 1.5) - i * .055;
      if (u < 0) break;
      if (u < .30) {
        const step = Math.floor(u * 38) + i * 7, a = 1 - u / .42;
        p.x = .15 * jitter(step, 1) * a;
        p.y = -(.17 * jitter(step, 2) + .07) * a;
        p.rot = .42 * jitter(step, 3) * a * DEG;
        p.sx -= .17 * a; p.sy += .30 * a; p.lit = a;
      } else {
        const q = spring(u - .30, 2.6, 5.5);
        p.sx += .20 * q; p.sy -= .30 * q;
      }
      break;
    }
  }
}

export function attenuate(p: TextPose, gain: number): void {
  p.x = Math.min(.3, Math.max(-.3, p.x * gain));
  p.y = Math.min(.3, Math.max(-.65, p.y * gain));
  p.rot *= gain; p.skew *= gain; p.lit *= gain; p.dark *= gain;
  // A mirrored face still has positive width. Scale from its own side of the turn.
  const sign = p.sx < 0 ? -1 : 1;
  p.sx = sign + (p.sx - sign) * gain;
  p.sy = 1 + (p.sy - 1) * gain;
}

export function split(t: number, i: number, n: number): number {
  const u = cycle(t - i * .12, n * .12 + .75);
  return u >= .5 ? 0 : smooth(u / .06) * (1 - smooth((u - .24) / .26));
}
