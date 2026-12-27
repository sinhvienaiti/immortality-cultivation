import * as THREE from "three";
import type { ScreenPoint } from "../app/contracts";
import { TICK_HZ } from "../sim/fixed";

type Point = readonly [number, number, number];
/** Metres from the interpolated local feet, on world axes. Tick zero is the live play pose. */
export interface SkillCameraKey {
  readonly tick: number;
  readonly eye: Point;
  readonly look: Point;
  readonly fov: number;
}
export interface ShotOptions {
  readonly seat: number;
  readonly castTick: number;
  readonly returnSeconds: number;
  readonly fog?: { readonly near: number; readonly far: number };
  /** The film stands at a place of the world, not with the hero: the camera goes with him only past `slack` metres from it. */
  readonly about?: { readonly x: number; readonly z: number; readonly slack: number };
}
export interface ShotFrame {
  readonly dt: number;
  readonly stopped: boolean;
  readonly hero: { readonly x: number; readonly z: number };
  readonly width: number;
  readonly height: number;
  readonly bottom: number;
}
export type ShotControl = Pick<SkillCamera, "begin" | "cancel">;

const TAU = 2 * Math.PI;
const ease = (t: number): number => t * t * t * (10 + t * (6 * t - 15));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const enum Axis { X, Y, Z, Height, Radius, Yaw, Fov, Count }
interface Knot { tick: number; value: number[]; slope: Float64Array }

/** A positive horizontal radius keeps the view off the poles even between opposite keys.
 * Unwrap once, never pick a new side of the orbit while returning. */
function compile(path: readonly SkillCameraKey[]): Knot[] {
  const knots: Knot[] = [];
  let tick = 0, yaw = 0;
  for (const k of path) {
    const [x, y, z] = k.look, dx = k.eye[0] - x, dz = k.eye[2] - z;
    const radius = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    yaw = angle + TAU * Math.round((yaw - angle) / TAU);
    const value = [x, y, z, k.eye[1], radius, yaw, k.fov];
    if (!Number.isFinite(k.tick) || k.tick <= tick || !value.every(Number.isFinite) ||
        radius < .01 || k.fov <= 0 || k.fov >= 180) throw new RangeError("Invalid camera key");
    knots.push({ tick: k.tick, value, slope: new Float64Array(Axis.Count) });
    tick = k.tick;
  }
  // Shared, shape-preserving Hermite tangents in units per tick. Rest at extrema and both ends.
  for (let i = 1; i < knots.length - 1; i++) {
    const a = knots[i - 1]!, b = knots[i]!, c = knots[i + 1]!;
    for (let j = 0; j < Axis.Count; j++) {
      const l = (b.value[j]! - a.value[j]!) / (b.tick - a.tick);
      const r = (c.value[j]! - b.value[j]!) / (c.tick - b.tick);
      if (l * r > 0) b.slope[j] = 2 * l * r / (l + r);
    }
  }
  return knots;
}

function sample(keys: Knot[], tick: number, out: Float64Array): void {
  let i = 0;
  while (i + 1 < keys.length && keys[i + 1]!.tick <= tick) i++;
  const a = keys[i]!, b = keys[i + 1];
  if (!b || tick <= a.tick) { out.set(a.value); return; }
  const d = b.tick - a.tick, t = (tick - a.tick) / d, u = 1 - t;
  for (let j = 0; j < Axis.Count; j++) {
    out[j] = mix(a.value[j]!, b.value[j]!, t * t * (3 - 2 * t))
      + d * t * u * (u * a.slope[j]! - t * b.slope[j]!);
  }
}

/** Lookups for the existing render-only lens kicks and screen overlays. No scene traversal. */
const shots = new WeakMap<THREE.Camera, SkillCamera>();
export function screenShot(camera: THREE.Camera): SkillCamera | undefined {
  const shot = shots.get(camera);
  return shot?.showing ? shot : undefined;
}

