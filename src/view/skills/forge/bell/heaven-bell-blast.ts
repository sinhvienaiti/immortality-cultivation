// Source: captures/tu-tien/heaven-bell/r14-final-src/heaven-bell-blast.ts sha256 729b3e573316 @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise; in the game: hooked to the page's own camera; `warm`, `dispose`).
/** The breaking of the great bell (Claude, 24/12/2026, round 6; round 11: held longer, smoke late and thin, the wave is heaven-bell-wave.ts): a white-gold heart, tongues of energy with ember
 * at their ends, dark gold smoke lit from inside, all inside the picture. Two marched volumes in a half-size picture of their own, brought up through a soft kernel: that way of drawing (`soften`, `HalfFire`) is
 * learnt from meteor-fall-fire.ts and meteor-fall-half.ts of `.wt-ic-lab-meteor` (round 5, 24/12/2026); the shapes and colours here are the bell's own. */
import { hookScene } from "../../../scene-hooks";
import { splitSmoke } from "../split-volume";
import * as THREE from "three";
import { armVertex, type Kit, Volume } from "../meteor/element-gather-kit";
import { ease, fade } from "../light-skill-kit";

const V = (c: readonly number[]) => new THREE.Vector3(c[0], c[1], c[2]);
/** Burning gold, a little redder than the pieces of the bell. */
export const EMBER = [[.010, .004, .002], [.35, .082, .009], [1.35, .44, .042], [3.0, 1.50, .30], [5.3, 4.3, 2.4]].map(V);
const DUST = [[.016, .007, .003], [.30, .092, .012], [1.15, .44, .055], [2.4, 1.30, .28], [3.6, 2.7, 1.3]].map(V);

/** Flame: a heart that swells, and eleven torn tongues, longest upwards and to the sides, short towards the eye so that nothing is cut by the picture's edge. */
const FLAME_ARMS = armVertex(11, /* glsl */ `float w = f * 2.39996 + h, late = 1. - exp(-max(0., uAge - .03 * h2) * (6. + 4. * h));
    vec3 dir = normalize(vec3(cos(w), .25 + 1.25 * h * h2 + .35 * h2, sin(w)));
    float len = uR * (.60 + .34 * h) * late * uGrow * (1. - .50 * max(0., dir.z)) * uTall;`);
const FLAME = /* glsl */ `
flat in vec4 vArm[11];
flat in vec4 vWidth[3];
float gY, gC;
float form(vec3 p, inout vec3 q) {
  vec3 o = p - uC; float g = uGrow, nearer = max(0., o.z); gY = o.y / uH; gC = length(o * vec3(1., .9, 1.15)) / (uR * .5); float d = (length((o - vec3(0., uRise * .5, 0.)) * vec3(1., .92, o.z > 0. ? 1.30 : 1.)) - uR * .40 * g) * .85;
  if (d < uR * 1.2) for (int i = 0; i < 11; i++) {
    vec3 dir = vArm[i].xyz; float len = vArm[i].w, h2 = vWidth[i / 4][i % 4], t = clamp(dot(o, dir) / max(len, .01), 0., 1.);
    d = smin(d, length(o - dir * len * t - vec3(0., uRise * t * .4, 0.)) - uR * (.17 * (1. - .95 * t * t) * (.5 + .8 * h2)) * g, uR * .16); }
  float open_ = uR * .74 * (1. - exp(-max(0., uAge - .11) * 4.2)); if (open_ > .05) d = max(d, open_ - length((o + vec3(0., .5, 0.)) * vec3(1., 1.05, 1.1)));
  q = o * (1. - .16 * min(uAge, 2.)); q.y -= uAge * 1.9; return d;
}`;
const FLAME_SHADE = /* glsl */ `
  float cr = crease * crease, fold = smoothstep(.72, .34, bump), T = uHot * mix(1.16, .46, smoothstep(.12, .85, gC)) * (.10 + .66 * fold + .24 * smoothstep(.15, 1.8, depth) + .16 * cr) * (1. - .34 * smoothstep(.35, 1.0, gY)) + uA.x * exp(-gC * gC * 1.5); e = heat(T) * smoothstep(.13, .50, T) * (.26 + 1.08 * T);
  s = mix(vec3(.030, .014, .005), vec3(.17, .095, .032), sun * (.2 + .8 * sun)) * (1. - smoothstep(.20, .56, T)) * .5; k = mix(.10, 1.05, smoothstep(.10, .55, T));`;
