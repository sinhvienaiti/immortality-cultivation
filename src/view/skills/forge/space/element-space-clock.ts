/** The clock of the film (r19): the law and the picture read one file. */
export * from "../../../../content/data/void-clock";
import { SHUTS, TORN } from "../../../../content/data/void-clock";
/** What is left of the burst's force in the wound, seconds after the burst: one smooth line down, from the blast to the last seam. */
export const wellAt = (c: number) => c < TORN - .12 || c > SHUTS + .2 ? 0 : Math.min(1, (c - TORN + .12) / .12) * (1 - .80 * Math.max(0, (c - .9) / (SHUTS - .9)) ** .85) * Math.min(1, (SHUTS + .2 - c) / .4);
/** What the burst still pours out of the wound over the whole court, just after it: it carries the light over from the blast to the wound. */
export const pourAt = (c: number) => c < .30 ? 0 : Math.min(1, (c - .30) / .30) * Math.exp(-Math.max(0, c - 1.0) * 2.1);
/** The same for the shaders: how hot the torn rim is at u; it cools from the ends of the wound to the middle. */
export const HEAT = `float heatAt(float u, float c) { float F = mix(19., 1.5, pow(clamp((c - 1.1) / 2.0, 0., 1.), .80)); return smoothstep(F + 3., F - 3.5, abs(u)) * (1. - .48 * clamp((c - .5) / 2.3, 0., 1.)); }`;
