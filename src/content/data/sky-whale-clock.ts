// Source: kunpeng-water/r3-steady-src/sky-whale-clock.ts
import samples from "./whale-seeds.json";
/** The Sky Whale's clock (Claude, 24/12/2026): every moment of the skill and the law of its blows, in one place. The film, the effects and the game's own
 * rules all read them here. Seconds of the flight's clock unless a name says ticks; ticks are sixtieths of a second after the last letter. */
export const TICK = 60;
/** The flight's clock starts this much after the last letter. */
export const SHIFT = 1.3;
/** They break the surface · the great one leaves the picture · it falls · it strikes. */
export const RELEASE = 1, GONE = 5.68, FALL = 5.97, PLUNGE = 6.30;
/** End of the whole skill, seconds after the last letter. */
export const END = 14.2;
/** Reach of the great blow and of the two small ones, metres. */
export const REACH = 14, SMALL_REACH = 5.5;
export const ticks = (flight: number) => Math.round((SHIFT + flight) * TICK);
export const BREACH_TICK = ticks(RELEASE), PLUNGE_TICK = ticks(PLUNGE), END_TICK = Math.round(END * TICK);

// The film uses 97 seeds. Bake only the samples needed for gameplay (no trig in a replay).
export const filmSeed = (castId: number) => 1 + castId % samples.length;
const rand = (seed: number, k: number) => samples[seed - 1]![k]!;
export { rand as whaleRand };
/** -1: the flight is seen in a mirror this time. */
export const mirrorOf = (seed: number) => (rand(seed, 0) < .5 ? -1 : 1);
/** How long after the great one a young one strikes (lane -1 or 1): one 0.31 to 0.37 s, the other 0.66 to 0.72 s. */
export const lateOf = (seed: number, lane: number) => (lane === 0 ? 0 : (lane === (rand(seed, 1) < .5 ? 1 : -1) ? .31 : .66) + .055 * rand(seed, lane + 4));
/** The blows of one cast: first frame of each, how far it reaches, and where it falls (metres from the middle of
 * the view, across and towards the player, for a camera 51 m away: times the distance / 51). */
export function whaleBlows(seed: number): { lane: number; tick: number; reach: number; x: number; z: number }[] {
  return [0, -1, 1].map(lane => ({ lane, tick: Math.ceil((SHIFT + PLUNGE + lateOf(seed, lane)) * TICK - 1e-6), reach: lane ? SMALL_REACH : REACH, x: lane * (7.7 + rand(seed, 7 + lane)) * mirrorOf(seed) * (lane ? 1 : 0), z: (lane ? 4.65 + rand(seed, 10 + lane) * 1.2 : 0) - 2.1 })).sort((a, b) => a.tick - b.tick);
}
