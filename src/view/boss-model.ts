import { prepareModelMaps } from "./model-maps";
import * as THREE from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { BOSS_ASSETS, type BossAssetDef, type BossModelId } from "../content/boss-assets";
import { loadBeastGltf } from "./beast-models";
import { backstage } from "./backstage";
import { loadBossGltf } from "./boss-load";
import type { CrowdInstance } from "./crowd";
import { TAOTIE_BREATH, createBossBreath } from "./boss-breath";
import { LIFE_REDUCED } from "./beast-life";
import { deformSerpent, SerpentSpine } from "./serpent-spine";

export type BossClipState = "idle" | "walk" | "attack";
export const bossLocomotion = (speed: number): "idle" | "walk" => speed > 0.025 ? "walk" : "idle";
export { bossAttackFor } from "./boss-attack";

/** CPU-sampled source poses: head forward peak / hands' low point (120 samples per clip).
 * The GLBs have no event markers. These view markers never trigger damage. */
/** Nine-Tails fan: ±40° spread, slight downward pitch, so the body reads at the play camera. */
export const TAIL_SPREAD_RAD = 1.3962634015954636;
export const TAIL_PITCH_RAD = 0.1;
const TAIL_LENGTH = 0.7;
const CONTACT: Readonly<Record<string, number>> = { m2m_bite: 0.5, Attack_Ground_Pound: 0.275 };

