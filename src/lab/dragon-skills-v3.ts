/** The three dragon skills of motion demo v3 (DRAGON_MOTION_DESIGN_2026-12-06 §1–3 with the review fixes). Pure data:
 * head paths, start delays and the props each skill needs. Lab starting values, not frame-measured. */
import { DragonPath, PathBuilder, type Vec } from "./dragon-paths";

export const BODY_L = 11;
/** Song Long body (08/12 owner: "thân dài hơn, đẹp hơn"): 1.75 × the v3 body; ?sl=<m> overrides for tuning. */
export const SONG_L = Number(new URLSearchParams(globalThis.location?.search ?? "").get("sl") ?? BODY_L * 1.75);
export const CENTRE = { x: -2, z: -5.5 };
export const HERO = { x: -2, z: 5 };
export const PEARL_Y = 3.5;
/** ?skin=long "Phóng to" (07/12): uniform scale of a whole skill about its own centre; 1 = the v3 sizes. */
let K = 1;

export interface SkillDragon { path: DragonPath; delay: number; tint: string }
export interface SkillPlan {
  name: string; dragons: SkillDragon[]; foes: Vec[];
  /** Props: seal on the ground, pearl, sky gate, impact ring, light pillars. */
  seal?: Vec; pearl?: Vec; gate?: Vec; ring?: Vec; pillars?: Vec[];
  /** Body length (m) when the skill differs from BODY_L. */
  bodyL?: number;
}
const GOLD = "#ffcf6a", AZURE = "#7fd8ff", JADE = "#9ff2c8";
const TAU = Math.PI * 2;

/** 1 · Song Long: two dragons rise out of a tai-chi seal, draw its S, swirl in around the pearl, loop and dive. */
function songLong(): SkillPlan {
  const one = (rot: number, delay: number, tint: string): SkillDragon => {
    // Local frame: pearl at the origin. Hidden birth helix (R 2.5) ends at the origin heading +z.
    const sweep = SONG_L / 2.5, a0 = -sweep, cbx = -2.5;
    const b = new PathBuilder(cbx + 2.5 * Math.cos(a0), 0.3, 2.5 * Math.sin(a0), a0 + Math.PI / 2).speed(2.5);
    b.arc(2.5, sweep, 2.0).mark("born");
    b.arc(3.5, 0.5, 2.1).speed(6).arc(3.5, Math.PI - 0.5, 2.4);          // tai-chi S lobe, R 3.5 (foes on it)
    b.speed(7).spiral(0, 0, 4, Math.PI / 2, 3.2);                         // glide inward around the pearl
    b.speed(6).line(3.5, 4.4);                                            // leave on the tangent…
    const left = b.aimAt(0, 0, 2.6, 5);                                   // …loop back at R 2.6 to face the pearl
    b.speed(2.5).line(0.8, 5).mark("hold").speed(16).line(Math.max(0.5, left - 0.8), PEARL_Y).mark("hit");
    const c = Math.cos(rot), s = Math.sin(rot);
    b.map(p => ({ x: CENTRE.x + p.x * c - p.z * s, y: p.y, z: CENTRE.z + p.x * s + p.z * c })).scaleAbout(CENTRE.x, CENTRE.z, K);
    return { path: b.build({ lengthM: SONG_L * K }), delay, tint };
  };
  const foes: Vec[] = [];
  for (const rot of [0, Math.PI]) for (const a of [Math.PI / 3, 2 * Math.PI / 3]) {
    const lx = -3.5 + 4.6 * Math.cos(a), lz = 4.6 * Math.sin(a), c = Math.cos(rot), s = Math.sin(rot);
    foes.push({ x: CENTRE.x + (lx * c - lz * s) * K, y: 0, z: CENTRE.z + (lx * s + lz * c) * K });
  }
  return { name: "Twin Dragons", dragons: [one(0, 0, GOLD), one(Math.PI, 0.25, AZURE)], foes,
    seal: { x: CENTRE.x, y: 0.05, z: CENTRE.z }, pearl: { x: CENTRE.x, y: PEARL_Y * K, z: CENTRE.z }, bodyL: SONG_L };
}

