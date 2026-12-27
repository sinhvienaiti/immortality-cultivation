/** The photograph of the scene that the pieces of the court carry. With the post chain on it is taken into a target of its own, linear and brighter than the screen can show. On Low the game draws
 * straight to the canvas: there the photograph is the canvas itself, copied before the frame is drawn, so that every material is drawn by the program it already has and nothing is linked in a fight. */
import * as THREE from "three";

/** The photographs of the court are wider than the screen by this much, so that ground which slides into view is there. */
export const WIDE = 1.16;
export function widened(camera: THREE.PerspectiveCamera, out: THREE.PerspectiveCamera) { camera.updateWorldMatrix(true, false); camera.matrixWorld.decompose(out.position, out.quaternion, out.scale); out.fov = 2 * Math.atan(Math.tan(camera.fov * Math.PI / 360) * WIDE) * 180 / Math.PI; out.aspect = camera.aspect; out.near = camera.near; out.far = camera.far; out.layers.mask = camera.layers.mask; out.updateProjectionMatrix(); out.updateMatrixWorld(true); return out; }

export class Plate {
  private target: THREE.WebGLRenderTarget | null = null; private sheet: THREE.FramebufferTexture | null = null; private readonly size = new THREE.Vector2();
  /** `wider`: than the screen, by this much. */
  constructor(private readonly wider: number, readonly direct: () => boolean) {}
  get texture(): THREE.Texture | null { return this.direct() ? this.sheet : this.target?.texture ?? null; }
  /** Room for it, made early so that taking it costs nothing but the drawing. */
  room(r: THREE.WebGLRenderer): THREE.Texture {
    const { size } = this;
    if (this.direct()) { r.getDrawingBufferSize(size); if (!this.sheet || this.sheet.image.width !== size.x || this.sheet.image.height !== size.y) { this.sheet?.dispose(); this.sheet = new THREE.FramebufferTexture(size.x, size.y); this.sheet.minFilter = this.sheet.magFilter = THREE.LinearFilter; r.initTexture(this.sheet); } return this.sheet; }
    const was = r.getRenderTarget(); if (was) size.set(was.width, was.height); else r.getDrawingBufferSize(size); size.multiplyScalar(this.wider).round();
    if (!this.target || this.target.width !== size.x || this.target.height !== size.y) { this.target?.dispose(); this.target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 2 }); r.initRenderTarget(this.target); }
    return this.target.texture;
  }
  take(r: THREE.WebGLRenderer, scene: THREE.Scene, eye: THREE.PerspectiveCamera): THREE.Texture {
    const picture = this.room(r), was = r.getRenderTarget(), auto = r.shadowMap.autoUpdate, clear = r.autoClear; r.shadowMap.autoUpdate = false; r.autoClear = true;
    try { r.setRenderTarget(this.direct() ? null : this.target); r.render(scene, eye); if (this.direct()) r.copyFramebufferToTexture(this.sheet!); } finally { r.setRenderTarget(was); r.shadowMap.autoUpdate = auto; r.autoClear = clear; }
    return picture;
  }
  dispose() { this.target?.dispose(); this.sheet?.dispose(); this.target = this.sheet = null; }
}
