// Source: games/.wt-ic-lab-void/src/lab/blood9-half.ts sha256 a2325f497777 @25/12/2026 (r4).
// Copy of element-gather-half.ts (water sword r17, 24/12/2026) for the blood sword r8; unchanged but for this line.
/** One ray-marched volume in its own half-size picture (24/12/2026, round 6), after `meteor-fall-half.ts`: a quarter of the pixels, twice the steps, and a soft kernel of nine taps that lets no lone hot
 * texel through, so thin flame ends fade out instead of breaking up into dots. The march also hands over how far away its first matter is, so the court's trees and foes still stand in front of it. */
import * as THREE from "three";
import { BLOOD_MOON_SCALE } from "../../../../content/data/blood-moon";

/** Put in front of a fragment shader that is marched here; it writes gl_FragColor and `farOut` = vec4(distance along the view axis, 0, 0, 1.) * its alpha. */
export const FAR_OUT = "layout(location = 1) out highp vec4 farOut;\n";
const FRAG = /* glsl */ `
uniform sampler2D tFire, tFar; uniform vec2 uPx; uniform mat4 projectionMatrix; varying vec2 vUv; vec4 sum; vec2 away; float all;
void tap(vec2 o, float k) { vec2 q = vUv + o * uPx; vec4 c = texture2D(tFire, q), f = texture2D(tFar, q); float w = k / (1. + .8 * max(c.r, c.g)); sum += c * w; all += w; away += vec2(f.r, f.a) * w; }
void main() {
  sum = vec4(0.); away = vec2(0.); all = 0.; tap(vec2(-1.6, -.6), .75); tap(vec2(.6, -1.6), .75); tap(vec2(1.6, .6), .75); tap(vec2(-.6, 1.6), .75); tap(vec2(0.), 1.2); if (sum.a + sum.r < .002) discard;
  tap(vec2(-.8, .8), 1.); tap(vec2(.8, .8), 1.); tap(vec2(.8, -.8), 1.); tap(vec2(-.8, -.8), 1.); float z = -away.x * ${BLOOD_MOON_SCALE.toFixed(3)} / max(away.y, 1e-4); gl_FragDepth = clamp(.5 + .5 * (projectionMatrix[2][2] * z + projectionMatrix[3][2]) / -z, 0., 1.); gl_FragColor = sum / all;
}`;
export class HalfPicture {
  readonly scene = new THREE.Scene(); readonly quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; private readonly target = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, depthBuffer: false, count: 2 }); private due = false;  private readonly size = new THREE.Vector2(); private readonly was = new THREE.Color();
  constructor(parent: THREE.Object3D, private readonly camera: THREE.Camera, order: number) {
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { tFire: { value: this.target.textures[0] }, tFar: { value: this.target.textures[1] }, uPx: { value: new THREE.Vector2(1, 1) } }, vertexShader: "varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader: FRAG }));
    this.quad.renderOrder = order; this.quad.frustumCulled = this.quad.visible = false; this.quad.name = "gather-half"; parent.add(this.quad);
  }
  /** After the volume has been set for this frame. */
  show(on: boolean) { this.quad.visible = this.due = on; }
  /** Marches just before `scene` is drawn, with the camera exactly as that frame has it. */
  dispose() { this.target.dispose(); }
  draw(r: THREE.WebGLRenderer, camera: THREE.Camera) {
    if (!this.due || camera !== this.camera) return; this.due = false; r.getDrawingBufferSize(this.size); const w = Math.max(1, Math.ceil(this.size.x / 2)), h = Math.max(1, Math.ceil(this.size.y / 2)), t = this.target, back = r.getRenderTarget(), alpha = r.getClearAlpha(), auto = r.autoClear; r.getClearColor(this.was); r.setClearColor(0, 0); r.autoClear = true;
    if (t.width !== w || t.height !== h) t.setSize(w, h); (this.quad.material.uniforms.uPx!.value as THREE.Vector2).set(1 / w, 1 / h); r.setRenderTarget(t); r.render(this.scene, camera); r.setRenderTarget(back); r.setClearColor(this.was, alpha); r.autoClear = auto;
  }
}
