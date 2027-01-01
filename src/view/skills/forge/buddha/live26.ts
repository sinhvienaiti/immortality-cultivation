import { textureTier } from "../../../texture-budget";
// golden-palm/r17-src/live26.ts · SHA-256 c5e6945f84a15b378bf9d92b0b3e782db6b5b4e475215cad8610c3535a836689
/** Như Lai r12w = r12p's (27/12/2026; lab only, STEP 18.1): THE MATCH ITSELF UNDER THE PALM. The game's own hero and herd, alive and where they stand, seen by the painting's eye (horizon at y 638 of 941) into a picture of their own; the painted shots lay it on their court in flat tones with an inked edge (`FLAT`). */
import * as THREE from "three";
const F = 800; /** the eye of the drawn shot: metres up, and behind the hero; its hero stands at y 808 */ export const EYE = { h: 5.5, back: 800 / ((808 - 638) / 5.5) } as const;
export const FLAT = /* glsl */ `uniform sampler2D tLive; vec4 flatten(vec2 uv, float dim) { vec4 q = texture2D(tLive, uv); vec2 d = 1.25 / vec2(textureSize(tLive, 0)); float e = min(min(texture2D(tLive, uv + vec2(d.x, 0.)).a, texture2D(tLive, uv - vec2(d.x, 0.)).a), min(texture2D(tLive, uv + vec2(0., d.y)).a, texture2D(tLive, uv - vec2(0., d.y)).a)); if (q.a < .02) return vec4(0.); vec3 c = pow(max(q.rgb / q.a, 0.), vec3(.4545)); float l = max(dot(c, vec3(.3, .55, .15)), .02), t = mix(.17, .29, smoothstep(.20, .26, l)); t = mix(t, .44, smoothstep(.46, .54, l)); c = mix(vec3(t), c / l * t, 1.15); c = mix(vec3(.085, .055, .025), c, smoothstep(.35, .95, e)); return vec4(clamp(c, 0., 1.) * dim, 1.) * q.a; }`;
export class Live {
  private readonly cam = new THREE.PerspectiveCamera(); private top: THREE.Scene | null = null;  readonly tex: THREE.IUniform; private readonly rt: THREE.WebGLRenderTarget; private readonly keep = new THREE.Color();
  constructor(w: number, h: number, private readonly layer: number) {
    const tier = textureTier(), scale = tier === "low" ? .5 : tier === "medium" ? .75 : 1;
    this.rt = new THREE.WebGLRenderTarget(Math.round(w * scale), Math.round(h * scale), { samples: tier === "ultra" ? 4 : 0, type: THREE.HalfFloatType });
    this.tex = { value: this.rt.texture }; this.cam.matrixAutoUpdate = true;
  }
  dispose() { this.rt.dispose(); }
  /** Borrow the hero and the current crowd only for this off-screen draw. */
  private readonly masks = new Map<THREE.Object3D, number>();
  who(top: THREE.Scene, herd: THREE.Object3D | null, man = true) {
    this.top = top;
    const on = (o: THREE.Object3D) => {
      if (!this.masks.has(o)) this.masks.set(o, o.layers.mask);
      o.layers.enable(this.layer);
    };
    if (herd) herd.traverse(o => { if (o.name !== "crowd-shadows") on(o); });
    if (man) (top.getObjectByName("hero-a3") ?? top.getObjectByName("player-body"))?.traverse(on);
    top.traverse(o => { if ((o as THREE.Light).isLight) on(o); });
  }
  /** the painting's rectangle x0..x1, y0..y1 as seen from `at`, level, towards -z */ shoot(r: THREE.WebGLRenderer, at: THREE.Vector3, x0: number, y0: number, x1: number, y1: number, f = F) {
    const S = this.top; if (!S) return; const n = .3, c = this.cam; c.position.copy(at); c.rotation.set(0, 0, 0); c.updateMatrixWorld(true); c.projectionMatrix.makePerspective((x0 - 836) / f * n, (x1 - 836) / f * n, (638 - y0) / f * n, (638 - y1) / f * n, n, 220); c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.layers.set(this.layer);
    const bg = S.background, fog = S.fog, was = r.getRenderTarget(), al = r.getClearAlpha(), auto = r.autoClear, sh = r.shadowMap.autoUpdate, tone = r.toneMapping, vis = S.visible; r.getClearColor(this.keep); S.background = null; S.fog = null; S.visible = true; r.shadowMap.autoUpdate = false; r.toneMapping = THREE.NoToneMapping; r.autoClear = true; r.setRenderTarget(this.rt); r.setClearColor(0x000000, 0); const before = S.onBeforeRender, after = S.onAfterRender;
    S.onBeforeRender = S.onAfterRender = () => {};
    try { r.render(S, c); } finally {
      for (const [o, mask] of this.masks) o.layers.mask = mask;
      this.masks.clear();
      S.onBeforeRender = before; S.onAfterRender = after;
    S.background = bg; S.fog = fog; S.visible = vis; r.shadowMap.autoUpdate = sh; r.toneMapping = tone; r.autoClear = auto; r.setClearColor(this.keep, al); r.setRenderTarget(was); }
  }
}