type ClipMetadata = Record<string, { events?: Record<string, number> }>;
/** GLTFLoader r170 keeps scene extras, but drops animation extras. */
export function bossClipMetadata(model: THREE.Object3D): ClipMetadata {
  const raw: unknown = model.userData.anim;
  if (!raw) return {};
  try { return (typeof raw === "string" ? JSON.parse(raw) : raw) as ClipMetadata; }
  catch { return {}; }
}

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
  private readonly shots = new Map<string, THREE.AnimationAction>();
  private readonly metadata: ClipMetadata;
  private readonly attackDefs: BossAssetDef["attacks"];
  private keyed: { def: string; action: THREE.AnimationAction; windup: number; release: number; waiting: boolean } | null = null;
  private readonly markers: string[] = [];
  private readonly roarAction: THREE.AnimationAction | null;
  private readonly hitAction: THREE.AnimationAction | null;
  private readonly deathAction: THREE.AnimationAction | null;
  private dead = false;
  private hitAge = Infinity;
  private readonly locomotion: BossAssetDef["locomotion"];
  private walkRate = 1;
  private walkStarted = false;

  get clipName(): string | null { return this.current?.getClip().name ?? null; }
  get clipTime(): number { return this.current?.time ?? 0; }
  get waitingForStrike(): boolean { return this.keyed?.waiting ?? false; }
  takeMarkers(): string[] { return this.markers.splice(0); }

  get attackRate(): number { return this.pendingRate; }

  constructor(private readonly model: THREE.Object3D, clips: readonly THREE.AnimationClip[], def: BossAssetDef) {
    this.mixer = new THREE.AnimationMixer(model);
    this.metadata = bossClipMetadata(model);
    this.attackDefs = def.attacks;
    this.locomotion = def.locomotion;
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
    const once = (name: string | undefined): THREE.AnimationAction | null => {
      const clip = name ? find(name) : undefined;
      if (!clip) return null;
      const action = this.mixer.clipAction(clip.clone()).setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true; return action;
    };
    for (const [key, move] of Object.entries(def.attacks ?? {})) {
      const action = once(move.clip); if (action) this.shots.set(key, action);
    }
    this.roarAction = once(def.clips.roar);
    this.deathAction = once(def.clips.death);
    const hit = def.clips.hit ? find(def.clips.hit) : undefined;
    this.hitAction = hit && idle ? this.mixer.clipAction(THREE.AnimationUtils.makeClipAdditive(hit.clone(), 0, idle, 60))
      .setLoop(THREE.LoopOnce, 1).setEffectiveWeight(0) : null;
    this.current = this.loops.idle;
    this.current?.play();
    this.mixer.addEventListener("finished", this.finished);
    this.mixer.update(0);
  }

  private readonly finished = (event: THREE.AnimationMixerEventMap["finished"]): void => {
    if (this.dead || (event.action !== this.shot && event.action !== this.keyed?.action && event.action !== this.roarAction)) return;
    this.keyed = null;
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
      if (next === this.loops.walk && this.locomotion) { next.setEffectiveTimeScale(this.walkRate); this.walkStarted = true; }
      if (previous) next.crossFadeFrom(previous, fade, false);
    } else previous?.fadeOut(fade);
  }

  move(speed: number): void {
    if (this.dead) return;
    const next = bossLocomotion(speed);
    if (this.locomotion) {
      this.walkRate = THREE.MathUtils.clamp(speed / this.locomotion.speedMps, this.locomotion.minRate, this.locomotion.maxRate);
      this.loops.walk?.setEffectiveTimeScale(this.walkRate);
    }
    if (next === this.base) return;
    this.base = next;
    if (!this.attacking && this.delay < 0) { this.transition(this.loops[next], this.locomotion?.crossfadeS ?? .25); this.state = next; }
  }

  /** Cross authored contacts, including time zero and every loop, on the mixer clock. */
  private updateMixer(dt: number): void {
    const walk = this.loops.walk;
    if (dt > 0 && this.state === "walk" && !this.dead && !this.attacking && this.current === walk && walk) {
      const duration = walk.getClip().duration, from = walk.time, to = from + dt * walk.getEffectiveTimeScale();
      if (duration > 0) for (let cycle = 0; cycle <= Math.floor(to / duration); cycle++) {
        for (const [name, time] of Object.entries(this.metadata[walk.getClip().name]?.events ?? {})) {
          const at = cycle * duration + time;
          if (at <= to && (at > from || (this.walkStarted && at === 0))) this.markers.push(name);
        }
      }
      this.walkStarted = false;
    }
    this.mixer.update(dt);
  }

  attack(strikeInS: number, def?: string): void {
    if (this.dead) return;
    const move = def ? this.attackDefs?.[def] : undefined, action = def ? this.shots.get(def) : undefined;
    if (move && action) {
      this.delay = -1; this.attacking = true; this.state = "attack"; this.markers.length = 0;
      const events = this.metadata[move.clip]?.events;
      this.keyed = { def: def!, action, windup: events?.windup_end ?? move.windupEnd,
        release: events?.release ?? action.getClip().duration * move.release, waiting: true };
      // Reach the authored hold early; only the sim's strike is allowed to unlock it.
      this.pendingRate = Math.max(1, this.keyed.windup / Math.max(.01, strikeInS));
      if (this.current === action) action.reset().play(); else this.transition(action, .12);
      action.setEffectiveTimeScale(this.pendingRate); return;
    }
    this.state = "attack";
    if (!this.shot) { this.delay = -1; return; }
    const contact = this.shot.getClip().duration * (CONTACT[this.shot.getClip().name] ?? 0.5);
    this.pendingRate = THREE.MathUtils.clamp(contact / Math.max(0.01, strikeInS), 0.7, 1.4);
    this.delay = Math.max(0, strikeInS - contact / this.pendingRate);
  }

  cancel(): void {
    if (this.dead) return;
    this.keyed = null; this.markers.length = 0;
    this.delay = -1;
    this.attacking = false;
    this.transition(this.loops[this.base], 0.3);
    this.state = this.base;
  }

  update(dt: number): void {
    if (this.hitAction && this.hitAge < this.hitAction.getClip().duration) {
      this.hitAge += dt;
      this.hitAction.setEffectiveWeight(Math.min(1, this.hitAge / .05) * Math.min(1, Math.max(0, (this.hitAction.getClip().duration - this.hitAge) / .3)));
    }
    const keyed = this.keyed;
    if (keyed?.waiting) {
      const advance = Math.min(Math.max(0, keyed.windup - keyed.action.time), dt * this.pendingRate);
      keyed.action.setEffectiveTimeScale(dt > 0 ? advance / dt : 0);
      this.updateMixer(dt); return;
    }
    const previousTime = keyed?.action.time ?? 0;
    if (this.delay >= 0) {
      const wait = Math.min(dt, this.delay);
      this.updateMixer(wait);
      this.delay -= dt;
      if (this.delay <= 0) {
        const remainder = -this.delay;
        this.delay = -1;
        this.attacking = true;
        // Retriggering the same action also restarts it, without dropping its current blend weight.
        if (this.shot === this.current) this.shot?.reset().play();
        else this.transition(this.shot, 0.08);
        this.shot?.setEffectiveTimeScale(this.pendingRate);
        this.updateMixer(remainder);
      }
    } else this.updateMixer(dt);
    if (!this.shot && this.state === "attack") this.state = this.base;
    if (keyed) for (const [name, time] of Object.entries(this.metadata[keyed.action.getClip().name]?.events ?? {})) {
      if (time > previousTime && time <= keyed.action.time) this.markers.push(name);
    }
  }

  /** The sim's strike opens the release on this frame; markers never move a sim hit. */
  release(def?: string): void {
    const keyed = this.keyed;
    if (!keyed?.waiting || (def && keyed.def !== def)) return;
    keyed.waiting = false; keyed.action.time = keyed.release;
    keyed.action.setEffectiveTimeScale(1); this.markers.push("release"); this.mixer.update(0);
  }

  roar(): void {
    if (this.dead || !this.roarAction) return;
    this.keyed = null; this.delay = -1; this.attacking = true; this.state = "attack";
    if (this.current === this.roarAction) this.roarAction.reset().play(); else this.transition(this.roarAction, .15);
  }

  hit(): void {
    if (this.dead || !this.hitAction) return;
    this.hitAge = 0; this.hitAction.reset().setEffectiveWeight(0).play();
  }

  die(): void {
    if (this.dead || !this.deathAction) return;
    this.dead = true; this.keyed = null; this.delay = -1; this.markers.length = 0;
    this.hitAction?.stop(); this.transition(this.deathAction, .1);
  }

  dispose(): void {
    this.mixer.removeEventListener("finished", this.finished);
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model);
  }
}

