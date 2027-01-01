// Source: games/.wt-ic-lab-all/src/lab/sword-array-v5-burst.ts sha256 398658fa5029 @23/12/2026 (approved films of 23/12; only paths and URL switches changed).
/** xa197c r8 · Parts of the finale: rings of short thick columns that spout straight up out of the ground, the whole array going up as one torn
 * pillar of light, and a wave with a body and a height that sweeps the court. Meshes and shaders in the molten material of Hoi Kiem v17. */
import * as THREE from "three";

type U = Record<string, THREE.IUniform>;
const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true } as const;
const HEAT = /* glsl */ `
vec3 qi(float h) {
  h = clamp(h, 0., 1.);
  vec3 c = mix(vec3(.012,.018,.10), vec3(.05,.12,.72), smoothstep(0., .35, h));
  c = mix(c, vec3(.24,.52,1.75), smoothstep(.3, .66, h));
  return mix(c, vec3(1.9,2.5,3.7), smoothstep(.64, 1., h));
}`;

/** Seconds after the collapse. Four rings run out from the hub, each farther and taller than the last; then the whole array goes. */
export const RINGS = [
  { at: .10, r: 4.4, n: 7, h: 8, w: 1.9, shake: 5 },
  { at: .22, r: 8.2, n: 11, h: 10.5, w: 2.3, shake: 8 },
  { at: .34, r: 12, n: 14, h: 13, w: 2.7, shake: 11 },
  { at: .46, r: 15.6, n: 18, h: 16, w: 3.1, shake: 14 },
] as const;
export const BIG = .74;
/** When the running eruption reaches a point `r` metres from the hub. */
export const reachAt = (r: number) => Math.max(.06, .10 + .36 * (r - 4.4) / 11.2);

