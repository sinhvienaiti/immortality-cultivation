// Source: games/.wt-ic-lab-all/src/lab/caster.ts @deb5902+worktree-2026-12-16 (adapted: the A3 profile of src/lab/hero-select.ts only; the game's model, materials and sword (sword_float moved onto spine_03); the sim owns the position (follow mode); gait clips Walk/Jog retargeted from Mesh2Motion like the lab's Lam; no rim flash, after-images, hand grips, sword stance, pose probe or checks)
/**
 * The player's A3 on the lab's Animator (src/view/anim/, owner 16/12/2026: "the cat in the lab moves beautifully, why
 * is this character ugly"). Clips resampled to 60 fps; inertialized transitions; the wind-up follows the typed word and
 * the strike runs on to its release; the slot gestures (anim/gestures.ts) act over the A3 clip of each slot (the A3
 * profile's `slotClips`); idle breathing, look-at, recoil, foot locking with two-bone IK and the settle step. A3 has no
 * walk clip, so Mesh2Motion's Walk and Jog (CC0) are retargeted onto it at load (the lab does this for Lam);
 * the Animator matches their stride to the drawn speed. Without that file the body stands in Idle while it moves, as
 * in the lab. View only: nothing here touches the sim.
 */
import * as THREE from "three";
import { HERO_ASSETS } from "../../content/hero-assets";
import { loadGameModel as loadModel } from "../game-assets";
import { waitForSword } from "../sword-load";
import { prepareModelMaps } from "../model-maps";
import { Animator, type AnimatorClip, type ClipKey } from "./animator";
import { resampleClip } from "./resample";
import { retargetClip } from "./retarget";
import { ClipSampler, Rig } from "./rig";

/** Mesh2Motion gait clips for A3 (scripts/copy-a3-gait-clips.mjs). */
export const A3_GAIT_URL = "/assets/immortality-cultivation/hero/anim/a3-gait.glb";

/** The lab's A3 profile (hero-select.ts `A3`): clip key → clip name. */
const A3_CLIPS: Partial<Record<ClipKey, string>> = {
  idle: "A3_Idle",
  attack: "A3_P4",
  skill1: "A3_K1",
  thrust: "A3_K2",
  skill2: "A3_P5",
  g6: "A3_P6",
  g7: "A3_P7",
  ult: "A3_P8",
  g9: "A3_P9",
  g10: "A3_P10",
  starCast: "A3_F",
};
/** Gait clip key → Mesh2Motion clip (the lab's HUMAN profile names). */
const A3_GAITS: Partial<Record<ClipKey, string>> = { walk: "Walk", jog: "Jog" };
/** The lab's A3 `slotClips` (slot → clip key); an unknown slot plays Attack (A3_P4). */
export const A3_SLOT_CLIPS: Readonly<Record<string, ClipKey>> = {
  auto: "g7",
  k1: "skill1",
  k2: "thrust",
  guard: "skill2",
  k4: "g6",
  k5: "ult",
  k7: "g10",
  k8: "g9",
  starF: "starCast",
  k9: "attack",
};
const LOOPS: ReadonlySet<ClipKey> = new Set<ClipKey>(["idle", "run", "walk", "jog", "strafeL", "strafeR", "back", "dash"]);
const STRIKES: readonly ClipKey[] = ["attack", "thrust", "skill1", "skill2", "ult", "k1Strike", "starCast", "g6", "g7", "g9", "g10"];
/** Palm sockets (the lab's HUMAN profile, inherited by A3). */
const SOCKETS = [
  { name: "FX_HAND_R", bone: "hand_r", at: [0, 0.085, -0.012] },
  { name: "FX_HAND_L", bone: "hand_l", at: [0, 0.085, -0.012] },
] as const;

export function a3SlotClip(slot: string): ClipKey {
  return A3_SLOT_CLIPS[slot] ?? "attack";
}

