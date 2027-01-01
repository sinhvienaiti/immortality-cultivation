import { releaseQuad } from "../../../match-resources";
// Source: captures/tu-tien/sword-storm/r6-src/storm-held.ts sha256 fde09ebeb2ce (25/12/2026).
/** The held breath of Sword Rain (Claude, 25/12/2026): the storm stands still and every drop is a sword. Its own picture, drawn over the graded court before the other passes: far a fine veil of
 * drops, in the middle blades half out of their water, close to the eye a few huge drops, each a lens with the court upside down in it and a blade inside. One cold light from behind and above. */
import { SWORD_RAIN_SCALE as SCALE } from "../../../../content/data/sword-rain";
import * as THREE from "three";
import { FullScreenQuad, Pass } from "three/examples/jsm/postprocessing/Pass.js";
import type { Kit } from "../meteor/element-gather-kit";
import { FORGE } from "./storm-forge";

type U = Record<string, THREE.IUniform>;
export const PRE = { transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, forceSinglePass: true } as const;
/** The light: where it stands beyond the top edge of the picture (0…1, up), and from which side it comes to what hangs in the air. */
export const SUN = { x: .63, y: 1.10 } as const;
export const LIT = /* glsl */ `
const vec2 SUNWAY = vec2(.42, .907); uniform vec4 uSee; uniform sampler2D uNoise; uniform float uTime; uniform vec4 uStorm; // aspect, hero on the picture, how much it holds · how far the dark has rolled in, flash of the bolt, how far the cloud is torn, how far the day is back
uniform sampler2D tDepth; uniform vec2 uClip;
/** Gone where something of the court (a foe, a bush) stands more than slack metres in front of it. */
void behind(float slack) { float d = texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r; if (d > 0. && d < 1. && uClip.x * uClip.y / (uClip.y - d * (uClip.y - uClip.x)) < 1. / gl_FragCoord.w - slack) discard; }
/** How much of the one light reaches this place of the picture. */
float reach(vec2 uv) { vec2 d = (uv - vec2(${SUN.x}, ${SUN.y})) * vec2(uSee.x * .98, 1.); return exp(-dot(d, d) * 1.95 / (1. + .22 * uStorm.z)) * (1. + .12 * uStorm.z); }`;
/** How far one drop is on its way: length of the blade, front and tail of the water along it (forwards from its middle), how thick the water, how far up the blade is steel (0 point … 1 pommel). In lengths. */
export const STAGE = /* glsl */ `
float gLen, gFront, gTail, gThick, gSteel;
void stage(float g) { float b = mild(g * 1.30), s = mild((g - .62) / .38); gLen = mix(.47, 1., b); gFront = mix(mix(.31, .03, b), -.40, s); gTail = mix(mix(-.45, -.70, b), -.80, s); gThick = mix(.150, .104, b) * (1. - s); gSteel = (gLen * .5 - gFront) / gLen + .02 + .30 * s; }`;

/** The court under the storm light: colour goes, the light falls from the far side, he keeps his own. */
const GRADE = /* glsl */ `
uniform sampler2D tDiffuse; uniform vec4 uStrike; uniform mat4 uCam; uniform vec2 uTan; varying vec2 vUv; ${LIT}
vec3 court(vec2 uv) {
  vec3 ray3 = mat3(uCam) * vec3((uv * 2. - 1.) * uTan, -1.), g = uCam[3].xyz - ray3 * uCam[3].y / ray3.y;
  vec3 c = texture2D(tDiffuse, uv).rgb; float y = dot(c, vec3(.2126, .7152, .0722)), hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b)), loud = smoothstep(.30, .72, (hi - lo) / max(hi, .004)), blue = smoothstep(.0, .25, (c.b - c.r) / max(hi, .004)) * smoothstep(-.1, .1, c.g - c.r);
  vec2 h = (uv - uSee.yz) * vec2(uSee.x, 1.); float y0 = y; float me = smoothstep(.085, .040, length(h * vec2(1.15, 1.))) * (.25 + .75 * smoothstep(.012, .05, hi)), l = reach(uv);
  y = 1.7 * y / (1. + 10. * y); vec3 set = y * mix(vec3(.64, .92, 1.26), vec3(.90, 1.02, 1.14), uStorm.z) * mix(1., .34, loud * (1. - .5 * blue)); set *= .10 + 2.1 * l; set = set * set / (set + .020) * 1.3;
  // The bolt: the whole court for a moment in its light, most of all round the sword it strikes; the wet stone throws it back.
  if (uStorm.y > .002) { float r = distance(g.xz, uStrike.xz), near = exp(-r * r * .0065); set += vec3(.72, .78, 1.34) * uStorm.y * (min(y0, .9) * (.42 + 3.2 * near) + smoothstep(.5, 2.2, y0) * near * .8); }
  float hazy; // Mist that the light hangs in, thick at the far side, gone at our feet.
  float n = texture2D(uNoise, uv * vec2(.42, .30) + vec2(uTime * .006, 0.)).r * .6 + texture2D(uNoise, uv * vec2(1.1, .62) - vec2(uTime * .010, .3)).g * .4; vec2 d = (uv - vec2(${SUN.x}, ${SUN.y})) * vec2(uSee.x, 1.); float an = atan(d.x, -d.y), ray = texture2D(uNoise, vec2(an * .42 + .13, .37 + uTime * .004)).r * .6 + texture2D(uNoise, vec2(an * 1.25, .71)).g * .4;
  vec3 mist = vec3(.034, .052, .074) * pow(l, 1.6) * (.10 + 2.2 * n * n) + vec3(.40, .53, .64) * exp(-dot(d, d) * 15.) + vec3(.085, .125, .165) * smoothstep(.44, .72, ray) * exp(-length(d) * 2.1) * (1. + 1.4 * uStorm.z);
  // At the far side the cloud lies on the court: no rim, no edge of the world, only its folds with the light behind them.
  { vec2 q = uv * vec2(uSee.x, 1.) * vec2(.36, .62) + vec2(uTime * .004, 0.); float a1 = texture2D(uNoise, q).r, a2 = texture2D(uNoise, q * 2.7 + (a1 - .5) * .22 + .31).g, a3 = texture2D(uNoise, q * 6.9 + (a2 - .5) * .12 + .7).b, fold = a1 * .48 + a2 * .34 + a3 * .18; hazy = smoothstep(.70, 1.04, uv.y + .42 * (fold - .5) + .07 * exp(-dot(d, d) * 3.)); float lee = smoothstep(.34, .66, fold); set = mix(set, vec3(.006, .010, .016) + vec3(.100, .148, .200) * (.18 + lee * lee * 1.5) * (pow(l, 1.25) + uStorm.y * vec3(1.5, 1.6, 2.7) * (.25 + lee) * exp(-4.5 * pow(uv.x - uStrike.w, 2.))), hazy * .92 * (1. - .75 * smoothstep(.45, .9, uStorm.z) * smoothstep(.95, .2, length(d)))); }
  return mix(set, c * vec3(2.1, 2.2, 2.35), me) + mist * (1. - .7 * me) + vec3(.026, .042, .060) * pow(smoothstep(.34, .0, length((h + vec2(0., .035)) * vec2(1., 1.9))), 1.5) * (1. - me) * (.5 + 9. * y);
}`;
const FLAT = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }";

