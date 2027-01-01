// Source: captures/tu-tien/space-sword/CHU-DU-AN-DUYET-r19-src/element-frame.ts sha256 254fd6b89dfe @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/**
 * Lets a lab module that always strikes down its own −Z, from the origin, play
 * anywhere on the field in any direction. Its group hangs under `root`, which
 * carries the turn and the place; the module sees a camera brought into that
 * frame. Many of its shaders place their points themselves and multiply by the
 * view matrix alone: those get the frame's matrix written in (`adopt`).
 * The module's code stays as the owner approved it.
 * In the game this frame stands inside another (forge/frame.ts) that carries the place and the size of the whole skill: here only what this frame adds is
 * written in, under names of its own, and the outer one writes itself in afterwards.
 */
import * as THREE from "three";

export class ForgeFrame {
  readonly root = new THREE.Group();
  /** The play camera as the module sees it. */
  readonly camera = new THREE.PerspectiveCamera();
  private readonly turn = { value: new THREE.Matrix4() };
  private readonly eye = { value: new THREE.Vector3() };
  private readonly back = new THREE.Matrix4();
  private readonly size = new THREE.Vector3();
  private readonly bend = new THREE.Matrix4();
  private readonly turned = new THREE.Quaternion();
  private readonly done = new WeakSet<THREE.Material>();
  constructor(parent: THREE.Object3D, name: string) {
    this.root.name = name; this.camera.matrixAutoUpdate = false; this.camera.matrixWorldAutoUpdate = false; parent.add(this.root);
  }
  /** Stands at (x, z) looking along (dx, dz). */
  place(x: number, z: number, dx: number, dz: number, scale = 1): void {
    this.root.matrixAutoUpdate = true; this.root.position.set(x, 0, z); this.root.rotation.set(0, Math.atan2(-dx, -dz), 0); this.root.scale.setScalar(scale); this.root.updateMatrixWorld(true);
    this.turn.value.copy(this.root.matrix); this.back.copy(this.root.matrix).invert();
  }
  /** After `place`: everything in the frame is drawn longer along (tx, tz) and leans that way with height, as if thrown on by a thrust. */
  lean(tx: number, tz: number, stretch: number, tilt: number, across = 1): void {
    const n = Math.hypot(tx, tz) || 1, x = tx / n, z = tz / n, a = stretch - across, m = this.bend.set(across + a * x * x, tilt * x, a * x * z, 0, 0, 1, 0, 0, a * x * z, tilt * z, across + a * z * z, 0, 0, 0, 0, 1);
    this.root.updateMatrix(); this.root.matrix.multiply(m); this.root.matrixAutoUpdate = false; this.root.matrixWorldNeedsUpdate = true; this.root.updateMatrixWorld(true); this.turn.value.copy(this.root.matrix); this.back.copy(this.root.matrix).invert();
  }
  /** Once a drawn frame before the module's update. */
  look(camera: THREE.PerspectiveCamera): void {
    const own = this.camera;
    own.projectionMatrix.copy(camera.projectionMatrix); own.projectionMatrixInverse.copy(camera.projectionMatrixInverse); own.fov = camera.fov; own.aspect = camera.aspect; own.near = camera.near; own.far = camera.far;
    own.matrixWorld.multiplyMatrices(this.back, camera.matrixWorld); own.position.setFromMatrixPosition(own.matrixWorld);
    // Keep metres of the frame: a scaled or leaning frame must not scale the camera's own axes.
    camera.getWorldQuaternion(own.quaternion).premultiply(this.turned.copy(this.root.quaternion).invert());
    own.matrixWorld.compose(own.position, own.quaternion, this.size.setScalar(1)); own.matrix.copy(own.matrixWorld); own.matrixWorldInverse.copy(own.matrixWorld).invert();
    this.eye.value.copy(own.position);
  }
  toLocal(out: THREE.Vector3): THREE.Vector3 { return out.applyMatrix4(this.back); }
  toWorld(out: THREE.Vector3): THREE.Vector3 { return out.applyMatrix4(this.turn.value); }
  /** Every material under the root whose vertex shader skips the model matrix. Safe to call again as parts arrive. */
  adopt(): void {
    this.root.traverse(o => {
      const m = (o as THREE.Mesh).material;
      if (!(m instanceof THREE.ShaderMaterial) || this.done.has(m)) return;
      this.done.add(m);
      const s = m.vertexShader;
      if (/\bmodel(View)?Matrix\b/.test(s) || !/\bviewMatrix\b/.test(s)) return;
      m.vertexShader = "uniform mat4 uInner; uniform vec3 uInnerEye;\n" + s.replace(/\bviewMatrix\b/g, "(viewMatrix * uInner)").replace(/\bcameraPosition\b/g, "uInnerEye");
      // Ray-marched and wet parts measure from the eye in their own frame as well.
      if (/\bcameraPosition\b/.test(m.fragmentShader)) m.fragmentShader = "uniform vec3 uInnerEye;\n" + m.fragmentShader.replace(/\bcameraPosition\b/g, "uInnerEye");
      m.uniforms.uInner = this.turn; m.uniforms.uInnerEye = this.eye; m.needsUpdate = true;
    });
  }
  dispose(): void { this.root.removeFromParent(); }
}
