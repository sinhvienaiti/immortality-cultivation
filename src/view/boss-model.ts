import * as THREE from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { BOSS_ASSETS, type BossAssetDef, type BossModelId } from "../content/boss-assets";
import { BOSSES } from "../content/data/boss";
import { SIM } from "../content/rules";
import type { BeastState, BossId, SimEvent } from "../content/types";
import { loadBeastGltf } from "./beast-models";
import type { CrowdInstance } from "./crowd";
import { deformSerpent, SerpentSpine } from "./serpent-spine";

export type BossClipState = "idle" | "walk" | "attack";
export const bossLocomotion = (speed: number): "idle" | "walk" => speed > 0.025 ? "walk" : "idle";

/** The existing bossAct telegraphs are the attack events; a reused slot never animates another serial. */
export function bossAttackFor(event: SimEvent, beast: BeastState): number | null {
  if (!beast.boss || !beast.alive || event.type !== "telegraph" || event.stage !== "start" || event.source?.serial !== beast.serial || event.source.slot !== beast.slot) return null;
  const act = BOSSES[beast.species as BossId]?.bossAct;
  if (!act || ![act.voXe, act.charge, act.summonCall, act.spit?.telegraph].includes(event.def)) return null;
  return Math.max(0, (event.strikeTick - event.tick) / SIM.tickHz);
}

/** CPU-sampled source poses: head forward peak / hands' low point (120 samples per clip).
 * The GLBs have no event markers. These view markers never trigger damage. */
/** Nine-Tails fan: ±40° spread, slight downward pitch, so the body reads at the play camera. */
export const TAIL_SPREAD_RAD = 1.3962634015954636;
export const TAIL_PITCH_RAD = 0.1;
const TAIL_LENGTH = 0.7;
const CONTACT: Readonly<Record<string, number>> = { m2m_bite: 0.5, Attack_Ground_Pound: 0.275 };

export class BossAnimator {
  readonly mixer: THREE.AnimationMixer;
  state: BossClipState = "idle";
  private readonly loops: Record<"idle" | "walk", THREE.AnimationAction | null>;
  private readonly shot: THREE.AnimationAction | null;
  private base: "idle" | "walk" = "idle";
  private current: THREE.AnimationAction | null;
  private delay = -1;
  private pendingRate = 1;
  private attacking = false;

  get attackRate(): number { return this.pendingRate; }

  constructor(private readonly model: THREE.Object3D, clips: readonly THREE.AnimationClip[], def: BossAssetDef) {
    this.mixer = new THREE.AnimationMixer(model);
    const find = (name: string | null): THREE.AnimationClip | undefined => clips.find((c) => name !== null && c.name === name);
    const idle = find(def.clips.idle) ?? find(def.clips.walk);
    const walk = find(def.clips.walk) ?? idle;
    const loop = (c: THREE.AnimationClip | undefined): THREE.AnimationAction | null => c ? this.mixer.clipAction(c.clone()).setLoop(THREE.LoopRepeat, Infinity) : null;
    // One shared clip (Xuanwu has no idle) keeps one action: a switch must not restart it at frame 0.
    const idleAction = loop(idle);
    this.loops = { idle: idleAction, walk: walk === idle ? idleAction : loop(walk) };
    const attack = find(def.clips.attack);
    this.shot = attack ? this.mixer.clipAction(attack.clone()).setLoop(THREE.LoopOnce, 1) : null;
    if (this.shot) this.shot.clampWhenFinished = true;
    this.current = this.loops.idle;
    this.current?.play();
    this.mixer.addEventListener("finished", this.finished);
    this.mixer.update(0);
  }

  private readonly finished = (event: THREE.AnimationMixerEventMap["finished"]): void => {
    if (event.action !== this.shot) return;
    this.attacking = false;
    this.transition(this.loops[this.base], 0.3);
    this.state = this.base;
  };

  private transition(next: THREE.AnimationAction | null, fade: number): void {
    if (next === this.current) return;
    const previous = this.current;
    this.current = next;
    if (next) {
      next.reset().setEffectiveWeight(1).play();
      if (previous) next.crossFadeFrom(previous, fade, false);
    } else previous?.fadeOut(fade);
  }

