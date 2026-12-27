import { releaseQuad } from "../../match-resources";
// Source: captures/tu-tien/sword-guard-v17/APPROVED-r1/sword-guard-v17-kit.ts sha256 96496269a171 @22/12/2026 (RefractPass; same maths, one pass shared by every cast, a tint per lamp, half or quarter size by quality).
/**
 * One pass between the scene and the bloom, shared by every light-sword cast:
 * (1) samples the frame through the warp buffer, split a little by colour;
 * (2) gilds the paving: each lamp is a capsule over the ground, the pixel's
 * floor point is solved from its view ray and the scene's own colour is
 * multiplied, so the tile grain and joints stay; (3) a short radial blur.
 *
 * `join(tone)` gives a cast its own client: a group for its warp meshes, its
 * lamps and its blur. The pass is enabled only while a client is shown.
 *
 * Camera: the game shakes and punches the projection while the scene draws and
 * puts it back afterwards (fx.ts, camera-punch.ts), so the matrices are read by
 * a marker mesh at draw time, never from the camera when the pass runs.
 */
import * as THREE from "three";
import { FullScreenQuad, Pass } from "three/examples/jsm/postprocessing/Pass.js";
import type { Quality } from "../../../app/contracts";
import type { ToneSet } from "./tone";

/** Lamps of one client, as in the lab. */
export const LAMPS = 8;
/** Two wards and a galaxy at once. */
const TOTAL = LAMPS * 3;

/** Warp buffer divisor and blur samples; null: the tier draws without the pass. */
export const REFRACT_TIERS: Readonly<Record<Quality, { readonly divide: number; readonly taps: number } | null>> = {
  ultra: { divide: 2, taps: 10 }, high: { divide: 2, taps: 10 }, medium: { divide: 4, taps: 6 }, low: null,
};

export interface RefractClient {
  /** Parent of this cast's warp meshes. */
  readonly warp: THREE.Group;
  /** Shown clients keep the pass on; call it every drawn frame or once per cast. */
  shown: boolean;
  /** Start of the cast's frame: no lamps, no blur. */
  begin(): void;
  /** A capsule of light from `a` to `b` over the floor (metres). False when this cast's lamps are used up. */
  lamp(a: THREE.Vector3, b: THREE.Vector3, radius: number, power: number): boolean;
  /** Radial blur towards a point of the screen (uv 0–1, y up). */
  blur(amount: number, u: number, v: number): void;
  leave(): void;
}

class Client implements RefractClient {
  readonly warp = new THREE.Group();
  shown = false;
  readonly a = Array.from({ length: LAMPS }, () => new THREE.Vector4());
  readonly b = Array.from({ length: LAMPS }, () => new THREE.Vector4());
  lamps = 0;
  blurAmount = 0;
  readonly at = new THREE.Vector2(.5, .5);
  constructor(readonly tone: ToneSet, private readonly gone: (client: Client) => void) { this.warp.name = "refract-" + tone.name; }
  begin(): void { this.lamps = 0; this.blurAmount = 0; }
  lamp(a: THREE.Vector3, b: THREE.Vector3, radius: number, power: number): boolean {
    if (power <= .01) return true;
    if (this.lamps >= LAMPS) return false;
    this.a[this.lamps]!.set(a.x, a.y, a.z, radius); this.b[this.lamps++]!.set(b.x, b.y, b.z, power);
    return true;
  }
  blur(amount: number, u: number, v: number): void { this.blurAmount = amount; this.at.set(u, v); }
  leave(): void { this.shown = false; this.begin(); this.gone(this); }
}

/** Something under `root` would draw. */
function draws(root: THREE.Object3D): boolean {
  if (!root.visible) return false;
  if ((root as THREE.Mesh).isMesh) return true;
  return root.children.some(draws);
}

