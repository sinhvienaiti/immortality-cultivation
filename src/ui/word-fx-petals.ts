import type { LetterEffect } from "./word-fx-effect";
const clamp = (p: number): number => Math.max(0, Math.min(1, p));
/** A stable per-letter seed keeps the selected pieces and trajectories continuous. */
export const PETALS: LetterEffect = {
  id: "petals", duration: 1100, count: 5,
  glyph: (clock, _index, now) => ({ x: 0, y: 0, turn: 0, opacity: 1 - clamp((now - clock.startedAt) / 100) }),
  mote: (clock, index, now) => {
    const seed = (clock.seed + index * .61803398875) % 1;
    const t = clamp((now - clock.startedAt) / (800 + seed * 300)), q = t * (2 - t);
    const count = 3 + Math.min(2, Math.floor(clock.seed * 3)), side = clock.seed < .5 ? -1 : 1;
    return { x: side * (16 + seed * 24) * q + (index - (count - 1) / 2) * 7 * Math.sin(t * Math.PI),
      y: (38 + seed * 23) * t * t - Math.sin(t * Math.PI) * (7 + index * 2),
      turn: seed * 140 + (seed < .5 ? -1 : 1) * (90 + index * 24) * q,
      opacity: index >= count ? 0 : Math.sin(Math.min(1, t / .07) * Math.PI / 2) * (1 - t * t * (3 - 2 * t)),
      scale: .42 + seed * .2, scaleX: .75 + .25 * Math.cos(t * Math.PI * 2 + seed * Math.PI),
      sprite: (["petal-D", "petal-E", "petal-F"] as const)[Math.min(2, Math.floor(seed * 3))]!,
    };
  },
};
