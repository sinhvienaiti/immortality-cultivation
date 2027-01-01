/** Clock and lines of Void Sword (film r19, passed by the owner 24/12/2026): the film (view/skills/forge/space) and the law (void-sword.ts) read the same numbers, so neither can move alone.
 * Everything down to `GATHERS_AT` is the film's own clock file, word for word, but for three curves only the picture uses (view/skills/forge/space/element-space-clock.ts); pure numbers, no three.js. */
/** Space, one event (Claude, 24/12/2026, rounds 14 to 18; owner: "một chiêu là một sự việc… chứ k phải cứ ghép lung tung là được").
 *
 *   A sword stabs a hole through space; the hole drinks the whole court; it cannot hold it and bursts once; the wound along the sword's line closes.
 *
 * -.30   It is drawn back along its own line; light runs up the blade; for the last four frames all holds its breath.
 * -.07   Four frames: it crosses the whole way, a spear of light, straight down.
 * 0      It stabs and stops dead, two thirds of the blade in the ground; three frames nothing moves. BECAUSE of that blow the court is driven down round the point, its slabs jump up in a wave to the edges, foes and plants are thrown off their
 *        feet; space is pierced there, and the crack shoots out along the line both ways. What is broken stays broken. The sword stays in it: the axis of all that follows.
 * .05    The dent never comes up again: it goes on sinking and tears. SO that very crack opens into the hole, the one swirl (a second and a third long): long along the tear at first, then round; the broken slabs nearest to it go first, then plants and foes, then the floor itself bends to it, always faster.
 * FOLDS  BECAUSE the pull has outgrown the turn, light and court fall straight in: the rest of the floor tears loose, piece after piece, bent and stretched, till all of it is in one point, the sword last.
 *        Under the hero a ragged island of it stays.
 * HELD   The breath, an eighth of a second: one bright point, the last streaks running into it.
 * BLAST  BECAUSE it cannot hold that much it bursts, once, out of that very point; all that was swallowed comes out: the court falls into its places in four crowds, from the rim inwards, its seams still hot; the way of the sword stays open from the first moment on.
 *        SO where the pieces do not meet there remains the wound: the same line, wide open and shifted, its rim still burning, light and star dust welling up out of its deep.
 * HEALS  From then on it closes without a stop, step by step: the halves grind home, the blocks turn back and fit into its rim, the seam is welded from both ends to the point of the stab; a last soft pulse where the sword had stood, and the skill is over. */

/** How far ahead of the hero it stabs (m). */
export const REACHES = 9.4;
/** The thrust (round 19; owner: "đang bị chậm khi đâm, nhìn rất yếu"). Real seconds from the cast: the gathering holds its breath and the sword is drawn back along its own line; it is loosed; four frames later it has
 * struck; the whole picture stands still for three frames. */
export const HUSHES = 1.988034, LOOSED = 133 / 60, FLIGHT = 4 / 60, STILL = 3 / 60;
/** Seconds since the picture moves again → seconds of the story since the stab: the ground does not wait, the dent goes on into the hole, and all that follows comes that much earlier. */
const SOONER = .30; export const hastens = (q: number) => { const x = Math.max(0, Math.min(1, (q - .05) / .32)); return q + SOONER * x * x * (3 - 2 * x); };
/** The wave the blow sends through the slabs: when it reaches r metres from the point (seconds since the picture moves again), and how long a slab is in the air. */
export const waveAt = (r: number) => Math.max(0, r - 1.2) / 52, hopOf = (own: number) => .30 + .20 * own;
/** Seconds after the stab. */
export const FOLDS = 1.86, HELD = 3.22, BLAST = 3.36;
/** Seconds after the burst: the wound is there (still under the light); it is widest; from HEALS on it closes without a stop, a step at a time (the first two shake the court), shut at the point of the stab, the end. */
export const TORN = .22, HEALS = 1.26, STEPS_IN = [1.32, 1.66, 2.00, 2.34, 2.66, 2.94] as const, JERK1 = STEPS_IN[0], JERK2 = STEPS_IN[1], CLOSES = 2.16, SHUTS = 3.20, ENDS = 3.72;
/** When the ground r metres from the middle has come down again: all of it was thrown out of the one point; it falls into its places from the outside inwards, in four crowds, each to be seen. Seconds after the burst. */
export const CROWDS = [20, 14.5, 9.5] as const, landsAt = (r: number) => .52 + .22 * CROWDS.filter(k => r < k).length;
/** The hero, from the middle (m): straight behind the thrust. */
export const HERO_Z = REACHES;
/** The one line: through the point of the stab, over the court, from far left to near right. y = across it, positive on the hero's side. */
export const AXIS = { dx: .4537, dz: .8912 } as const;
export const alongAxis = (x: number, z: number) => x * AXIS.dx + z * AXIS.dz;
export const acrossAxis = (x: number, z: number) => z * AXIS.dx - x * AXIS.dz;
/** Where it leaves the court, far and near; where on it the sword gathers. */
export const FAR_END = -12.7, NEAR_END = 15.9, GATHERS_AT = 12.3;

/** The film opens this long before the clock of its gathering: the air cracks first. The cast is that moment. */
export const OPENS = .50;
/** Tick after the cast of a moment of the story, in seconds since the stab (0 the stab itself; what follows is told a little sooner than it says, and the picture stands still for a moment first). */
export function tickOf(story: number): number {
  const stab = OPENS + LOOSED + FLIGHT; if (story <= 0) return Math.round(60 * (stab + story));
  let a = 0, b = story; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (hastens(m) < story) a = m; else b = m; }
  return Math.round(60 * (stab + STILL + b));
}
