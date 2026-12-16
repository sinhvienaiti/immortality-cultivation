/**
 * Crescent Barrage w1: instanced art cards, one draw per card kind. Code places, turns, scales, tints and fades a card
 * and picks its atlas frame; the look is the source art's.
 * Source: games/.wt-ic-lab-all/src/lab/star-ult-cards.ts (adapted: empty pools are hidden and upload nothing).
 */
import * as THREE from "three";
import { uploadLivePrefix } from "../buffer-upload";

export type CardBlend = "add" | "normal";
export interface CardAtlas { readonly cols: number; readonly rows: number; readonly frames: number }
export type Tint = readonly number[];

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
export const CARD_FRAG = /* glsl */ `
uniform sampler2D uMap; uniform float uAdd; uniform float uMax;
varying vec2 vUv; varying float vAlpha; varying vec3 vTint;
void main() {
  vec4 c = texture2D(uMap, vUv);
  vec3 rgb = min(c.rgb * vTint, vec3(uMax));
  float a = (uAdd > 0.5 ? max(c.a, 0.0) : c.a) * vAlpha;
  if (a < 0.003) discard;
  gl_FragColor = vec4(rgb, a);
}`;

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), roll = new THREE.Quaternion(), s = new THREE.Vector3();
const zAxis = new THREE.Vector3(0, 0, 1);
const ground = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);

/** A fixed pool of cards sharing one image. */
export class CardPool {
  readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  readonly aspect: number;
  private readonly frames: number;
  private readonly data: THREE.InstancedBufferAttribute;
  private readonly tint: THREE.InstancedBufferAttribute;
  private n = 0;
  constructor(parent: THREE.Object3D, name: string, readonly capacity: number, blend: CardBlend, map: THREE.Texture,
    private readonly baseTint: Tint, order: number, atlas: CardAtlas = { cols: 1, rows: 1, frames: 1 }, fragmentShader = CARD_FRAG) {
    const g = new THREE.PlaneGeometry(), img = map.image as { width: number; height: number } | null;
    this.data = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.tint = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    g.setAttribute("iData", this.data); g.setAttribute("iTint", this.tint);
    const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      forceSinglePass: true, blending: blend === "add" ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uMap: { value: map }, uGrid: { value: new THREE.Vector2(atlas.cols, atlas.rows) }, uAdd: { value: blend === "add" ? 1 : 0 }, uMax: { value: .9 } } });
    this.frames = atlas.frames;
    this.aspect = img && img.height > 0 ? (img.width / atlas.cols) / (img.height / atlas.rows) : 1;
    this.mesh = new THREE.InstancedMesh(g, mat, capacity); this.mesh.name = "crescent-w1-" + name;
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.count = 0; this.mesh.visible = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    parent.add(this.mesh);
  }
  get live(): number { return this.mesh.count; }
  begin(): void { this.n = 0; }
  private push(alpha: number, frame: number, tint: Tint | undefined): void {
    if (this.n >= this.capacity || !(alpha > .002)) return;
    const i = this.n++, t = tint ?? this.baseTint;
    this.data.setXYZW(i, Math.min(this.frames - 1, Math.max(0, frame)), alpha, 0, 0);
    this.tint.setXYZ(i, t[0]!, t[1]!, t[2]!);
    this.mesh.setMatrixAt(i, m4);
  }
  /** Camera-facing card, rotated `turn` in screen space. */
  billboard(camera: THREE.Quaternion, at: THREE.Vector3, width: number, alpha: number, frame = 0, turn = 0, tint?: Tint): void {
    if (!(alpha > .002)) return;
    q.copy(camera); if (turn) q.multiply(roll.setFromAxisAngle(zAxis, turn));
    m4.compose(at, q, s.set(width, width / this.aspect, 1)); this.push(alpha, frame, tint);
  }
  /** Card flat on the ground. */
  ground(at: THREE.Vector3, width: number, alpha: number, frame = 0, turn = 0, tint?: Tint): void {
    if (!(alpha > .002)) return;
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, turn).multiply(ground);
    m4.compose(at, q, s.set(width, width / this.aspect, 1)); this.push(alpha, frame, tint);
  }
  /** Card on the plane `orient`. */
  plane(at: THREE.Vector3, orient: THREE.Quaternion, width: number, alpha: number, frame = 0, tint?: Tint, hScale = 1): void {
    if (!(alpha > .002)) return;
    m4.compose(at, orient, s.set(width, width / this.aspect * hScale, 1)); this.push(alpha, frame, tint);
  }
  end(): void {
    this.mesh.count = this.n; this.mesh.visible = this.n > 0;
    if (this.n === 0) return;
    for (const a of [this.mesh.instanceMatrix, this.data, this.tint]) uploadLivePrefix(a, this.n);
  }
  clear(): void { this.n = this.mesh.count = 0; this.mesh.visible = false; }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}