const CAP = 220;
/** One column each: a body of streaming light, a wide foot, a ragged head. White for three frames, then eaten into threads. */
export class Geysers {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  /** x, z, birth, life — kept readable for the lab's check that every struck foe has its own column. */
  readonly a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4);
  private readonly b = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4);
  private readonly u: U;
  count = 0;
  constructor(parent: THREE.Object3D, noise: THREE.IUniform, time: THREE.IUniform) {
    const g = new THREE.InstancedBufferGeometry(), p: number[] = [], index: number[] = [], N = 14;
    for (let j = 0; j <= N; j++) { p.push(-1, j / N, 0, 1, j / N, 0); if (j) index.push(2 * j - 2, 2 * j - 1, 2 * j, 2 * j, 2 * j - 1, 2 * j + 1); }
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(index);
    g.setAttribute("iA", this.a); g.setAttribute("iB", this.b);
    g.instanceCount = CAP;
    this.u = { uNoise: noise, uTime: time, uGain: { value: 1 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, depthTest: false, uniforms: this.u, vertexShader: /* glsl */ `
      attribute vec4 iA, iB; // x, z, birth, life · height, half width, seed, gain
      uniform float uTime; uniform sampler2D uNoise; varying float vS, vV, vK, vAge, vSeed, vH, vG;
      void main() {
        float age = uTime - iA.z, k = age / max(iA.w, .001);
        if (age < -.0001 || k >= 1. || iA.w <= 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }
        float grow = 1. - pow(1. - clamp((age + .02) / .13, 0., 1.), 2.6), v = position.y;
        vec3 foot = vec3(iA.x, .1, iA.y), side = normalize(cross(vec3(0., 1., 0.), cameraPosition - foot));
        float sway = texture2D(uNoise, vec2(v * .4 + iB.z, uTime * .35 + iB.z * 3.)).r - .5;
        float w = iB.y * (.74 + .34 * exp(-v * 5.) + .24 * v) * (.7 + .3 * grow) * (1. + .25 * k);
        vec3 p = foot + vec3(0., iB.x * v * grow * (1. + .16 * k), 0.) + side * (position.x * w + sway * iB.y * .7 * v);
        vS = position.x; vV = v; vK = k; vAge = age; vSeed = iB.z; vH = iB.x; vG = iB.w;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`, fragmentShader: HEAT + /* glsl */ `
      uniform sampler2D uNoise; uniform float uTime, uGain; varying float vS, vV, vK, vAge, vSeed, vH, vG;
      void main() {
        float y = vV * vH, w = texture2D(uNoise, vec2(vS * .22 + vSeed, y * .05 - uTime * 1.3)).r - .5, x = vS + w * .7;
        float f1 = texture2D(uNoise, vec2(x * .34 + vSeed * 3.1, y * .045 - uTime * 1.7)).g, f2 = texture2D(uNoise, vec2(x * .8 + vSeed * 5.3, y * .10 - uTime * 2.8)).g;
        float fil = f1 * .62 + f2 * .38, wide = (1. - .5 * vV) * (.5 + .62 * f1);
        float s = abs(vS) / max(wide, .05), body = exp(-s * s * 1.7), core = exp(-s * s * 8.);
        float hot = 1. - smoothstep(.03, .14, vAge), e = smoothstep(.22, 1., vK);
        // The head is torn, and the column goes from the head down.
        float head = smoothstep(1.02, .62, vV + (f1 - .4) * .8 + e * .62 * vV) * smoothstep(1., .80, vV);
        float have = fil * .8 + body * .3 - .16 * vV, cut = smoothstep(e * 1.05 - .06, e * 1.05 + .12, have);
        float heat = .28 + .95 * pow(fil, 2.2) * (.35 + .65 * body) + .26 * core * (1. - e) * (1. - .6 * vV) + .22 * hot - .24 * e;
        float a = body * (.10 + 2.9 * pow(fil, 2.5) + .75 * core * (.25 + fil) + .8 * hot * core) * cut * head * smoothstep(1., .78, abs(vS));
        a += exp(-vV * 7.) * exp(-s * s * 3.4) * (.5 * (1. - e) + .7 * hot);
        a *= smoothstep(-.02, .05, vV - .05 * s * s);
        gl_FragColor = vec4(qi(heat) * a * vG * uGain, 1.);
      }` }));
    this.mesh.name = "array-geysers"; this.mesh.renderOrder = 14; this.mesh.frustumCulled = false; this.mesh.visible = false;
    parent.add(this.mesh);
  }
  clear() { this.count = 0; this.a.array.fill(0); this.a.needsUpdate = true; this.mesh.visible = false; }
  add(x: number, z: number, birth: number, life: number, height: number, width: number, seed: number, gain: number) {
    if (this.count >= CAP) return;
    this.a.setXYZW(this.count, x, z, birth, life); this.b.setXYZW(this.count++, height, width, seed, gain);
    this.a.needsUpdate = this.b.needsUpdate = true;
  }
  show(on: boolean, gain: number) { this.mesh.visible = on && this.count > 0; this.u.uGain!.value = gain; }
}

