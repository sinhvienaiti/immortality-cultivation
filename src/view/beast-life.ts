/**
 * Living bodies for the crowd's unrigged beast models (owner 23/12: "cứng đờ
 * người, không có sự cơ thể sống"). The GLBs have no bones, so the body is
 * moved in the vertex shader by masks measured once from each model's own
 * bounds: ribs, head, tail, ears/mane, and four limbs with their joints.
 *
 * Layers, all in metres on the size-1 body so every species keeps its shape:
 * - breath: ribs swell and the back lifts (quicker in, slower out, a short
 *   pause); shoulders, then head, then tail follow a beat later. Feet stay on
 *   the ground: every body offset fades to 0 at the feet;
 * - attention: slow head turns, now and then a sniff at the ground or a snort
 *   and shake, a weight shift, tail sway;
 * - gait: legs step on the distance really walked, so a planted foot stays;
 * - bite: the head and shoulders strike from planted feet.
 * Rate, depth and phase differ per beast (its aAnim.y phase), so a pack never
 * moves in unison. No draw call, texture or allocation per frame.
 */
import * as THREE from "three";
import type { SpeciesId } from "../content/types";

/** Share of a step cycle a foot is on the ground. */
const DUTY = 0.58;

interface LifeRig {
  /** Joints in the unit body: [y, z]. Flyers: `front` is the wing joint [y, |x|]. */
  readonly head: readonly [number, number];
  readonly tail: readonly [number, number];
  readonly front: readonly [number, number];
  readonly hind: readonly [number, number];
  /** Breath: seconds a cycle, rib widening, back lift (m), head nod (rad). */
  readonly breathS: number;
  readonly ribs: number;
  readonly liftM: number;
  readonly nod: number;
  /** Leg swing (rad), foot lift (m), tail sway (rad), head turn (rad). */
  readonly swing: number;
  readonly footM: number;
  readonly sway: number;
  readonly look: number;
  /** Masks at a unit-body point. */
  mask(x: number, y: number, z: number, out: PartWeights): void;
}

interface PartWeights {
  rib: number;
  head: number;
  tail: number;
  tuft: number;
  limb: number;
  /** 1 a front leg, arm or wing; 0 a hind leg. */
  front: number;
}

const ss = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** 1 inside `half` of `centre`, 0 from `half + soft` out. */
const band = (v: number, centre: number, half: number, soft: number): number => 1 - ss(half, half + soft, Math.abs(v - centre));

/** Four legs under a long body; the tail region wins over the hind legs. */
function quad(out: PartWeights, y: number, z: number, front: readonly [number, number, number], hind: readonly [number, number, number], hipY: number): void {
  const under = 1 - ss(hipY - 0.24, hipY, y);
  const f = band(z, front[0], front[1], front[2]);
  const h = band(z, hind[0], hind[1], hind[2]);
  out.front = f >= h ? 1 : 0;
  out.limb = under * Math.max(f, h) * (1 - ss(0, 0.05, out.tail));
}

