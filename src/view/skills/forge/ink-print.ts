import { releaseQuad } from "../../match-resources";
/** One print of ink at the great contact of a skill, shared by the skills that have one: the finished picture becomes two tones for four frames and tears open from the middle.
 * Drawn on the canvas after the post chain, before the numbers. Never on Low, never with reduced motion. Everything it draws with is linked and allocated by `warm`, before the match. */
import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { gameImages } from "../../game-assets";
import { FORGE } from "./light-skill-kit";
import type { ForgePage } from "./view";

export const INK_FRAMES = 4;
/** Seconds before the blow in which a picture size that changed since the warm-up is made anew. */
const EARLY = 1;
/** The camera layer on which the solid silhouettes are drawn. */
const FIGURE = 30;
const fragmentShader = /* glsl */ `
uniform sampler2D picture, brush, figures; uniform vec2 centre, pixel; uniform float phase, gain; uniform vec3 paper, ink; varying vec2 v;
float stamp(vec2 q) { vec2 uv = .5 + q; return texture2D(brush, clamp(uv, .001, .999)).r * (1. - smoothstep(.45, .5, max(abs(q.x), abs(q.y)))); }
float light(vec2 uv) { return dot(texture2D(picture, uv).rgb, vec3(.26, .57, .17)); }
void main() {
  vec3 src = texture2D(picture, v).rgb;
  vec2 p = (v - centre) * vec2(pixel.y / pixel.x, 1.); float r = length(p); vec2 dir = p / max(.01, r);
  dir += vec2(-dir.y, dir.x) * (.128 * r + .014 * sin(r * 18. + dir.y * 7.));
  vec2 fibre = vec2(dir.x * dir.y, dir.x * dir.x - dir.y * dir.y); float grain = texture2D(brush, .5 + .39 * fibre + .079 * p).r;
  vec2 q = p * (1. - .06 * grain) + vec2(-p.y, p.x) * (.113 * r + .012 * grain);
  float tear = stamp(q / (1.45 + .16 * phase)) + .76 * stamp(mat2(.78, .63, -.63, .78) * q / (2.3 + .14 * phase));
  vec4 m = texture2D(figures, v); vec2 d = pixel * 3.;
  float rim = max(max(texture2D(figures, v + d).a, texture2D(figures, v - d).a), max(texture2D(figures, v + vec2(d.x, -d.y)).a, texture2D(figures, v + vec2(-d.x, d.y)).a));
  float l = light(v), edge = light(v + d) + light(v - d) + light(v + vec2(d.x, -d.y)) + light(v + vec2(-d.x, d.y)) - 4. * l;
  float black = max(step(.40, tear), step(.35, edge)); black = max(black, 1. - step(.05 + .16 * smoothstep(.30, .95, r), l + .05 * grain));
  if (rim > .25) black = 0.; if (m.a > .45) black = 1.;
  vec3 print = mix(paper * (1. - .10 * grain), ink, black);
  float keep = .51 * grain * smoothstep(.16, .52, r) + .76 * tear + .24 * m.a + .25 * r + .14 * black, reveal = phase < 1.5 ? 1. : step(phase < 2.5 ? .20 : .69, keep);
  gl_FragColor = vec4(mix(src, print, gain * reveal), 1.);
}`;

/** What stays a solid shape in the print: no light and no veil of the hero or of a foe. */
const solid = (m: THREE.Material | THREE.Material[]) => Array.isArray(m) || m.blending === THREE.NormalBlending && (!m.transparent || m.depthWrite);

