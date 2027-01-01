// Source: captures/tu-tien/coiling-dragon/APPROVED-five-r2/coiling-dragon-blast.ts sha256 718bfcabc306 @24/12/2026
/** The blow of each dragon in its own matter (Claude, 23/12/2026; owner: thin and powerful). Solid things that rain down or are thrown, placed on
 * the graphics card from one seed each, and a crown of water that stands up for a breath and falls back at once. */
import * as THREE from "three";
import { solidOf } from "./coiling-dragon-aura";
import { MATTER } from "./coiling-dragon-sea";
import { steps, type Element } from "./coiling-dragon-elements";

const hash = (x: number) => { const v = Math.sin(311.7 + x * 127.1) * 43758.5453; return v - Math.floor(v); };
const PREMULTIPLIED = { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor } as const;

/** Metal: a rain of small swords that drive into the court from the middle outwards, stand, and go up in light. Earth and water: stones and drops
 * thrown out in arcs; stones stay where they fall, drops are gone when they touch the ground. */
export class Shower {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> | null = null;
  constructor(parent: THREE.Object3D, time: { value: number }, e: Element, part: number) {
    const [count, size] = e.shower; if (!count) return; const base = solidOf(e.solid), g = new THREE.InstancedBufferGeometry(), n = Math.round(count * part), seeds = new Float32Array(n * 4); g.setAttribute("position", base.getAttribute("position")); g.setAttribute("normal", base.getAttribute("normal")); if (base.index) g.setIndex(base.index);
    for (let i = 0; i < n * 4; i++) seeds[i] = hash(i * 1.61 + 11); g.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 4)); g.instanceCount = n; const drop = e.solid === "drop";
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...PREMULTIPLIED, depthWrite: !drop, side: drop ? THREE.FrontSide : THREE.DoubleSide, defines: { ...(e.solid === "blade" ? { RAIN: "" } : {}), ...(drop ? { CLEAR: "" } : {}) },
      uniforms: { uTime: time, uMatter: steps(e.matter), uSolid: steps([e.slab, ...e.rim]), uAt: { value: new THREE.Vector3() }, uAge: { value: 0 }, uWide: { value: 14 }, uSize: { value: size }, uGain: { value: 1 } },
      vertexShader: /* glsl */`
      attribute vec4 aSeed; uniform vec3 uAt; uniform float uAge, uWide, uSize, uTime; varying vec3 vN, vW, vP; varying vec4 vK; // vK: seed, flash, light left, how fast it flies
      mat3 spin(vec3 a, float w) { float c = cos(w), s = sin(w), k = 1. - c; return mat3(c + a.x * a.x * k, a.y * a.x * k + a.z * s, a.z * a.x * k - a.y * s, a.x * a.y * k - a.z * s, c + a.y * a.y * k, a.z * a.y * k + a.x * s, a.x * a.z * k + a.y * s, a.y * a.z * k - a.x * s, c + a.z * a.z * k); }
      void main() {
        float w = aSeed.y * 6.2831853, size = uSize * (.55 + .9 * aSeed.w * aSeed.w); vec3 dir = vec3(cos(w), 0., sin(w)), q = position, c; mat3 turn;
        #ifdef RAIN
        // Straight and steep, 62 m a second, all from the same quarter of the sky.
        float r = uWide * sqrt(aSeed.x), at = .06 + .62 * r / uWide + .34 * aSeed.z, k = uAge - at, off = .30; vec3 down = normalize(vec3(.20 + .16 * (aSeed.w - .5), -1., .46 + .16 * (aSeed.z - .5)));
        c = uAt + dir * r * vec3(1.04, 0., .96); c.y = .05 + size * .36; if (k < 0.) c -= down * (-k) * 62.; if (k < -off) size = 0.;
        float shiver = k > 0. ? .10 * sin(k * 70. + w) * exp(-k * 13.) : 0., gone = smoothstep(2.3 + 1.5 * aSeed.z, 3.0 + 1.5 * aSeed.z, uAge); vec3 x = normalize(cross(down, dir + .01)), y = cross(down, x); turn = mat3(x, y, down) * spin(vec3(1., 0., 0.), shiver) ; if (k < 0.) q.z *= 1.5; c.y += gone * 1.6; size *= 1. - gone;
        vK = vec4(aSeed.w, k > 0. ? exp(-k * 9.) : .55, 1. - gone, k < 0. ? 1. : 0.);
        #else
        // Thrown: out from the middle, down again by its own weight.
        float v = mix(5., 21., aSeed.x), up = mix(6., 17., aSeed.z * (1.15 - .5 * aSeed.x)), G = 25., land = 2. * up / G, t = uAge - .05 * aSeed.w, f = clamp(t, 0., land), slow = 1. - exp(-1.5 * f);
        c = uAt + dir * (.8 + v * slow * .62) * vec3(1.04, 0., .96); c.y = max(.05 + size * .22, .1 + up * f - .5 * G * f * f); if (t < 0.) size = 0.;
        #ifdef CLEAR
        size *= 1. - smoothstep(land - .08, land, t); float gone = 0.;
        #else
        float gone = smoothstep(3.0 + 1.3 * aSeed.w, 4.2 + 1.3 * aSeed.w, uAge); c.y -= gone * size * .9;
        #endif
        turn = spin(normalize(aSeed.yzw - .5 + .01), f * (5. + 9. * aSeed.x) + w); vK = vec4(aSeed.w, exp(-t * 2.2), 1. - gone, step(t, land));
        #endif
        vP = position; vN = turn * normal; vW = c + turn * q * size; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); if (size < .004) gl_Position = vec4(2., 2., 2., 1.);
      }`,
      fragmentShader: /* glsl */`
      uniform vec3 uSolid[4]; uniform float uGain; varying vec3 vN, vW, vP; varying vec4 vK;
      ${MATTER}
      void main() {
        vec3 n = normalize(vN), e = normalize(cameraPosition - vW), sun = vec3(-.4495, .7992, .4196); if (dot(n, e) < 0.) n = -n; float key = clamp(dot(n, sun) * .62 + .38, 0., 1.), hv = clamp(dot(n, normalize(sun + e)), 0., 1.), rim = pow(1. - clamp(dot(n, e), 0., 1.), 2.4);
        #ifdef CLEAR
        vec3 c = mix(uMatter[4], uMatter[5], .6) * (rim * 1.1 + .12) + vec3(1.1) * pow(hv, 100.); float a = clamp(.12 + .78 * rim + .8 * pow(hv, 80.), 0., 1.);
        #elif defined(RAIN)
        // Steel with a dark ridge and lit edges, a gilded guard and hilt.
        float edge = clamp(abs(vP.x) / mix(.105, .02, smoothstep(.25, .62, vP.z)), 0., 1.), hilt = smoothstep(-.24, -.27, vP.z); vec3 steel = mix(vec3(.10, .105, .125), vec3(.78, .80, .86), .18 + .62 * key * edge) + vec3(.9, .95, 1.05) * (pow(edge, 6.) * .55 + pow(hv, 22.) * .7), gilt = vec3(1.0, .60, .15) * (.22 + .95 * key) + vec3(1.4, 1.1, .5) * pow(hv, 16.) * .6;
        vec3 c = mix(steel, gilt, hilt) * (1. - .35 * vK.w) + uMatter[5] * vK.y * (1. - .5 * hilt) * .38; float a = 1.;
        #else
        vec3 c = uSolid[0] * mix(vec3(1.), vec3(.95, 1.05, 1.2), vK.x) * (1.9 + 3.6 * fract(vK.x * 7.3)) * (.03 + 1.15 * key * key) + matter(.40 + .5 * vK.y) * (rim * .5 + .25) * vK.y * 1.3 + uSolid[1] * pow(hv, 18.) * .22; float a = 1.;
        #endif
        a *= uGain * (.2 + .8 * vK.z); gl_FragColor = vec4(c * a, a);
      }` }));
    this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.renderOrder = drop ? 9 : 6; this.mesh.name = "dragon-shower"; parent.add(this.mesh);
  }
  set(at: THREE.Vector3, age: number, gain: number) { if (!this.mesh) return; const u = this.mesh.material.uniforms; (u.uAt!.value as THREE.Vector3).copy(at); u.uAge!.value = age; u.uGain!.value = gain; this.mesh.visible = gain > .01; }
  hide() { if (this.mesh) this.mesh.visible = false; }
}

