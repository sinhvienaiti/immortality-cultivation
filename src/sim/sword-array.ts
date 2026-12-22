import type { PointU, SwordStake } from "../content/types";
import { isqrt, mmToU, mulDivSym } from "./fixed";

// Quarter turn in 5° steps, millionths. Cast rotation never consumes a gameplay RNG stream.
const SIN = [0, 87156, 173648, 258819, 342020, 422618, 500000, 573576, 642788, 707107,
  766044, 819152, 866025, 906308, 939693, 965926, 984808, 996195, 1000000] as const;
function offset(step: number): number {
  const r = step % 36;
  return mulDivSym(SIN[Math.min(r, 36 - r)]! * (step % 72 < 36 ? 1 : -1), mmToU(6000), 1_000_000);
}

export function arrayStakes(at: PointU, seed: number, id: number): SwordStake[] {
  const first = ((seed ^ Math.imul(id, 0x9e3779b1)) >>> 0) % 72;
  return Array.from({ length: 6 }, (_, i) => {
    const step = (first + 12 * i) % 72;
    return { angleDeg: step * 5, x: at.x + offset(step + 18), z: at.z + offset(step) };
  });
}

export function arrayCentre(from: PointU, to: PointU, max: number): PointU {
  const dx = to.x - from.x, dz = to.z - from.z, min = mmToU(9000);
  if (!dx && !dz) return { x: from.x, z: from.z - min };
  // Preserve direction even for a cursor just one sim unit from the hero.
  const scale = Math.max(Math.abs(dx), Math.abs(dz)) < 10000 ? 1000 : 1;
  const distance = isqrt((dx * dx + dz * dz) * scale * scale);
  const length = Math.max(min * scale, Math.min(max * scale, distance));
  return { x: from.x + mulDivSym(dx, length, distance), z: from.z + mulDivSym(dz, length, distance) };
}