/** A strike clip's release (s): the faster hand's speed peak (root frame, 60 Hz), away from the first and last tenth. */
function measureRelease(clip: THREE.AnimationClip, rig: Rig, root: THREE.Object3D): number {
  const sampler = new ClipSampler(clip, rig);
  const q = new Float32Array(rig.count * 4);
  const p = new Float32Array(rig.count * 3);
  const hands = [rig.bone("hand_r"), rig.bone("hand_l")];
  const prev = [new THREE.Vector3(), new THREE.Vector3()];
  const v = new THREE.Vector3();
  const n = Math.max(2, Math.round(clip.duration * 60));
  let best = 0;
  let bestT = clip.duration * 0.4;
  for (let k = 0; k <= n; k += 1) {
    const t = (k / n) * clip.duration;
    rig.restPose(q, p);
    sampler.sample(t, q, p);
    rig.writePose(q, p);
    root.updateMatrixWorld(true);
    for (let i = 0; i < 2; i += 1) {
      const hand = hands[i];
      if (!hand) continue;
      root.worldToLocal(hand.getWorldPosition(v));
      const speed = k > 0 ? v.distanceTo(prev[i]!) * 60 : 0;
      prev[i]!.copy(v);
      if (k > n * 0.1 && k < n * 0.9 && speed > best) {
        best = speed;
        bestT = t;
      }
    }
  }
  rig.writePose(rig.restQ, rig.restP);
  root.updateMatrixWorld(true);
  return Math.round(bestT * 1000) / 1000;
}

/** Update cost samples (ms, ring of 600) for the perf check: `heroAnimCost()`. */
const COST = new Float32Array(600);
let costN = 0;
export function heroAnimCost(): { n: number; p50: number; p95: number; max: number } {
  const n = Math.min(costN, COST.length);
  const list = Array.from(COST.subarray(0, n)).sort((a, b) => a - b);
  const at = (q: number): number => (n > 0 ? list[Math.min(n - 1, Math.floor(q * n))]! : 0);
  return { n: costN, p50: at(0.5), p95: at(0.95), max: n > 0 ? list[n - 1]! : 0 };
}

function disposeTree(root: THREE.Object3D): void {
  const textures = new Set<THREE.Texture>();
  root.traverse((node) => {
    const mesh = node as THREE.SkinnedMesh;
    if (!mesh.isMesh) return;
    if (mesh.isSkinnedMesh) mesh.skeleton.dispose();
    mesh.geometry.dispose();
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value);
      material.dispose();
    }
  });
  for (const texture of textures) texture.dispose();
}

function disposeSword(sword: { scene: THREE.Object3D }): void {
  disposeTree(sword.scene);
}

export class HeroA3Animator {
  /** The Animator's root, named "hero-a3" (boss shoves find it): position and yaw are written by the Animator. */
  readonly root: THREE.Group;
  /** The scaled model under the root, front −z (the Animator's convention); the down pose tilts it. */
  readonly model: THREE.Group;
  readonly anim: Animator;
  /** Floor offset of the model (m). */
  readonly floorY: number;
  /** The gait clips loaded (false: the body stands in Idle while it moves, as in the lab). */
  readonly gaits: boolean;
  private readonly swordMixer: THREE.AnimationMixer | null;
  private sword: SwordFollow | null = null;
  private placed = false;

  private constructor(root: THREE.Group, model: THREE.Group, anim: Animator, floorY: number, gaits: boolean, swordMixer: THREE.AnimationMixer | null) {
    this.root = root;
    this.model = model;
    this.anim = anim;
    this.floorY = floorY;
    this.gaits = gaits;
    this.swordMixer = swordMixer;
  }

  static async load(heightM: number, signal?: AbortSignal): Promise<HeroA3Animator> {
    const [gltf, gait] = await Promise.all([loadModel(HERO_ASSETS.model), loadModel(A3_GAIT_URL).catch(() => null)]);
    await prepareModelMaps(gltf.scene, HERO_ASSETS.model, "hero");
    const hero = HeroA3Animator.build(gltf.scene, gltf.animations, gait, heightM);
    try {
      await hero.mountSword(signal);
    } catch {
      console.info("A3: optional sword unavailable; keeping the authored sword.");
    }
    return hero;
  }

