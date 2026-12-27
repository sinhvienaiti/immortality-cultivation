// Source: games/.wt-ic-lab-all/src/lab/star-ult-cards.ts sha256 29824883bee5 @23/12/2026 (approved films of 23/12; only paths and URL switches changed).
/** 460: instanced flipbook cards for the meteor-rain Star ult. Source art only: code places, rotates,
 * scales uniformly, tints, fades and picks the atlas frame. One draw per card kind. */
import * as THREE from "three";
import { uploadLivePrefix } from "../../buffer-upload";
export interface StarAtlas { cols: number; rows: number; frames: number; fps: number; cell?: number[]; }
export type CardBlend = "add" | "normal";
const VERT = /* glsl */ `
attribute vec4 iData; // frame, alpha
attribute vec3 iTint;
uniform vec2 uGrid;
varying vec2 vUv; varying float vAlpha; varying vec3 vTint;
void main() {
  float f = floor(iData.x);
  vec2 tile = vec2(mod(f, uGrid.x), uGrid.y - 1.0 - floor(f / uGrid.x));
  vUv = (tile + mix(vec2(0.003), vec2(0.997), uv)) / uGrid;
  vAlpha = iData.y; vTint = iTint;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
}`;
const FRAG = /* glsl */ `
uniform sampler2D uMap; uniform float uAdd; uniform float uMax;
varying vec2 vUv; varying float vAlpha; varying vec3 vTint;
void main() {
  vec4 c = texture2D(uMap, vUv);
  vec3 rgb = min(c.rgb * vTint, vec3(uMax));
  float a = (uAdd > 0.5 ? max(c.a, 0.0) : c.a) * vAlpha;
  if (a < 0.003) discard;
  gl_FragColor = vec4(rgb, a);
}`;
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
const right = new THREE.Vector3(), up = new THREE.Vector3(), fwd = new THREE.Vector3(), axis = new THREE.Vector3();
const basis = new THREE.Matrix4(), zAxis = new THREE.Vector3(0, 0, 1), ground = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
export class StarInst {
  readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  meta: StarAtlas = { cols: 1, rows: 1, frames: 1, fps: 0 };
  aspect = 1;
  private readonly data: THREE.InstancedBufferAttribute;
  private readonly tint: THREE.InstancedBufferAttribute;
  private n = 0;
  constructor(parent: THREE.Object3D, readonly name: string, readonly capacity: number, blend: CardBlend,
    readonly baseTint: readonly [number, number, number], order = 11, max = .9) {
    const g = new THREE.PlaneGeometry();
    this.data = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4); this.data.setUsage(THREE.DynamicDrawUsage);
    this.tint = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3); this.tint.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("iData", this.data); g.setAttribute("iTint", this.tint);
    const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: blend === "add" ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uMap: { value: null }, uGrid: { value: new THREE.Vector2(1, 1) }, uAdd: { value: blend === "add" ? 1 : 0 }, uMax: { value: max } } });
    this.mesh = new THREE.InstancedMesh(g, mat, capacity); this.mesh.name = "star-ult-" + name;
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.count = 0; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    parent.add(this.mesh);
  }
  attach(t: THREE.Texture, meta: StarAtlas): void {
    this.meta = meta; const img = t.image as { width: number; height: number };
    this.aspect = (img.width / meta.cols) / (img.height / meta.rows);
    const u = this.mesh.material.uniforms; u.uMap!.value = t; (u.uGrid!.value as THREE.Vector2).set(meta.cols, meta.rows);
  }
  get ready(): boolean { return this.mesh.material.uniforms.uMap!.value !== null; }
  begin(): void { this.n = 0; }
  private push(alpha: number, frame: number, tint?: readonly number[]): boolean {
    if (this.n >= this.capacity || alpha <= .002 || !this.ready) return false;
    const i = this.n++, t = tint ?? this.baseTint;
    this.data.setXYZW(i, Math.min(this.meta.frames - 1, Math.max(0, frame)), alpha, 0, 0);
    this.tint.setXYZ(i, t[0]!, t[1]!, t[2]!);
    this.mesh.setMatrixAt(i, m4);
    return true;
  }
  /** Camera-facing card, rotated `turn` in screen space. */
  billboard(cam: THREE.Camera, at: THREE.Vector3, width: number, alpha: number, frame = 0, turn = 0, tint?: readonly number[], flipX = false): void {
    q.copy(cam.quaternion); if (turn) q.multiply(new THREE.Quaternion().setFromAxisAngle(zAxis, turn));
    m4.compose(at, q, s.set(flipX ? -width : width, width / this.aspect, 1)); this.push(alpha, frame, tint);
  }
  /** Top-down decal flat on the ground plane. */
  ground(at: THREE.Vector3, width: number, alpha: number, frame = 0, turn = 0, tint?: readonly number[]): void {
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, turn).multiply(ground);
    m4.compose(at, q, s.set(width, width / this.aspect, 1)); this.push(alpha, frame, tint);
  }
  /** A card on a fixed world plane (orientation `orient`). */
  plane(at: THREE.Vector3, orient: THREE.Quaternion, width: number, alpha: number, frame = 0, tint?: readonly number[], hScale = 1): void {
    m4.compose(at, orient, s.set(width, width / this.aspect * hScale, 1)); this.push(alpha, frame, tint);
  }
  /** Card facing the camera whose painted direction `artDir` (card-local, unit) follows the world direction `dir`;
   * `anchor` is the card-local point (in widths) that sits on `at`. */
  along(cam: THREE.Camera, at: THREE.Vector3, dir: THREE.Vector3, artAngle: number, width: number, anchor: readonly [number, number],
    alpha: number, frame = 0, tint?: readonly number[]): void {
    right.setFromMatrixColumn(cam.matrixWorld, 0); up.setFromMatrixColumn(cam.matrixWorld, 1); fwd.setFromMatrixColumn(cam.matrixWorld, 2);
    const screen = Math.atan2(dir.dot(up), dir.dot(right)), turn = screen - artAngle;
    // Foreshortening: a meteor coming at the camera shortens its trail (real perspective of a 3D streak).
    const flat = Math.min(1, Math.hypot(dir.dot(up), dir.dot(right)) / Math.max(1e-4, dir.length()));
    const w = width * (.72 + .28 * flat), h = width / this.aspect * (.85 + .15 * flat);
    const c = Math.cos(turn), sn = Math.sin(turn);
    axis.copy(right).multiplyScalar(c).addScaledVector(up, sn);
    const yv = up.clone().multiplyScalar(c).addScaledVector(right, -sn);
    basis.makeBasis(axis, yv, fwd);
    q.setFromRotationMatrix(basis);
    p.copy(at).addScaledVector(axis, -anchor[0] * w).addScaledVector(yv, -anchor[1] * h);
    m4.compose(p, q, s.set(w, h, 1)); this.push(alpha, frame, tint);
  }
  end(): void {
    // push() packs the draw from zero. Empty cards must not stream their entire
    // capacity during the wind-up of Full Moon (including the inactive pools).
    this.mesh.count = this.n;
    uploadLivePrefix(this.mesh.instanceMatrix, this.n);
    uploadLivePrefix(this.data, this.n);
    uploadLivePrefix(this.tint, this.n);
  }
  get count(): number { return this.n; }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