export class Held extends Pass {
  readonly scene = new THREE.Scene(); readonly u: U; private readonly base = new THREE.WebGLRenderTarget(960, 540, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); private readonly whole: THREE.WebGLRenderTarget;
  private readonly grade: FullScreenQuad; private readonly lay: FullScreenQuad; private readonly was = new THREE.Color(); private readonly p = new THREE.Vector3();
  constructor(private readonly camera: THREE.PerspectiveCamera, kit: Kit, low: boolean) {
    super(); this.whole = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: low ? 0 : 4 }); this.enabled = false; this.u = { tBase: { value: this.base.texture }, uSee: { value: new THREE.Vector4(16 / 9, .5, .3, 0) }, uNoise: kit.tone.grain, uTime: kit.tone.time, uCam: { value: camera.matrixWorld }, uTan: { value: new THREE.Vector2() }, tDiffuse: { value: null }, tDepth: { value: null }, uClip: { value: new THREE.Vector2(.05, 420) }, tWhole: { value: this.whole.texture }, uStorm: { value: new THREE.Vector4(1, 0, 0, 0) }, uStrike: { value: new THREE.Vector4(0, 0, 0, .5) }, uOver: { value: new THREE.Vector4() }, uRed: { value: 0 } };
    const graded = () => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: this.u, vertexShader: FLAT, fragmentShader: GRADE + "void main() { gl_FragColor = vec4(court(vUv), 1.); }" }); this.grade = new FullScreenQuad(graded());
    this.lay = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: this.u, vertexShader: FLAT, fragmentShader: `uniform sampler2D tDiffuse, tWhole; uniform float uRed; uniform vec4 uStrike; varying vec2 vUv; ${LIT}
    // The dark comes over from the far side and the day comes back out of the tear, both as the ragged edge of a cloud.
    void main() { float n = texture2D(uNoise, vUv * vec2(.52, .40) + .17).r * .65 + texture2D(uNoise, vUv * vec2(1.7, 1.2) + .4).g * .35, far = length((vUv - vec2(${SUN.x}, ${SUN.y})) * vec2(uSee.x * .72, 1.)) / 1.5 + .34 * (n - .5), k = uSee.w * smoothstep(0., .42, uStorm.x * 1.62 - far) * (1. - smoothstep(0., .55, uStorm.w * 1.75 - far)); vec3 w = texture2D(tWhole, vUv).rgb; /* the heat takes the cold out of the picture: what was blue is black with a breath of red; he keeps his own */ if (uRed > .001) { float y = dot(w, vec3(.25, .55, .20)), cold = smoothstep(-.02, .30, (w.b - w.r) / max(max(w.b, w.r), .004)), him = smoothstep(.055, .10, length((vUv - uSee.yz) * vec2(uSee.x, 1.))); w = mix(w, y * vec3(.52, .165, .115) * (.40 + .62 * y), uRed * cold * him * smoothstep(-.1, .35, uRed * 1.6 - distance(vUv * vec2(uSee.x, 1.), vec2(uStrike.w * uSee.x, .72)) + .3)); } gl_FragColor = vec4(mix(texture2D(tDiffuse, vUv).rgb, w, k), 1.); }` }));
    // Where the earth of the grave lies over the court nobody sees it: there it is not worked out (uOver: the middle of the grave, 1 while it lies there). Not round him, not where a foe stands.
    const under = graded(); under.fragmentShader = under.fragmentShader.replace("void main() {", `uniform vec4 uOver; void main() { if (uOver.z > .5) { vec3 r3 = mat3(uCam) * vec3((vUv * 2. - 1.) * uTan, -1.), g3 = uCam[3].xyz - r3 * uCam[3].y / r3.y; vec2 o = g3.xz - uOver.xy; if (distance(o, vec2(0., 7.2)) > 3.8 && o.y > -12. && abs(o.x) < 28. && o.y < 13.) { float d = texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r, far = -uCam[3].y / r3.y; if (d <= 0. || d >= 1. || uClip.x * uClip.y / (uClip.y - d * (uClip.y - uClip.x)) > far - .6) { gl_FragColor = vec4(court(vUv), 1.); return; }
      // Whoever walks between the hot swords is seen in their light: a red rim, his own body out of the dark.
      float up2 = smoothstep(5.62, 6.0, uTime); if (up2 > 0.) { float d2 = texelFetch(tDepth, ivec2(gl_FragCoord.xy + SUNWAY * 3.), 0).r, z2 = uClip.x * uClip.y / (uClip.y - d2 * (uClip.y - uClip.x)), z1 = uClip.x * uClip.y / (uClip.y - d * (uClip.y - uClip.x)), rim2 = smoothstep(.35, .9, z2 - z1); vec3 own2 = texture2D(tDiffuse, vUv).rgb, c2 = court(vUv); float l2 = .45 + .8 * reach(vUv); gl_FragColor = vec4(mix(c2, c2 * 1.05 + min(own2, vec3(.4)) * vec3(.20, .050, .026) * mix(1., l2, .4) + vec3(.70, .150, .030) * rim2, up2), 1.); return; } } }`); this.sheet(under, 0);
    // Air between the far plane and the middle: takes the contrast out of what hangs behind it.
    this.sheet(new THREE.ShaderMaterial({ ...PRE, uniforms: this.u, vertexShader: FLAT, fragmentShader: `varying vec2 vUv; ${LIT} void main() { float l = reach(vUv), n = texture2D(uNoise, vUv * vec2(.7, .34) + vec2(.31 - uTime * .008, .11)).g * .6 + texture2D(uNoise, vUv * vec2(1.9, .9) + uTime * .006).r * .4, a = (.05 + .50 * l) * smoothstep(.36, .70, n + .16 * l); gl_FragColor = vec4(vec3(.036, .056, .080) * (.05 + 1.7 * l) * a, a * .60); }` }), 3);
  }
  private sheet(m: THREE.ShaderMaterial, order: number) { const x = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); x.frustumCulled = false; x.renderOrder = order; this.scene.add(x); }
  add(g: THREE.InstancedBufferGeometry, m: THREE.ShaderMaterial, order: number, name: string) { const x = new THREE.Mesh(g, m); x.frustumCulled = false; x.renderOrder = order; x.name = name; this.scene.add(x); return x; }
  /** `k` 0…1 how much of the picture is this one; `hero` where he stands. */
  hold(k: number, hero: THREE.Vector3) { this.enabled = k > .003; const p = this.p.copy(hero).setY(1).project(this.camera); const tan = Math.tan(this.camera.fov * Math.PI / 360); (this.u.uTan!.value as THREE.Vector2).set(tan * this.camera.aspect, tan); (this.u.uSee!.value as THREE.Vector4).set(this.camera.aspect, .5 + p.x * .5, .5 + p.y * .5, k); }
  async link(r: THREE.WebGLRenderer) {
    const saved = r.getRenderTarget();
    let linked;
    try {
      r.setRenderTarget(this.whole);
      linked = r.compileAsync(this.scene, this.camera);
    } finally { r.setRenderTarget(saved); }
    await linked;
  }
  /** link() alone leaves the driver's vertex buffers and VAOs for the first
   * full-size render. Touch a few at a time while the private target is tiny.
   * Mask drawables rather than hiding parents (a mesh can have mesh children). */
  *prime(r: THREE.WebGLRenderer) {
    const parts: THREE.Object3D[] = [];
    this.scene.traverse(o => { if ((o as THREE.Mesh).geometry) parts.push(o); });
    for (let i = 0; i < parts.length; i += 8) {
      const saved = r.getRenderTarget();
      const masks = parts.map(o => o.layers.mask);
      const hidden: THREE.Object3D[] = [];
      const empty: THREE.InstancedBufferGeometry[] = [];
      try {
        this.scene.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } });
        for (const [j, part] of parts.entries()) {
          if (j < i || j >= i + 8) { part.layers.mask = 0; continue; }
          const g = (part as THREE.Mesh).geometry;
          if (g instanceof THREE.InstancedBufferGeometry && !g.instanceCount) {
            empty.push(g);
            g.instanceCount = 1;
          }
        }
        r.setRenderTarget(this.whole);
        r.render(this.scene, this.camera);
      } finally {
        parts.forEach((o, j) => { o.layers.mask = masks[j]!; });
        for (const g of empty) g.instanceCount = 0;
        for (const o of hidden) o.visible = false;
        r.setRenderTarget(saved);
      }
      yield;
    }
  }
  /** Everything of it once, unseen, so nothing compiles when the rain stops. */
  warm(r: THREE.WebGLRenderer, scratch: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    const was = r.getRenderTarget(), geos: THREE.InstancedBufferGeometry[] = []; this.scene.traverse(o => { const g = (o as THREE.Mesh).geometry; if (g instanceof THREE.InstancedBufferGeometry && g.instanceCount === 0) { g.instanceCount = 1; geos.push(g); } });
    try { this.render(r, scratch, read); }
    finally {
      for (const g of geos) g.instanceCount = 0;
      r.setRenderTarget(was);
    }
  }
  /** No water left that looks through itself at the court: the small picture for it stays as it is. */
  dry = false;
  override setSize(w: number, h: number) { this.whole.setSize(w, h); this.base.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); }
  override dispose() {
    this.base.dispose(); this.whole.dispose();
    for (const quad of [this.grade,this.lay]) { quad.material.dispose(); releaseQuad(quad); }
  }
  override render(r: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    if (this.whole.width !== read.width || this.whole.height !== read.height) this.setSize(read.width, read.height); const auto = r.autoClear, a = r.getClearAlpha(); r.getClearColor(this.was); this.u.tDiffuse!.value = read.texture; this.u.tDepth!.value = read.depthTexture; (this.u.uClip!.value as THREE.Vector2).set(this.camera.near / SCALE, this.camera.far / SCALE); r.autoClear = false;
    if (!this.dry) { r.setRenderTarget(this.base); this.grade.render(r); } r.setRenderTarget(this.whole); r.setClearColor(0, 1); r.clear(true, true, false); r.render(this.scene, this.camera); r.setRenderTarget(this.renderToScreen ? null : write); this.lay.render(r); r.setClearColor(this.was, a); r.autoClear = auto;
  }
}

