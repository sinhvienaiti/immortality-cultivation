// Source: games/.wt-ic-lab-all/src/lab/anim/v14-chains.ts @deb5902+worktree-2026-12-16 (adapted: none)
/** v14 rig3 spring recipe. Values: docs/games/tu-tien/research/skirt-cloth-rig.md (473). */
import type { SpringSettings } from "./springs";

export interface V14Chain {
  readonly prefix: string;
  readonly count: number;
  readonly tipM: number;
  readonly joints: readonly SpringSettings[];
  /** Nearest thigh and its swing share; only skirt roots follow. */
  readonly thigh?: "l" | "r";
  readonly follow?: number;
}

export const V14_CHAINS: readonly V14Chain[] = [
  ...Array.from({ length: 12 }, (_, i): V14Chain => {
    const angle = i * Math.PI / 6;
    const soft = Math.cos(angle) ** 2;
    const thigh = Math.sin(angle) >= -1e-6 ? "l" : "r";
    const front = thigh === "l" ? Math.PI / 6 : -Math.PI / 6;
    const back = thigh === "l" ? 5 * Math.PI / 6 : 7 * Math.PI / 6;
    // Peaks at the panels immediately in front/behind each thigh; zero at the outer side.
    // Motion pass 20/11 (judges: legs through the slits in run/dash): less thigh pull, panels stay closed.
    const follow = 0.3 * Math.max(0, Math.cos(2 * (angle - front)), Math.cos(2 * (angle - back)));
    return {
      prefix: `skirt_c${String(i).padStart(2, "0")}`, count: 4, tipM: 0.23, thigh, follow,
      joints: Array.from({ length: 4 }, (_, j): SpringSettings => {
        const u = j / 3;
        return { hz: 3.4 - 0.4 * soft - 1.4 * u, zeta: 0.6 - 0.05 * soft, gravity: 3,
          trail: 0.22 + 0.18 * u, maxDeg: (20 + 12 * soft) * (0.65 + 0.35 * u),
          maxDegS: 240 + 120 * u, radius: 0.02, trailStepM: 0.03 };
      }),
    };
  }),
  // Round 2 (judges: the hair swung as one slab): wider spread of frequency (±20 %), damping and lag per strand,
  // looser tips, so neighbouring strands drift out of phase.
  // Motion pass 20/11 (still a slab): ±30 % frequency, own damping, stiffness and weight per strand.
  ...([[-0.28, 0.32, 1.0], [0.16, 0.48, 0.8], [0, 0.4, 1.15], [-0.18, 0.5, 0.9], [0.3, 0.34, 1.05]] as const).map(([offset, zeta, give], i): V14Chain => ({
    prefix: `hair_s${i}`, count: 4, tipM: 0.16,
    joints: Array.from({ length: 4 }, (_, j): SpringSettings => {
      const u = j / 3;
      return { hz: (2.4 - 1.2 * u) * (1 + offset), zeta, gravity: 2.2 + 0.15 * i, trail: (0.45 + 0.35 * u) * give,
        maxDeg: (14 + 22 * u) * give, maxDegS: 520, radius: 0.025, trailStepM: 0.05 };
    }),
  })),
  ...["hair_fl", "hair_fr"].map((prefix): V14Chain => ({
    prefix, count: 2, tipM: 0.15,
    joints: Array.from({ length: 2 }, (_, j): SpringSettings => ({
      hz: 3.2 - 0.8 * j, zeta: 0.6, gravity: 2, trail: 0.35, maxDeg: 14 + 8 * j,
      maxDegS: 360, radius: 0.02, trailStepM: 0.03,
    })),
  })),
  // Hanging sleeve cuffs (rig3 rebuild): three chains of two bones under each forearm, light and quick so the cuff
  // swings off the arm without lagging into the skirt.
  ...["l", "r"].flatMap((side) => [0, 1, 2].map((k): V14Chain => ({
    prefix: `sleeve_c${side}${k}`, count: 2, tipM: 0.045,
    joints: Array.from({ length: 2 }, (_, j): SpringSettings => ({
      hz: (3.0 - 0.6 * j) * (1 + 0.05 * (k - 1)), zeta: 0.55, gravity: 3, trail: 0.3 + 0.1 * j,
      maxDeg: 28 + 12 * j, maxDegS: 480, radius: 0.015, trailStepM: 0.03,
    })),
  }))),
  // rig4: the long vest panels (Tripo parts 17, 18) and the side ribbon (19), four bones from spine_03; heavier and
  // slower than the skirt so they sway behind a turn without flapping.
  ...[17, 18, 19].map((pid): V14Chain => ({
    prefix: `shawl_${pid}`, count: 4, tipM: 0.12,
    joints: Array.from({ length: 4 }, (_, j): SpringSettings => {
      const u = j / 3;
      // Round 3 (judges: the vest streaked thin in the run): stiffer, shorter swing, less trail.
      // Motion pass 20/11 (still streaked): tighter swing and turn-rate clamp.
      return { hz: 3.4 - 0.8 * u, zeta: 0.75, gravity: 3, trail: 0.06 + 0.06 * u, maxDeg: 4 + 6 * u,
        maxDegS: 110 + 40 * u, radius: 0.02, trailStepM: 0.03 };
    }),
  })),
];

export interface V14Collider {
  readonly from: string;
  readonly to?: string;
  /** Capsule/sphere radius, before the chain's own hit radius is added. */
  readonly radius: number;
  readonly offset?: readonly [number, number, number];
  readonly requires?: string;
}

