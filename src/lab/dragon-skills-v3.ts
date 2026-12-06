/** The three dragon skills of motion demo v3 (DRAGON_MOTION_DESIGN_2026-12-06 §1–3 with the review fixes). Pure data:
 * head paths, start delays and the props each skill needs. Lab starting values, not frame-measured. */
import { DragonPath, PathBuilder, type Vec } from "./dragon-paths";

export const BODY_L = 11;
export const CENTRE = { x: -2, z: -5.5 };
export const HERO = { x: -2, z: 5 };
export const PEARL_Y = 3.5;

export interface SkillDragon { path: DragonPath; delay: number; tint: string }
export interface SkillPlan {
  name: string; dragons: SkillDragon[]; foes: Vec[];
  /** Props: seal on the ground, pearl, sky gate, impact ring, light pillars. */
  seal?: Vec; pearl?: Vec; gate?: Vec; ring?: Vec; pillars?: Vec[];
}
const GOLD = "#ffcf6a", AZURE = "#7fd8ff", JADE = "#9ff2c8";
const TAU = Math.PI * 2;

/** 1 · Song Long: two dragons rise out of a tai-chi seal, draw its S, swirl in around the pearl, loop and dive. */
function songLong(): SkillPlan {
  const one = (rot: number, delay: number, tint: string): SkillDragon => {
    // Local frame: pearl at the origin. Hidden birth helix (R 2.5) ends at the origin heading +z.
    const sweep = BODY_L / 2.5, a0 = -sweep, cbx = -2.5;
    const b = new PathBuilder(cbx + 2.5 * Math.cos(a0), 0.3, 2.5 * Math.sin(a0), a0 + Math.PI / 2).speed(2.5);
    b.arc(2.5, sweep, 2.0).mark("born");
    b.arc(3.5, 0.5, 2.1).speed(6).arc(3.5, Math.PI - 0.5, 2.4);          // tai-chi S lobe, R 3.5 (foes on it)
    b.speed(7).spiral(0, 0, 4, Math.PI / 2, 3.2);                         // glide inward around the pearl
    b.speed(6).line(3.5, 4.4);                                            // leave on the tangent…
    const left = b.aimAt(0, 0, 2.6, 5);                                   // …loop back at R 2.6 to face the pearl
    b.speed(2.5).line(0.8, 5).mark("hold").speed(16).line(Math.max(0.5, left - 0.8), PEARL_Y).mark("hit");
    const c = Math.cos(rot), s = Math.sin(rot);
    b.map(p => ({ x: CENTRE.x + p.x * c - p.z * s, y: p.y, z: CENTRE.z + p.x * s + p.z * c }));
    return { path: b.build({ lengthM: BODY_L }), delay, tint };
  };
  const foes: Vec[] = [];
  for (const rot of [0, Math.PI]) for (const a of [Math.PI / 3, 2 * Math.PI / 3]) {
    const lx = -3.5 + 4.6 * Math.cos(a), lz = 4.6 * Math.sin(a), c = Math.cos(rot), s = Math.sin(rot);
    foes.push({ x: CENTRE.x + lx * c - lz * s, y: 0, z: CENTRE.z + lx * s + lz * c });
  }
  return { name: "Twin Dragons", dragons: [one(0, 0, GOLD), one(Math.PI, 0.25, AZURE)], foes,
    seal: { x: CENTRE.x, y: 0.05, z: CENTRE.z }, pearl: { x: CENTRE.x, y: PEARL_Y, z: CENTRE.z } };
}

/** 2 · Bát Hoang Hồi Long: two dragons leave the spear tip, cross on two big arcs, turn back as a figure 8, dive crossed. */
function batHoang(): SkillPlan {
  const tip = { x: HERO.x, z: HERO.z - 1.5 }, hit = { x: HERO.x, z: HERO.z - 3 };
  const one = (side: 1 | -1, delay: number, tint: string): SkillDragon => {
    // Local frame: tip at the origin, thrust along -z, lateral +x (mirrored for the second dragon).
    const b = new PathBuilder(0, 1.4, BODY_L, -Math.PI / 2).speed(3);
    b.line(BODY_L, 1.4).mark("born").speed(7);
    const th = 0.62; // weave of big arcs R 4: +th, -2th, +2th, -th → crosses the other dragon 3 times over ~14 m
    b.arc(4, th, 1.8).arc(4, -2 * th, 2).arc(4, 2 * th, 2).arc(4, -th, 2);
    b.speed(7).arc(4.5, Math.PI * 0.75, 2.6);                             // return arc R 4.5, outward
    const left = b.aimAt(hit.x - tip.x, hit.z - tip.z, 4.5, 2.4);
    b.line(Math.max(0, left - 4), 2.2).speed(15).mark("dive").line(Math.min(4, left), 0).mark("hit");
    b.map(p => ({ x: tip.x + p.x * side, y: p.y, z: tip.z + p.z }));
    return { path: b.build({ lengthM: BODY_L }), delay, tint };
  };
  const foes: Vec[] = [];
  for (let i = 0; i < 6; i++) foes.push({ x: HERO.x + (i % 2 ? 1 : -1) * (1 + (i % 3)), y: 0, z: HERO.z - 4 - i * 1.8 });
  return { name: "Returning Dragons", dragons: [one(1, 0, GOLD), one(-1, 0.15, AZURE)], foes, ring: { x: hit.x, y: 0.05, z: hit.z } };
}

/** 3 · Cửu Long Tuần Dã (3 dragons): out of a sky gate, glide down to three foe clusters, tighten, rise as pillars. */
function cuuLong(): SkillPlan {
  const gateY = 11, R = 7.5, dragons: SkillDragon[] = [], foes: Vec[] = [], pillars: Vec[] = [];
  [GOLD, AZURE, JADE].forEach((tint, i) => {
    const th = Math.PI / 2 + i * TAU / 3, kx = CENTRE.x + R * Math.cos(th), kz = CENTRE.z + R * Math.sin(th);
    const sweep = BODY_L / 3, end = th - Math.PI / 2, a0 = end - sweep;
    const b = new PathBuilder(CENTRE.x + 3 * Math.cos(a0), gateY + 2.5, CENTRE.z + 3 * Math.sin(a0), a0 + Math.PI / 2).speed(2.5);
    b.arc(3, sweep, gateY - 1.5).mark("born");
    b.speed(7).orbit(kx, kz, 4, 2.5, TAU * 0.85, 5, 2.4, 1.6);            // descending glide, then the tightening coil
    b.speed(16).mark("dive").climb(2.5, 3).mark("hit");
    dragons.push({ path: b.build({ lengthM: BODY_L }), delay: i * 0.25, tint });
    pillars.push({ x: kx, y: 0, z: kz });
    for (let j = 0; j < 4; j++) foes.push({ x: kx + Math.cos(j * 1.7) * (j ? 1.2 : 0), y: 0, z: kz + Math.sin(j * 1.7) * (j ? 1.2 : 0) });
  });
  return { name: "Patrol of Dragons", dragons, foes, gate: { x: CENTRE.x, y: gateY, z: CENTRE.z }, pillars };
}

export function skillPlan(n: number): SkillPlan { return n === 2 ? batHoang() : n === 3 ? cuuLong() : songLong(); }

/** Head motion on the fixed 60 Hz clock: eases toward each sample's target speed (tau 0.25 s, 0.15 s into a dive). */
export function advanceHead(path: DragonPath, d: number, v: number, dt: number): [number, number] {
  const target = path.speedAt(d), tau = target > 12 ? 0.15 : 0.25;
  v += (target - v) * (1 - Math.exp(-dt / tau));
  return [d + v * dt, v];
}