export class SkillCamera {
  private keys: Knot[] = [];
  private options: ShotOptions | null = null;
  private serial = 0;
  private tick = 0;
  private rate: number = TICK_HZ;
  private home = -1;
  private homeYaw = 0;
  private readonly values = new Float64Array(Axis.Count);
  private readonly target = new THREE.Vector3();
  private readonly eye = new THREE.Vector3();
  private readonly rotation = new THREE.Quaternion();
  private lens = 0;
  private written = 0;
  private mist: THREE.Fog | null = null;
  private near = 0;
  private far = 0;
  private writtenNear = 0;
  private writtenFar = 0;
  private readonly projection = new THREE.Matrix4();
  private readonly inverse = new THREE.Matrix4();
  legacy = false;
  showing = false;
  bottom = Infinity;
  height = 0;

  constructor(private readonly camera: THREE.PerspectiveCamera, private readonly seat: number,
    private readonly reduced: () => boolean) {
    if (camera) shots.set(camera, this);
  }

  get busy(): boolean { return this.options !== null; }

  /** 0 means declined. A competing local cast sends the current shot home, never jumps into a late shot. */
  begin(path: readonly SkillCameraKey[], options: ShotOptions): number {
    if (options.seat !== this.seat || this.reduced() || this.legacy) return 0;
    if (this.busy) { this.cancel(); return 0; }
    const fog = options.fog;
    if (!path.length || !Number.isFinite(options.castTick) || !Number.isFinite(options.returnSeconds) ||
        options.returnSeconds <= 0 || (fog && !(fog.near >= 0 && fog.far > fog.near && Number.isFinite(fog.far))))
      throw new RangeError("Invalid camera shot");
    this.keys = compile(path);
    this.options = options;
    this.tick = 0;
    this.rate = TICK_HZ;
    this.home = -1;
    return ++this.serial;
  }

  cancel(token = this.serial): void {
    if (!this.busy || token !== this.serial || this.home >= 0) return;
    this.home = 0;
    // Follow the same branch back through the entry, or the nearest home after it.
    this.homeYaw = this.tick < this.keys[0]!.tick ? 0 : TAU * Math.round(this.values[Axis.Yaw]! / TAU);
  }

  /** Before the app saves the play pose for a stationary mouse. Keep any intervening resize/refit. */
  restore(): void {
    if (!this.showing) return;
    this.showing = false;
    const camera = this.camera;
    if (camera.fov === this.written) {
      camera.fov = this.lens;
      camera.updateProjectionMatrix();
    }
    if (this.mist && this.mist.near === this.writtenNear && this.mist.far === this.writtenFar) {
      this.mist.near = this.near;
      this.mist.far = this.far;
    }
    this.mist = null;
  }