export class InkPrint {
  /** As the post chain's own buffers (kit/three/stage.ts), so that the foes are drawn into it with what is linked for them already. */
  private readonly mask = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  private readonly uniforms = { picture: { value: new THREE.FramebufferTexture(1, 1) }, figures: { value: this.mask.texture }, brush: { value: null as THREE.Texture | null }, pixel: { value: new THREE.Vector2() }, centre: { value: new THREE.Vector2() }, phase: { value: 0 }, gain: { value: 0 }, paper: { value: new THREE.Color() }, ink: { value: new THREE.Color() } };
  private readonly material = new THREE.ShaderMaterial({ uniforms: this.uniforms, depthWrite: false, depthTest: false, blending: THREE.NoBlending, vertexShader: "varying vec2 v; void main(){v=uv; gl_Position=vec4(position.xy,0.,1.);}", fragmentShader });
  private readonly quad = new FullScreenQuad(this.material);
  private readonly size = new THREE.Vector2(); private readonly at = new THREE.Vector3(); private readonly proj = new THREE.Vector3(); private readonly clear = new THREE.Color(); private readonly marked: THREE.Object3D[] = [];
  private readonly off: () => void; private age = -9;
  readonly loaded: Promise<void>;
  /** Colours as seen on the screen. */
  constructor(private readonly page: ForgePage, colours: { readonly paper: THREE.ColorRepresentation; readonly ink: THREE.ColorRepresentation }, private readonly reduced: boolean) {
    this.uniforms.paper.value.set(colours.paper).convertLinearToSRGB(); this.uniforms.ink.value.set(colours.ink).convertLinearToSRGB();
    this.off = page.overlay({ draw: r => this.draw(r) });
    this.loaded = reduced ? Promise.resolve() : gameImages.loadAsync(FORGE + "vfx/palms/cracked-brush-burst-mask.png").then(t => { t.colorSpace = THREE.NoColorSpace; page.upload?.(t); this.uniforms.brush.value = t; });
  }
  private get on() { return !this.reduced && this.uniforms.brush.value !== null && this.page.low?.() !== true; }
  /** Before the match: every program and picture of it once, unseen. */
  warm(r: THREE.WebGLRenderer) { if (this.on) { this.fit(r); this.print(r, 0, 0); } }
  /** `age` seconds since the blow (negative before it), `at` its place in the world. */
  update(age: number, at: THREE.Vector3) { this.age = age; this.at.copy(at); }
  hide() { this.age = -9; }
  private draw(r: THREE.WebGLRenderer) {
    const frame = Math.floor(this.age * 60 + .01); if (this.age < -EARLY || frame >= INK_FRAMES || !this.on) return;
    if (frame < 0) { if (this.fit(r)) this.print(r, 0, 0); } else { this.fit(r); this.print(r, frame, 1); }
  }
  /** True when the canvas has another size than its pictures had. */
  private fit(r: THREE.WebGLRenderer): boolean {
    const u = this.uniforms, { x: w, y: h } = r.getDrawingBufferSize(this.size), was = u.picture.value; if (was.image.width === w && was.image.height === h) return false;
    was.dispose(); u.picture.value = new THREE.FramebufferTexture(w, h); this.mask.setSize(w, h); u.pixel.value.set(1 / w, 1 / h); return true;
  }
  private print(r: THREE.WebGLRenderer, frame: number, gain: number) {
    const u = this.uniforms, old = r.getRenderTarget(), auto = r.autoClear;
    try {
      r.setRenderTarget(null); r.copyFramebufferToTexture(u.picture.value); this.figures(r);
      this.proj.copy(this.at).project(this.page.eye); u.centre.value.set(.5 + .5 * this.proj.x, .5 + .5 * this.proj.y); u.phase.value = frame; u.gain.value = gain;
      r.autoClear = false; r.setRenderTarget(null); this.quad.render(r);
    } finally { r.autoClear = auto; r.setRenderTarget(old); }
  }
  /** The foes and the hero as solid shapes. They are picked by a camera layer and nothing is hidden: every light of the scene stays counted, or each lit material of the crowd would be linked anew at the blow. */
  private figures(r: THREE.WebGLRenderer) {
    const { scene, eye } = this.page, { marked } = this, layers = eye.layers.mask, back = scene.background, shadows = r.shadowMap.autoUpdate, alpha = r.getClearAlpha(); r.getClearColor(this.clear);
    const mark = (o: THREE.Object3D) => { o.layers.enable(FIGURE); marked.push(o); }, walk = (o: THREE.Object3D) => { if (!o.visible) return; const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined; if (m) { if (!solid(m)) return; mark(o); } for (const c of o.children) walk(c); };
    for (const o of this.page.alive()) walk(o); scene.traverseVisible(o => { if ((o as THREE.Light).isLight) mark(o); });
    try { eye.layers.set(FIGURE); scene.background = null; r.shadowMap.autoUpdate = false; r.autoClear = true; r.setClearColor(0, 0); r.setRenderTarget(this.mask); r.render(scene, eye); }
    finally { eye.layers.mask = layers; scene.background = back; r.shadowMap.autoUpdate = shadows; r.setClearColor(this.clear, alpha); for (const o of marked) o.layers.disable(FIGURE); marked.length = 0; }
  }
  dispose() { this.off(); this.mask.dispose(); this.uniforms.picture.value.dispose(); releaseQuad(this.quad); this.material.dispose(); }
}
