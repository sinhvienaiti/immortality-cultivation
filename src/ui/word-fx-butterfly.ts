import type { LetterEffect, LetterMote } from "./word-fx-effect";
import type { WordDeparture } from "./word-flight";
import { SPIRIT_ART } from "./word-fx-images";

export const clampSpirit = (p: number): number => Math.max(0, Math.min(1, p));
export const easeSpirit = (p: number): number => { const t = clampSpirit(p); return t * t * (3 - 2 * t); };
/** Retire auxiliary layers first: at 8 keys/s only four young sets overlap.
 * No emission arrays, timers, DOM nodes or extra pool slots. */
export const spiritBudget = (age: number): number => 1 - easeSpirit((age - 300) / 200);
export const spiritGlyph: LetterEffect["glyph"] = (clock, _index, now) => ({
  x: 0, y: 0, turn: 0, opacity: 1 - easeSpirit((now - clock.startedAt - 25) / 135),
});

/** Cubic flight, zero endpoint velocity, a single bank and a small vertical sway. */
export function butterflyFlight(clock: WordDeparture, now: number) {
  const age = now - clock.startedAt, duration = 1120 + clock.seed * 180;
  const t = clampSpirit(age / duration), q = easeSpirit((age - 70) / (duration - 70));
  const side = clock.seed < .5 ? -1 : 1, r = 1 - q;
  const x = side * (3 * r * r * q * 24 - 3 * r * q * q * 22 + q * q * q * 42);
  // Clear the neighbouring live glyphs during the crossfade, then join the cruise.
  const y = -24 * easeSpirit(age / 180) * r - 3 * r * r * q * 18 - 3 * r * q * q * 92 - q * q * q * 96;
  const dx = side * (72 * r * r - 276 * r * q + 192 * q * q);
  const dy = -54 * r * r - 444 * r * q - 12 * q * q;
  const sway = 2 * Math.sin(q * Math.PI * 4) * Math.sin(q * Math.PI);
  return { age, t, q, x, y: y + sway, turn: Math.atan2(dx, -dy) * 180 / Math.PI * .6,
    appear: easeSpirit(age / 160), fade: 1 - easeSpirit((t - .7) / .3) };
}

/** Approved wings supply the silhouette; extras are cached painted ingredients. */
export const BUTTERFLIES: LetterEffect = {
  id: "butterflies", duration: 1300, count: 12,
  glyph: spiritGlyph,
  mote: (clock, index, now): LetterMote => {
    const { age, t, q, x, y, turn, appear, fade } = butterflyFlight(clock, now);
    const body = appear * fade, auxiliary = body * spiritBudget(age);
    // Integrated falling frequency; no phase discontinuity when the wings slow down.
    const phase = Math.PI * 2 * (5.2 * t - 1.6 * t * t);
    const open = .5 + .5 * Math.cos(phase), scale = 1.08 * (.4 + .6 * appear);
    if (index === 0) return { x, y, turn, opacity: body, scale,
      scaleX: .46 + .54 * open, sprite: (["butterfly-A", "butterfly-B", "butterfly-C"] as const)[Math.min(2, Math.floor(clock.seed * 3))]!,
      alternate: "butterfly-half", mix: (1 - open) * .68 };
    if (index === 1) return { x, y, turn: 0, opacity: auxiliary * (.24 + .025 * Math.sin(q * Math.PI * 3)), scale: scale * 1.12, sprite: SPIRIT_ART.glow };
    if (index === 2) return { x, y, turn, opacity: body * .95, scale: .16 * scale, sprite: SPIRIT_ART.core };
    if (index === 3) {
      // One painted tapered wisp, aligned with the recent flight tangent.
      const tail = butterflyFlight(clock, now - 135), dx = x - tail.x, dy = y - tail.y;
      const length = Math.min(29, Math.hypot(dx, dy) + 8) * easeSpirit(age / 220);
      return { x: (x + tail.x) / 2, y: (y + tail.y) / 2, turn: Math.atan2(dy, dx) * 180 / Math.PI,
        opacity: auxiliary * .38, scale: .22 * scale, scaleX: length / (36 * .22 * scale), sprite: SPIRIT_ART.silk };
    }
    if (index === 4) return { x: 0, y: 0, turn: clock.seed * 180, opacity: .23 * Math.sin(Math.PI * clampSpirit(age / 250)),
      scale: .25 + .55 * easeSpirit(age / 250), sprite: SPIRIT_ART.ring };
    if (index < 8) {
      const n = index - 4, tail = butterflyFlight(clock, now - n * 55);
      return { x: tail.x, y: tail.y + n * 1.3, turn: n * 32, opacity: auxiliary * (.44 - n * .065),
        scale: (.19 - n * .03) * (1 - .4 * q), sprite: SPIRIT_ART.glint };
    }
    if (index < 11) {
      const n = index - 8, born = 65 + n * 70, life = clampSpirit((age - born) / 380);
      const at = butterflyFlight(clock, clock.startedAt + born), side = n % 2 ? -1 : 1;
      return { x: at.x + side * (4 + life * 8), y: at.y + 20 * life * life,
        turn: n * 51, opacity: .36 * Math.sin(life * Math.PI) * spiritBudget(age),
        scale: .14 * (1 - life) + .025, sprite: SPIRIT_ART.glint };
    }
    const dust = clampSpirit(age / 240);
    return { x: 3 * Math.sin(dust * 4), y: -6 * dust, turn: 20 * dust,
      opacity: .24 * Math.sin(dust * Math.PI), scale: .38 + dust * .12, sprite: SPIRIT_ART.dust };
  },
};
