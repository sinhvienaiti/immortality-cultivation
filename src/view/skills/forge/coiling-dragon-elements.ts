// Source: captures/tu-tien/coiling-dragon/APPROVED-five-r2/coiling-dragon-elements.ts sha256 d6ce0b665177 @24/12/2026
/** The six dragons of the elements (Claude, 23/12/2026; owner: "kim long, lôi long, hoả long, thuỷ long, độc long, thổ long theo đúng các màu của
 * các hệ"; "cần thêm hiệu ứng ở quanh rồng cho đúng hệ"). One mesh, one flight, one set of layers: an element is only the numbers below.
 * ?he=kim|loi|hoa|thuy|doc|tho. Mind the lab's light: past 0.8 a colour pales, past 1 it blooms; only the last step of a part is meant to glow. */
import * as THREE from "three";

type C = readonly [number, number, number];
type Five = readonly [C, C, C, C, C];
/** In this order in the shader. */
export const PARTS = ["mane", "horn", "face", "leg", "claw"] as const;
export type Coat = Record<(typeof PARTS)[number], Five>;
export type Key = "kim" | "loi" | "hoa" | "thuy" | "doc" | "tho";
export type Solid = "flake" | "blade" | "shard" | "drop" | "bubble" | "stone";
export interface Element {
  name: string;
  /** The great one and its two small kin: scales and coat. */ body: Five; coat: Coat; kin: Five; kinCoat: Coat;
  /** The lit rims: line, hot, white. */ rim: readonly [C, C, C];
  /** The matter itself, from its smoke to its white heart: every volume, crack and solid burns in these seven. */ matter: readonly [C, C, C, C, C, C, C];
  /** Sparks, rings, waves and flares: five steps each, the main ones and the second kind. */ spark: Five; spark2: Five; floor: C;
  /** Living skin: light in the seams of the scales, running threads, wet gloss, flashing plates · dull stone, pace, seam width, threads on the horns. */ skin: readonly [number, number, number, number]; skin2: readonly [number, number, number, number];
  /** Its own build: longer mane, lifted mane, horns swept back, higher spines. */ form: readonly [number, number, number, number];
  /** Silk that streams off mane, back and tail: how many ribbons, how wide, how far they drift off; the living strip woven into half of them.
   * stream: pace, waver, how soon it tears, climb of the tail's end · sheen: light, deepest step of the colour, body between the strands, sparkle. */
  veil: readonly [number, number, number]; strip?: string; stream: readonly [number, number, number, number]; sheen: readonly [number, number, number, number];
  /** The blow: which way it strikes, things thrown or raining (how many, size), low mist (thickness, height, seconds), light in the split court. */
  blow: "fire" | "rain" | "storm" | "crown" | "mist" | "stone"; shower: readonly [number, number]; mist: readonly [number, number, number]; split: number; /** Sparks and flash against fire's. */ burst: number;
  /** The mist itself. shape: sheet, wall, middle width, middle height (m); way: turn, torn edge, heat, grain; body: lit, thickness, soot, threads. */ ringShape: readonly [number, number, number, number]; ringWay: readonly [number, number, number, number]; ringBody: readonly [number, number, number, number];
  /** The court: light in the seams, fine cracks, wet film, slab light · its own dark colour. */ court: readonly [number, number, number, number]; slab: C;
  /** Things that fly along with it: which, how many, size, how far out · glow, tumble, stretch, climb. */ solid: Solid; swarm: readonly [number, number, number]; swarmHow: readonly [number, number, number, number];
  /** The same things turning in the ring: how many, size, turn, rise. */ orbit: readonly [number, number, number, number];
  /** Its voice in the sound library. */ voice: string;
  /** Bolts a second, light on the floor, entry of the air over the picture, its thickness. */ bolts: number; lamp: number; air: string; thick: number;
}

const HOOF: Five = [[.022, .009, .003], [.13, .060, .016], [.40, .235, .075], [.78, .57, .27], [1.10, .85, .48]];
const BONE: Five = [[.024, .018, .012], [.125, .100, .066], [.42, .36, .25], [.84, .78, .60], [1.30, 1.05, .62]];
const STEEL: Five = [[.010, .010, .014], [.055, .055, .070], [.22, .22, .27], [.66, .66, .72], [1.25, 1.22, 1.15]];
const PEARL: Five = [[.018, .020, .028], [.10, .11, .14], [.36, .38, .42], [.80, .82, .84], [1.35, 1.30, 1.15]];