  move(speed: number): void {
    const next = bossLocomotion(speed);
    if (next === this.base) return;
    this.base = next;
    if (!this.attacking && this.delay < 0) { this.transition(this.loops[next], 0.25); this.state = next; }
  }

  attack(strikeInS: number): void {
    this.state = "attack";
    if (!this.shot) { this.delay = -1; return; }
    const contact = this.shot.getClip().duration * (CONTACT[this.shot.getClip().name] ?? 0.5);
    this.pendingRate = THREE.MathUtils.clamp(contact / Math.max(0.01, strikeInS), 0.7, 1.4);
    this.delay = Math.max(0, strikeInS - contact / this.pendingRate);
  }

  cancel(): void {
    this.delay = -1;
    this.attacking = false;
    this.transition(this.loops[this.base], 0.3);
    this.state = this.base;
  }

  update(dt: number): void {
    if (this.delay >= 0) {
      const wait = Math.min(dt, this.delay);
      this.mixer.update(wait);
      this.delay -= dt;
      if (this.delay <= 0) {
        const remainder = -this.delay;
        this.delay = -1;
        this.attacking = true;
        // Retriggering the same action also restarts it, without dropping its current blend weight.
        if (this.shot === this.current) this.shot?.reset().play();
        else this.transition(this.shot, 0.08);
        this.shot?.setEffectiveTimeScale(this.pendingRate);
        this.mixer.update(remainder);
      }
    } else this.mixer.update(dt);
    if (!this.shot && this.state === "attack") this.state = this.base;
  }

  dispose(): void {
    this.mixer.removeEventListener("finished", this.finished);
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model);
  }
}

export interface BossModel {
  readonly root: THREE.Group;
  readonly animator: BossAnimator;
  readonly heightM: number;
  readonly reachM: number;
  /** `def`: the telegraph that started the strike (a model may play a different move per telegraph); `toX`, `toZ`: its target (m). */
  attack(strikeInS: number, def?: string, toX?: number, toZ?: number, id?: number): void;
  cancel(): void;
  pose(instance: CrowdInstance, dt: number, speed: number): void;
  dispose(): void;
}

