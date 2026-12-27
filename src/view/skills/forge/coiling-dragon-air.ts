// Source: captures/tu-tien/coiling-dragon/APPROVED-five-r2/coiling-dragon-air.ts sha256 06deca0efbc2 @24/12/2026
/** What the blow leaves turning over the split floor (Claude, 23/12/2026): one whirl of breath, a sheet that lies on the ground at its rim and is
 * drawn up in the middle. One surface, one field of streams, so it never falls apart into single arcs. */
import * as THREE from "three";
import type { Tone } from "./light-skill-kit";

export class Whirl {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  constructor(parent: THREE.Object3D, t: Tone) {
    const A = 120, B = 18, LAYERS = 3, v: number[] = [], index: number[] = [], g = new THREE.BufferGeometry();
    for (let l = 0; l < LAYERS; l++) for (let b = 0; b <= B; b++) for (let a = 0; a <= A; a++) { v.push(a / A, b / B, l); if (a < A && b < B) { const i = l * (A + 1) * (B + 1) + b * (A + 1) + a; index.push(i, i + 1, i + A + 1, i + 1, i + A + 2, i + A + 1); } }
    g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setIndex(index);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending,
      uniforms: { uRamp: { value: t.ramp }, uTime: t.time, uNoise: t.grain, uAt: { value: new THREE.Vector3() }, uR: { value: 9 }, uAge: { value: 0 }, uGain: { value: 0 }, uWorn: { value: 0 } },
      vertexShader: /* glsl */`
      uniform vec3 uAt; uniform float uR, uAge, uTime; uniform sampler2D uNoise; varying vec3 vK; varying float vL;
      void main() {
        float w = position.x * 6.2831853, v = position.y, l = position.z, r = uR * mix(.07, 1., v) * (1. - .16 * l); vec2 d = vec2(cos(w), sin(w));
        float n = texture2D(uNoise, d * .22 + vec2(uTime * .10, l * .37)).r, lift = min(1., uAge * 1.4), y = .15 + lift * ((1. - v) * (1. - v) * (2.2 + 2.6 * l) + (.5 + .9 * l) * n * smoothstep(1., .5, v));
        vK = vec3(position.x, v, n); vL = l; gl_Position = projectionMatrix * viewMatrix * vec4(uAt + vec3(d.x * r * 1.05, y, d.y * r * .96), 1.);
      }`,
      fragmentShader: /* glsl */`
      uniform vec3 uRamp[5]; uniform float uTime, uGain, uAge, uWorn; uniform sampler2D uNoise; varying vec3 vK; varying float vL;
      vec3 heat(float h) { h = clamp(h, 0., 1.) * 4.; vec3 c = mix(uRamp[0], uRamp[1], clamp(h, 0., 1.)); c = mix(c, uRamp[2], clamp(h - 1., 0., 1.)); c = mix(c, uRamp[3], clamp(h - 2., 0., 1.)); return mix(c, uRamp[4], clamp(h - 3., 0., 1.)); }
      void main() {
        // Streams along a spiral that turns faster towards the middle; whole numbers round it, so there is no seam.
        float a = vK.x, v = vK.y, s = log(.10 + v) * .62, spin = uTime * (.16 + .05 * vL);
        float w = texture2D(uNoise, vec2(a * 2. + s * .8 + spin, v * .6 + vL * .3 - uTime * .05)).r - .5;
        float f1 = texture2D(uNoise, vec2(a * 1. + s * 1.1 + spin * 1.0 + vL * .41, v * .42 + w * .42 - uTime * .08)).g, f2 = texture2D(uNoise, vec2(a * 3. + s * 2.9 + spin * 2.4, v * .60 + w * .75 - uTime * .16)).b, f3 = texture2D(uNoise, vec2(a * 6. + s * 5.4 + spin * 4.2, v * 1.0 + w * 1.2)).r;
        float f = clamp((f1 * .50 + f2 * .38 + f3 * .12 - .5) * 2.0 + .52, 0., 1.), rim = smoothstep(1., .62, v + .30 * (f1 - .5)) * smoothstep(0., .16, v), cut = smoothstep(uWorn * 1.1 - .10, uWorn * 1.1 + .16, f);
        gl_FragColor = vec4(heat(.18 + .62 * f - .16 * uWorn) * (.10 + 1.25 * f * f) * rim * cut * uGain * (.62 - .10 * vL), 1.);
      }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 10; this.mesh.visible = false; this.mesh.name = "dragon-whirl"; parent.add(this.mesh);
  }
  set(at: THREE.Vector3, r: number, age: number, gain: number, worn: number) { const u = this.mesh.material.uniforms; (u.uAt!.value as THREE.Vector3).copy(at); u.uR!.value = r; u.uAge!.value = age; u.uGain!.value = gain; u.uWorn!.value = worn; this.mesh.visible = gain > .004 && worn < 1; }
  hide() { this.mesh.visible = false; }
}