export const ELEMENTS: Record<Key, Element> = {
  hoa: { name: "Hoả Long", voice: "fire",
    body: [[.014, .001, .001], [.105, .003, .005], [.43, .012, .013], [.95, .075, .030], [1.7, .55, .14]], rim: [[1.50, .66, .085], [2.6, 1.42, .33], [3.0, 2.35, 1.1]],
    coat: { mane: [[.080, .004, .001], [.43, .028, .003], [.94, .185, .008], [1.18, .52, .036], [1.85, 1.20, .25]], horn: [[.003, .002, .003], [.012, .007, .009], [.045, .024, .026], [.30, .13, .07], [1.9, .95, .18]], face: [[.009, .001, .001], [.046, .009, .002], [.190, .050, .006], [.74, .29, .036], [2.0, 1.30, .40]], leg: [[.006, .003, .003], [.030, .014, .010], [.115, .050, .022], [.46, .22, .065], [1.4, .85, .26]], claw: BONE },
    kin: [[.022, .004, .001], [.16, .034, .004], [.68, .22, .020], [1.35, .70, .11], [2.4, 1.8, .7]],
    kinCoat: { mane: [[.09, .004, .002], [.46, .018, .006], [1.0, .085, .012], [1.35, .36, .035], [2.2, 1.3, .30]], horn: [[.004, .002, .003], [.016, .009, .010], [.060, .030, .026], [.34, .15, .07], [1.7, .9, .18]], face: [[.020, .005, .002], [.11, .030, .006], [.40, .13, .020], [.95, .52, .11], [1.9, 1.3, .5]], leg: [[.010, .003, .002], [.050, .013, .007], [.20, .050, .018], [.62, .22, .055], [1.4, .8, .25]], claw: BONE },
    matter: [[.004, .003, .003], [.16, .006, .001], [.92, .030, .001], [1.46, .20, .003], [1.80, .62, .012], [2.15, 1.28, .07], [3.5, 2.9, .95]],
    spark: [[.03, .003, .001], [.42, .045, .002], [1.10, .33, .010], [1.65, 1.02, .08], [2.7, 2.4, 1.0]], spark2: [[.03, .010, .001], [.50, .15, .006], [1.35, .68, .04], [2.0, 1.55, .25], [3.2, 3.0, 1.6]], floor: [1.0, .42, .06],
    skin: [1, 0, 0, 0], skin2: [0, .9, 1, .35], form: [.35, .25, 0, .15],
    veil: [20, 2.8, 3.3], strip: "fire/strip-fire-sheath-flow-w2.atlas.png", stream: [1.15, .9, .95, 1.2], sheen: [1.2, .34, .11, .6], blow: "fire", shower: [0, 0], mist: [0, 0, 0], split: 1, burst: 1,
    ringShape: [.30, 1.35, 1.5, 0], ringWay: [1.15, 3.1, .17, 2.5], ringBody: [0, .30, .55, 0],
    court: [.55, .50, 0, .20], slab: [.034, .021, .015],
    solid: "flake", swarm: [120, .055, 1.4], swarmHow: [1.7, 1, 1, 1.6], orbit: [46, .06, 1.2, 3.0], bolts: 0, lamp: .85, air: "fire", thick: .85 },
  kim: { name: "Kim Long", voice: "metal",
    body: [[.018, .011, .004], [.120, .075, .024], [.45, .30, .105], [.94, .72, .32], [1.7, 1.5, 1.0]], rim: [[1.05, 1.03, .92], [1.8, 1.85, 1.9], [2.8, 2.9, 3.0]],
    coat: { mane: [[.030, .024, .018], [.135, .115, .085], [.38, .345, .28], [.72, .68, .60], [1.25, 1.24, 1.20]], horn: STEEL, face: [[.009, .008, .007], [.046, .042, .036], [.175, .160, .135], [.56, .53, .45], [1.45, 1.42, 1.3]], leg: [[.014, .008, .002], [.080, .045, .010], [.31, .19, .045], [.78, .54, .17], [1.5, 1.2, .55]], claw: STEEL },
    kin: [[.018, .010, .002], [.120, .068, .012], [.46, .29, .060], [.98, .72, .22], [1.8, 1.5, .7]],
    kinCoat: { mane: [[.045, .022, .003], [.25, .13, .018], [.70, .42, .07], [1.1, .80, .22], [2.0, 1.6, .7]], horn: STEEL, face: [[.024, .013, .003], [.13, .075, .014], [.45, .28, .06], [.95, .70, .22], [1.8, 1.45, .6]], leg: [[.014, .008, .003], [.075, .040, .013], [.27, .15, .045], [.66, .42, .15], [1.4, 1.0, .45]], claw: STEEL },
    matter: [[.006, .006, .007], [.035, .031, .026], [.140, .118, .080], [.46, .385, .24], [.98, .86, .58], [1.6, 1.52, 1.28], [2.9, 3.0, 3.1]],
    spark: [[.018, .016, .013], [.28, .24, .16], [1.05, .92, .62], [2.1, 2.0, 1.7], [3.9, 4.0, 4.1]], spark2: [[.02, .02, .022], [.22, .22, .24], [.80, .80, .84], [2.0, 2.0, 1.95], [4.0, 4.0, 3.9]], floor: [.72, .68, .58],
    skin: [.05, 0, .10, .62], skin2: [0, .8, .8, 0], form: [.10, -.10, .35, .35],
    veil: [18, 2.2, 2.9], strip: "metal/strip-metal-silk-flow-w2.atlas.png", stream: [1.35, .35, .5, 0], sheen: [1.15, .44, .07, 1.2], blow: "rain", shower: [280, 2.3], mist: [.30, 2.2, 1.4], split: .55, burst: .36,
    ringShape: [.30, 1.2, 1.2, 0], ringWay: [1.9, 2.3, .34, 1.7], ringBody: [.4, .34, .20, -.65],
    court: [.45, .75, .15, .42], slab: [.036, .036, .040],
    solid: "blade", swarm: [150, .60, 1.6], swarmHow: [.45, .012, 1.25, .1], orbit: [40, .62, 1.5, .9], bolts: 0, lamp: 1.15, air: "metal", thick: .75 },
  loi: { name: "Lôi Long", voice: "thunder",
    body: [[.006, .003, .020], [.030, .012, .110], [.095, .038, .36], [.27, .13, .86], [.95, .75, 2.1]], rim: [[1.05, .95, 1.75], [1.9, 1.85, 2.6], [3.0, 3.0, 3.4]],
    coat: { mane: [[.030, .018, .100], [.115, .076, .33], [.31, .23, .68], [.62, .55, 1.0], [1.40, 1.38, 1.95]], horn: PEARL, face: [[.004, .003, .014], [.020, .012, .066], [.080, .050, .215], [.32, .24, .68], [1.6, 1.5, 2.3]], leg: [[.006, .006, .012], [.034, .032, .060], [.13, .125, .20], [.44, .43, .60], [1.4, 1.4, 1.9]], claw: PEARL },
    kin: [[.012, .009, .030], [.075, .050, .20], [.30, .21, .68], [.72, .60, 1.25], [1.8, 1.7, 2.6]],
    kinCoat: { mane: [[.020, .006, .070], [.10, .030, .34], [.32, .12, .90], [.72, .42, 1.5], [1.9, 1.6, 2.8]], horn: PEARL, face: [[.012, .010, .022], [.075, .065, .13], [.30, .27, .44], [.78, .74, .98], [1.8, 1.8, 2.3]], leg: [[.008, .006, .016], [.045, .034, .085], [.17, .13, .28], [.52, .44, .74], [1.4, 1.35, 1.9]], claw: PEARL },
    matter: [[.004, .003, .010], [.017, .010, .048], [.046, .022, .140], [.135, .072, .43], [.42, .29, 1.18], [1.5, 1.3, 2.5], [3.2, 3.1, 3.8]],
    spark: [[.008, .004, .03], [.12, .05, .48], [.55, .32, 1.7], [1.7, 1.45, 2.9], [3.8, 3.8, 4.5]], spark2: [[.01, .01, .02], [.20, .20, .34], [.85, .85, 1.25], [2.1, 2.1, 2.6], [4.1, 4.1, 4.4]], floor: [.42, .30, 1.15],
    skin: [.12, 1.6, 0, .15], skin2: [0, 1.6, .9, 1.2], form: [.20, .55, -.25, .30],
    veil: [18, 2.7, 3.2], stream: [1.2, .8, .7, .1], sheen: [1.2, .40, .09, 1], blow: "storm", shower: [0, 0], mist: [.55, 2.6, 2.6], split: .70, burst: .62,
    ringShape: [.75, 1.8, 1.6, 0], ringWay: [.95, 2.7, .31, 1.4], ringBody: [.94, .85, .30, .8],
    court: [.62, .55, .20, .22], slab: [.018, .015, .030],
    solid: "shard", swarm: [70, .10, 1.4], swarmHow: [1.1, 1.1, 1, 0], orbit: [18, .14, 1.0, 1.4], bolts: 20, lamp: .85, air: "thunder", thick: .90 },
  thuy: { name: "Thuỷ Long", voice: "water",
    body: [[.001, .005, .022], [.003, .025, .110], [.006, .105, .335], [.035, .40, .68], [.60, 1.55, 1.7]], rim: [[.52, 1.15, 1.12], [1.2, 1.95, 1.9], [2.5, 2.9, 2.8]],
    coat: { mane: [[.010, .042, .070], [.050, .170, .235], [.23, .43, .49], [.56, .72, .73], [1.08, 1.30, 1.25]], horn: [[.030, .006, .005], [.17, .040, .030], [.55, .18, .13], [.95, .50, .38], [1.5, 1.05, .85]], face: [[.003, .010, .009], [.015, .046, .040], [.062, .175, .148], [.28, .56, .46], [1.1, 1.6, 1.4]], leg: [[.005, .012, .026], [.026, .058, .110], [.10, .21, .35], [.38, .60, .82], [1.2, 1.6, 1.8]], claw: PEARL },
    kin: [[.004, .020, .018], [.018, .115, .092], [.065, .42, .33], [.32, .92, .76], [1.4, 2.1, 1.9]],
    kinCoat: { mane: [[.004, .035, .075], [.018, .17, .32], [.08, .50, .74], [.45, .98, 1.1], [1.6, 2.1, 2.1]], horn: PEARL, face: [[.014, .022, .020], [.080, .115, .105], [.32, .42, .38], [.80, .92, .86], [1.6, 1.8, 1.7]], leg: [[.005, .014, .022], [.028, .070, .100], [.11, .25, .33], [.42, .68, .80], [1.2, 1.6, 1.7]], claw: PEARL },
    matter: [[.001, .006, .014], [.003, .025, .055], [.007, .085, .150], [.020, .25, .34], [.13, .62, .70], [.80, 1.28, 1.28], [2.2, 2.6, 2.55]],
    spark: [[.001, .012, .02], [.01, .16, .24], [.09, .74, .90], [.90, 1.9, 1.9], [3.2, 3.9, 3.8]], spark2: [[.01, .02, .02], [.16, .26, .27], [.66, .92, .92], [1.9, 2.2, 2.15], [3.9, 4.1, 4.0]], floor: [.16, .75, .80],
    skin: [0, 0, 1, .10], skin2: [0, 1, .8, 0], form: [.55, 0, .20, -.10],
    veil: [20, 3.0, 3.1], stream: [.95, .75, .45, -.5], sheen: [1.15, .38, .20, .8], blow: "crown", shower: [320, .30], mist: [.35, 1.8, 1.6], split: 0, burst: 0.55,
    ringShape: [.55, 1.9, 1.4, 0], ringWay: [1.45, 2.3, .42, 1.5], ringBody: [.95, .72, .10, -.85],
    court: [0, .10, 1, .30], slab: [.010, .026, .034],
    solid: "drop", swarm: [160, .13, 1.5], swarmHow: [.8, .3, 1.5, -1.2], orbit: [40, .13, 1.3, 2.4], bolts: 0, lamp: 1.1, air: "water", thick: .72 },
  doc: { name: "Độc Long", voice: "poison",
    body: [[.002, .006, .004], [.008, .028, .018], [.022, .088, .052], [.075, .29, .150], [.50, 1.35, .70]], rim: [[.36, .80, .22], [.80, 1.45, .50], [1.9, 2.5, 1.3]],
    coat: { mane: [[.020, .006, .044], [.080, .030, .165], [.165, .100, .235], [.21, .36, .155], [.62, 1.05, .40]], horn: BONE, face: [[.008, .003, .014], [.040, .014, .070], [.155, .058, .245], [.48, .25, .70], [1.5, 1.2, 1.8]], leg: [[.010, .008, .012], [.052, .042, .062], [.19, .155, .21], [.56, .50, .60], [1.4, 1.35, 1.4]], claw: BONE },
    kin: [[.006, .018, .012], [.030, .100, .066], [.110, .34, .215], [.38, .78, .50], [1.2, 1.9, 1.4]],
    kinCoat: { mane: [[.022, .006, .045], [.12, .034, .24], [.38, .13, .68], [.80, .42, 1.1], [1.8, 1.4, 2.2]], horn: BONE, face: [[.016, .010, .022], [.085, .055, .115], [.31, .22, .39], [.74, .60, .84], [1.6, 1.5, 1.8]], leg: [[.010, .009, .010], [.055, .050, .052], [.20, .18, .185], [.58, .54, .54], [1.4, 1.35, 1.3]], claw: BONE },
    matter: [[.004, .004, .007], [.018, .009, .038], [.036, .024, .066], [.036, .080, .050], [.085, .235, .100], [.42, .92, .33], [1.7, 2.4, 1.2]],
    spark: [[.003, .010, .005], [.035, .150, .060], [.22, .72, .27], [.95, 1.75, .75], [2.6, 3.4, 2.0]], spark2: [[.012, .003, .02], [.18, .05, .30], [.70, .28, 1.05], [1.7, 1.1, 2.1], [3.4, 3.0, 3.7]], floor: [.26, .55, .30],
    skin: [.55, .12, .45, 0], skin2: [.2, .45, 1.2, 0], form: [.20, -.35, .10, .55],
    veil: [18, 3.1, 3.2], stream: [.55, 1.0, .7, -.4], sheen: [1.1, .34, .20, .3], blow: "mist", shower: [0, 0], mist: [.70, 2.0, 4.0], split: .60, burst: 0.42,
    ringShape: [.80, 1.5, 1.4, 0], ringWay: [.60, 2.5, .38, 1.5], ringBody: [.94, .85, .28, 0],
    court: [.75, .85, .75, .20], slab: [.012, .018, .012],
    solid: "bubble", swarm: [50, .24, 1.5], swarmHow: [.7, .15, 1, .7], orbit: [26, .30, .35, 2.2], bolts: 0, lamp: .65, air: "poison", thick: .62 },
  tho: { name: "Thổ Long", voice: "earth",
    body: [[.009, .005, .003], [.050, .026, .012], [.175, .092, .040], [.42, .235, .105], [1.1, .70, .32]], rim: [[1.15, .56, .13], [1.9, 1.10, .34], [2.7, 2.0, .95]],
    coat: { mane: [[.007, .012, .005], [.055, .046, .016], [.225, .135, .050], [.50, .315, .130], [1.15, .74, .33]], horn: [[.030, .010, .002], [.19, .070, .008], [.66, .29, .030], [1.15, .66, .12], [2.1, 1.5, .5]], face: [[.008, .008, .008], [.042, .040, .039], [.150, .140, .132], [.40, .37, .33], [1.2, .95, .62]], leg: [[.008, .008, .007], [.044, .040, .034], [.16, .145, .12], [.44, .40, .32], [1.15, 1.0, .72]], claw: HOOF },
    kin: [[.020, .013, .006], [.125, .080, .034], [.44, .30, .13], [.86, .65, .33], [1.6, 1.3, .75]],
    kinCoat: { mane: [[.014, .007, .003], [.085, .042, .015], [.31, .165, .060], [.72, .44, .18], [1.6, 1.1, .5]], horn: [[.030, .010, .002], [.19, .070, .008], [.66, .29, .030], [1.15, .66, .12], [2.1, 1.5, .5]], face: [[.012, .012, .012], [.066, .063, .060], [.23, .215, .20], [.58, .54, .48], [1.3, 1.15, .9]], leg: [[.008, .008, .007], [.046, .041, .034], [.165, .148, .12], [.45, .41, .32], [1.15, 1.0, .7]], claw: HOOF },
    matter: [[.006, .004, .003], [.026, .015, .008], [.082, .047, .023], [.215, .125, .058], [.52, .31, .125], [1.30, .70, .17], [2.8, 1.95, .75]],
    spark: [[.014, .008, .004], [.150, .085, .036], [.56, .33, .135], [1.30, .85, .36], [2.6, 2.0, 1.1]], spark2: [[.02, .012, .003], [.34, .17, .02], [1.35, .74, .09], [2.5, 1.7, .40], [4.0, 3.4, 1.8]], floor: [.72, .38, .13],
    skin: [.50, 0, 0, 0], skin2: [1, .35, 1.6, 0], form: [-.15, -.15, -.10, .75],
    veil: [17, 2.8, 3.0], stream: [.75, .9, .85, .1], sheen: [1.1, .36, .16, .3], blow: "stone", shower: [130, 1.5], mist: [.60, 2.8, 2.2], split: .75, burst: .32,
    ringShape: [.70, 1.7, 1.4, 0], ringWay: [.80, 2.6, .39, 1.3], ringBody: [1, .80, .20, 0],
    court: [.55, 1, 0, .60], slab: [.046, .031, .020],
    solid: "stone", swarm: [64, .62, 1.8], swarmHow: [.16, .7, 1, .1], orbit: [26, .85, .75, .8], bolts: 0, lamp: .95, air: "earth", thick: .85 },
};
const v3 = (c: C) => new THREE.Vector3(c[0], c[1], c[2]);
export const steps = (c: readonly C[]) => ({ value: c.map(v3) });
/** The coat as the shader reads it: 25 colours, part by part. */
export const coat = (c: Coat) => ({ value: PARTS.flatMap(p => c[p].map(v3)) });
export const four = (c: readonly [number, number, number, number]) => ({ value: new THREE.Vector4(...c) });
