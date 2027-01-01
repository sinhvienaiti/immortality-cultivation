/** Earth Sword r11, earth-sword.ts:25. Seconds from cast, after the film's 18 lead-in frames. */
export const DIVE = 3 / 60, DOWN = 8 / 60, BEATS = [.44, .98, 1.50] as const;
export const LOCKED = 1.95, STILL = 2.15, GO = 133 / 60, HIT = 137 / 60, HOLD = 2 / 60;
export const UP = 2.70, SLAM = 3.24, HUSH = 3.90, BURST = 4;
export const POUR = BURST + .64, SPLIT = BURST + .70, LAND = BURST + .94;
export const HEAVE = 5.58, SINK = 6.02, CLOSE = 6.80, SHUT = 7.02, SHUTS = .95;
export const FADE = 7.48, END = 8.45;
// earth-sword.ts:256, first splash as the slab lands. Sample the flow again halfway to the jet.
export const SPLASH = LAND + .11, FLOW = (SPLASH + HEAVE) / 2;
// earth-sword.ts:159, the blade takes half a second to dissolve.
export const GONE = FADE + .50;
export const tickOf = (seconds: number): number => Math.round(60 * seconds);