const RIGS: Readonly<Partial<Record<SpeciesId, LifeRig>>> = {
  "phong-lang": {
    head: [0.6, 0.18], tail: [0.55, -0.2], front: [0.5, 0.22], hind: [0.5, -0.13],
    breathS: 2.4, ribs: 0.2, liftM: 0.095, nod: 0.2, swing: 0.5, footM: 0.1, sway: 0.42, look: 0.65,
    mask(_x, y, z, out) {
      out.tail = z < -0.21 && y > 0.14 ? ss(0.02, 0.32, Math.hypot(y - 0.55, z + 0.2)) : 0;
      out.head = z > 0 ? ss(0, 1, ((y - 0.55) * 0.8 + (z - 0.15) * 0.6) / 0.25) * ss(0.4, 0.55, y) : 0;
      out.rib = band(z, 0.08, 0.12, 0.28) * ss(0.26, 0.42, y) * (1 - 0.8 * out.head);
      out.tuft = ss(0.84, 0.96, y);
      quad(out, y, z, [0.23, 0.1, 0.07], [-0.15, 0.11, 0.07], 0.5);
    },
  },
  "thach-thu": {
    head: [0.58, 0.2], tail: [0.5, -0.2], front: [0.42, 0.2], hind: [0.42, -0.13],
    breathS: 1.7, ribs: 0.26, liftM: 0.065, nod: 0.22, swing: 0.7, footM: 0.05, sway: 0.55, look: 0.8,
    mask(_x, y, z, out) {
      out.tail = (z < -0.2 && y > 0.2) || (z < -0.1 && y > 0.68) ? ss(0.02, 0.42, Math.hypot(y - 0.5, z + 0.2)) : 0;
      out.head = z > 0.05 ? ss(0, 1, ((y - 0.55) * 0.8 + (z - 0.2) * 0.5) / 0.25) * ss(0.45, 0.6, y) : 0;
      out.rib = band(z, 0.03, 0.14, 0.24) * ss(0.28, 0.4, y) * (1 - out.head) * (out.tail > 0 ? 0 : 1);
      out.tuft = z > 0.2 ? ss(0.88, 0.98, y) : 0;
      quad(out, y, z, [0.28, 0.12, 0.06], [-0.14, 0.09, 0.05], 0.42);
    },
  },
  "thiet-giap-tru": {
    head: [0.6, 0.1], tail: [0.66, -0.35], front: [0.38, 0.12], hind: [0.38, -0.25],
    breathS: 3.1, ribs: 0.13, liftM: 0.1, nod: 0.12, swing: 0.5, footM: 0.09, sway: 0.5, look: 0.36,
    mask(_x, y, z, out) {
      out.tail = z < -0.345 && y > 0.24 ? ss(0.02, 0.3, Math.hypot(y - 0.66, z + 0.34)) : 0;
      out.head = ss(0.08, 0.34, z) * ss(0.2, 0.34, y);
      out.rib = band(z, -0.08, 0.14, 0.26) * ss(0.18, 0.34, y) * (1 - out.head) * (out.tail > 0 ? 0 : 1);
      out.tuft = ss(0.8, 0.97, y);
      quad(out, y, z, [0.15, 0.1, 0.05], [-0.26, 0.12, 0.05], 0.36);
    },
  },
  "nham-vien": {
    // A hunched brute on two legs: `front` are its arms, hung from the shoulders.
    head: [0.76, 0.12], tail: [0.6, -0.4], front: [0.72, 0], hind: [0.3, 0],
    breathS: 3.6, ribs: 0.12, liftM: 0.12, nod: 0.12, swing: 0.5, footM: 0.14, sway: 0, look: 0.45,
    mask(x, y, z, out) {
      const ax = Math.abs(x);
      const arm = ss(0.24, 0.33, ax) * ss(0.1, 0.16, y);
      out.tail = 0;
      out.head = ss(0.12, 0.34, z) * ss(0.54, 0.68, y) * (1 - ss(0.16, 0.26, ax));
      out.rib = band(y, 0.62, 0.14, 0.3) * (1 - out.head);
      out.tuft = z < 0 ? ss(0.84, 0.98, y) * 0.5 : 0;
      const armW = arm * (1 - ss(0.45, 0.75, y)), legW = (1 - arm) * (1 - ss(0.12, 0.3, y));
      out.front = armW > legW ? 1 : 0;
      out.limb = Math.max(armW, legW);
    },
  },
  "hoa-nha": {
    head: [0.68, 0.2], tail: [0.45, -0.02], front: [0.62, 0.13], hind: [0.26, 0.15],
    breathS: 1.9, ribs: 0.1, liftM: 0.02, nod: 0.1, swing: 0.8, footM: 0, sway: 0.18, look: 0.5,
    mask(x, y, z, out) {
      const ax = Math.abs(x);
      const wing = ax > 0.12 && y > 0.3 ? ss(0.12, 0.42, Math.hypot(ax, (y - 0.62) * 0.5)) : 0;
      out.tail = z < -0.02 && y < 0.56 && ax < 0.14 ? ss(0.02, 0.4, -0.02 - z) : 0;
      out.head = z > 0.02 && ax < 0.17 ? ss(0, 1, ((y - 0.62) * 0.8 + (z - 0.2) * 0.4) / 0.18) : 0;
      out.rib = wing > 0 ? 0 : band(z, 0.2, 0.12, 0.2) * ss(0.26, 0.38, y) * (1 - out.head);
      out.tuft = z > 0.1 && ax < 0.12 ? ss(0.88, 0.98, y) : 0;
      const leg = 1 - ss(0.18, 0.28, y);
      out.front = wing > leg ? 1 : 0;
      out.limb = Math.max(wing, leg);
    },
  },
};