  /** The lab's load steps on the game's model (caster.ts `load`, A3 profile). */
  private static build(
    scene: THREE.Object3D,
    animations: readonly THREE.AnimationClip[],
    gait: { scene: THREE.Object3D; animations: THREE.AnimationClip[] } | null,
    heightM: number,
  ): HeroA3Animator {
    // A +z model is wrapped in a half turn, so the Animator and its layers see the −z front they assume.
    const wrap = new THREE.Group();
    wrap.name = "heroFront";
    wrap.add(scene);
    scene.rotation.y = Math.PI;
    wrap.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(wrap);
    const h = box.max.y - box.min.y;
    if (!Number.isFinite(h) || h <= 0) {
      disposeTree(scene);
      if (gait) disposeTree(gait.scene);
      throw new Error("A3 has no measurable body");
    }
    const s = heightM / h;
    wrap.scale.setScalar(s);
    const floorY = -box.min.y * s;
    wrap.position.y = floorY;
    scene.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.frustumCulled = false;
    });
    for (const sk of SOCKETS) {
      const bone = wrap.getObjectByName(sk.bone);
      if (!bone || wrap.getObjectByName(sk.name)) continue;
      const socket = new THREE.Object3D();
      socket.name = sk.name;
      socket.position.set(sk.at[0], sk.at[1], sk.at[2]);
      bone.add(socket);
    }
    // sword_float hangs from the armature object, not a bone: it stood still at the bind place while the body ran and
    // leant. It follows the upper spine's position, upright and a little behind (SwordFollow); the idle bob is not played.
    wrap.updateMatrixWorld(true);
    const follow = SwordFollow.of(wrap);
    const root = new THREE.Group();
    root.name = "hero-a3";
    root.add(wrap);
    root.updateMatrixWorld(true);

    const named = (name: string | undefined): THREE.AnimationClip | undefined => (name === undefined ? undefined : animations.find((a) => a.name === name));
    const clips: AnimatorClip[] = [];
    for (const key of Object.keys(A3_CLIPS) as ClipKey[]) {
      const src = named(A3_CLIPS[key]);
      if (!src) continue;
      const loop = LOOPS.has(key);
      clips.push({ key, clip: resampleClip(src, loop), loop });
    }
    const rig = new Rig(wrap);
    let gaits = false;
    if (gait) {
      // Retargeted onto A3 (bones outside the source keep Idle's frame 0), loops closed (the lab's Lam path).
      const fillQ = new Float32Array(rig.count * 4);
      const fillP = new Float32Array(rig.count * 3);
      rig.restPose(fillQ, fillP);
      const idle = named(A3_CLIPS.idle);
      if (idle) new ClipSampler(idle, rig).sample(0, fillQ, fillP);
      const srcRig = new Rig(gait.scene);
      for (const key of Object.keys(A3_GAITS) as ClipKey[]) {
        const clip = gait.animations.find((a) => a.name === A3_GAITS[key]);
        if (!clip) continue;
        clips.push({ key, clip: retargetClip(srcRig, clip, rig, { fill: fillQ, loop: true, name: "M2M_" + clip.name }), loop: true });
        gaits = true;
      }
      rig.writePose(rig.restQ, rig.restP);
      disposeTree(gait.scene);
    }
    for (const c of clips) if (STRIKES.includes(c.key)) c.release = measureRelease(c.clip, rig, root);
    const anim = new Animator(wrap, root, clips);
    const hero = new HeroA3Animator(root, wrap, anim, floorY, gaits, follow ? null : swordMixer(scene, named(A3_CLIPS.idle)));
    hero.sword = follow;
    return hero;
  }

  /** The game's sword on the sword_float socket (hero-a3.ts grip: half a turn about +y). */
  private async mountSword(signal?: AbortSignal): Promise<void> {
    const socket = this.model.getObjectByName("sword_float");
    if (!socket || signal?.aborted) return;
    const sword = await waitForSword(loadModel(HERO_ASSETS.sword), signal, disposeSword);
    if (!sword) return;
    await prepareModelMaps(sword.scene, HERO_ASSETS.sword, "hero");
    if (signal?.aborted) { disposeSword(sword); return; }
    const grip = new THREE.Group();
    grip.name = "a3-sword-grip";
    grip.rotation.y = Math.PI;
    grip.add(sword.scene);
    socket.add(grip);
    this.model.traverse((node) => {
      if ((node as THREE.Mesh).isMesh && node.name.startsWith("placeholder_")) node.visible = false;
    });
  }

  /** Puts the body at (x, z) facing (fx, fz), Idle, everything settled. */
  place(x: number, z: number, fx: number, fz: number): void {
    this.anim.place(x, z, fx, fz);
    this.placed = true;
    this.sword?.reset();
  }

  /** This frame's drawn position (m); the first call places the body. */
  follow(x: number, z: number, fx: number, fz: number): void {
    const loco = this.anim.loco;
    // First frame, or a jump (respawn, a new wave): placed there at once, the feet settled under the body.
    if (!this.placed || (x - loco.x) * (x - loco.x) + (z - loco.z) * (z - loco.z) > 9) this.place(x, z, fx, fz);
    loco.follow(x, z);
  }

  /** Turns towards (fx, fz) (standing past 60°: a turn in place, the feet stepping). */
  face(fx: number, fz: number): void {
    this.anim.face(fx, fz);
  }

  /** A key of a typed word on `slot` (progress 0…1, `keysLeft` still to type) aimed at (tx, tz). */
  charge(slot: string, progress: number, tx: number, tz: number, keysLeft: number, clip: ClipKey = a3SlotClip(slot)): void {
    if (slot === "dash") this.anim.charge("dash", "dash", progress, keysLeft, tx, tz);
    else this.anim.charge(slot, clip, progress, keysLeft, tx, tz);
  }

  /** The cast's release on this frame, aimed at (tx, tz): the strike runs on from just before the hand's peak. */
  release(slot: string, tx: number, tz: number, clip: ClipKey = a3SlotClip(slot)): void {
    if (slot === "dash") return;
    this.anim.release(slot, clip, tx, tz, true);
  }

  cancelCharge(): void {
    this.anim.cancelCharge();
  }

  /** Charging or striking (an automatic attack waits for it). */
  get busy(): boolean {
    const state = this.anim.state;
    if (state === "charge") return true;
    return state === "strike" && this.anim.acting.stage !== "recover" && this.anim.acting.stage !== "done";
  }

  /** The move charging or striking now ("" none). */
  get move(): string {
    return this.anim.acting.moveId ?? "";
  }

  get yaw(): number {
    return this.anim.loco.yaw;
  }

  update(dt: number): void {
    const t0 = performance.now();
    // A long frame (tab hidden, hitch) advances the springs by at most 1/20 s.
    this.anim.update(dt > 0.05 ? 0.05 : dt);
    this.swordMixer?.update(dt);
    this.sword?.update(dt);
    COST[costN % COST.length] = performance.now() - t0;
    costN += 1;
  }

  dispose(): void {
    this.swordMixer?.stopAllAction();
    this.root.removeFromParent();
    disposeTree(this.model);
  }
}