/** The whole array going up: four torn shells of streaming light, one inside the other, wide at the foot, taller towards the heart. */
export class GreatPillar {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly u: U;
  constructor(parent: THREE.Object3D, noise: THREE.IUniform, time: THREE.IUniform) {
    const g = new THREE.BufferGeometry(), v: number[] = [], index: number[] = [], A = 96, B = 18, L = 4;
    for (let l = 0; l < L; l++) for (let b = 0; b <= B; b++) for (let a = 0; a <= A; a++) {
      const i = v.length / 3;
      v.push(a / A, (b / B) ** 1.5, l);
      if (a < A && b < B) index.push(i, i + 1, i + A + 1, i + 1, i + A + 2, i + A + 1);
    }
    g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setIndex(index);
    this.u = { uNoise: noise, uTime: time, uC: { value: new THREE.Vector3() }, uHero: { value: new THREE.Vector3() }, uR: { value: 17 }, uAge: { value: 0 }, uGain: { value: 1 }, uErode: { value: 0 }, uHot: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, depthTest: false, uniforms: this.u, vertexShader: /* glsl */ `
      uniform sampler2D uNoise; uniform vec3 uC, uHero; uniform float uR, uAge, uTime, uErode; varying float vA, vV, vL, vY, vNear, vF;
      void main() {
        float a = position.x * 6.2831853, v = position.y, l = position.z; vec2 d = vec2(cos(a), sin(a));
        float rise = 1. - pow(1. - clamp((uAge + .03) / mix(.26, .16, l / 3.), 0., 1.), 2.4);
        float n = texture2D(uNoise, d * .31 + vec2(l * .37, uTime * .25 - v * .5)).r - .5, m = texture2D(uNoise, d * .9 + vec2(uTime * .5, l * .21 - v * 1.1)).r - .5;
        float foot = uR * (l < .5 ? .94 : l < 1.5 ? .70 : l < 2.5 ? .45 : .24), top = l < .5 ? 8. : l < 1.5 ? 17. : l < 2.5 ? 27. : 34.;
        // The near side of the outer curtain stays low: the hero and his foes are read through it.
        vec2 toHero = normalize(uHero.xz - uC.xz);
        top *= l < .5 ? 1. - .55 * smoothstep(.2, .95, dot(d, toHero)) : l < 1.5 ? 1. - .35 * smoothstep(.4, 1., dot(d, toHero)) : 1.;
        float h = top * (.62 + 1.0 * (n + .5)) * rise;
        float r = foot * (.56 + .44 * exp(-v * 4.2)) * (1. + .34 * n + .22 * m * v) * (.55 + .45 * rise) * (1. + .10 * uErode);
        vec3 p = uC + vec3(d.x * r, .08 + h * v, d.y * r);
        vA = position.x; vV = v; vL = l; vY = h * v; vNear = distance(p.xz, uHero.xz);
        vec3 look = normalize(cameraPosition - p); vF = abs(dot(look, vec3(d.x, 0., d.y)));
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`, fragmentShader: HEAT + /* glsl */ `
      uniform sampler2D uNoise; uniform float uTime, uGain, uErode, uHot; varying float vA, vV, vL, vY, vNear, vF;
      void main() {
        
        float w = texture2D(uNoise, vec2(vA * 2. + vL * .3, vY * .028 - uTime * .7)).r - .5;
        float f1 = texture2D(uNoise, vec2(vA * (4. - vL) + w * .35 + vL * .4, vY * .026 - uTime * (.95 + .2 * vL))).g, f2 = texture2D(uNoise, vec2(vA * (10. - 2. * vL) + w * .5, vY * .06 - uTime * 1.9 + vL * .6)).g;
        float b = texture2D(uNoise, vec2(vA * 2. + vL * .23 + .5, vY * .012 - uTime * .35)).r, fil = f1 * .6 + f2 * .4;
        // Tongues: whole stretches of the shell stand out and others stay open, so the foes and the dark show between them.
        float tongue = smoothstep(.34, .66, b * .7 + f1 * .35);
        float e = uErode * (1.12 - .10 * vL) + .30 * vV * uErode, have = fil * .72 + b * .42 - .12 * vV, cut = smoothstep(e - .05, e + .12, have);
        float lip = (1. - smoothstep(e + .03, e + .18, have)) * step(.03, uErode) * cut;
        float head = smoothstep(1., .55, vV + (f1 - .35) * .55) * smoothstep(1., .82, vV);
        float heat = .22 + .80 * pow(fil, 2.) + .10 * vL * fil + .30 * uHot - .22 * uErode + .20 * lip + .16 * exp(-vV * 7.);
        float a = (.05 + 1.9 * pow(fil, 2.6)) * (.22 + .95 * tongue) * cut * head * (.55 + .16 * vL) + .5 * exp(-vV * 16.) * fil * cut;
        a += uHot * 1.1 * pow(fil, 3.); a *= mix(1., .55, vF) * smoothstep(2.4, 5.2, vNear);
        gl_FragColor = vec4(qi(heat) * a * uGain, 1.);
      }` }));
    this.mesh.name = "array-pillar"; this.mesh.renderOrder = 13; this.mesh.frustumCulled = false; this.mesh.visible = false;
    parent.add(this.mesh);
  }
  set(c: THREE.Vector3, hero: THREE.Vector3, r: number, age: number, gain: number, erode: number, hot: number) {
    const u = this.u;
    (u.uC!.value as THREE.Vector3).copy(c); (u.uHero!.value as THREE.Vector3).copy(hero);
    u.uR!.value = r; u.uAge!.value = age; u.uGain!.value = gain; u.uErode!.value = erode; u.uHot!.value = hot;
    this.mesh.visible = gain > .004 && erode < 1.05;
  }
  hide() { this.mesh.visible = false; }
}