/** Same inverted, near-black hull and 1.8 px width as the crowd boss outline. */
function addOutlines(root: THREE.Object3D): (strength: number) => void {
  let strength = 1;
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
  for (const mesh of meshes) {
    const original = Array.isArray(mesh.material) ? mesh.material[0]! : mesh.material;
    const material = new THREE.MeshBasicMaterial({ color: "#15171c", side: THREE.BackSide, depthWrite: false });
    const width = { value: 0.001 };
    const viewport = new THREE.Vector2();
    material.onBeforeCompile = (shader, renderer) => {
      shader.vertexShader = shader.vertexShader.replace("#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )", "#if 1");
      // The serpent hull uses precisely the same deformation as its visible surface.
      original.onBeforeCompile(shader, renderer);
      shader.uniforms.uBossOutline = width;
      shader.vertexShader = "uniform float uBossOutline;\n" + shader.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>
vec3 bossOut = transformedNormal;
#ifdef FLIP_SIDED
bossOut = -bossOut;
#endif
mvPosition.xyz += normalize(bossOut) * length(mvPosition.xyz) * uBossOutline;
gl_Position = projectionMatrix * mvPosition;`);
    };
    material.customProgramCacheKey = () => "ic-boss-outline-531-" + original.customProgramCacheKey();
    const hull = mesh.clone(false);
    hull.name = "boss-outline";
    hull.material = material;
    hull.frustumCulled = false;
    hull.onBeforeRender = (renderer, _scene, camera) => {
      const size = renderer.getSize(viewport);
      const height = Math.max(1, size.y);
      const px = Math.max(1.5, 1.8 * height / 1080);
      width.value = px * 2 * Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov ?? 28) / 2) / height * strength;
    };
    mesh.parent!.add(hull);
  }
  return (value): void => { strength = value; };
}

function release(objects: readonly THREE.Object3D[], retained: readonly THREE.Material[] = []): void {
  const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>(retained), textures = new Set<THREE.Texture>(), skeletons = new Set<THREE.Skeleton>();
  for (const root of objects) root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) skeletons.add((mesh as THREE.SkinnedMesh).skeleton);
    geometries.add(mesh.geometry);
    const ownedMaterials = [...(Array.isArray(mesh.material) ? mesh.material : [mesh.material]), mesh.customDepthMaterial, mesh.customDistanceMaterial];
    for (const m of ownedMaterials) {
      if (!m) continue;
      materials.add(m);
    }
  });
  materials.forEach((m) => { for (const value of Object.values(m)) if (value instanceof THREE.Texture) textures.add(value); });
  skeletons.forEach((s) => s.dispose()); textures.forEach((t) => t.dispose()); materials.forEach((m) => m.dispose()); geometries.forEach((g) => g.dispose());
}

export async function loadBossModel(id: BossModelId, heightMm: number, load: (url: string) => Promise<GLTF> = loadBeastGltf): Promise<BossModel> {
  const def = BOSS_ASSETS[id];
  const files = await Promise.allSettled([def.url, ...(def.extraUrls ?? [])].map(load));
  const loaded = files.flatMap((r) => r.status === "fulfilled" ? [r.value] : []);
  const failed = files.find((r) => r.status === "rejected");
  if (failed?.status === "rejected") { release(loaded.map((g) => g.scene)); throw failed.reason; }
  const gltf = loaded[0]!;
  const source = gltf.scene;
  const retained: THREE.Material[] = [];
  for (const g of loaded) g.scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) retained.push(...(Array.isArray(mesh.material) ? mesh.material : [mesh.material]));
  });
  try {
    const root = new THREE.Group();
    root.name = "boss-model-" + id;
    root.visible = false;
    root.add(source);
    source.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(source);
    if (box.isEmpty() || box.max.y - box.min.y <= 0) throw new Error("Boss GLB has no visible body");
    const nativeHeight = box.max.y - box.min.y;
    const targetHeight = heightMm / 1000 * def.scale;
    let fit = targetHeight / nativeHeight;
    let spine: SerpentSpine | null = null;
    let deform: ReturnType<typeof deformSerpent> | null = null;
    let coil: SerpentSpine | null = null;
    let coilDeform: ReturnType<typeof deformSerpent> | null = null;
    const tails: THREE.Group[] = [];

    if (id === "ninetails") {
      const socket = source.getObjectByName("tail_1") ?? source.getObjectByName("hips");
      if (!socket) throw new Error("Nine-Tails GLB is missing tail_1 / hips");
      const mount = new THREE.Group();
      // Cancel the rest socket axes; subsequent bone motion still carries all nine tails.
      mount.quaternion.copy(socket.getWorldQuaternion(new THREE.Quaternion())).invert();
      socket.add(mount);
      const tailSource = loaded[1]!.scene;
      const tailBox = new THREE.Box3().setFromObject(tailSource);
      const k = nativeHeight * TAIL_LENGTH / (tailBox.max.x - tailBox.min.x);
      for (let i = 0; i < 9; i += 1) {
        const fan = new THREE.Group();
        fan.rotation.set(TAIL_PITCH_RAD, (i / 8 - 0.5) * TAIL_SPREAD_RAD, 0);
        const axis = new THREE.Group();
        axis.rotation.y = 1.5707963267948966;
        const tail = tailSource.clone(true);
        tail.scale.setScalar(k);
        tail.position.set(-tailBox.min.x * k, -tailBox.min.y * k, -(tailBox.min.z + tailBox.max.z) / 2 * k);
        axis.add(tail); fan.add(axis); mount.add(fan); tails.push(fan);
      }
      source.updateMatrixWorld(true);
      box.setFromObject(source);
      fit = targetHeight / (box.max.y - box.min.y);
    } else if (id === "zhulong") {
      spine = new SerpentSpine((box.max.x - box.min.x) * fit);
      deform = deformSerpent(source, spine);
      fit = 1;
    } else if (id === "xuanwu") {
      const shell = source.getObjectByName("body");
      if (!shell) throw new Error("Xuanwu GLB is missing body socket");
      const snake = loaded[1]!.scene;
      const snakeBox = new THREE.Box3().setFromObject(snake);
      const length = (box.max.x - box.min.x) * 1.8;
      coil = new SerpentSpine(length);
      const radius = length / (Math.PI * 2 * 1.3);
      const trail = Array.from({ length: 513 }, (_, i) => {
        const angle = (i / 512 - 1) * Math.PI * 2 * 2.6 - Math.PI / 2;
        return new THREE.Vector3(Math.sin(angle) * radius, 0, Math.cos(angle) * radius);
      });
      coil.setTrail(trail);
      coilDeform = deformSerpent(snake, coil);
      const mount = new THREE.Group();
      mount.position.set(0, box.max.y * 0.7, (box.min.z + box.max.z) / 2);
      shell.worldToLocal(mount.position);
      mount.quaternion.copy(shell.getWorldQuaternion(new THREE.Quaternion())).invert();
      shell.add(mount); mount.add(snake);
      const envelopeHeight = box.max.y * 0.7 + length * (snakeBox.max.y - snakeBox.min.y) / (snakeBox.max.x - snakeBox.min.x);
      fit = targetHeight / Math.max(nativeHeight, envelopeHeight - box.min.y);
    }
    if (!spine) {
      source.scale.multiplyScalar(fit);
      source.position.set(-(box.min.x + box.max.x) / 2 * fit, -box.min.y * fit, -(box.min.z + box.max.z) / 2 * fit);
      source.rotation.y += def.yawOffsetRad;
    }
    const animator = new BossAnimator(source, gltf.animations, def);
    const outline = addOutlines(source);
    let elapsed = 0;
    let followed = false;
    let pendingAttack: number | null = null;
    let died = false;
    // Include the original extra scenes so shared tail geometry and unused source materials are released once.
    const owned = [root, ...loaded.map((g) => g.scene)];
    const surfaces: { material: THREE.Material; opacity: number }[] = [];
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.name !== "boss-outline";
      mesh.receiveShadow = true;
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) if (!surfaces.some((s) => s.material === material)) surfaces.push({ material, opacity: material.opacity });
    });
    const reach = spine ? spine.length * 0.6 : Math.hypot(box.max.x - box.min.x, box.max.z - box.min.z) * fit / 2;
    const model: BossModel = {
      root, animator, heightM: targetHeight, reachM: reach,
      attack(seconds): void { animator.attack(seconds); pendingAttack = seconds; },
      cancel(): void { pendingAttack = null; animator.cancel(); spine?.cancel(); coil?.cancel(); },
      pose(instance, dt, speed): void {
        root.visible = true;
        root.position.set(instance.x + (instance.knockX ?? 0), instance.y + (instance.lift ?? 0), instance.z + (instance.knockZ ?? 0));
        root.rotation.y = instance.heading;
        root.scale.setScalar(instance.size ?? 1);
        outline(instance.outline ?? 1);
        elapsed += dt;
        animator.move(speed); animator.update(dt);
        if (spine && deform) {
          const half = spine.length / 2;
          if (dt > 0 || !followed) {
            spine.follow(instance.x + Math.sin(instance.heading) * half, instance.z + Math.cos(instance.heading) * half, instance.heading);
            followed = true;
          }
          if (pendingAttack !== null) spine.attack(pendingAttack);
          spine.update(dt);
          deform.update(root.position.x, root.position.z, instance.heading);
        }
        if (coil && coilDeform) { if (pendingAttack !== null) coil.attack(pendingAttack); coil.update(dt); coilDeform.update(0, 0, 0); }
        pendingAttack = null;
        tails.forEach((tail, i) => { tail.rotation.y = (i / 8 - 0.5) * TAIL_SPREAD_RAD + Math.sin(elapsed * 1.4 + i * 0.7) * 0.10471975511965977; });
        const dissolve = instance.dissolve ?? 0;
        if (dissolve > 0 || died) {
          died = true;
          for (const { material, opacity } of surfaces) {
            if (!material.transparent) { material.transparent = true; material.needsUpdate = true; }
            material.opacity = opacity * (1 - dissolve);
          }
        }
      },
      dispose(): void { animator.dispose(); root.removeFromParent(); release(owned, retained); },
    };
    return model;
  } catch (error) { release(loaded.map((g) => g.scene), retained); throw error; }
}
