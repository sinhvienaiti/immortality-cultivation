/** Blood Moon r4. Seconds from cast (tick 0 = film frame 18 at 60 fps). */
export const tickOf = (seconds: number): number => Math.round(60 * seconds);
export const BEATS = [.92, 1.50, 2.06] as const;
export const HUSH = 2.60, GLINT = 2.66;
// blood-moon2-cuts.ts: these nine strokes cut the moon alone.
export const CUTS = [174, 196, 206, 214, 220, 225, 229, 232, 239].map(t => t / 60);
export const GO = CUTS[0]!, TEAR = 247 / 60, BURST = 276 / 60, WAVE = BURST + .26;
export const THROB = 6.28, BREAK = 6.56, SILVER = 7.02, MEND = 7.75, SHAKE = 7.95, END = 9.10;
