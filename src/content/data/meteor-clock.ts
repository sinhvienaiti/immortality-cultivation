/**
 * Clock and places of Meteor Fall (film r14, passed by the owner 24/12/2026): the film (view/skills/forge/meteor) and the law (meteor-fall.ts) read the
 * same numbers, so neither can move alone. Seconds after the last letter; metres in the film's own frame: the hero at 0, 0, x to his right, `ahead` north.
 */
export const tickOf = (seconds: number): number => Math.round(60 * seconds);
/** `beats`: the rock is torn out in three blows and thrown up; `falls`: its pieces strike; `hit`: its core. `places`: right, towards the eye, size of each piece,
 * from the middle; `blasts`: how far each blast reaches; `pulses`: seconds after the great blow when the lake of fire throws again. */
export const METEOR = {
  beats: [.80, 1.55, 2.30, 2.90], reach: [5, 8, 12, 13.4], hand: { right: 5.2, ahead: 3.6 }, falls: [5.85, 6.27, 6.69, 7.11, 7.53, 7.95], hit: 9.10, end: 14.75, ahead: 8.4, blast: 14,
  places: [[-3.0, .8, 1.20], [6.6, -4.2, 1.44], [-7.0, -1.8, 1.74], [9.2, -.2, 2.10], [-6.4, 4.6, 2.52], [1.0, -2.8, 3.00]], blasts: [4.4, 5.1, 6.0, 7.0, 8.2, 9.5], pulses: [1.50, 2.15, 3.00],
} as const;