/** A wave with a body: it stands up, curls over its front and tears. Everything on it streams up and forwards. */
export class BlastWave {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly u: U;
  constructor(parent: THREE.Object3D, noise: THREE.IUniform, time: THREE.IUniform, seed: number) {
    const g = new THREE.BufferGeometry(), v: number[] = [], index: number[] = [], A = 144, B = 12;
    for (let b = 0; b <= B; b++) for (let a = 0; a <= A; a++) {
      v.push(a / A, b / B, 0);
      if (a < A && b < B) { const i = b * (A + 1) + a; index.push(i, i + 1, i + A + 1, i + 1, i + A + 2, i + A + 1); }
    }
    g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setIndex(index);
    this.u = { uNoise: noise, uTime: time, uSeed: { value: seed }, uC: { value: new THREE.Vector3() }, uHero: { value: new THREE.Vector3() }, uR: { value: 1 }, uH: { value: 1 }, uT: { value: 1 }, uGain: { value: 1 }, uTear: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, uniforms: this.u, vertexShader: /* glsl */ `
      uniform sampler2D uNoise; uniform vec3 uC, uHero; uniform float uR, uH, uT, uTime, uSeed; varying float vA, vV, vN, vNear;
      void main() {
        float a = position.x * 6.2831853, v = position.y, q = v * 3.14159; vec2 d = vec2(cos(a), sin(a));
        float n = texture2D(uNoise, d * .43 + vec2(uSeed, uTime * .2)).r, m = texture2D(uNoise, d * 1.3 + vec2(uTime * .4, uSeed + v * .3)).r;
        float h = uH * (.35 + 1.3 * m), r = uR * (1. + .16 * (n - .5)) - cos(q) * uT + uT * .75 * pow(sin(q), 2.) * v + (m - .5) * .6 * uT;
        vec3 p = uC + vec3(d.x * r, .1 + h * sin(q), d.y * r);
        vA = position.x; vV = v; vN = m; vNear = distance(p.xz, uHero.xz);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`, fragmentShader: HEAT + /* glsl */ `
      uniform sampler2D uNoise; uniform float uTime, uGain, uTear, uSeed; varying float vA, vV, vN, vNear;
      void main() {
        float f1 = texture2D(uNoise, vec2(vA * 7. + uSeed, vV * .34 - uTime * 1.2)).g, f2 = texture2D(uNoise, vec2(vA * 16. - vV * .3, vV * .7 - uTime * 2.1)).g, h = texture2D(uNoise, vec2(vA * 5. + uSeed, vV * .5 - uTime * .5)).r;
        float fil = f1 * .58 + f2 * .42, crest = exp(-pow((vV - .58) / .24, 2.)), foot = exp(-pow((vV - .97) / .10, 2.));
        float cut = smoothstep(uTear - .04, uTear + .14, h * .72 + fil * .5 + .12 * crest);
        float lip = (1. - smoothstep(uTear + .02, uTear + .2, h * .72 + fil * .5 + .12 * crest)) * step(.05, uTear) * cut;
        float a = ((.10 + 1.7 * pow(fil, 2.5)) * (.25 + 1.1 * crest) + foot * (.35 + fil)) * cut * smoothstep(0., .14, vV);
        gl_FragColor = vec4(qi(.30 + .62 * fil * (.4 + .6 * crest) + .16 * foot + .16 * lip - .18 * uTear) * a * uGain * smoothstep(2.2, 4.2, vNear), 1.);
      }` }));
    this.mesh.name = "array-blast"; this.mesh.renderOrder = 12; this.mesh.frustumCulled = false; this.mesh.visible = false;
    parent.add(this.mesh);
  }
  set(c: THREE.Vector3, hero: THREE.Vector3, r: number, height: number, thick: number, gain: number, tear: number) {
    const u = this.u;
    (u.uC!.value as THREE.Vector3).copy(c); (u.uHero!.value as THREE.Vector3).copy(hero);
    u.uR!.value = r; u.uH!.value = height; u.uT!.value = thick; u.uGain!.value = gain; u.uTear!.value = tear;
    this.mesh.visible = gain > .004 && tear < 1.1;
  }
  hide() { this.mesh.visible = false; }
}