/** Water: a tear with a round front and a drawn-out tail, along the way it hangs. `back`: what is seen through it. Otherwise its skin: the bright rim towards the light, the light gathered on the other side. */
export function water(path: string, own: U, held: U, back: boolean) {
  return new THREE.ShaderMaterial({ ...PRE, uniforms: { ...own, ...held }, defines: back ? { BACK: 1 } : {}, vertexShader: path + STAGE + /* glsl */ `
    varying vec4 vP, vA; varying vec2 vC; varying vec4 vF; // across, along (forwards) in lengths, seed, form · front, tail, thickness, metres off · middle on the picture · side and forwards on the picture
    void main() { path(); stage(gForm); gTail -= .85 * gFall; gThick *= 1. - .66 * gFall; float S = iH.w, m = gThick * 1.12 + .004, a = mix(gTail, gFront, position.y * .5 + .5) + position.y * .02; vec3 to = normalize(cameraPosition - gMid), side = normalize(cross(gDir, to)); vec4 v = viewMatrix * vec4(gMid + (gDir * a + side * position.x * m) * S, 1.), c = projectionMatrix * viewMatrix * vec4(gMid + gDir * S * (gFront * .7 + gTail * .3), 1.); vP = vec4(position.x * m, a, iT.w, gForm); vA = vec4(gFront, gTail, gThick, -v.z); vC = c.xy / c.w * .5 + .5; vF = vec4((viewMatrix * vec4(side, 0.)).xy, (viewMatrix * vec4(gDir, 0.)).xy); gl_Position = projectionMatrix * v; if (gThick < .004 || uTime < .06 + .40 * h1(iT.w + 2.)) gl_Position = vec4(2., 2., 2., 1.); }`,
    fragmentShader: /* glsl */ `varying vec4 vP, vA; varying vec2 vC; varying vec4 vF; uniform sampler2D tBase; ${LIT}
    void main() { behind(.3);
      float T = vA.x - vA.y, u = (vA.x - vP.y) / T, s = vP.z, wob = 1. + .10 * (texture2D(uNoise, vec2(u * .35 + s * .31, s * .17 + uTime * .05)).r - .5) * 2., K = vA.z * wob / .307, q = 1. - u, x = vP.x, fx = max(fwidth(x), 1e-5), R2 = K * K * u * pow(max(q, 0.), 3.4), R = sqrt(max(R2, 0.)), aa = clamp((max(R, fx * .45) - abs(x)) / fx + .5, 0., 1.) * min(1., .25 + R / fx); if (u <= 0. || u >= 1. || aa <= 0.) discard;
      // Its round body: across, forwards, towards us.
      float slope = K * K * pow(q, 2.4) * (1. - 4.4 * u) / (2. * T), z = sqrt(max(R2 - x * x, 0.)); vec3 n = normalize(vec3(x, slope, z + 1e-5)); vec2 w = (vec2(texture2D(uNoise, vec2(x * 1.6 + s, u * .7 + uTime * .03)).r, texture2D(uNoise, vec2(x * 1.6 + s, u * .7 - uTime * .03) + .4).g) - .5) * .20; n = normalize(n + vec3(w, 0.)); vec2 m = n.x * vF.xy + n.y * vF.zw; float r = min(length(m), 1.), turn = dot(m / max(r, .001), SUNWAY), l = .62 + .75 * reach(gl_FragCoord.xy / vec2(textureSize(tBase, 0) * 2)); vec3 c;
      #ifdef BACK
      // The court stands upside down in it, small and whole: the light of the far side lies at its foot.
      vec2 at = mix(vC, vec2(.5, .62), .55) - m * (.45 + .55 * r * r) * vec2(.40, .66); vec2 e = m * .012; vec2 far = smoothstep(vec2(-.10), vec2(.06), at) * smoothstep(vec2(1.10), vec2(.94), at); vec3 seen = vec3(texture2D(tBase, clamp(at + e, .004, .996)).r, texture2D(tBase, clamp(at, .004, .996)).g, texture2D(tBase, clamp(at - e, .004, .996)).b) * mix(.45, 1., far.x) * mix(.6, 1., far.y);
      c = seen * 2.5 + vec3(.004, .007, .011); c += vec3(.16, .24, .32) * smoothstep(.15, -.95, dot(m, SUNWAY)) * smoothstep(1.02, .55, r) * l; c *= mix(1., .10, smoothstep(.62, .95, r)); float a = 1.;
      #else
      // Skin and gathered light. The rim is thin and only where the light is; opposite, inside the edge, a crescent where all of it comes together.
      float rim = smoothstep(.80, .985, r) * smoothstep(-.10, .85, turn), foot = smoothstep(.50, .80, r) * smoothstep(.985, .86, r) * smoothstep(.42, .98, -turn), thin = smoothstep(.90, .995, r) * .22, spot = smoothstep(.17, .05, length((m - SUNWAY * .70) * mat2(.907, -.42, .42, .907) * vec2(.55, 1.7)));
      c = vec3(1.05, 1.28, 1.45) * rim + vec3(.95, 1.22, 1.45) * foot * (.65 + .7 * texture2D(uNoise, m * .35 + s).g) + vec3(.5, .68, .82) * thin + vec3(1.7, 1.9, 2.05) * spot; c *= l; float a = clamp(max(rim, foot) * .55, 0., 1.);
      #endif
      #ifndef BACK
      aa *= smoothstep(-.2, 2.4, (R - abs(x)) / fx);
      #endif
      gl_FragColor = vec4(c, a) * aa;
    }` });
}

