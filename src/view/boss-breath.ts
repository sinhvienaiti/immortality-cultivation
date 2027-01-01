/**
 * A living body over a rigged king's clips (owner 23/12: the bosses stood "cứng
 * đờ người"). The authored Idle moves the chest of a 13 m Taotie by 9 cm, about
 * two pixels at the play camera, so this layer adds, after the mixer and before
 * the draw:
 *
 * - a slow heavy breath (quicker in, slower out, a short pause): the spine
 *   lifts the chest, the shoulders and neck follow, the head last; the ribs
 *   swell in the vertex shader by their skin weight (the outline hull shares
 *   it); the pelvis settles as the breath leaves;
 * - slow looks, a weight shift, the tail trailing behind;
 * - paws held exactly where the clip put them (two-bone IK), so nothing slides.
 *
 * Bones go back to the clip's own pose before the mixer runs again (`restore`):
 * three writes a bone only when its mixed value changes, so a constant track
 * would otherwise keep last frame's layer. Nothing allocates per frame.
 */
import * as THREE from "three";

export interface BreathRig {
  readonly pelvis: string;
  /** From the hips to the shoulders; each takes its share of the lift. */
  readonly spine: readonly string[];
  readonly neck: string;
  readonly head: string;
  readonly jaw: string;
  readonly tail: readonly string[];
  /** Upper, lower, end (the planted joint). */
  readonly limbs: readonly (readonly [string, string, string])[];
  /** Skin-weight share of the rib swell per bone. */
  readonly ribs: Readonly<Record<string, number>>;
  /** Seconds a cycle; body heights the pelvis moves. */
  readonly breathS: number;
}

export const TAOTIE_BREATH: BreathRig = {
  pelvis: "pelvis", spine: ["spine_01", "spine_02", "spine_03"], neck: "neck_01", head: "head", jaw: "jaw",
  tail: ["tail_01", "tail_02", "tail_03"],
  limbs: [["upperarm_l", "lowerarm_l", "hand_l"], ["upperarm_r", "lowerarm_r", "hand_r"], ["thigh_l", "calf_l", "foot_l"], ["thigh_r", "calf_r", "foot_r"]],
  ribs: { spine_01: 0.8, spine_02: 1, spine_03: 0.8, clavicle_l: 0.5, clavicle_r: 0.5 },
  breathS: 4.8,
};

/** One breath, 0 → 1 → 0, for a cycle position: in over 38 %, out over 48 %, then a pause. */
export function breathCurve(cycle: number): number {
  const c = cycle - Math.floor(cycle);
  return smooth(c / 0.38) * (1 - smooth((c - 0.42) / 0.48));
}
const smooth = (t: number): number => { const x = t < 0 ? 0 : t > 1 ? 1 : t; return x * x * (3 - 2 * x); };
const hash = (n: number): number => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
/** Holds a direction in [−1, 1], then eases to the next in `turn` of the period. */
function look(t: number, seed: number, turn: number): number {
  const i = Math.floor(t), a = hash(i + seed), b = hash(i + 1 + seed);
  return (a + (b - a) * smooth((t - i) / turn)) * 2 - 1;
}

const isUnder = (o: THREE.Object3D, root: THREE.Object3D): boolean => {
  for (let p = o.parent; p !== null; p = p.parent) if (p === root) return true;
  return false;
};

export interface BossBreath {
  /** Puts back the clip's pose; call before the mixer or the animator touches the bones. */
  restore(): void;
  /** `seconds` view time, `effort` 0 none … 1 at rest … 1.5 gathering a strike, `calm` the reduced-motion share. */
  apply(seconds: number, dt: number, effort: number, calm: number): void;
}