/** The sword_float bob of the A3 idle clip, kept on a mixer of its own (the Animator writes bones only). */
function swordMixer(scene: THREE.Object3D, idle: THREE.AnimationClip | undefined): THREE.AnimationMixer | null {
  if (!idle) return null;
  const tracks = idle.tracks.filter((t) => t.name.startsWith("sword_float."));
  if (tracks.length === 0 || !scene.getObjectByName("sword_float")) return null;
  const mixer = new THREE.AnimationMixer(scene);
  const action = mixer.clipAction(new THREE.AnimationClip("A3_SwordBob", idle.duration, tracks));
  action.setLoop(THREE.LoopRepeat, Number.POSITIVE_INFINITY);
  action.play();
  return mixer;
}

const _sv = new THREE.Vector3();

/** The floating sword keeps its bind offset from the upper spine (position only, upright), on a short lag. */
class SwordFollow {
  private readonly rest: THREE.Vector3;
  private readonly chestRest: THREE.Vector3;
  private readonly at = new THREE.Vector3();
  private fresh = true;

  private constructor(private readonly sword: THREE.Object3D, private readonly chest: THREE.Object3D) {
    this.rest = sword.position.clone();
    this.chestRest = this.chestLocal(new THREE.Vector3());
  }

  /** Needs fresh world matrices at bind. */
  static of(model: THREE.Object3D): SwordFollow | null {
    const sword = model.getObjectByName("sword_float");
    const chest = model.getObjectByName("spine_03");
    return sword?.parent && chest ? new SwordFollow(sword, chest) : null;
  }

  private chestLocal(out: THREE.Vector3): THREE.Vector3 {
    return this.sword.parent!.worldToLocal(this.chest.getWorldPosition(out));
  }

  reset(): void {
    this.fresh = true;
  }

  /** After the Animator (fresh world matrices). */
  update(dt: number): void {
    const goal = this.chestLocal(_sv).sub(this.chestRest).add(this.rest);
    if (this.fresh) {
      this.at.copy(goal);
      this.fresh = false;
    } else this.at.lerp(goal, 1 - Math.exp(-dt / 0.07));
    this.sword.position.copy(this.at);
  }
}