export const V14_COLLIDERS: readonly V14Collider[] = [
  ...["l", "r"].flatMap(side => [
    { from: `thigh_${side}`, to: `calf_${side}`, radius: 0.095 },
    { from: `calf_${side}`, to: `foot_${side}`, radius: 0.065 },
  ]),
  { from: "pelvis", to: "spine_03", radius: 0.12, requires: "hair_s0_1" },
  { from: "head", radius: 0.1, offset: [0, 0.06, 0], requires: "hair_s0_1" },
];

/**
 * Per-clip spring tuning (heroine r8, 21/11; two blind judges on novfx lab strips). Multipliers on the recipe's
 * hz, zeta, maxDeg and trail per group, and on the skirt roots' thigh follow; the animator eases between clips
 * (~0.15 s). Only clips the judges named: stiff sleeves (every clip), skirt bunching at the hip in the k1, k5 and
 * Thunder crouches, legs through the skirt in the k5 crouch.
 */
export interface V14Tune { readonly hz?: number; readonly zeta?: number; readonly maxDeg?: number; readonly trail?: number }
export interface V14ClipTune { readonly sleeve?: V14Tune; readonly skirt?: V14Tune; readonly follow?: number }

const LOOSE_SLEEVE: V14Tune = { hz: 0.7, zeta: 0.8, maxDeg: 1.5, trail: 1.6 };

export const V14_CLIP_TUNE: Readonly<Record<string, V14ClipTune>> = {
  idle: { sleeve: LOOSE_SLEEVE },
  starCast: { sleeve: LOOSE_SLEEVE },
  // Lunges: a firmer, wider skirt so the panels swing clear of the hip instead of folding into it.
  k1Strike: { sleeve: LOOSE_SLEEVE, skirt: { hz: 1.25, zeta: 1.15, maxDeg: 1.35, trail: 0.7 }, follow: 0.8 },
  thunderCast: { sleeve: LOOSE_SLEEVE, skirt: { hz: 1.25, zeta: 1.15, maxDeg: 1.35, trail: 0.7 }, follow: 0.8 },
  // k5 (the Ult clip): the deep crouch also showed the legs through the skirt, so the front panels follow the thighs more.
  ult: { sleeve: LOOSE_SLEEVE, skirt: { hz: 1.25, zeta: 1.15, maxDeg: 1.45, trail: 0.7 }, follow: 1.6 },
  // r8 round 3 (looser hem, less damping, wider cone; k5 sleeves looser) scored k1 equal, k5 equal, Thunder lower
  // (the skirt collapsed flat in the deep bend), so these round-2 values stay.
};

/**
 * ?rig=pilotp3 (21/11, part 3; pilot-p3-build/build_p3.py): the layered skirt. Three closed shells, each on its own ring
 * of column chains laid along that shell: OUTER skirt_c00..23, INNER skirt_c24..47 (24 columns each, 15° apart, so a
 * shin cannot slip between two columns), FRONT PANEL skirt_c48..50 (right, centre, left of the apron). Column 0 is the
 * front, angles grow toward the left thigh. Used only when the rig has skirt_c24_1; it replaces the 12-column recipe.
 * Legs push every tip out through the thigh/calf capsules (V14_COLLIDERS); each layer's hit radius grows with its offset,
 * so the same capsule pushes the outer ring farther than the inner one and the inner shell cannot cross the outer one.
 */
export const V14_LAYERED_SKIRT_RING = 24;
export const V14_LAYERED_SKIRT: readonly V14Chain[] = [
  ...Array.from({ length: 2 * V14_LAYERED_SKIRT_RING + 3 }, (_, n): V14Chain => {
    const N = V14_LAYERED_SKIRT_RING;
    const layer = n < N ? "outer" : n < 2 * N ? "inner" : "panel";
    const i = n < 2 * N ? n % N : n - 2 * N;
    // The panel's side columns sit ~11° off the front.
    const angle = layer === "panel" ? (i - 1) * 0.19 : i * 2 * Math.PI / N;
    const soft = Math.cos(angle) ** 2;
    const thigh: "l" | "r" = Math.sin(angle) >= -1e-6 ? "l" : "r";
    const front = thigh === "l" ? Math.PI / 6 : -Math.PI / 6;
    const back = thigh === "l" ? 5 * Math.PI / 6 : 7 * Math.PI / 6;
    const lobe = Math.max(0, Math.cos(2 * (angle - front)), Math.cos(2 * (angle - back)));
    // The inner ring follows the thighs most (closest to them); the panel rides like the outer front.
    const follow = (layer === "inner" ? 0.4 : 0.3) * lobe;
    const radius = layer === "inner" ? 0.022 : layer === "outer" ? 0.036 : 0.05;
    const stiff = layer === "inner" ? 1.15 : layer === "panel" ? 1.05 : 1;
    return {
      prefix: `skirt_c${String(n).padStart(2, "0")}`, count: 4, tipM: 0.2, thigh, follow,
      joints: Array.from({ length: 4 }, (_, j): SpringSettings => {
        const u = j / 3;
        return { hz: (3.4 - 0.4 * soft - 1.4 * u) * stiff, zeta: 0.62 - 0.05 * soft, gravity: 3,
          trail: (0.22 + 0.18 * u) / stiff, maxDeg: (20 + 12 * soft) * (0.65 + 0.35 * u) / stiff,
          maxDegS: 240 + 120 * u, radius, trailStepM: 0.03 };
      }),
    };
  }),
];