/** Writes the part masks of `species` on a unit-body geometry (zeros for a body without a rig). */
export function addLifeMasks(geometry: THREE.BufferGeometry, species: SpeciesId | null): void {
  const position = geometry.getAttribute("position");
  const a = new Float32Array(position.count * 4);
  const b = new Float32Array(position.count * 4);
  const rig = species === null ? undefined : RIGS[species];
  if (rig !== undefined) {
    const w: PartWeights = { rib: 0, head: 0, tail: 0, tuft: 0, limb: 0, front: 0 };
    for (let k = 0; k < position.count; k += 1) {
      const x = position.getX(k), y = position.getY(k), z = position.getZ(k);
      rig.mask(x, y, z, w);
      a[k * 4] = w.rib;
      a[k * 4 + 1] = w.head;
      a[k * 4 + 2] = w.tail;
      a[k * 4 + 3] = w.tuft;
      b[k * 4] = w.limb;
      b[k * 4 + 1] = w.front;
      b[k * 4 + 2] = x < 0 ? -1 : 1;
      b[k * 4 + 3] = 1 - ss(0, 0.2, y);
    }
  }
  geometry.setAttribute("aPartA", new THREE.BufferAttribute(a, 4));
  geometry.setAttribute("aPartB", new THREE.BufferAttribute(b, 4));
}

/** Per-layer shader uniforms (shared objects: a late model fills them in place). */
export interface LifeUniforms {
  readonly uBody: { value: THREE.Vector4 };
  readonly uJointA: { value: THREE.Vector4 };
  readonly uJointB: { value: THREE.Vector4 };
  readonly uBreath: { value: THREE.Vector4 };
  readonly uActing: { value: THREE.Vector4 };
}

export function lifeUniforms(): LifeUniforms {
  const v = (): { value: THREE.Vector4 } => ({ value: new THREE.Vector4() });
  return { uBody: v(), uJointA: v(), uJointB: v(), uBreath: v(), uActing: v() };
}

/** Fits the uniforms to a model `sx × sy × sz` metres; returns the metres one step cycle covers at size 1 (0: no rig). */
export function fitLife(u: LifeUniforms, species: SpeciesId, sx: number, sy: number, sz: number): number {
  const rig = RIGS[species];
  if (rig === undefined) {
    u.uBody.value.set(1, 1, 1, 0);
    return 0;
  }
  u.uBody.value.set(sx, sy, sz, 1);
  u.uJointA.value.set(rig.head[0] * sy, rig.head[1] * sz, rig.tail[0] * sy, rig.tail[1] * sz);
  u.uJointB.value.set(rig.front[0] * sy, rig.front[1] * (species === "hoa-nha" ? sx : sz), rig.hind[0] * sy, rig.hind[1] * sz);
  u.uBreath.value.set(1 / rig.breathS, rig.ribs, rig.liftM, rig.nod);
  u.uActing.value.set(rig.swing, rig.footM, rig.sway, rig.look);
  return (2 * rig.hind[0] * sy * Math.sin(rig.swing)) / DUTY;
}

/** Seconds into the attack clip its strike is fully out. */
export const LUNGE_PEAK_S = 0.3;

/** The bite over its 1 s clip: a small draw back, the strike (peak LUNGE_PEAK_S), an eased return. */
export function lungeAt(t: number): number {
  if (t <= 0 || t >= 0.86) return 0;
  if (t < 0.14) return -0.22 * ss(0, 0.14, t);
  if (t < LUNGE_PEAK_S) return -0.22 + 1.22 * ss(0.14, LUNGE_PEAK_S, t);
  return 1 - ss(0.34, 0.86, t);
}

/** The pack's reduced-motion share of breath and attention (the gait still steps). */
export const LIFE_REDUCED = 0.35;

/**
 * GLSL: `crowdLife(p, n)` on the unit body. Needs uTime, aAnim (gait, phase,
 * …), and aLife: x step cycles walked, y walking 0–1, z bite −0.22…1, w vigour
 * (1 awake, less when stunned, 0 dead).
 */
