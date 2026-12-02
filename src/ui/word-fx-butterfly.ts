import type { LetterEffect, LetterSprite } from "./word-fx-effect";
import type { WordDeparture } from "./word-flight";
const clamp = (p: number): number => Math.max(0, Math.min(1, p));
function flight(clock: WordDeparture, now: number) {
  const t = clamp((now - clock.startedAt) / (900 + clock.seed * 300));
  const q = t * (2 - t), side = clock.seed < .5 ? -1 : 1;
  return { t, x: side * (42 * q + 6 * Math.sin(t * Math.PI * 2) * Math.sin(t * Math.PI)), y: -92 * q };
}
/** Approved xm19 wings; only their placement, crossfade and compression are animated. */
export const BUTTERFLIES: LetterEffect = {
  id: "butterflies", duration: 1200, count: 4,
  glyph: (clock, _index, now) => ({ x: 0, y: 0, turn: 0, opacity: 1 - clamp((now - clock.startedAt) / 110) }),
  mote: (clock, index, now) => {
    const { t, x, y } = flight(clock, now), envelope = Math.sin(Math.min(1, t / .08) * Math.PI / 2) * (1 - t * t * (3 - 2 * t));
    if (index === 0) {
      const open = .5 + .5 * Math.cos((now - clock.startedAt) / 1000 * Math.PI * 2 * (8 + clock.seed * 2));
      return { x, y, turn: (clock.seed < .5 ? -1 : 1) * (12 * Math.sin(t * Math.PI)), opacity: envelope, scale: 1,
        scaleX: .38 + .62 * open, sprite: (["butterfly-A", "butterfly-B", "butterfly-C"] as const)[Math.min(2, Math.floor(clock.seed * 3))]!, alternate: "butterfly-half" as LetterSprite, mix: 1 - open };
    }
    const trail = flight(clock, now - 35 * index);
    return { x: trail.x + Math.sin(t * 7 + index) * 3, y: trail.y + 5 * index + 14 * t * t, turn: 0,
      opacity: envelope * (.45 + .2 * Math.sin(t * 9 + index)), scale: .12 + .025 * index, sprite: "glint" };
  },
};