/** The blade: clear water up to where it leaves the drop, from there to its point steel. Two planes meet in the ridge, one takes the light, the other keeps the dark; the edge towards the light is a hair of white. */
export function blade(path: string, own: U, held: U, broad = 1, mirror = "", breaks = "", slim = 1) { // breaks: how it glows (storm-heat.ts)
  return new THREE.ShaderMaterial({ ...PRE, depthWrite: !mirror, depthTest: true, uniforms: { ...own, ...held }, defines: mirror ? { MIRROR: 1 } : {}, vertexShader: path + STAGE + FORGE + /* glsl */ `
    varying vec2 vMade; attribute vec2 aBlade; attribute vec3 aTint; varying vec3 vN, vW, vP, vT, vZ; varying vec2 vE; varying vec4 vK; varying vec4 vF; varying vec4 vO, vX; // form, how far steel, seed, metres off · since the charge, since it struck, flight, – · how old it has become, what it is, where it broke, the light on this side of it
    void main() { path(); stage(gForm); gBig = 1.; vMade = vec2(iD.w, 0.); gHold = 0.; if (iD.w > .5) { forge(); vMade.y = gAge; gLen = 1.; gSteel = iD.w > 2.5 ? step(0., gAge) * 2. : (gAge - gSet0) / gSetT; } float len = iH.w * gLen * gBig, L = position.y + .5; vec3 up = -gDir, X = normalize(cameraPosition - gMid); X = normalize(X - up * dot(X, up)); X = X * cos(iB.y) + cross(up, X) * sin(iB.y); vec3 Z = cross(X, up), P = gMid + gDir * len * (.5 - L) + (X * position.x * 1.25 + Z * position.z * mix(1. + (${broad.toFixed(2)} - 1.) * iW.w, mix(1., ${Math.min(1, 1.6 / (broad + .6)).toFixed(2)}, iW.w), aBlade.x) * mix(1., ${slim.toFixed(3)}, gHold * (1. - aBlade.x))) * len; float q = uTime - iB.x; vec3 N0 = X * normal.x + up * normal.y + Z * normal.z; float age = iB.z > 1.5 ? 0. : mild((gLand - .04) / .46); vO = vec4(age, iO.w, iO.z, 0.); if (gLand > 0.) { up = lean(up); X = normalize(cameraPosition - iG.xyz); X = normalize(X - up * dot(X, up)); X = X * cos(iB.y) + cross(up, X) * sin(iB.y); Z = cross(X, up); N0 = X * normal.x + up * normal.y + Z * normal.z; P = standing(up, X, Z, X * position.x * 1.25 + Z * position.z * mix(1., ${broad.toFixed(2)}, iW.w * (1. - aBlade.x)) * mix(1., iO.y, mild(gLand / .10) * (1. - aBlade.x)), L, len, q, N0); ended(L, len, up, P, N0, Z); }
      vX = vec4(iF.x, uTime - iF.y, iO.x, iO.x + iF.z * driven());
      #ifdef MIRROR
      P.y = .10 - P.y; N0.y = -N0.y; Z.y = -Z.y;
      #endif
      vN = N0; vF = vec4(q, gLand, gFly, len); vZ = Z; vP = position; vT = aTint; vE = aBlade; vW = P; vec4 v = viewMatrix * vec4(P, 1.); vK = vec4(gForm, gSteel, iT.w, -v.z); gl_Position = projectionMatrix * v; if (gFall > .22 || (iD.w > .5 && gSteel <= 0.) || (gLand > .06 && iO.x > 1.) || (iO.w > 1.5 && gLand < .03)) gl_Position = vec4(2., 2., 2., 1.); }`,
    fragmentShader: /* glsl */ `varying vec2 vMade; varying vec4 vO, vX; varying vec3 vN, vW, vP, vT, vZ; varying vec2 vE; varying vec4 vK; varying vec4 vF; uniform sampler2D tBase; ${LIT} ${mirror} ${breaks}
    void main() {
      #ifdef MIRROR
      if (vF.y <= .3 || (vX.x > .5 && vX.y > 0.)) discard; vec2 g2 = cameraPosition.xz + (vW.xz - cameraPosition.xz) * (cameraPosition.y - .05) / (cameraPosition.y - vW.y); g2 += (texture2D(uNoise, g2 * .55 + vec2(0., uTime * .16)).rg - .5) * vec2(.34, .20); float pool = pooled(g2); if (pool < .3 || vW.y > .03) discard;
      #else
      behind(.25); if (vF.y > 0. && vW.y < .02) discard;
      #endif
      // Broken: a hard, uneven edge. Nicked: small notches knocked out of the edge, never a wave.
      if (vF.y > .03 && vO.y > .5) { float cut = vO.z + .030 * (abs(fract(vE.y * 1.3 + vK.z * 1.7) * 2. - 1.) - .5) + .012 * (abs(fract(vE.y * 3.7 + vK.z) * 2. - 1.) - .5) + .095 * vE.y * (step(.5, fract(vK.z * 3.1)) * 2. - 1.), over = vP.y + .5 - cut; if (vO.y < 1.5 ? over > 0. : over < 0.) discard; }
      if (vO.x > .02 && vE.x < .5) { float row = (vP.y + .5) * 11. + vK.z + (vE.y > 0. ? 7.3 : 0.), n1 = fract(sin(floor(row) * 91.7) * 4373.5), n2 = fract(sin(floor(row) * 37.3) * 9137.1); if (n1 > .60 && abs(vE.y) > 1. - vO.x * (.10 + .55 * n2 * n2 * n2) * max(0., 1. - abs(fract(row) - .25 - .5 * n2) * (4. + 34. * (n1 - .60)))) discard; }
      float L = vP.y + .5, e = clamp(abs(vE.y), 0., 1.), steel = 1. - vE.x, s = vK.z; vec2 uv = gl_FragCoord.xy / vec2(textureSize(tBase, 0) * 2); float far = reach(uv), l = .42 + .95 * far, le = 1.0 + .45 * far; vec3 v = normalize(cameraPosition - vW), n = normalize(vN); if (dot(n, v) < 0.) n = -n;
      float sideOf = vP.z > 0. ? 1. : -1.; n = normalize(n + vZ * sideOf * steel * (.20 + .42 * e)); vec3 nv = (viewMatrix * vec4(n, 0.)).xyz; vec2 out2 = normalize((viewMatrix * vec4(vZ * sideOf, 0.)).xy + 1e-5); float to = dot(out2, SUNWAY), px = clamp(fwidth(vE.y), .004, .5);
      float brush = texture2D(uNoise, vec2(vP.z * 9. + s, L * .20 + s * .3)).r - .5, face = smoothstep(-.10, .22, dot(nv.xy, SUNWAY)), at = L + .16 * e * sideOf + .10 * (fract(s * 3.7) - .5), sky1 = smoothstep(.02, .10, at) * smoothstep(.52, .16, at), sky2 = smoothstep(.56, .62, at) * smoothstep(.84, .66, at), take = clamp(face * (.20 + .80 * sky1 + .42 * sky2) + (1. - face) * (.05 + .20 * sky2) + .30 * brush * (.3 + sky1), 0., 1.); take *= mix(.42, 1.08, smoothstep(.0, .95, e)); take = mix(face * mix(.98, .70, L) + .10 * (1. - face), take, smoothstep(.42, .12, fwidth(vE.y)));
      vec3 c = mix(vec3(.007, .011, .017), vec3(.085, .130, .185), smoothstep(.0, .50, take)); c = mix(c, vec3(.52, .67, .80), smoothstep(.50, 1.05, take)); c *= l;
      float fine = smoothstep(.50, .14, px), hair = smoothstep(1. - 3.4 * px, 1. - 1.9 * px, e) * mix(1., .30, smoothstep(1. - 1.5 * px, 1., e)) * mix(.34, 1., fine), bevel = smoothstep(.70, .82, e), ridge = smoothstep(2.6 * px, .6 * px, e) * fine; c += (vec3(.92, 1.10, 1.22) * hair * (.10 + smoothstep(-.1, .8, to)) + vec3(.20, .275, .35) * bevel * smoothstep(-.3, .8, to) + vec3(.26, .34, .41) * ridge) * le; c += (vec3(.75, .92, 1.05) * exp(-L * 18.) + vec3(1.6, 1.8, 1.95) * exp(-L * 70.)) * le;
      // Hilt: its own metal, cooled by the storm.
      float small = smoothstep(.012, .0035, fwidth(L)), edge1 = mix(.25, 1., small) * pow(1. - clamp(abs(nv.z), 0., 1.), 2.2) * smoothstep(-.2, .8, dot(normalize(nv.xy + 1e-4), SUNWAY)); vec3 own = mix(vec3(dot(vT, vec3(.3, .55, .15))), vT, .80) * vec3(.86, .96, 1.08); float lay = smoothstep(-.35, .75, dot(nv.xy, SUNWAY)); vec3 hilt = own * (.16 + 1.30 * lay) * l + vec3(1.0, 1.25, 1.45) * edge1 * l * 1.2 + vec3(.6, .74, .86) * smoothstep(.72, 1., lay) * .20 * l; c = mix(hilt, c, steel);
      // Still water: what is behind it, bent, and light along its edges.
      if (vMade.x > .5 && L > vK.y) discard; float bite = vMade.x > .5 ? L - .02 : L + .05 * (texture2D(uNoise, vec2(vP.z * 2.6 + s, L * .8)).g - .5) * 2., hard = smoothstep(vK.y + .012, vK.y - .012, bite), lip = exp(-pow((bite - vK.y) / .020, 2.)); if (hard < 1.) { vec3 b = texture2D(tBase, clamp(uv - nv.xy * vec2(.055, .10), .004, .996)).rgb * 1.35, clear = b + vec3(.030, .046, .062) * l + (vec3(.62, .82, .98) * hair * (.35 + .65 * smoothstep(-.4, .8, to)) + vec3(.30, .42, .52) * ridge * steel + vec3(.80, 1.02, 1.2) * edge1 * (.4 + .6 * vE.x) + vec3(.26, .36, .45) * smoothstep(.62, 1., lay)) * l; c = mix(clear, c, hard); }
      c += vec3(.95, 1.22, 1.40) * lip * l * step(.03, vK.x) * step(vK.y, 1.04); if (vMade.x > .5 && vMade.y < 1.6) { float wet = vMade.x > 2.5 ? exp(-vMade.y * 9.) : exp(-max(0., vK.y - L) * 3.2), keep = steel * smoothstep(3.25, 2.95, uTime) * smoothstep(.30, .10, px);
      // Near: polished, wet steel. The dark sky and the one light lie in it as long hard bands, on each side of the ridge their own; water still stands on it.
      if (keep > 0.) { float side1 = sideOf * .5 + .5, y1 = L * 1.15 + .10 * e * sideOf, b1 = texture2D(uNoise, vec2(s * .37 + side1 * .31, y1 * .62)).r, b2 = texture2D(uNoise, vec2(s * .71 + side1 * .17 + vP.z * 1.4, y1 * 1.9)).g, band = smoothstep(.40, .60, b1 * .7 + b2 * .3), grind = texture2D(uNoise, vec2(vP.z * 38. + s, L * .9)).r, lit1 = mix(.14, 1., smoothstep(-.25, .55, to)), run1 = smoothstep(.62, .70, texture2D(uNoise, vec2(vP.z * 7. + s, L * 1.7 + uTime * .22)).g);
        vec3 hard1 = mix(vec3(.034, .048, .064), vec3(.42, .55, .66), band * lit1) * (.72 + .5 * grind) + vec3(.07, .10, .135) * (1. - e) * lit1; hard1 += (vec3(1.05, 1.25, 1.38) * hair * (.22 + .9 * smoothstep(-.3, .7, to)) + vec3(.34, .45, .54) * bevel * band * (.3 + .7 * lit1) + vec3(.62, .78, .90) * ridge * (.35 + .65 * band) + vec3(.26, .35, .43) * run1 * lit1) * (.8 + .4 * far); hard1 += vec3(.9, 1.1, 1.22) * exp(-L * 60.) * .8; c = mix(c, hard1 * (.75 + .5 * far), keep); }
      c = c * (1. + .5 * wet) + (vec3(.62, .82, .98) * hair + vec3(.05, .075, .10) * steel) * wet * l; if (vMade.x > 2.5) c += vec3(1.5, 1.75, 1.95) * exp(-vMade.y * 26.); } c = mix(c, vec3(.060, .090, .125) * (.4 + l), smoothstep(26., 58., vK.w) * .55); 
      // It stands: its foot in the dark of the floor, light sliding down it once more. Struck: violet-white from the hilt to the ground, then steel that has been through fire.
      if (vF.y > 0.) { c *= mix(.55, 1.42, smoothstep(.0, 1.1, vW.y)) * mix(1., 1.25, step(vF.x, 0.)); float slide = (1. - vO.x) * exp(-pow((fract(s * .37 - uTime * .30) * 1.7 - .3 - (1. - L)) / .13, 2.)); c += (vec3(.40, .54, .66) * slide * steel * (.25 + hair) + vec3(1.0, 1.25, 1.42) * exp(-vF.y * 8.) * (.18 + .8 * hair) * steel) * l * step(vF.x, 0.); }
      // Old: its shine has gone out with the rain that runs over it. Dull, pitted, dark, wet; of the light only a faint cold rim.
      if (vO.x > 0.) { float p1 = texture2D(uNoise, vec2(vP.z * 6. + s, L * 2.1)).r, p2 = texture2D(uNoise, vec2(vP.z * 17. - s, L * 6.7)).g, p3 = texture2D(uNoise, vec2(vP.z * 31. + s, L * 13.)).r, pit = smoothstep(.44, .60, p2 * .5 + p3 * .5), rust = smoothstep(.50, .70, p1 * .75 + .25 * p2 + .10 * (fract(s * 1.9) - .5)), up1 = clamp(nv.y * .5 + .5, 0., 1.), side = smoothstep(-.35, .75, dot(nv.xy, SUNWAY));
        vec3 body = mix(vec3(.115, .138, .158), vec3(.150, .098, .068), rust * .75) * (.42 + .85 * mix(.35, pit, smoothstep(3.5, 7., vF.w))) * (.42 + 1.75 * side); body += vec3(.075, .100, .122) * smoothstep(.55, 1., side) * (.25 + .75 * pit) * (1. - rust * .6); float dark = smoothstep(.45, .1, L); body *= mix(1., .60, dark); vec3 stale = body * (.55 + 1.35 * far) + vec3(.78, .97, 1.12) * (hair * (.48 + .80 * p2) * smoothstep(-.25, .8, to) + ridge * .22) * (.42 + 1.0 * far) + vec3(.50, .64, .74) * smoothstep(.62, .74, p1 * .4 + p3 * .6) * side * .10 * far;
        float y1 = dot(vT, vec3(.3, .55, .15)); vec3 worn = mix(vec3(y1) * vec3(.92, .86, .74), vT, .22) * mix(vec3(1.), vec3(.95, .68, .50), rust * .3) * (.34 + .66 * p2); vec3 grip = worn * (.22 + 1.45 * lay) * (.55 + 1.35 * far) + vec3(.55, .70, .82) * edge1 * (.30 + .9 * far) * .75; float big = smoothstep(4.2, 7.0, vF.w), king = smoothstep(9.6, 11.4, vF.w), k = vO.x; stale = stale * mix(.92, 1.08, big) + vec3(.62, .80, .95) * hair * smoothstep(-.1, .7, to) * (.25 + .9 * far) * mix(.5, .9, big); // The great ones: moss climbs from the foot, water runs down the face, old scars across it.
        if (big > 0.) { float q1 = texture2D(uNoise, vec2(vP.z * 11. + s, L * 1.1 + uTime * .05)).r, q2 = texture2D(uNoise, vec2(vP.z * 26. + s, L * 3.4)).g, foot = smoothstep(.44, .12, L + .30 * (p1 - .5)), run = smoothstep(.60, .72, q1); stale = mix(stale, vec3(.052, .070, .036) * (.35 + 1.2 * p3) * (.3 + 1.5 * side) * (.4 + 1.1 * far), foot * smoothstep(.42, .56, p2 * .6 + p1 * .4) * .85 * big); stale *= mix(1., .45 + 1.0 * smoothstep(.30, .62, q2), .8 * big); stale += vec3(.34, .44, .52) * run * side * (.15 + .8 * far) * .55 * big; }
        { float cold = hair * smoothstep(-.35, .55, to); stale += vec3(.80, 1.0, 1.16) * cold * (.42 + .55 * far) + vec3(.55, .70, .82) * hair * king * .5; stale *= 1. + .85 * king; grip *= 1. + .55 * king; }
        c = mix(c, mix(grip, stale, steel), k); c *= mix(1., mix(.34, 1., smoothstep(41.5, 47., vK.w)), k); c = mix(c, vec3(.082, .122, .162) * (.18 + 1.05 * far), k * .72 * smoothstep(54., 67., vK.w)); if (vO.y > .5) c += vec3(.20, .26, .31) * steel * k * smoothstep(.022, .0, abs(L - vO.z)) * (.3 + far); c += vec3(.72, .78, 1.34) * uStorm.y * k * (.10 + .30 * side); }
      if (vO.x > 0. && vF.y > .2 && vO.y < 1.5) c *= mix(.05, 1., smoothstep(vX.w - .01, vX.w + (vX.y > 0. && vX.x > .5 ? .03 : .09), L));
      // Struck, or reached by the heat through the earth: red-hot steel. In the ground it is out of sight; what stands out cools, lit from the glowing slot below.
      if (vF.x > 0. && vX.x > .5) { float down = max(0., vX.y), h0 = heatAt(L, vF.x, vX.z, vX.x), litS = smoothstep(-.35, .75, dot(nv.xy, SUNWAY)), stroke = step(1.5, vX.x) * step(vX.x, 2.5) * exp(-vF.x * 7.) * smoothstep(-.02, .03, vF.x - .12 * (1. - L)); c *= mix(1., .80, smoothstep(.1, .5, vF.x));
        vec3 hotS = heated(c, h0 * exp(-down * 1.6), L, e, vP.z, s, sideOf, litS, hair, ridge, fine, vF.w), hotH = c * mix(vec3(1.), vec3(.62, .40, .32), smoothstep(.0, .4, vF.x) * exp(-down * .9)) + (own * 1.2 + .010) * vec3(.62, .30, .20) * (.25 + lay) * smoothstep(.0, .25, vX.y) + ember(heatAt(.80, vF.x, vX.z, vX.x) * .66 * smoothstep(vX.x > 1.5 ? 1.16 : 1.0, .80, L) * exp(-down * 1.1)) * (.25 + 2.2 * own) * (.35 + .75 * lay);
        hotH += (own * 1.6 + .02) * vec3(1., .15, .018) * smoothstep(.30, .0, L - max(vX.w, .78)) * (.25 + .75 * smoothstep(.2, -.8, n.y)) * smoothstep(0., .5, vF.x) * (down > 0. ? 1.9 * exp(-down * 1.0) : .9); c = mix(hotH, hotS, steel); c += vec3(1.5, 1.45, 2.5) * stroke * (.10 + .55 * hair + .35 * take) * (.35 + .65 * steel); }
      #ifdef MIRROR
      c = c * vec3(.16, .20, .25);
      #endif
      float cover = mix(1., clamp((1.04 - abs(vE.y)) / (fwidth(vE.y) * .95), 0., 1.), steel); gl_FragColor = vec4(c, 1.) * cover;
      #ifdef MIRROR
      gl_FragColor *= smoothstep(.3, .8, pool) * .85;
      #endif
    }` });
}