export class RefractPass extends Pass {
  /** The warp meshes of every client; prewarm.ts compiles it with the main scene. */
  readonly scene = new THREE.Scene();
  readonly target = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, depthBuffer: false });
  readonly material: THREE.ShaderMaterial;
  /** The matrices the last scene render used. */
  readonly camera = new THREE.PerspectiveCamera();
  divide = 2;
  private readonly quad: FullScreenQuad;
  private readonly cleared = new THREE.Color();
  constructor() {
    super();
    this.scene.matrixWorldAutoUpdate = true;
    this.camera.matrixAutoUpdate = this.camera.matrixWorldAutoUpdate = false;
    const four = () => Array.from({ length: TOTAL }, () => new THREE.Vector4());
    this.material = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false,
      uniforms: { tDiffuse: { value: null }, tWarp: { value: this.target.texture }, uWarp: { value: 0 }, uAspect: { value: 1 }, uInv: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() },
        uA: { value: four() }, uB: { value: four() }, uTint: { value: Array.from({ length: TOTAL }, () => new THREE.Vector3()) }, uLamps: { value: 0 }, uTaps: { value: 10 },
        uBlur: { value: 0 }, uLemon: { value: 0 }, uAt: { value: new THREE.Vector2(.5, .5) } },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse, tWarp; uniform float uWarp, uAspect, uBlur, uLemon; uniform mat4 uInv; uniform vec3 uEye, uTint[${TOTAL}]; uniform vec4 uA[${TOTAL}], uB[${TOTAL}]; uniform vec2 uAt; uniform int uLamps, uTaps; varying vec2 vUv;
        void main() {
          vec2 w = uWarp > 0. ? texture2D(tWarp, vUv).xy * vec2(1. / uAspect, 1.) : vec2(0.);
          vec3 c;
          if (uBlur > .0005) {
            vec2 d = (uAt - vUv) * uBlur; vec3 sum = vec3(0.); float n = float(uTaps);
            float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
            for (int i = 0; i < 10; i++) { if (i >= uTaps) break; float k = (float(i) + j) / n; sum += min(texture2D(tDiffuse, vUv + w + d * k).rgb, vec3(6.)); }
            c = sum / n;
          } else if (dot(w, w) > 1e-9) c = vec3(texture2D(tDiffuse, vUv + w * .9).r, texture2D(tDiffuse, vUv + w).g, texture2D(tDiffuse, vUv + w * 1.12).b);
          else c = texture2D(tDiffuse, vUv).rgb;
          vec4 f = uInv * vec4((vUv + w) * 2. - 1., 1., 1.);
          vec3 ray = f.xyz / f.w - uEye, g = uEye - ray * (uEye.y / min(ray.y, -.001));
          vec3 lit = vec3(0.);
          for (int i = 0; i < ${TOTAL}; i++) {
            if (i >= uLamps) break;
            vec3 a = uA[i].xyz, b = uB[i].xyz - a; float t = clamp(dot(g - a, b) / max(dot(b, b), .001), 0., 1.);
            vec3 q = a + b * t - g; float d2 = dot(q, q), r2 = uA[i].w * uA[i].w;
            // Lambert on a level floor: a low lamp falls off faster sideways than a high one.
            lit += uTint[i] * (uB[i].w * (r2 / (r2 + d2)) * (r2 / (r2 + d2)) * (.35 + .65 * abs(q.y) / sqrt(d2 + .01)));
          }
          // Very hot gold goes lemon-white, not pink, when the tone mapper folds it.
          c.g = mix(c.g, max(c.g, c.r * .94), smoothstep(.8, 3.2, c.r) * .42 * uLemon);
          vec3 base = min(c, vec3(.3));
          c += base * lit;
          if (!(c.r + c.g + c.b < 1e4)) c = vec3(0.);
          gl_FragColor = vec4(c, 1.);
        }` });
    this.quad = new FullScreenQuad(this.material);
    this.enabled = false;
  }
  override setSize(w: number, h: number): void {
    this.target.setSize(Math.max(1, Math.floor(w / this.divide)), Math.max(1, Math.floor(h / this.divide)));
    this.material.uniforms.uAspect!.value = w / Math.max(1, h);
  }
  override render(renderer: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget): void {
    if (this.target.width !== Math.max(1, Math.floor(read.width / this.divide)) || this.target.height !== Math.max(1, Math.floor(read.height / this.divide))) this.setSize(read.width, read.height);
    const u = this.material.uniforms, warps = this.scene.children.some(draws);
    if (warps) {
      const alpha = renderer.getClearAlpha(), auto = renderer.autoClear;
      renderer.getClearColor(this.cleared);
      renderer.setRenderTarget(this.target); renderer.setClearColor(0, 0); renderer.autoClear = true;
      renderer.render(this.scene, this.camera);
      renderer.setClearColor(this.cleared, alpha); renderer.autoClear = auto;
    }
    u.tDiffuse!.value = read.texture; u.uWarp!.value = warps ? 1 : 0;
    (u.uInv!.value as THREE.Matrix4).multiplyMatrices(this.camera.matrixWorld, this.camera.projectionMatrixInverse);
    (u.uEye!.value as THREE.Vector3).setFromMatrixPosition(this.camera.matrixWorld);
    renderer.setRenderTarget(this.renderToScreen ? null : write);
    this.quad.render(renderer);
  }
  /** Copies what `camera` draws with now. */
  capture(camera: THREE.Camera): void {
    const own = this.camera;
    own.projectionMatrix.copy(camera.projectionMatrix); own.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    own.matrixWorld.copy(camera.matrixWorld); own.matrixWorldInverse.copy(camera.matrixWorld).invert();
  }
  override dispose(): void { this.target.dispose(); this.material.dispose(); releaseQuad(this.quad); }
}

/** The post chain and scene the pass lives in; test hosts have neither. */
export interface RefractHost {
  readonly composer?: { readonly passes: Pass[]; insertPass(pass: Pass, index: number): void; removePass(pass: Pass): void };
  readonly bloom?: Pass;
  readonly scene?: THREE.Object3D;
  readonly camera?: THREE.Camera;
  quality(): Quality;
}

export class RefractShare {
  readonly pass: RefractPass | null;
  private readonly clients = new Set<Client>();
  private readonly marker: THREE.Mesh | null = null;
  constructor(private readonly host: RefractHost) {
    const { composer, bloom, scene, camera } = host;
    if (!composer?.insertPass || !bloom || typeof scene?.add !== "function") { this.pass = null; return; }
    this.pass = new RefractPass();
    // Render → a boss's heat haze (always put at 1) → this → bloom, whichever came first.
    const at = composer.passes.indexOf(bloom);
    composer.insertPass(this.pass, at < 0 ? Math.min(1, composer.passes.length) : at);
    if (camera) this.pass.capture(camera);
    const shape = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(9), 3));
    this.marker = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false, fog: false }));
    this.marker.name = "refract-camera"; this.marker.frustumCulled = false; this.marker.visible = false;
    this.marker.onBeforeRender = (_gl, _scene, drawn) => this.pass!.capture(drawn);
    scene.add(this.marker);
  }
  /** A cast's share of the pass. Without a post chain the client works and draws nothing. */
  join(tone: ToneSet): RefractClient {
    const client = new Client(tone, gone => { gone.warp.removeFromParent(); this.clients.delete(gone); this.frame(); });
    this.clients.add(client); this.pass?.scene.add(client.warp);
    return client;
  }
  get enabled(): boolean { return this.pass?.enabled ?? false; }
  /** Once a drawn frame, after the skills: merges the clients into the pass. */
  frame(): void {
    const { pass } = this;
    if (!pass) return;
    const tier = REFRACT_TIERS[this.host.quality()] ?? null;
    let lamps = 0, blur = 0, lemon = 0, shown = false;
    const u = pass.material.uniforms, a = u.uA!.value as THREE.Vector4[], b = u.uB!.value as THREE.Vector4[], tint = u.uTint!.value as THREE.Vector3[];
    for (const client of this.clients) {
      client.warp.visible = client.shown;
      if (!client.shown) continue;
      shown = true; lemon = Math.max(lemon, client.tone.lemon);
      for (let i = 0; i < client.lamps && lamps < TOTAL; i++, lamps++) {
        a[lamps]!.copy(client.a[i]!); b[lamps]!.copy(client.b[i]!);
        tint[lamps]!.set(client.tone.floor.r, client.tone.floor.g, client.tone.floor.b);
      }
      // One blur a frame: two centres would smear each other.
      if (client.blurAmount > blur) { blur = client.blurAmount; (u.uAt!.value as THREE.Vector2).copy(client.at); }
    }
    u.uLamps!.value = lamps; u.uBlur!.value = blur; u.uLemon!.value = lemon;
    if (tier) { u.uTaps!.value = tier.taps; pass.divide = tier.divide; }
    pass.enabled = shown && tier !== null;
    this.marker!.visible = pass.enabled;
  }
  dispose(): void {
    this.clients.clear();
    if (!this.pass) return;
    this.host.composer!.removePass(this.pass); this.pass.dispose();
    this.marker!.removeFromParent(); this.marker!.geometry.dispose(); (this.marker!.material as THREE.Material).dispose();
  }
}