  /** Called only through fx.frameCamera, after updateCamera. Real time keeps the exit moving in pause. */
  frame(at: number, dt: number, stopped: boolean, x: number, z: number, fog: THREE.Scene["fog"]): void {
    this.restore();
    const o = this.options;
    if (!o) return;
    if (this.reduced()) { this.options = null; return; }
    if (stopped) this.cancel();
    if (o.about) { const { x: ax, z: az, slack } = o.about, d = Math.hypot(x - ax, z - az), k = d > slack ? 1 - slack / d : 0; x = ax + (x - ax) * k; z = az + (z - az) * k; }
    const end = this.keys[this.keys.length - 1]!.tick;
    if (this.home < 0) {
      const next = Math.min(end, Math.max(this.tick, at - o.castTick));
      if (this.tick > 0 && dt > 0) this.rate = (next - this.tick) / dt;
      this.tick = next;
      sample(this.keys, this.tick, this.values);
      if (this.tick === end) this.cancel();
    } else {
      const step = Math.max(0, dt);
      this.home += step;
      if (this.tick === 0 || this.home + 1e-12 >= o.returnSeconds) { this.options = null; return; }
      // Coast briefly along the curve on interruption, including a frozen simulation clock.
      const coast = Math.min(.4, o.returnSeconds);
      const a = Math.min(coast, this.home - step), b = Math.min(coast, this.home);
      this.tick = Math.min(end, this.tick + this.rate * (b - a) * (1 - (a + b) / (2 * coast)));
      sample(this.keys, this.tick, this.values);
    }
    const entry = ease(Math.min(1, this.tick / this.keys[0]!.tick));
    const w = entry * (this.home < 0 ? 1 : 1 - ease(this.home / o.returnSeconds));
    if (w <= 0) return;
    const c = this.camera, v = this.values, p = c.position, e = c.matrixWorld.elements;
    this.eye.copy(p);
    this.rotation.copy(c.quaternion);
    this.lens = c.fov;
    // Reconstruct a pivot on THIS frame's sight line. Play, follow, edge pan and lab zoom all use world up.
    const distance = e[9]! > .001 && p.y > 0 ? p.y / e[9]! : 10;
    const r = mix(distance * Math.hypot(e[8]!, e[10]!), v[Axis.Radius]!, w);
    const yaw = mix(Math.atan2(e[8]!, e[10]!) + (this.home < 0 ? 0 : this.homeYaw), v[Axis.Yaw]!, w);
    this.target.set(mix(p.x - distance * e[8]!, x + v[Axis.X]!, w),
      mix(p.y - distance * e[9]!, v[Axis.Y]!, w), mix(p.z - distance * e[10]!, z + v[Axis.Z]!, w));
    p.set(this.target.x + r * Math.sin(yaw), mix(p.y, v[Axis.Height]!, w), this.target.z + r * Math.cos(yaw));
    c.lookAt(this.target);
    c.fov = this.written = mix(this.lens, v[Axis.Fov]!, w);
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    if (o.fog && fog instanceof THREE.Fog) {
      this.mist = fog;
      this.near = fog.near; this.far = fog.far;
      fog.near = this.writtenNear = mix(this.near, o.fog.near, w);
      fog.far = this.writtenFar = mix(this.far, o.fog.far, w);
    }
    this.showing = true;
    this.saveProjection();
  }

  /** Snapshot after the game's shake, before the scene hooks (their load order varies). */
  saveProjection(): void {
    this.projection.copy(this.camera.projectionMatrix);
    this.inverse.copy(this.camera.projectionMatrixInverse);
  }

  restoreProjection(): void {
    this.camera.projectionMatrix.copy(this.projection);
    this.camera.projectionMatrixInverse.copy(this.inverse);
  }

  dispose(): void {
    if (this.showing) {
      this.restore();
      this.camera.position.copy(this.eye);
      this.camera.quaternion.copy(this.rotation);
      this.camera.updateMatrixWorld();
    }
    this.options = null;
    if (shots.get(this.camera) === this) shots.delete(this.camera);
  }
}

/** The bosses change focal length during render. Keep the current roll, offsets and punch. */
export function bossLens(camera: THREE.PerspectiveCamera, fov: number, restore = false): void {
  const shot = screenShot(camera), old = camera.fov;
  camera.fov = fov;
  if (!shot) { camera.updateProjectionMatrix(); return; }
  if (restore) { shot.restoreProjection(); return; }
  const k = Math.tan(old * Math.PI / 360) / Math.tan(fov * Math.PI / 360), e = camera.projectionMatrix.elements;
  e[0]! *= k; e[1]! *= k; e[4]! *= k; e[5]! *= k;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}

/** Behind the eye the perspective divide reverses both axes. Use the homogeneous bearing
 * instead, including at w=0. Straight behind points down. */
export function foeBearing(camera: THREE.Camera, width: number, height: number, x: number, y: number, z: number,
  out: ScreenPoint, scratch: THREE.Vector3): ScreenPoint {
  const v = scratch.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
  if (v.z < 0) return out;
  const p = camera.projectionMatrix.elements;
  const dx = p[0]! * v.x + p[4]! * v.y + p[8]! * v.z + p[12]!;
  const dy = p[1]! * v.x + p[5]! * v.y + p[9]! * v.z + p[13]!;
  out.x = width * (.5 + dx * .5);
  out.y = height * (.5 - dy * .5);
  if (Math.abs(dx) + Math.abs(dy) < 1e-9) out.y = height;
  out.visible = false;
  return out;
}