/** The veil: thousands of small drops, each only a point of light above and its answer below; it hangs in folds and dies away from the light. */
export function veil(path: string, own: U, held: U) {
  return new THREE.ShaderMaterial({ ...PRE, uniforms: { ...own, ...held }, vertexShader: path + /* glsl */ `
    varying vec2 vP; varying vec4 vD; varying vec4 vS; void main() { path(); float r = iB.w * (1. - .55 * mild((uTime - 2.0) / .30) * iW.w), fly = uTime > iT.x ? smoothstep(0., .35, gFly) : gFall, hl = r * 1.95 + .42 * fly; r = mix(r, r * .55 + .004, fly); vec3 way = uTime > iT.x ? iD.xyz : gDir, to = normalize(cameraPosition - gMid), side = normalize(cross(way, to)), ax = normalize(cross(to, side)); vec4 v = viewMatrix * vec4(gMid + (side * position.x * r - ax * position.y * hl) * 1.1, 1.); vP = position.xy * 1.1; gl_Position = projectionMatrix * v; vec2 uv = gl_Position.xy / gl_Position.w * .5 + .5; vD = vec4(uv, r * projectionMatrix[1][1] * 540. / max(.5, -v.z), h1(iT.w + 3.)); vS = vec4((viewMatrix * vec4(side, 0.)).xy, (viewMatrix * vec4(-ax, 0.)).xy); if (iH.w > .01 || gFly >= 1. || uTime < .10 + .35 * h1(iT.w)) gl_Position = vec4(2., 2., 2., 1.); }`,
    fragmentShader: /* glsl */ `varying vec2 vP; varying vec4 vD; varying vec4 vS; uniform sampler2D tBase; ${LIT}
    void main() { float y = vP.y, w = mix(1., .62, smoothstep(-.2, 1., -y)), r = length(vec2(vP.x / w, y)); if (r >= 1.) discard; vec2 m = (vP.x / w) * vS.xy + y * vS.zw; float l = reach(vD.xy), fold = smoothstep(.40, .66, texture2D(uNoise, vD.xy * vec2(.62, .22) + vec2(vD.y * .30, .2)).r * .65 + texture2D(uNoise, vD.xy * vec2(1.7, .6) + .5).g * .35), big = smoothstep(2.2, 6., vD.z), t = dot(m, SUNWAY), z = sqrt(1. - r * r);
      vec3 seen = texture2D(tBase, clamp(vD.xy - m * vec2(.16, .27), .004, .996)).rgb * 1.4 * mix(1., .15, smoothstep(.6, .95, r)); float rim = smoothstep(.72, .95, r) * smoothstep(.0, .8, t / max(r, .01)), foot = smoothstep(.40, .75, r) * smoothstep(.98, .80, r) * smoothstep(.45, 1., -t / max(r, .01)), spot = smoothstep(.34, .10, length(m - SUNWAY * .60)); vec3 lens = seen + (vec3(1.2, 1.5, 1.75) * rim + vec3(.85, 1.1, 1.3) * foot + vec3(2.4, 2.7, 2.9) * spot) * (.30 + .95 * l); float k = (.05 + 2.1 * l) * (.12 + 1.3 * fold) * (.35 + .9 * vD.w * vD.w); vec3 dot1 = vec3(1.05, 1.36, 1.62) * k * z * smoothstep(-1., .8, t);
      vec3 c = mix(dot1, lens, big); float a = mix(k * .30, .92, big) * smoothstep(1., .82, r); gl_FragColor = vec4(c * mix(1., smoothstep(1., .82, r), big), a); }` });
}
