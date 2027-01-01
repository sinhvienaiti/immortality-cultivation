/** Fire Sea r10. Seconds from cast (tick 0 = film frame 18 at 60 fps). */
export const tickOf = (seconds: number): number => Math.round(60 * seconds);
export const SWELLS = [30 / 60, 74 / 60, 118 / 60] as const;
export const HUSH = 148 / 60, RELEASE = 173 / 60, HIT = 180 / 60, END = 540 / 60;
// fire-sea-storm.ts and fire-sea-melt.ts measure from contact.
export const WALL = [HIT + .30, HIT + .94] as const;
export const SPREAD = [HIT + .64, HIT + 1.56] as const;
export const BREAK = HIT + 1.77, SHUT = HIT + 4.65;
export const WELLS = [[BREAK + 1.42, 1], [BREAK + 2.17, .55]] as const;
// First embers, then the glowing floor just before the swell (fire-sea.ts:359,403).
export const BURNS = [HIT + .50, SPREAD[1] - .26] as const;
// Heavy drops travel outwards over .95 s. Sample the first recorded landing and the outer lip.
export const LANDS = [BREAK + 1.08, BREAK + .70 + .95] as const;
