import { finish } from "../finish";
import { forMatch } from "../../../match-resources";
// Source: captures/tu-tien/fire-write-r5/r5-src/fire-write-ink.ts sha256 e26a84133fd0 @25/12/2026 (adapted for the game field and clock).
/** Hoa Tu Quyet (round 2, 25/12/2026): the character, its clock and its map.
 *
 *   Four blows of the fire sword, each in the direction of one stroke, cut one giant 火 into the whole court; it sinks into the stone, holds its
 *   breath, and every stroke breaks open in the order it was cut.
 *
 * The strokes are laid out in the picture of the play camera (px of a 1920 x 1080 frame) and thrown back on to the court, so they are read at once from
 * there. The hero stands in the fork. `u`: metres along a stroke; distances to a stroke are to its edge, below 0 inside. Ticks are sixtieths. */
import * as THREE from "three";
import { clamp, ease } from "../light-skill-kit";

import { BLOWS, LATE, STAY, WRITTEN, SINKS, BREAKS, END, BURST, LEFT, BLAST, FRONT, PACE, strokes as samples } from "../../../../content/data/flame-decree-clock";
export { BLOWS, LATE, STAY, WRITTEN, SINKS, BREAKS, END, BURST, LEFT, BLAST };
export const STROKES = samples.length;
export interface Knot { x: number; z: number; w: number; u: number }
export interface Stroke { knots: Knot[]; long: number; way: THREE.Vector2 }
// Interpolate the law's arc samples with the tangents frozen from r5. Every strike is a knot.
export const strokes: readonly Stroke[] = samples.map(row => {
  const knots: Knot[] = [];
  for (let i = 1; i < row.length; i++) {
    const [u,x,z,w,dx,dz] = row[i-1]!, [end,X,Z,W,DX,DZ] = row[i]!, span = end - u;
    for (let j = i === 1 ? 0 : 1; j <= 5; j++) {
      const t = j / 5, k = t*t*(3-2*t), a = span*t*(1-t)*(1-t)/1e6, b = -span*t*t*(1-t)/1e6;
      knots.push({ u: u + span*t, x: x + (X-x)*k + dx*a + DX*b, z: z + (Z-z)*k + dz*a + DZ*b, w: w + (W-w)*t });
    }
  }
  const a = knots[0]!, b = knots.at(-1)!;
  return { knots, long: b.u, way: new THREE.Vector2(b.x-a.x, b.z-a.z).normalize() };
});
/** A place on stroke `i`, `u` metres along: its middle, half width, the way it goes. */
export const onStroke = (i: number, u: number, out = { x: 0, z: 0, w: 0, dx: 0, dz: 0 }) => {
  const { knots } = strokes[i]!;
  let k = 1;
  while (k < knots.length - 1 && knots[k]!.u < u) k++;
  const a = knots[k - 1]!, b = knots[k]!, t = clamp((u - a.u) / (b.u - a.u)), l = b.u - a.u;
  out.x = a.x + (b.x - a.x) * t;
  out.z = a.z + (b.z - a.z) * t;
  out.w = a.w + (b.w - a.w) * t;
  out.dx = (b.x - a.x) / l;
  out.dz = (b.z - a.z) / l;
  return out;
};
/** From (x, z) to the edge of stroke `i` (m), and how far along it that is. */
export const toStroke = (i: number, x: number, z: number): readonly [d: number, u: number] => {
  const { knots } = strokes[i]!;
  let best = 1e9, at = 0;
  for (let k = 1; k < knots.length; k++) {
    const a = knots[k - 1]!, b = knots[k]!, vx = b.x - a.x, vz = b.z - a.z, t = clamp(((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz)),
      d = Math.sqrt((x - a.x - vx * t) ** 2 + (z - a.z - vz * t) ** 2) - a.w - (b.w - a.w) * t;
    if (d < best) { best = d; at = a.u + (b.u - a.u) * t; }
  }
  return [best, at];
};
export const FROM = BLOWS.map((b) => b.cut), TO = BLOWS.map((b) => b.fire + b.runs);
/** A blow starts heavy and gathers speed: the part of its way it has come in the part `x` of its time, and back. */
export const pace = (x: number) => clamp(x) ** PACE, unpace = (k: number) => clamp(k) ** (1 / PACE);
/** How far the edge of blow `i` has come along its stroke at tick `f` (m; below 0 before it meets the stone, past the end as it leaves). */
export const cutTo = (i: number, f: number) => {
  const b = BLOWS[i]!, whole = b.lead + strokes[i]!.long + b.past;
  return f < b.cut ? -99 : -b.lead + whole * pace((f - b.cut) / b.takes);
};
/** The tick at which it passes `u`. */
export const passes = (i: number, u: number) => { const b = BLOWS[i]!; return b.cut + b.takes * unpace((u + b.lead) / (b.lead + strokes[i]!.long + b.past)); };
/** Metres of stroke `i` the fire has come out of at tick `f`: it runs on past the end, so what is far behind it is old. */
export const writtenTo = (i: number, f: number) => { const b = BLOWS[i]!; return f < b.fire ? -1 : ((f - b.fire) * strokes[i]!.long) / b.runs; };
/** How high the first burst of fire over stroke `i` still stands (m). */
export const surges = (i: number, f: number) => { const b = BLOWS[i]!; return f < b.fire ? 0 : b.surge * Math.exp(-Math.max(0, f - b.fire - b.runs + 1) / 10) * (1 - ease((f - b.fire - 34) / 14)); };
/** The path of the edge, in the open air before and after the stroke: down out of the sky, through the stone, up again. `up` is the side the plane of the blow rises to. */
/** Round 5 (owner 25/12: "kiếm tự làm chứ k hề do nhân vật điều khiển"): every blow swings round this place over the hero's shoulder, as if an unseen giant arm held the hilt. */
const PIVOT = new THREE.Vector3(0, 5.6, 5.2);
export const plane = BLOWS.map((_, i) => {
  const { way, knots } = strokes[i]!, m = knots[Math.floor(knots.length / 2)]!, t = new THREE.Vector3(way.x, 0, way.y).normalize(), p = PIVOT.clone().sub(new THREE.Vector3(m.x, 0, m.z)).normalize();
  return p.addScaledVector(t, -p.dot(t)).normalize().addScaledVector(new THREE.Vector3(0, 1, 0), 0.75).normalize(); // the sheet the blade sweeps, raised a little so that its broad side is seen
});
const DEEP = 0.5;
export const edgeAt = (i: number, u: number, out: THREE.Vector3) => {
  const { long, knots } = strokes[i]!, k = onStroke(i, clamp(u / long) * long), over = u < 0 ? u : u > long ? u - long : 0, last = u < 0 ? knots[1]! : knots[knots.length - 1]!, first = u < 0 ? knots[0]! : knots[knots.length - 4]!,
    l = Math.hypot(last.x - first.x, last.z - first.z), lift = u < 1 ? 0.16 * (1 - u) ** 2 : u > long - 1.5 ? 0.09 * (u - long + 1.5) ** 2 : 0;
  return out.set(k.x + (over * (last.x - first.x)) / l, -DEEP, k.z + (over * (last.z - first.z)) / l).addScaledVector(plane[i]!, lift);
};
/** The strokes break open in the order they were written: first tick, metres a tick, how high their curtain stands (m). */
/** How much of its curtain stroke `i` still holds up: it stands, then sinks back before the last one rises. */
export const stands = (i: number, f: number) => (f < BURST[i]!.at ? 0 : 1 - ease((f - BURST[i]!.at - BURST[i]!.hold) / BURST[i]!.falls));
/** The small flames that are left on each stroke go out one after the other. */
export const burstTo = (i: number, f: number) => (f < BURST[i]!.at ? -1 : (f - BURST[i]!.at) * BURST[i]!.run);
/** All four have run together. */
/** How far the last front has run out from the character (m). */
export const outAt = (f: number) => (f < BLAST ? 0 : FRONT.reach * (1 - Math.exp(-(f - BLAST) / FRONT.decayTicks)));
export const sunk = (f: number) => ease((f - SINKS) / 22);

/** Square of the court the map covers: its middle, its side (m). */
export const MAP = { x: 0, z: -4.5, side: 37 } as const;
let maps: { edge: THREE.DataTexture; along: THREE.DataTexture } | null = null;
/** Seen from above, one channel a stroke: `edge` metres to its edge, `along` metres along it. */
export function inkMaps() { return finish(inkSteps()); }
export function* inkSteps() {
  if (maps) { forMatch(maps.edge); forMatch(maps.along); return maps; }
  const S = 368, D = new Uint16Array(S * S * 4), U = new Uint16Array(S * S * 4), half = THREE.DataUtils.toHalfFloat;
  for (let y = 0, o = 0; y < S; y++) {
    yield;
    for (let x = 0; x < S; x++)
      for (let i = 0; i < 4; i++, o++) {
        const [d, u] = toStroke(i, MAP.x + ((x + 0.5) / S - 0.5) * MAP.side, MAP.z + ((y + 0.5) / S - 0.5) * MAP.side);
        D[o] = half(d);
        U[o] = half(u);
      }
  }
  const make = (a: Uint16Array<ArrayBuffer>) => {
    const t = new THREE.DataTexture(a, S, S, THREE.RGBAFormat, THREE.HalfFloatType);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  };
  return (maps = { edge: forMatch(make(D)), along: forMatch(make(U)) });
}
/** Uniforms every part of the skill shares. */
export const inkUniforms = () => ({
  edge: { value: inkMaps().edge }, along: { value: inkMaps().along },
  /** Metres written, metres broken open, a stroke each. */
  run: { value: new THREE.Vector4(-1, -1, -1, -1) }, burst: { value: new THREE.Vector4(-1, -1, -1, -1) },
});
export type InkUniforms = ReturnType<typeof inkUniforms>;
const list = (v: readonly (readonly number[])[]) => v.map((r) => `vec${r.length}(${r.map((x) => x.toFixed(3)).join(",")})`).join(",");
export const INK = /* glsl */ `
  uniform sampler2D edge, along; uniform vec4 run, burst;
  const vec2 WAY[4]=vec2[4](${list(strokes.map((s) => [s.way.x, s.way.y]))});
  const vec4 LONG=vec4(${strokes.map((s) => s.long.toFixed(3)).join(",")});
  vec2 inkUv(vec2 p) { return .5+(p-vec2(${MAP.x.toFixed(1)},${MAP.z.toFixed(1)}))/${MAP.side.toFixed(1)}; }
  /** Metres to the edge of what has been written of each stroke; how far along. */
  vec4 inkAt(vec2 p,out vec4 U) { vec2 q=inkUv(p); U=textureLod(along,q,0.); return max(textureLod(edge,q,0.) + length((q-clamp(q,0.,1.))*${MAP.side.toFixed(1)}),U-run); }
  int nearest(vec4 D) { int i=0; float d=D.x; if(D.y<d){ i=1; d=D.y; } if(D.z<d){ i=2; d=D.z; } if(D.w<d) i=3; return i; }
`;
