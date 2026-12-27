/**
 * Lets a lab module that always strikes down its own −Z, from the origin, play
 * anywhere on the field in any direction. Its group hangs under `root`, which
 * carries the turn and the place; the module sees a camera brought into that
 * frame. Many of its shaders place their points themselves and multiply by the
 * view matrix alone: those get the frame's matrix written in (`adopt`).
 * The module's code stays as the owner approved it.
 */
import * as THREE from "three";

export class ForgeFrame {
  readonly root = new THREE.Group();
  /** The play camera as the module sees it. */
  readonly camera = new THREE.PerspectiveCamera();
  private readonly turn = { value: this.root.matrixWorld };
  private readonly eye = { value: new THREE.Vector3() };
  /** For a page drawn larger or smaller (`exact`): the eye's space in the module's own metres, and the depth that belongs to it. */
  private readonly shrink = { value: new THREE.Matrix4() };
  private readonly deep = { value: new THREE.Matrix4() };
  private readonly back = new THREE.Matrix4();
  private readonly size = new THREE.Vector3();
  private readonly done = new WeakSet<THREE.Material>();
  constructor(parent: THREE.Object3D, name: string) {
    this.root.name = name; this.root.userData.forgeFrame = true; this.camera.matrixAutoUpdate = false; this.camera.matrixWorldAutoUpdate = false; parent.add(this.root);
  }
  /** Stands at (x, z) looking along (dx, dz). */
  place(x: number, z: number, dx: number, dz: number, scale = 1): void {
    this.root.position.set(x, 0, z); this.root.rotation.set(0, Math.atan2(-dx, -dz), 0); this.root.scale.setScalar(scale); this.root.updateMatrixWorld(true);
    this.back.copy(this.root.matrixWorld).invert(); this.shrink.value.makeScale(1 / scale, 1 / scale, 1 / scale); this.deep.value.identity().elements[15] = 1 / scale;
  }
  /** Goes to (x, z) without turning or growing. */
  carry(x: number, z: number): void { this.root.position.set(x, 0, z); this.root.updateMatrixWorld(true); this.back.copy(this.root.matrixWorld).invert(); }
  /** Once a drawn frame before the module's update. */
  look(camera: THREE.PerspectiveCamera): void {
    const own = this.camera;
    own.projectionMatrix.copy(camera.projectionMatrix); own.projectionMatrixInverse.copy(camera.projectionMatrixInverse); own.fov = camera.fov; own.aspect = camera.aspect; own.near = camera.near; own.far = camera.far;
    own.matrixWorld.multiplyMatrices(this.back, camera.matrixWorld); own.matrixWorld.decompose(own.position, own.quaternion, this.size);
    // Keep metres of the frame: a scaled frame must not scale the camera's own axes.
    own.matrixWorld.compose(own.position, own.quaternion, this.size.setScalar(1)); own.matrix.copy(own.matrixWorld); own.matrixWorldInverse.copy(own.matrixWorld).invert();
    this.eye.value.copy(own.position);
  }
  toLocal(out: THREE.Vector3): THREE.Vector3 { return out.applyMatrix4(this.back); }
  toWorld(out: THREE.Vector3): THREE.Vector3 { return out.applyMatrix4(this.root.matrixWorld); }
  /** Every material under the root whose vertex shader skips the model matrix. Safe to call again as parts arrive. `marched`: their fragment shaders
   * read the eye as well (rays through a volume); `tree`: parts the module draws elsewhere. `exact`: cards that
   * widen in the eye's space keep their size beside the rest at any scale. */
  adopt(marched = false, tree: THREE.Object3D = this.root, exact = false): void {
    tree.traverse(o => {
      const m = (o as THREE.Mesh).material;
      if (!(m instanceof THREE.ShaderMaterial) || this.done.has(m)) return;
      this.done.add(m);
      const s = m.vertexShader, own = /\bmodel(View)?Matrix\b/.test(s), rays = marched && /\b(viewMatrix|cameraPosition)\b/.test(m.fragmentShader);
      // `userData.localRays`: a solid with its own model matrix whose rays start from the eye in the module's frame.
      if (own && !m.userData.localRays || !own && !/\bviewMatrix\b/.test(s) && !rays) return;
      const head = "uniform mat4 uFrame" + (exact ? ", uFrameShrink, uFrameDeep" : "") + "; uniform vec3 uFrameEye;\n", into = (code: string) => {
        code = code.replace(/\bviewMatrix\b/g, exact ? "(uFrameShrink * (viewMatrix * uFrame))" : "(viewMatrix * uFrame)").replace(/\bcameraPosition\b/g, "uFrameEye");
        // A fragment shader that writes depth declares the projection itself.
        return head + (exact ? code.replace(/(uniform\s+mat4\s+)?\bprojectionMatrix\b/g, (all, declared) => declared ? all : "(projectionMatrix * uFrameDeep)") : code);
      };
      if (!own) m.vertexShader = into(s); if (rays) m.fragmentShader = into(m.fragmentShader); if (exact) { m.uniforms.uFrameShrink = this.shrink; m.uniforms.uFrameDeep = this.deep; }
      m.uniforms.uFrame = this.turn; m.uniforms.uFrameEye = this.eye; m.needsUpdate = true;
    });
  }
  dispose(): void { this.root.removeFromParent(); }
}