/** Gold dust: thin rolls that spread low and wide over the court, lit from inside. */
const SMOKE = /* glsl */ `
float gY, gB;
float form(vec3 p, inout vec3 q) {
  vec3 o = p - uC; float g = uGrow, d = 9.; gY = o.y / uH; for (int i = 0; i < 9; i++) { float f = float(i), h = h11(f * 1.7 + uSeed), h2 = h11(f * 5.3 + uSeed + 1.), w = f * 2.39996 + h * .8, up = 1. - exp(-uAge * (1.1 + 1.3 * h)); vec3 c = vec3(cos(w) * uR * (.25 + .62 * h2) * (.4 + .6 * g), uH * (.10 + .80 * h * up), min(sin(w), .35) * uR * (.25 + .50 * h2) * (.4 + .6 * g) - uRise * up * h); float r = uR * (.24 + .20 * h2) * (.35 + .65 * g) * (.8 + .5 * up); d = smin(d, length((o - c) * vec3(1., 1.12, 1.)) - r, uR * .16); }
  gB = length(o - vec3(0., uH * .2, 0.)) / uR; q = o; float a = uAge * .5 * (1. - .4 * gY), ca = cos(a), sa = sin(a); q.xz = mat2(ca, -sa, sa, ca) * q.xz; q.y -= uAge * 1.5; return d;
}`;
const SMOKE_SHADE = /* glsl */ `
  float inside = uHot * exp(-gB * gB * 1.5), fold = smoothstep(.62, .30, bump), T = .34 + inside * (.26 + .42 * fold); e = heat(T) * fold * (.10 + 1.7 * inside); s = vec3(.26, .125, .034) * pow(sun, 1.4) * (.45 + .55 * inside) + vec3(.050, .022, .006); k = .62 * (.35 + .65 * fold) * (1. - .5 * smoothstep(.4, 1.1, gY));`;

/** Smoke that hardly covers what stands behind it: never a black cloud over the court. */
function thin(v: Volume): Volume { const m = v.mesh.material, a = "gl_FragColor = acc * uGain;"; if (!m.fragmentShader.includes(a)) throw new Error("heaven-bell: the volume moved"); m.fragmentShader = m.fragmentShader.replace(a, "gl_FragColor = vec4(acc.rgb, acc.a * .46) * uGain;"); return v; }
/** Soft skin for a marched volume: uneven steps, level 0 of every noise, so that thin fire fades out instead of breaking into dots. */
function soften(v: Volume): Volume {
  const m = v.mesh.material, S = "uStep", swap = (a: string, b: string) => { if (!m.fragmentShader.includes(a)) throw new Error("heaven-bell: the volume moved"); m.fragmentShader = m.fragmentShader.replace(a, b); };
  m.fragmentShader = "#undef texture2D\n#define texture2D(s, c) textureLod(s, c, 0.)\n" + m.fragmentShader;
  swap("if (d > uAmp) return d - uAmp * .85;", `if (d > uAmp) return max(d - uAmp * .85, ${S});`);
  swap("t += uStep * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));", "float gr1 = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * floor(mod(uTime * 60. + .5, 64.)), vec2(.06711056, .00583715)))); t += uStep * gr1;"); swap("b.b * .21", "b.r * .21");
  swap("if (d > 0.) { t += max(d * .8, uStep * .45); continue; }", `gr1 = fract(gr1 + .618034); if (d > ${S} * .70) { t += max(d * .72, ${S} * .70) * (.80 + .20 * gr1); continue; }`); swap("den = clamp(-d / (uStep * 1.6), 0., 1.)", `den = smoothstep(${S} * .70, -${S} * 2.3, d)`); swap("t += uStep;\n", "t += uStep * (.66 + .68 * gr1);\n"); return v;
}

const VERT = "varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }";
const FRAG = /* glsl */ `
uniform sampler2D tFire; uniform vec2 uPx; varying vec2 vUv; vec4 sum; float all;
void tap(vec2 o, float k) { vec4 c = texture2D(tFire, vUv + o * uPx); float w = k / (1. + .8 * max(c.r, c.g)); sum += c * w; all += w; }
void main() {
  sum = vec4(0.); all = 0.; tap(vec2(-1.6, -.6), .75); tap(vec2(.6, -1.6), .75); tap(vec2(1.6, .6), .75); tap(vec2(-.6, 1.6), .75); tap(vec2(0.), 1.2); if (sum.a + sum.r < .002) discard;
  tap(vec2(-.8, .8), 1.); tap(vec2(.8, .8), 1.); tap(vec2(.8, -.8), 1.); tap(vec2(-.8, -.8), 1.); gl_FragColor = sum / all;
}`;