export interface BossModel {
  clear?(): void;
  readonly root: THREE.Group;
  readonly animator: BossAnimator;
  readonly heightM: number;
  readonly reachM: number;
  readonly deathS?: number;
  /** `def`: the telegraph that started the strike (a model may play a different move per telegraph); `toX`, `toZ`: its target (m). */
  attack(strikeInS: number, def?: string, toX?: number, toZ?: number, id?: number): void;
  release?(def: string, id?: number): void;
  hit?(): void;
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

/** SkinnedMesh.computeBoundingBox and computeBoundingSphere, a few thousand vertices a step: Box3.setFromObject and the first draw find the bodies measured. */
function* skinnedBounds(root: THREE.Object3D): Generator<void, void, undefined> {
  const bodies: THREE.SkinnedMesh[] = [], at = new THREE.Vector3();
  root.traverse(o => { if ((o as THREE.SkinnedMesh).isSkinnedMesh && !(o as THREE.SkinnedMesh).boundingBox) bodies.push(o as THREE.SkinnedMesh); });
  for (const body of bodies) {
    const box = new THREE.Box3(), sphere = new THREE.Sphere().makeEmpty(), { count } = body.geometry.getAttribute("position");
    for (let i = 0; i < count; i++) { if (i % 2048 === 2047) yield; box.expandByPoint(body.getVertexPosition(i, at)); sphere.expandByPoint(at); }
    body.boundingBox = box; body.boundingSphere = sphere;
    yield;
  }
}

export async function loadBossModel(id: BossModelId, heightMm: number, load: (url: string) => Promise<GLTF> = loadBeastGltf, reduced: () => boolean = () => false): Promise<BossModel> {
  const def = BOSS_ASSETS[id];
  const files = await Promise.allSettled([def.url, ...(def.extraUrls ?? [])].map(load));
  const loaded = files.flatMap((r) => r.status === "fulfilled" ? [r.value] : []);
  const failed = files.find((r) => r.status === "rejected");
  if (failed?.status === "rejected") { release(loaded.map((g) => g.scene)); throw failed.reason; }
  const gltf = loaded[0]!;
  const source = gltf.scene;
  // The cauldron clones this material with its own shader, which reads standard glTF channels.
  if (id === "taotie" && (load === loadBeastGltf || load === loadBossGltf)) await prepareModelMaps(source, def.url, "taotie");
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
    await backstage.steps(skinnedBounds(source));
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
      if (id !== "taotie") source.position.set(-(box.min.x + box.max.x) / 2 * fit, -box.min.y * fit, -(box.min.z + box.max.z) / 2 * fit);
      source.rotation.y += def.yawOffsetRad;
    }
    await backstage.turn(true);
    const animator = new BossAnimator(source, gltf.animations, def);
    await backstage.turn();
    // After the bounds and the fit, before the hulls: they take the ribs' swell from the same material hook.
    const breath = id === "taotie" ? createBossBreath(source, TAOTIE_BREATH) : null;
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
      ...(def.clips.death ? { deathS: 5.8 } : {}),
      attack(seconds, telegraph): void { breath?.restore(); animator.attack(seconds, telegraph); pendingAttack = seconds; },
      release(telegraph): void { breath?.restore(); animator.release(telegraph); },
      hit(): void { animator.hit(); },
      cancel(): void { pendingAttack = null; animator.cancel(); spine?.cancel(); coil?.cancel(); },
      pose(instance, dt, speed): void {
        root.visible = true;
        root.position.set(instance.x + (instance.knockX ?? 0), instance.y + (instance.lift ?? 0), instance.z + (instance.knockZ ?? 0));
        root.rotation.y = instance.heading;
        root.scale.setScalar(instance.size ?? 1);
        outline(instance.outline ?? 1);
        elapsed += dt;
        if ((instance.dissolve ?? 0) > 0) animator.die();
        breath?.restore();
        animator.move(speed); animator.update(dt);
        // The breath rides every clip; it deepens while a strike gathers and holds back once the strike is loose or the king falls.
        breath?.apply(elapsed, dt, (instance.dissolve ?? 0) > 0 ? 0 : animator.waitingForStrike ? 1.35 : animator.state === "attack" ? 0.45 : 1, reduced() ? LIFE_REDUCED : 1);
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
        const dissolve = def.clips.death ? Math.max(0, ((instance.dissolve ?? 0) * 5.8 - 5.0) / .8) : instance.dissolve ?? 0;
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
