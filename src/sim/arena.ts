/** 602: convex fan bounds in sim u, with a 500 mm retreat margin at the apex. */
import { FAN_ARENA as FAN } from "../content/fan-arena";
import { OPEN_ARENA as OPEN } from "../content/open-arena";
import type { StageDef, PointU } from "../content/types";
import { isqrt, mmToU } from "./fixed";

const X = mmToU(FAN.apex.xMm), Z = mmToU(FAN.apex.zMm);
const REAR = mmToU(FAN.rearMarginMm), R = mmToU(FAN.radiusMm);
const { across, forward } = FAN.wall;

/** The disk and two half-planes form a convex arena. The rear apex allows a short retreat. */
export function insideArena(x: number, z: number, arena: "fan" | "open" = "fan"): boolean {
  if (arena === "open") return openEdges.every(([a, b]) => cross(a, b, x, z) >= 0);
  const dx = x - X, dz = z - Z;
  return z <= Z + REAR && Math.abs(dx) * forward <= (Z + REAR - z) * across && dx * dx + dz * dz <= R * R;
}

/** Project onto the wedge, then radially onto the disk; integer rounding always points inward. */
export function clampToArena(x: number, z: number, out: { x: number; z: number } = { x: 0, z: 0 }, arena: "fan" | "open" = "fan"): PointU {
  if (arena === "open") return clampOpen(x, z, out);
  if (insideArena(x, z)) { out.x = x; out.z = z; return out; }
  let dx = x - X, depth = Z + REAR - z;
  if (depth < 0 || Math.abs(dx) * forward > depth * across) {
    const sign = dx < 0 ? -1 : 1;
    // Keep the ratio multiplication exact even for the largest supported field.
    const dot = Math.max(0, Math.abs(dx) * across + depth * forward);
    depth = Math.ceil(dot / ((across * across + forward * forward) / forward));
    dx = sign * Math.floor(depth * across / forward);
  }
  let dz = REAR - depth;
  const d2 = dx * dx + dz * dz;
  if (d2 > R * R) {
    const root = isqrt(d2);
    const d = root * root === d2 ? root : root + 1;
    dx = Math.trunc(dx * R / d);
    dz = Math.trunc(dz * R / d);
  }
  // Rounding towards the centre preserves the disk; tighten a possible one-u wall roundoff.
  const maxX = Math.floor((REAR - dz) * across / forward);
  out.x = X + Math.max(-maxX, Math.min(maxX, dx));
  out.z = Z + dz;
  return out;
}

export function arenaSpawnPoints(arena: "fan" | "open" = "fan"): { arc: PointU[]; left: PointU[]; right: PointU[] } {
  const points = (table: readonly { readonly xMm: number; readonly zMm: number }[]): PointU[] => table.map(p => clampToArena(mmToU(p.xMm), mmToU(p.zMm), undefined, arena));
  if (arena === "open") return { arc: points(OPEN.play.spawns.top), left: points(OPEN.play.spawns.left), right: points(OPEN.play.spawns.right) };
  return { arc: points(FAN.spawns.arc), left: points(FAN.spawns.left), right: points(FAN.spawns.right) };
}

const openVertices = OPEN.play.inset.map(p => ({ x: mmToU(p.xMm), z: mmToU(p.zMm) }));
const openEdges = openVertices.map((a, i) => [a, openVertices[(i + 1) % 4]!] as const);
const cross = (a: PointU, b: PointU, x: number, z: number): number => (b.x - a.x) * (z - a.z) - (b.z - a.z) * (x - a.x);

/** 647: rectangle inset 500 mm; integer body/retreat clamping on both axes. */
function clampOpen(x: number, z: number, out: { x: number; z: number }): PointU {
  const top = openVertices[0]!, bottom = openVertices[3]!;
  out.z = Math.max(top.z, Math.min(bottom.z, z));
  out.x = Math.max(top.x, Math.min(openVertices[1]!.x, x));
  return out;
}

/** Bounding grid is rounded outward to whole 500 mm cells; authored field stays untouched. */
export function arenaBounds(stage: StageDef): Pick<StageDef["field"], "minXMm" | "maxXMm" | "minZMm" | "maxZMm"> {
  return stage.arena === "open" ? OPEN.play.bounds : stage.field;
}

/** SAT against the cell's corners; cells touching the polygon are open. */
export function outsideOpenCell(x0: number, z0: number, x1: number, z1: number): boolean {
  return openEdges.some(([a, b]) => cross(a, b, x0, z0) < 0 && cross(a, b, x1, z0) < 0 && cross(a, b, x0, z1) < 0 && cross(a, b, x1, z1) < 0);
}

/** Rectangular survival has no arena inset. Keep edge contacts on the actual field. */
export function clampToField(p: { x: number; z: number }, f: StageDef["field"]): void {
  p.x = Math.max(mmToU(f.minXMm), Math.min(mmToU(f.maxXMm), p.x));
  p.z = Math.max(mmToU(f.minZMm), Math.min(mmToU(f.maxZMm), p.z));
}
