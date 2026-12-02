import type { LetterEffect } from "./word-fx-effect";
import type { WordDeparture } from "./word-flight";
import { clampSpirit, easeSpirit, spiritBudget, spiritGlyph } from "./word-fx-butterfly";
import { SPIRIT_ART } from "./word-fx-images";

function petalFlight(clock: WordDeparture, index: number, now: number) {
  const age = now - clock.startedAt, t = clampSpirit(age / 1250), q = easeSpirit((age - 65) / 1185);
  const seed = (clock.seed + index * .61803398875) % 1, side = clock.seed < .5 ? -1 : 1;
  const angle = index * Math.PI * 2 / 5 + q * 2.3, spread = Math.sin(q * Math.PI) * (7 + index * 1.7);
  const x = side * (3 * (1 - q) * q * q * 22 + q ** 3 * 48) + (Math.cos(angle) - Math.cos(index * Math.PI * 2 / 5)) * spread;
  const y = -24 * easeSpirit(age / 180) * (1 - q) - 3 * (1 - q) ** 2 * q * 100 - 3 * (1 - q) * q * q * 120 - q ** 3 * 85 + Math.sin(angle) * spread * .4;
  return { age, t, q, seed, x, y, appear: easeSpirit(age / 170), fade: 1 - easeSpirit((t - .7) / .3) };
}

export const PETALS: LetterEffect = {
  id: "petals", duration: 1250, count: 12,
  glyph: spiritGlyph,
  mote: (clock, index, now) => {
    const { age, q, seed, x, y, appear, fade } = petalFlight(clock, index < 5 ? index : 0, now);
    const count = 3 + Math.min(2, Math.floor(clock.seed * 3)), body = appear * fade;
    const auxiliary = body * spiritBudget(age);
    if (index < 5) {
      // Y tilt through scale, X tilt through scaleX / flipY; both remain continuous.
      const flipX = .58 + .42 * Math.cos(q * Math.PI * 1.7 + seed * .6);
      const flipY = .82 + .18 * Math.sin(q * Math.PI * 2 + seed * Math.PI);
      const size = (.4 + .6 * appear) * (index === 0 ? .72 : .38 + seed * .12);
      return { x, y, turn: seed * 65 + (seed < .5 ? -1 : 1) * 64 * q + 9 * Math.sin(q * Math.PI * 2),
        opacity: index >= count ? 0 : body * (index === 0 ? 1 : .68),
        scale: size * flipY, scaleX: flipX / flipY,
        sprite: (["petal-D", "petal-E", "petal-F"] as const)[Math.min(2, Math.floor(seed * 3))]! };
    }
    if (index === 5) return { x, y, turn: 0, opacity: auxiliary * (.22 + .02 * Math.sin(q * Math.PI * 3)), scale: .9, sprite: SPIRIT_ART.glow };
    if (index === 6) return { x, y, turn: 0, opacity: body * .9, scale: .14, sprite: SPIRIT_ART.core };
    if (index === 7) return { x: 0, y: 0, turn: clock.seed * 180,
      opacity: .20 * Math.sin(Math.PI * clampSpirit(age / 250)), scale: .22 + .5 * easeSpirit(age / 250), sprite: SPIRIT_ART.ring };
    if (index < 11) {
      const n = index - 8, life = clampSpirit((age - 40 - n * 55) / 450), angle = n * 2.4 + life * 2;
      const at = petalFlight(clock, n, now - 75);
      return { x: at.x + Math.cos(angle) * (3 + life * 8), y: at.y + Math.sin(angle) * 4 + life * life * 8,
        turn: n * 31, opacity: .26 * Math.sin(life * Math.PI) * spiritBudget(age),
        scale: .13 * (1 - life) + .025, sprite: SPIRIT_ART.glint };
    }
    const dust = clampSpirit(age / 240);
    return { x: 0, y: -3 * dust, turn: q * 35, opacity: .22 * Math.sin(dust * Math.PI), scale: .4, sprite: SPIRIT_ART.dust };
  },
};
