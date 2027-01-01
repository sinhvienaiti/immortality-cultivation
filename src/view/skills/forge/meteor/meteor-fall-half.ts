// Source: captures/tu-tien/meteor-fall/r14-src/meteor-fall-half.ts sha256 a020f8c226bd @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** Ray-marched fire in its own half-size picture (Claude, 24/12/2026, round 5). A march with a jittered start shows its jitter as dots when it is drawn
 * straight to the screen. Here the volumes are marched at a quarter of the pixels with twice the steps, and one quad per layer brings them back up through
 * a small soft kernel that lets no single hot texel through. Two layers, so rocks can still fly between the trails behind them and the blasts in front. */
import { hookScene } from "../../../scene-hooks";
import * as THREE from "three";
import type { Volume } from "./element-gather-kit";

const VERT = "varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }";
/** Nine bilinear taps, about 5 x 5 texels. Each counts less the hotter it is, so a lone hot texel melts into its neighbours while a hot area stays hot. */
const FRAG = /* glsl */ `
uniform sampler2D tFire; uniform vec2 uPx; uniform float uWide; varying vec2 vUv;
vec4 sum; float all;
void tap(vec2 o, float k) { vec4 c = texture2D(tFire, vUv + o * uPx * uWide); float w = k / (1. + .8 * max(c.r, c.g)); sum += c * w; all += w; }
void main() {
  sum = vec4(0.); all = 0.; tap(vec2(-1.6, -.6), .75); tap(vec2(.6, -1.6), .75); tap(vec2(1.6, .6), .75); tap(vec2(-.6, 1.6), .75); tap(vec2(0.), 1.2);
  if (sum.a + sum.r < .002) discard; // only where there is fire
  tap(vec2(-.8, .8), 1.); tap(vec2(.8, .8), 1.); tap(vec2(.8, -.8), 1.); tap(vec2(-.8, -.8), 1.); gl_FragColor = sum / all;
}`;

export class HalfFire {
  coarse = 2; // r6: 2.6 for Storm Swords, other films retain their half-size targets.
  readonly scenes = [new THREE.Scene(), new THREE.Scene()] as const; readonly quads: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[];
  private readonly targets = [0, 1].map(() => new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, depthBuffer: false })); private due = false; private hooked: THREE.Scene | null = null; private readonly size = new THREE.Vector2(); private readonly was = new THREE.Color();
  constructor(parent: THREE.Object3D, private readonly camera: THREE.Camera, orders: readonly [number, number]) {
    this.quads = this.targets.map((t, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { tFire: { value: t.texture }, uPx: { value: new THREE.Vector2(1, 1) }, uWide: { value: i ? .62 : 1 } }, vertexShader: VERT, fragmentShader: FRAG })); m.renderOrder = orders[i]!; m.frustumCulled = false; m.visible = false; m.name = `half-fire-${i}`; parent.add(m); return m; });
  }
  /** Takes a volume out of the picture and marches it in layer 0 (behind the rocks) or 1 (in front of them). */
  adopt(layer: 0 | 1, ...volumes: Volume[]) { for (const v of volumes) this.scenes[layer].add(v.mesh); }
  /** After every volume has been set for this frame. `front` the order at which layer 1 is laid over the picture. */
  frame(front: number) { this.quads.forEach((q, i) => { q.visible = this.scenes[i]!.children.some(o => o.visible); }); this.quads[1]!.renderOrder = front; this.due = true; }
  hide() { for (const q of this.quads) q.visible = false; this.due = false; }
  /** Draws the layers just before `scene` is drawn, with the camera exactly as that frame has it. */
  hook(scene: THREE.Scene) {
    if (this.hooked === scene) return;
    this.unhook?.();
    this.hooked = scene;
    this.unhook = hookScene(scene, "onBeforeRender", (renderer, _scene, camera) => this.draw(renderer, camera));
  }
  /** Links and draws both layers once. */
  warm(r: THREE.WebGLRenderer) { const all = this.scenes.flatMap(s => s.children), was = all.map(o => o.visible); for (const o of all) o.visible = true; this.frame(16); this.draw(r, this.camera); all.forEach((o, i) => { o.visible = was[i]!; }); this.hide(); }
  dispose() { for (const t of this.targets) t.dispose(); this.unhook?.(); this.unhook = undefined; this.hooked = null; }
  private unhook?: () => void;
  private draw(r: THREE.WebGLRenderer, camera: THREE.Camera) {
    if (!this.due || camera !== this.camera) return; this.due = false; r.getDrawingBufferSize(this.size); const w = Math.max(1, Math.ceil(this.size.x / this.coarse)), h = Math.max(1, Math.ceil(this.size.y / this.coarse)), back = r.getRenderTarget(), alpha = r.getClearAlpha(), auto = r.autoClear; r.getClearColor(this.was); r.setClearColor(0, 0); r.autoClear = true;
    this.quads.forEach((q, i) => { if (!q.visible) return; const t = this.targets[i]!; if (t.width !== w || t.height !== h) t.setSize(w, h); (q.material.uniforms.uPx!.value as THREE.Vector2).set(1 / w, 1 / h); r.setRenderTarget(t); r.render(this.scenes[i]!, camera); });
    r.setRenderTarget(back); r.setClearColor(this.was, alpha); r.autoClear = auto;
  }
}