export class BellBlast {
  private readonly volume;
  private readonly flame: Volume; private readonly smoke: Volume; readonly scene = new THREE.Scene(); private readonly quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; private readonly target = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, depthBuffer: false });
  private due = false; private hooked: THREE.Scene | null = null; private readonly size = new THREE.Vector2(); private readonly was = new THREE.Color();
  constructor(parent: THREE.Object3D, kit: Kit, private readonly camera: THREE.Camera, split = true) {
    const hold = new THREE.Group(); this.smoke = thin(soften(new Volume(hold, kit, SMOKE, SMOKE_SHADE, 0, 54))); this.flame = soften(new Volume(hold, kit, FLAME, FLAME_SHADE, 1, 62, FLAME_ARMS)); this.scene.add(this.smoke.mesh, this.flame.mesh);
    this.volume = splitSmoke(this.scene, this.smoke.mesh, "uStep", split);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { tFire: { value: this.target.texture }, uPx: { value: new THREE.Vector2(1, 1) } }, vertexShader: VERT, fragmentShader: FRAG })); this.quad.renderOrder = 6; this.quad.frustumCulled = false; this.quad.visible = false; this.quad.name = "bell-blast"; parent.add(this.quad);
  }
  /** After the tone has been bound to the scene: fire and smoke keep their own colours. */
  dress() { this.flame.u.uRamp = this.flame.mesh.material.uniforms.uRamp = { value: EMBER }; this.smoke.u.uRamp = this.smoke.mesh.material.uniforms.uRamp = { value: DUST }; }
  /** `e` seconds since the bell parted; `foot` where it stood. */
  update(e: number, foot: THREE.Vector3, seed: number, gain: number) {
    if (e < 0 || e > 2.3) { this.hide(); return; } const { flame: f, smoke: m } = this;
    if (e < 1.6) { const run = 1 - Math.exp(-e * 7.5), white = e < .05 ? 2.1 : 2.1 * Math.exp((.05 - e) / .018), hot = 1.32 * fade(e, .14, .52) + .34 * fade(e, .34, .70), lift = 2.2 * ease(e / 1.3); (f.u.uC!.value as THREE.Vector3).set(foot.x, 3.2 + .8 * run, foot.z - .6); (f.u.uA!.value as THREE.Vector3).set(white, 0, 0); (f.u.uHero!.value as THREE.Vector3).set(0, 0, 999); f.box([foot.x - 15, .05, foot.z - 13], [foot.x + 15, 15, foot.z + 7]); f.set({ uR: 14.6, uH: 11.0, uAge: e, uGrow: .10 + .90 * run, uErode: .20 + 1.65 * ease((e - .10) / .60), uHot: hot, uGain: gain * fade(e, .46, .56), uDense: 1.7, uAmp: 1.55, uFreq: .115, uStep: .30, uSeed: seed % 7}); f.u.uTall!.value = 1 + .15 * ease(e / .6); f.u.uRise!.value = lift; } else f.hide();
    if (e > .40) { const a = e - .40, g = .45 + .55 * (1 - Math.exp(-a * 2.6)); (m.u.uC!.value as THREE.Vector3).set(foot.x, .3 + .8 * ease(a / 2), foot.z - 1.6); (m.u.uHero!.value as THREE.Vector3).set(0, 0, 999); m.box([foot.x - 17, .05, foot.z - 14], [foot.x + 17, 6.6, foot.z + 5.5]); m.set({ uR: 13.5, uH: 4.0, uAge: a + .2, uGrow: g, uErode: .62 + 1.15 * ease((a - .20) / 1.10), uHot: .92 * Math.exp(-a * .95), uGain: gain * .72 * ease(a / .45) * fade(a, .80, .95), uDense: .62, uAmp: 1.8, uFreq: .115, uStep: .42, uSeed: seed % 5 + 2}); m.u.uRise!.value = 2.0; } else m.hide();
    this.quad.visible = this.flame.mesh.visible || this.smoke.mesh.visible; this.due = this.quad.visible;
  }
  hide() { this.flame.hide(); this.smoke.hide(); this.quad.visible = false; this.due = false; }
  /** Draws the volumes just before `scene` is drawn, with the camera exactly as that frame has it. */
  hook(scene: THREE.Scene) {
    if (this.hooked === scene) return;
    this.unhook?.();
    this.hooked = scene;
    this.unhook = hookScene(scene, "onBeforeRender", (renderer, _scene, camera) => this.draw(renderer, camera));
  }
  private unhook?: () => void;
  /** Links both volumes and draws them once. */
  warm(r: THREE.WebGLRenderer) { this.ready(true); this.draw(r, this.camera); this.ready(false); this.hide(); }
  dispose() { this.volume?.dispose(); this.due = false; this.unhook?.(); this.unhook = undefined; this.hooked = null; this.target.dispose(); }
  /** For the warm-up: everything on for one frame. */
  ready(on: boolean) { this.flame.mesh.visible = this.smoke.mesh.visible = this.quad.visible = this.due = on; }
  private draw(r: THREE.WebGLRenderer, camera: THREE.Camera) {
    if (!this.due || camera !== this.camera) return; this.due = false; r.getDrawingBufferSize(this.size); const w = Math.max(1, Math.ceil(this.size.x / 2)), h = Math.max(1, Math.ceil(this.size.y / 2)), t = this.target, back = r.getRenderTarget(), alpha = r.getClearAlpha(), auto = r.autoClear; r.getClearColor(this.was); r.setClearColor(0, 0); r.autoClear = true;
    if (t.width !== w || t.height !== h) t.setSize(w, h); (this.quad.material.uniforms.uPx!.value as THREE.Vector2).set(1 / w, 1 / h); r.setRenderTarget(t); r.render(this.scene, camera); r.setRenderTarget(back); r.setClearColor(this.was, alpha); r.autoClear = auto;
  }
}