/** A thin sheet of water thrown up in a ring, torn into fingers at its lip. It leans out, thins and falls; nothing of it stays in the air. */
export class Crown {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly row = new THREE.InstancedBufferAttribute(new Float32Array(3 * 4), 4).setUsage(THREE.DynamicDrawUsage);
  private readonly at = { value: new THREE.Vector3() };
  private n = 0;
  constructor(parent: THREE.Object3D, noise: { value: THREE.Texture | null }, time: { value: number }, e: Element) {
    const A = 160, B = 16, v: number[] = [], index: number[] = [], g = new THREE.InstancedBufferGeometry(); for (let b = 0; b <= B; b++) for (let a = 0; a <= A; a++) { v.push(a / A, b / B, 0); if (a < A && b < B) { const i = b * (A + 1) + a; index.push(i, i + 1, i + A + 1, i + 1, i + A + 2, i + A + 1); } }
    g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setIndex(index); g.setAttribute("iA", this.row); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...PREMULTIPLIED, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, uniforms: { uNoise: noise, uTime: time, uMatter: steps(e.matter), uAt: this.at },
      vertexShader: /* glsl */`
      attribute vec4 iA; uniform vec3 uAt; uniform sampler2D uNoise; varying vec3 vK, vW; varying float vL; // foot radius, height, life 0…1, seed
      void main() {
        float w = position.x * 6.2831853, h = position.y; vec2 d = vec2(cos(w), sin(w)); float n = textureLod(uNoise, d * .33 + iA.w, 0.).r, n2 = textureLod(uNoise, d * 1.15 + iA.w * 3., 0.).g, tall = iA.y * (.45 + .75 * n + .55 * (n2 - .5));
        float lean = h * h * tall * (.42 + .5 * iA.z), r = iA.x + lean; vW = uAt + vec3(d.x * r * 1.04, tall * h * (1. - .22 * h * iA.z), d.y * r * .96); vK = vec3(position.x, h, iA.z); vL = iA.w; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
      }`,
      fragmentShader: /* glsl */`
      uniform sampler2D uNoise; uniform float uTime; varying vec3 vK, vW; varying float vL;
      ${MATTER}
      void main() {
        vec3 n = normalize(cross(dFdx(vW), dFdy(vW))), e = normalize(cameraPosition - vW), sun = vec3(-.4495, .7992, .4196); if (dot(n, e) < 0.) n = -n; float a = vK.x, h = vK.y, life = vK.z;
        float st = texture2D(uNoise, vec2(a * 14. + vL, h * .55 - uTime * .55)).b, st2 = texture2D(uNoise, vec2(a * 31. + vL * 2., h * 1.1 - uTime * .9)).r, lip = texture2D(uNoise, vec2(a * 9. + vL * 5., .3 + uTime * .05)).g;
        // Fingers: the higher, the more it is torn; and all of it wears through as it falls.
        float cut = smoothstep(-.06, .20, st * .55 + st2 * .30 + lip * .35 - h * (.52 + .20 * life) - .55 * smoothstep(.55, 1., life)); if (cut < .01) discard;
        float rim = pow(1. - clamp(dot(n, e), 0., 1.), 2.), line = smoothstep(.52, .78, st * .6 + st2 * .4), foam = smoothstep(.62, 1., h + .35 * (st2 - .5)) + .5 * smoothstep(.16, 0., h), hv = pow(clamp(dot(n, normalize(sun + e)), 0., 1.), 40.);
        vec3 c = matter(.40 + .30 * h) * (.35 + .5 * rim) + matter(.98) * (line * .55 + foam * .65) + vec3(1.) * hv * .6; float al = clamp(.13 + .30 * rim + .42 * line + .55 * foam, 0., .85), g = cut * smoothstep(1., .72, life); gl_FragColor = vec4(c * g * (.35 + .65 * al), al * g);
      }` }));
    this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.renderOrder = 9; this.mesh.name = "dragon-crown"; parent.add(this.mesh);
  }
  begin() { this.n = 0; }
  ring(foot: number, tall: number, life: number, seed: number) { if (life > 0 && life < 1) this.row.setXYZW(this.n++, foot, tall, life, seed); }
  end(at: THREE.Vector3) { this.at.value.copy(at); this.mesh.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0; this.row.needsUpdate = true; }
}