/** Bát Hoang / Cửu Long bodies (08/12, body A): longer like Song Long; ?bl=<m> / ?cl=<m> override for tuning. */
const Q = new URLSearchParams(globalThis.location?.search ?? "");
export const BAT_L = Number(Q.get("bl") ?? BODY_L * 1.75);
export const CUU_L = Number(Q.get("cl") ?? BODY_L * 1.5);

/** 2 · Bát Hoang Hồi Long: two dragons leave the spear tip as a double helix (13 m thrust), split into mirrored return
 * arcs (figure 8, R ≥ 0.3 L) and dive crossed at the hero's feet. */
function batHoang(): SkillPlan {
  const L = BAT_L, tip = { x: HERO.x, z: HERO.z - 1.5 }, hit = { x: HERO.x, z: HERO.z - 3 };
  const one = (side: 1 | -1, delay: number, tint: string): SkillDragon => {
    // Local frame: tip at the origin, thrust along -z, lateral +x (mirrored for the second dragon).
    const b = new PathBuilder(0, 1.6, L, -Math.PI / 2).speed(3);
    b.line(L, 1.6).mark("born").speed(9.5);
    const w0 = b.pts.length, R = 4.2, th = 0.62; // big weave arcs: +th, -2th, +2th, -th → the two cross 3 times
    b.arc(R, th, 1.8).arc(R, -2 * th, 2).arc(R, 2 * th, 2.2).arc(R, -th, 2.4);
    const w1 = b.pts.length;
    // Double helix: the vertical half of the braid, opposite phase per dragon (quadrature of the lateral weave).
    for (let i = w0; i < w1; i++) { const k = (i - w0) / (w1 - w0); b.pts[i]!.y += side * 1.4 * Math.sin(k * 2 * Math.PI) * Math.sin(k * Math.PI); }
    b.speed(9).arc(5.8, Math.PI * 0.6, 2.6);                             // split: return arc R 5.8, outward
    const left = b.aimAt(hit.x - tip.x, hit.z - tip.z, 5.8, 2.4);
    b.line(Math.max(0, left - 4), 2.2).mark("hold").speed(15).mark("dive").line(Math.min(4, left), 0).mark("hit");
    b.map(p => ({ x: tip.x + p.x * side, y: p.y, z: tip.z + p.z })).scaleAbout(tip.x, tip.z, K);
    return { path: b.build({ lengthM: L * K }), delay, tint };
  };
  const foes: Vec[] = [];
  for (let i = 0; i < 6; i++) foes.push({ x: HERO.x + (i % 2 ? 1 : -1) * (1 + (i % 3)) * K, y: 0, z: tip.z + (-2.5 - i * 1.8) * K });
  return { name: "Returning Dragons", dragons: [one(1, 0, GOLD), one(-1, 0.15, AZURE)], foes, bodyL: L * K,
    ring: { x: tip.x + (hit.x - tip.x) * K, y: 0.05, z: tip.z + (hit.z - tip.z) * K } };
}

/** 3 · Cửu Long Tuần Dã (3 dragons): a triple helix out of the sky gate, a descending glide to three foe clusters,
 * a tightening coil (R ≥ 0.3 L) and a rise as pillars. */
function cuuLong(): SkillPlan {
  const L = CUU_L, gateY = 11, R = 8.6, rg = 3.4, dragons: SkillDragon[] = [], foes: Vec[] = [], pillars: Vec[] = [];
  [GOLD, AZURE, JADE].forEach((tint, i) => {
    const th = Math.PI + i * TAU / 3, kx = CENTRE.x + R * Math.cos(th), kz = CENTRE.z + R * Math.sin(th);
    const drop = 5, sweep = Math.sqrt(Math.max(1, L * L - drop * drop)) / rg, end = th - Math.PI / 2, a0 = end - sweep;
    const b = new PathBuilder(CENTRE.x + rg * Math.cos(a0), gateY + drop - 1.5, CENTRE.z + rg * Math.sin(a0), a0 + Math.PI / 2).speed(2.5);
    b.arc(rg, sweep, gateY - 1.5).mark("born");
    b.speed(9.5).orbit(kx, kz, 6, 4.4, TAU * 1.35, 5.5, 2.6, 1.8);          // descending glide out of the vortex, then the tightening coil
    b.speed(12).mark("dive").climb(3, 4.5).mark("hit");
    dragons.push({ path: b.build({ lengthM: L }), delay: i * 0.25, tint });
    pillars.push({ x: kx, y: 0, z: kz });
    for (let j = 0; j < 4; j++) foes.push({ x: kx + Math.cos(j * 2.1) * (j ? 2.3 : 0), y: 0, z: kz + Math.sin(j * 2.1) * (j ? 2.3 : 0) });
  });
  return { name: "Patrol of Dragons", dragons, foes, gate: { x: CENTRE.x, y: gateY, z: CENTRE.z }, pillars, bodyL: L };
}

