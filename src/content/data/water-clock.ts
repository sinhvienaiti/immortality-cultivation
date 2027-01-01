/** Water Sword r19, water-sword.ts:26. Seconds from cast (film frame 18 at 60 fps). */
export const STROKE = .17, MEETS = 1.17, CALL = 1.24, RAISE = 2, STILL = 137 / 60;
export const GO = 141 / 60, HIT = 145 / 60, HOLD = 2 / 60, BLOW = 2.467;
export const TURN = 3.72, LEFT = 4.90, AFTER = [4.92, 5.78] as const;
export const DRY = 6.65, MEND = 7.20, FADE = 7.50, END = 8.20;
export const tickOf = (seconds: number): number => Math.round(60 * seconds);
