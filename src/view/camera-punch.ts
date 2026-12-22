/**
 * The lab's zoom punch (screen-fx.ts `punch`: snaps in over 40 ms, eases back) on the game camera. The projection is
 * scaled for the render only, around whatever shake is already in it, so labels, the pointer and the next frame never
 * see it. ScreenFx in the game has the same curve but nobody applies its camera (plan M6).
 */
import * as THREE from "three";

const smooth01 = (t: number): number => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u); };
/** Projection columns: clip x and clip y rows. */
const SCALED = [0, 4, 8, 12, 1, 5, 9, 13] as const;

export class CameraPunch {
  private amp = 0;
  private age = 1;
  private seconds = 0.05;
  private readonly saved = new THREE.Matrix4();
  private readonly savedInverse = new THREE.Matrix4();
  private punched = false;
  private restore: (() => void) | null = null;

  /** Share of the field of view taken off now. */
  get level(): number {
    if (this.age >= this.seconds) return 0;
    return this.amp * smooth01(this.age / 0.04) * (1 - smooth01((this.age - 0.04) / Math.max(0.01, this.seconds - 0.04)));
  }
  /** A running punch is never made weaker. */
  hit(share: number, seconds: number): void {
    this.amp = Math.max(this.level, share);
    this.age = 0;
    this.seconds = Math.max(0.05, seconds);
  }
  /** Real seconds: the zoom plays through a hit stop, as in the lab. */
  update(dt: number): void { this.age += dt; }
  clear(): void { this.amp = 0; this.age = this.seconds; }

  attach(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    if (this.restore !== null) return;
    const before = scene.onBeforeRender, after = scene.onAfterRender;
    const own: THREE.Scene["onBeforeRender"] = (...args) => {
      before.apply(scene, args);
      const level = this.level;
      if (level <= 0 || this.punched) return;
      this.punched = true;
      this.saved.copy(camera.projectionMatrix); this.savedInverse.copy(camera.projectionMatrixInverse);
      const half = THREE.MathUtils.degToRad(camera.fov) / 2, k = Math.tan(half) / Math.tan(half * (1 - level)), e = camera.projectionMatrix.elements;
      for (const i of SCALED) e[i]! *= k;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    };
    const ownAfter: THREE.Scene["onAfterRender"] = (...args) => {
      if (this.punched) {
        this.punched = false;
        camera.projectionMatrix.copy(this.saved); camera.projectionMatrixInverse.copy(this.savedInverse);
      }
      after.apply(scene, args);
    };
    scene.onBeforeRender = own; scene.onAfterRender = ownAfter;
    this.restore = () => {
      // A later hook (a boss) chains onto ours: leave the chain, ours does nothing once cleared.
      if (scene.onBeforeRender === own) scene.onBeforeRender = before;
      if (scene.onAfterRender === ownAfter) scene.onAfterRender = after;
    };
  }
  dispose(): void { this.clear(); this.restore?.(); this.restore = null; }
}