/** 1b · Twin Dragons for ?skin=board (07/12, board-twin-3pha.v2): born at the hero's palms, two mirrored rising arcs
 * out to the sides, then the v3 pearl orbit (heart shape over the pearl), loop back and dive into the pearl. */
function songLongBoard(): SkillPlan {
  const hz = (HERO.z - CENTRE.z) / K; // hero in the local frame before the scale about the pearl
  const one = (side: 1 | -1, delay: number, tint: string): SkillDragon => {
    const b = new PathBuilder(1.1, 0.9, hz - 0.4, -Math.PI / 2).speed(4).mark("born"); // r11: palms apart, no Y fork
    b.speed(5).arc(2.6, 0.95, 2.0).speed(6).arc(5, 0.35, 2.8);          // rise out to the side
    b.speed(7).orbit(0, 0, 4, 3.4, -1.55 * Math.PI, 3.2, 3.2, 3.6);      // heart lobe over the pearl
    b.speed(6).line(2.5, 4.2);
    const left = b.aimAt(0, 0, 2.6, 4.6);
    b.speed(2.5).line(0.8, 4.6).mark("hold").speed(16).line(Math.max(0.5, left - 0.8), PEARL_Y).mark("hit");
    b.map(p => ({ x: CENTRE.x + p.x * side, y: p.y, z: CENTRE.z + p.z })).scaleAbout(CENTRE.x, CENTRE.z, K);
    return { path: b.build({ lengthM: BODY_L * K }), delay, tint };
  };
  const foes: Vec[] = [[-1.6, -1], [1.6, -1.2], [-1.4, 1.3], [1.5, 1.1]].map(([x, z]) => ({ x: CENTRE.x + x! * K, y: 0, z: CENTRE.z + z! * K }));
  return { name: "Twin Dragons", dragons: [one(1, 0, GOLD), one(-1, 0.12, AZURE)], foes,
    seal: { x: HERO.x, y: 0.05, z: HERO.z }, pearl: { x: CENTRE.x, y: PEARL_Y * K, z: CENTRE.z } };
}

/** ?study=legs (08/12): one dragon, a slow gentle S loop at 3 m over an empty dark field; no props, no foes. */
function studyLegs(): SkillPlan {
  const b = new PathBuilder(-30, 3, -5.5, 0).speed(2.2).line(SONG_L, 3).mark("born");
  for (let i = 0; i < 16; i++) b.arc(7, (i % 2 ? -1 : 1) * 1.1, 3 + 0.4 * Math.sin(i));
  b.line(4, 3).mark("hit");
  return { name: "Leg study", dragons: [{ path: b.build({ lengthM: SONG_L }), delay: 0, tint: GOLD }], foes: [], bodyL: SONG_L };
}
export function skillPlan(n: number, k = 1, board = false): SkillPlan {
  if (n === 9) { K = 1; return studyLegs(); }
  if (board && n === 1) { K = k; return songLongBoard(); } K = n === 3 ? 1 : n === 2 ? Math.min(k, 1.15) : k; return n === 2 ? batHoang() : n === 3 ? cuuLong() : songLong(); }

/** Head motion on the fixed 60 Hz clock: eases toward each sample's target speed (tau 0.25 s, 0.15 s into a dive). */
/** 08/12 owner: "tăng tốc độ của chúng lên chút": every path speed × SPEED; ?spd=<k> overrides. */
export const SPEED = Number(new URLSearchParams(globalThis.location?.search ?? "").get("spd") ?? 2);
export function advanceHead(path: DragonPath, d: number, v: number, dt: number): [number, number] {
  const target = path.speedAt(d) * SPEED, tau = target > 12 ? 0.15 : 0.25;
  v += (target - v) * (1 - Math.exp(-dt / tau));
  return [d + v * dt, v];
}