/** The breath of `source` (its bones by name); null when the rig lacks one. `heightM`: the drawn body height. */
export function createBossBreath(source: THREE.Object3D, rig: BreathRig): BossBreath | null {
  const bone = (name: string): THREE.Object3D | undefined => source.getObjectByName(name);
  const named = [rig.pelvis, ...rig.spine, rig.neck, rig.head, rig.jaw, ...rig.tail, ...rig.limbs.flat()];
  const bones = named.map(bone);
  if (bones.some((b) => b === undefined)) return null;
  const all = bones as THREE.Object3D[];
  const by = new Map(named.map((n, i) => [n, all[i]!]));
  const get = (name: string): THREE.Object3D => by.get(name)!;
  const pelvis = get(rig.pelvis), spine = rig.spine.map(get), neck = get(rig.neck), head = get(rig.head), jaw = get(rig.jaw), tail = rig.tail.map(get);
  const limbs = rig.limbs.map(([a, b, c]) => ({ a: get(a), b: get(b), c: get(c), fore: isUnder(get(a), spine[0]!), at: new THREE.Vector3(), turn: new THREE.Quaternion() }));
  source.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(source);
  const nativeH = Math.max(1e-6, box.max.y - box.min.y) / source.getWorldScale(new THREE.Vector3()).y;

  // Ribs: a stretch from the spine axis by skin weight, so seams and hard edges stay closed.
  const swell = { value: 0 };
  const spineY = { value: 0 };
  let ribs = "";
  source.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh || ribs !== "") return;
    for (const [name, share] of Object.entries(rig.ribs)) {
      const index = mesh.skeleton.bones.findIndex((b) => b.name === name);
      if (index >= 0) ribs += `lifeRib += dot(skinWeight, 1.0 - step(0.5, abs(skinIndex - ${index.toFixed(1)}))) * ${share.toFixed(2)};\n`;
    }
    const first = mesh.skeleton.bones.findIndex((b) => b.name === rig.spine[0]);
    // The spine's height in the mesh's own space at bind.
    spineY.value = new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(mesh.skeleton.boneInverses[first]!).invert()).applyMatrix4(mesh.bindMatrixInverse).y;
  });
  const seen = new Set<THREE.Material>();
  source.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (seen.has(material)) continue;
      seen.add(material);
      const before = material.onBeforeCompile, key = material.customProgramCacheKey();
      material.onBeforeCompile = (shader, renderer) => {
        before.call(material, shader, renderer);
        shader.uniforms.uLifeSwell = swell;
        shader.uniforms.uLifeSpineY = spineY;
        shader.vertexShader = "uniform float uLifeSwell;\nuniform float uLifeSpineY;\n" + shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
float lifeRib = 0.0;
${ribs}transformed.x *= 1.0 + uLifeSwell * lifeRib;
transformed.y += (transformed.y - uLifeSpineY) * uLifeSwell * 0.45 * lifeRib;`);
      };
      material.customProgramCacheKey = () => key + "-breath-ribs";
      material.needsUpdate = true;
    }
  });

  const saved = all.map((b) => ({ q: b.quaternion.clone(), p: b.position.clone() }));
  let layered = false;
  let effortNow = 1;
  const parentQ = new THREE.Quaternion(), turnQ = new THREE.Quaternion(), bodyQ = new THREE.Quaternion(), endQ = new THREE.Quaternion();
  const right = new THREE.Vector3(), up = new THREE.Vector3(), fore = new THREE.Vector3();
  const pa = new THREE.Vector3(), pb = new THREE.Vector3(), pc = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), axis = new THREE.Vector3();

  /** Turns `b` by the world rotation `q` about its own joint, then refreshes its matrix. */
  const turnWorld = (b: THREE.Object3D, q: THREE.Quaternion): void => {
    b.parent!.getWorldQuaternion(parentQ);
    // local' = parent⁻¹ · q · parent · local
    b.quaternion.premultiply(parentQ);
    b.quaternion.premultiply(q);
    b.quaternion.premultiply(parentQ.invert());
    b.updateWorldMatrix(false, false);
  };
  const bend = (b: THREE.Object3D, pitch: number, yaw: number, roll: number): void => {
    b.updateWorldMatrix(false, false);
    turnQ.setFromAxisAngle(right, pitch);
    turnWorld(b, turnQ);
    if (yaw !== 0) turnWorld(b, turnQ.setFromAxisAngle(up, yaw));
    if (roll !== 0) turnWorld(b, turnQ.setFromAxisAngle(fore, roll));
  };
  /** Metres a front limb would have to stretch to stay on its paw's spot (≤ 0: it reaches). */
  const short = (limb: (typeof limbs)[number]): number => {
    limb.a.updateWorldMatrix(true, false);
    limb.b.updateWorldMatrix(false, false);
    limb.c.updateWorldMatrix(false, false);
    pa.setFromMatrixPosition(limb.a.matrixWorld);
    pb.setFromMatrixPosition(limb.b.matrixWorld);
    pc.setFromMatrixPosition(limb.c.matrixWorld);
    return pa.distanceTo(limb.at) - (pa.distanceTo(pb) + pb.distanceTo(pc)) * 0.998;
  };
  /** Bends the middle joint and swings the upper one so the end joint is back at `at`, turned as the clip had it. */
  const plant = (limb: (typeof limbs)[number]): void => {
    const { a, b, c, at, turn } = limb;
    a.updateWorldMatrix(true, false);
    b.updateWorldMatrix(false, false);
    c.updateWorldMatrix(false, false);
    pa.setFromMatrixPosition(a.matrixWorld);
    pb.setFromMatrixPosition(b.matrixWorld);
    pc.setFromMatrixPosition(c.matrixWorld);
    const ab = pa.distanceTo(pb), bc = pb.distanceTo(pc);
    const reach = Math.min(Math.max(pa.distanceTo(at), Math.abs(ab - bc) + 1e-4), (ab + bc) * 0.9995);
    const cosWant = (ab * ab + bc * bc - reach * reach) / (2 * ab * bc);
    v1.subVectors(pa, pb).normalize();
    v2.subVectors(pc, pb).normalize();
    const cosNow = v1.dot(v2);
    axis.crossVectors(v1, v2);
    if (axis.lengthSq() > 1e-8) {
      axis.normalize();
      turnWorld(b, turnQ.setFromAxisAngle(axis, Math.acos(Math.min(1, Math.max(-1, cosWant))) - Math.acos(Math.min(1, Math.max(-1, cosNow)))));
    }
    c.updateWorldMatrix(false, false);
    pc.setFromMatrixPosition(c.matrixWorld);
    v1.subVectors(pc, pa).normalize();
    v2.subVectors(at, pa).normalize();
    turnWorld(a, turnQ.setFromUnitVectors(v1, v2));
    b.updateWorldMatrix(false, false);
    b.getWorldQuaternion(endQ);
    c.quaternion.copy(endQ.invert()).multiply(turn);
    c.updateWorldMatrix(false, false);
  };

  return {
    restore(): void {
      if (!layered) return;
      layered = false;
      for (let i = 0; i < all.length; i += 1) {
        all[i]!.quaternion.copy(saved[i]!.q);
        all[i]!.position.copy(saved[i]!.p);
      }
    },
    apply(seconds, dt, effort, calm): void {
      effortNow += (effort - effortNow) * (1 - Math.exp(-Math.max(0, dt) / 0.35));
      for (let i = 0; i < all.length; i += 1) {
        saved[i]!.q.copy(all[i]!.quaternion);
        saved[i]!.p.copy(all[i]!.position);
      }
      layered = true;
      source.updateWorldMatrix(true, true);
      for (const limb of limbs) {
        limb.at.setFromMatrixPosition(limb.c.matrixWorld);
        limb.c.getWorldQuaternion(limb.turn);
      }
      source.getWorldQuaternion(bodyQ);
      right.set(1, 0, 0).applyQuaternion(bodyQ);
      up.set(0, 1, 0).applyQuaternion(bodyQ);
      fore.set(0, 0, 1).applyQuaternion(bodyQ);
      const k = effortNow * calm;
      const cycle = seconds / rig.breathS;
      // No two breaths alike.
      const n = Math.floor(cycle), deep = k * (0.85 + 0.3 * hash(n + 5));
      const chest = breathCurve(cycle) * deep, shoulders = breathCurve(cycle - 0.06) * deep;
      const headB = breathCurve(cycle - 0.14) * deep, tailB = breathCurve(cycle - 0.2) * deep;
      swell.value = 0.08 * chest;
      const rest = Math.min(1, k);
      const shift = look(seconds / 7.3, 3, 0.35) * rest, yaw = look(seconds / 5.2, 11, 0.3) * rest, tilt = look(seconds / 6.7, 23, 0.35) * rest;
      // Hips: sink a little as the breath leaves, and lean onto one side now and then (parent space is the model's).
      pelvis.position.y += nativeH * (0.012 * tailB - 0.006 * k);
      pelvis.position.x += nativeH * 0.012 * shift;
      pelvis.updateWorldMatrix(false, false);
      bend(pelvis, 0.01 * chest, 0, -0.018 * shift);
      const share = 1 / spine.length;
      for (const s of spine) bend(s, -0.1 * share * shoulders, 0.03 * share * yaw, 0);
      bend(neck, 0.05 * k - 0.1 * headB, 0.12 * yaw, 0);
      bend(head, 0.05 * k - 0.1 * headB + 0.05 * tilt, 0.16 * yaw, 0.07 * tilt);
      bend(jaw, 0.1 * breathCurve(cycle - 0.42) * deep, 0, 0);
      for (let i = 0; i < tail.length; i += 1) {
        const lag = i * 0.75;
        bend(tail[i]!, -0.05 * tailB, (0.09 + 0.05 * i) * Math.sin(seconds * 1.25 - lag) * rest + 0.05 * Math.sin(seconds * 0.47 - lag * 0.5) * rest, 0);
      }
      // A chest lifted past the arms' reach would pull the paws off the ground: it comes down by what is missing.
      for (let pass = 0; pass < 2; pass += 1) {
        let over = 0;
        for (const limb of limbs) if (limb.fore) over = Math.max(over, short(limb));
        if (over <= 0) break;
        v1.setFromMatrixPosition(spine[0]!.matrixWorld);
        bend(spine[0]!, over / Math.max(1e-3, pa.sub(v1).dot(fore)), 0, 0);
        source.updateWorldMatrix(false, true);
      }
      for (const limb of limbs) plant(limb);
    },
  };
}
