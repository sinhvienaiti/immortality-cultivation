// Source: captures/tu-tien/sword-guard-v17/APPROVED-r1/sword-guard-v17-kit.ts sha256 96496269a171 @22/12/2026 (the tone table and heat ramp, as values per kit).
/**
 * Colours of the light-sword family: one heat ramp from cold to white, the
 * light the skill throws, and the paler light it leaves on the floor. The lab
 * kept one global ramp; here every cast has its own, so a gold ward and a
 * platinum galaxy are drawn in the same frame.
 */
import * as THREE from "three";

export type Tone = "gold" | "platinum" | "galaxy";
type Rgb = readonly [number, number, number];

export interface ToneRow {
  /** ember, deep orange, orange, gold, white-gold (linear HDR). */
  readonly ramp: readonly [Rgb, Rgb, Rgb, Rgb, Rgb];
  readonly light: Rgb;
  /** The floor's light is paler than the metal, as light on stone is. */
  readonly floor: Rgb;
  /** 1: very hot gold goes lemon-white, not pink, when the tone mapper folds it. */
  readonly lemon: number;
}

export const TONES: Readonly<Record<Tone, ToneRow>> = {
  gold: { ramp: [[.05, .008, .008], [.52, .085, .03], [1.5, .64, .05], [2.9, 1.74, .34], [4.6, 4, 2.1]], light: [1, .61, .22], floor: [1, .74, .42], lemon: 1 },
  platinum: { ramp: [[.006, .01, .04], [.05, .16, .62], [.28, .82, 1.9], [1.25, 2.15, 3.1], [3.9, 4.4, 5]], light: [.5, .76, 1], floor: [.66, .84, 1], lemon: 0 },
  // Myriad Swords v13: the platinum light with a deeper, bluer ramp (sword-galaxy-v13.ts).
  galaxy: { ramp: [[.011, .008, .05], [.06, .12, .6], [.3, .8, 2], [1.35, 2.1, 3.05], [4.5, 4.35, 4.1]], light: [.5, .76, 1], floor: [.66, .84, 1], lemon: 0 },
};

export interface ToneSet {
  readonly name: Tone;
  readonly ramp: { readonly value: THREE.Vector3[] };
  readonly light: THREE.Color;
  readonly floor: THREE.Color;
  readonly lemon: number;
}

export function createTone(name: Tone): ToneSet {
  const row = TONES[name];
  return { name, ramp: { value: row.ramp.map(c => new THREE.Vector3(...c)) }, light: new THREE.Color().setRGB(...row.light), floor: new THREE.Color().setRGB(...row.floor), lemon: row.lemon };
}

/** Prefix of every fragment shader that colours by heat. */
export const HEAT = /* glsl */ `
uniform vec3 uRamp[5];
vec3 ramp(float h) {
  h = clamp(h, 0., 1.) * 4.;
  vec3 c = mix(uRamp[0], uRamp[1], clamp(h, 0., 1.));
  c = mix(c, uRamp[2], clamp(h - 1., 0., 1.));
  c = mix(c, uRamp[3], clamp(h - 2., 0., 1.));
  return mix(c, uRamp[4], clamp(h - 3., 0., 1.));
}`;