export const LIFE_VERTEX = /* glsl */ `
attribute vec4 aLife;
attribute vec4 aPartA;
attribute vec4 aPartB;
uniform float uCalm;
uniform vec4 uBody;
uniform vec4 uJointA;
uniform vec4 uJointB;
uniform vec4 uBreath;
uniform vec4 uActing;
float lifeHash(float v) { return fract(sin(v * 127.1 + 3.7) * 43758.5453); }
// Quicker in, slower out, a short pause.
float lifeBreath(float c) { c = fract(c); return smoothstep(0.0, 0.36, c) * (1.0 - smoothstep(0.42, 0.88, c)); }
// Holds a direction, then turns to the next one over about a third of the period.
float lifeLook(float t, float seed) {
  float i = floor(t);
  return mix(lifeHash(i + seed), lifeHash(i + 1.0 + seed), smoothstep(0.0, 0.34, t - i)) * 2.0 - 1.0;
}
// One event of len seconds in some of the periods: seconds into it, −1 outside.
float lifeEvent(float t, float period, float len, float chance, float seed) {
  float i = floor(t / period);
  float s = t - i * period - lifeHash(i + seed + 9.0) * (period - len);
  return lifeHash(i + seed) < chance && s > 0.0 && s < len ? s : -1.0;
}
void lifeTurn(inout vec2 v, float a) { float c = cos(a), s = sin(a); v = vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
void crowdLife(inout vec3 p, inout vec3 n) {
  if (uBody.w < 0.5) return;
  vec3 q = p * uBody.xyz;
  vec3 m = n / uBody.xyz;
  float seed = aAnim.y;
  float r1 = lifeHash(seed), r2 = lifeHash(seed + 0.31), r3 = lifeHash(seed + 0.57);
  float walk = aLife.y;
  float bite = aLife.z;
  float awake = aLife.w * uCalm;
  float up = smoothstep(0.0, 0.42, p.y);
  float beat = uTime * uBreath.x * (0.8 + 0.4 * r1) + seed * 7.0;
  float deep = (0.8 + 0.4 * r2) * (1.0 + 0.2 * walk) * awake;
  float chest = lifeBreath(beat), back = lifeBreath(beat - 0.07), nod = lifeBreath(beat - 0.16);
  bool flyer = aAnim.x > 2.5 && aAnim.x < 3.5;
  bool biped = aAnim.x < 1.5;

  // Limbs.
  float limb = aPartB.x;
  float front = aPartB.y;
  float side = aPartB.z;
  if (flyer) {
    // Wings: tips a beat behind the shoulders, a stiff downstroke, a short glide now and then.
    float w = uTime * 14.5 * (0.88 + 0.24 * r1) + seed * 6.2831;
    float glide = smoothstep(0.55, 0.8, sin(uTime * (0.5 + 0.3 * r2) + seed * 31.0)) * (1.0 - walk * 0.5);
    float stroke = sin(w - limb * 1.1);
    float a = uActing.x * (stroke + 0.22 * sin(2.0 * w - limb * 1.4)) * mix(1.0, 0.18, glide) - 0.28 - 0.35 * glide;
    if (front > 0.5) {
      vec2 j = vec2(side * uJointB.y, uJointB.x);
      vec2 v = q.xy - j;
      lifeTurn(v, side * a * limb);
      q.xy = v + j;
      lifeTurn(m.xy, side * a * limb);
    } else {
      vec2 v = q.zy - uJointB.wz;
      lifeTurn(v, limb * (0.35 * walk + 0.14 * sin(uTime * 2.1 + seed * 20.0 + side)));
      q.zy = v + uJointB.wz;
    }
    q.y -= sin(w) * 0.05 * (1.0 - glide);
  } else if (limb > 0.0) {
    // Diagonal pairs; planted for DUTY of the cycle, then lifted forward.
    float c = fract(aLife.x + (side * (front - 0.5) > 0.0 ? 0.0 : 0.5) + (1.0 - front) * 0.06);
    float s = clamp((c - ${DUTY}) / ${(1 - DUTY).toFixed(2)}, 0.0, 1.0);
    float swing = c < ${DUTY} ? 1.0 - 2.0 * c / ${DUTY} : -1.0 + 2.0 * s * s * (3.0 - 2.0 * s);
    vec2 j = front > 0.5 ? uJointB.xy : uJointB.zw;
    bool arm = biped && front > 0.5;
    float a = uActing.x * swing * walk * (arm ? 0.8 : 1.0);
    // Arms hang loose: they drift with the breath.
    if (arm) a += (0.10 * back - 0.05) * deep + 0.05 * sin(uTime * 0.9 + seed * 17.0 + side) * awake;
    vec2 v = vec2(q.z - j.y, q.y - j.x);
    lifeTurn(v, a * limb);
    q.z = v.x + j.y;
    q.y = v.y + j.x;
    vec2 nv = m.zy;
    lifeTurn(nv, a * limb);
    m.zy = nv;
    if (!arm) q.y += (uActing.y * sin(3.14159 * s) * walk - j.x * (1.0 - cos(a))) * aPartB.w * limb;
  }

  // Walking body: two small rises a cycle, a slight rock nose to tail, a roll on two legs. All 0 at the feet.
  float step2 = aLife.x * 12.5664;
  float h = uBody.y;
  if (!flyer) {
    q.y += h * 0.035 * sin(step2 + 0.8) * walk * up;
    q.y += q.z * 0.07 * sin(step2 - 0.4) * walk * up;
    q.x += h * (biped ? 0.05 : 0.02) * sin(aLife.x * 6.2831) * walk * up;
    // Weight shift at rest.
    q.x += h * 0.036 * lifeLook(uTime * (0.16 + 0.1 * r3), seed * 53.0) * (1.0 - walk) * awake * up;
  }

  // Breath: ribs out and forward, belly down, the back up a moment later.
  q.x *= 1.0 + uBreath.y * chest * deep * aPartA.x;
  q.z += uBody.z * 0.018 * chest * deep * aPartA.x;
  q.y -= uBreath.z * 0.5 * chest * deep * aPartA.x * (1.0 - smoothstep(0.34, 0.5, p.y));
  q.y += uBreath.z * back * deep * up;

  // Tail: a lagging sway, livelier when walking.
  if (aPartA.z > 0.0 && uActing.z > 0.0) {
    float w = uTime * (1.5 + 0.9 * r3 + 2.2 * r1 * step(0.6, r2)) + seed * 40.0;
    float a = uActing.z * aPartA.z * (sin(w - aPartA.z * 1.5) * (0.7 + 0.3 * lifeLook(uTime * 0.3, seed * 11.0)) * awake + 0.5 * sin(aLife.x * 6.2831 - aPartA.z * 1.6) * walk);
    vec2 v = vec2(q.x, q.z - uJointA.w);
    lifeTurn(v, a);
    q.x = v.x;
    q.z = v.y + uJointA.w;
    lifeTurn(m.xz, a);
    q.y += aPartA.z * uBody.y * 0.05 * (lifeBreath(beat - 0.24) - 0.4) * deep;
  }

  // Head: rides the breath, looks about, sniffs or shakes now and then.
  float head = aPartA.y;
  if (head > 0.0) {
    float calmWalk = 1.0 - 0.55 * walk;
    float yaw = uActing.w * lifeLook(uTime * (0.3 + 0.16 * r1), seed * 91.0) * calmWalk * awake;
    float pitch = uBreath.w * (0.35 - nod) * deep + 0.1 * lifeLook(uTime * 0.37, seed * 77.0 + 5.0) * calmWalk * awake;
    float sniff = lifeEvent(uTime + seed * 9.0, 7.0 + 4.0 * r2, 1.7, 0.6, seed * 13.0);
    if (sniff >= 0.0) pitch += (0.42 + 0.05 * sin(sniff * 16.0)) * smoothstep(0.0, 0.5, sniff) * (1.0 - smoothstep(1.15, 1.7, sniff)) * calmWalk * awake;
    float shake = lifeEvent(uTime + seed * 5.0, 9.0 + 4.0 * r3, 0.8, 0.55, seed * 29.0);
    if (shake >= 0.0) yaw += 0.24 * sin(shake * 24.0) * sin(3.14159 * shake / 0.8) * awake;
    pitch += 0.06 * sin(step2 + 1.5) * walk + 0.4 * bite;
    vec3 v = vec3(q.x, q.y - uJointA.x, q.z - uJointA.y);
    lifeTurn(v.zy, -pitch * head);
    lifeTurn(v.zx, yaw * head);
    lifeTurn(v.xy, 0.25 * yaw * head);
    lifeTurn(m.zy, -pitch * head);
    lifeTurn(m.zx, yaw * head);
    q = v + vec3(0.0, uJointA.xy);
  }
  // Ears, crest and mane: a quick flick, then still.
  if (aPartA.w > 0.0) {
    float flick = lifeEvent(uTime + seed * 3.0, 2.6 + 2.0 * r1, 0.36, 0.7, seed * 61.0 + side);
    q.z -= aPartA.w * uBody.y * (0.03 * back * deep + (flick >= 0.0 ? 0.09 * sin(3.14159 * flick / 0.36) * awake : 0.0));
  }
  // Bite: shoulders drive forward from planted feet.
  q.z += bite * 0.2 * uBody.z * up;
  q.y -= bite * 0.05 * q.z * up;
  p = q / uBody.xyz;
  n = m * uBody.xyz;
}
`;
