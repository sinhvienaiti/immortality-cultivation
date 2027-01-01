// Source: captures/tu-tien/element-gather/water-r19-src/water-runoff.ts sha256 8c7a9ee8919e @25/12/2026 (approved; only paths, loaders, the ground and the page changed; unused parts left out).
/** What the ring of surf leaves on the court, water sword r18 (Claude, 24/12/2026; docs/work/tasks/kiem-thuy-r18.md): the paving wet and dark, a film that thins, clear threads of water that run away from the wound. Everything on it moves outward. A decal between the paving and what stands on it. World metres, seconds. */
import * as THREE from "three";
import type { Tone } from "../light-skill-kit";
import { grain, type U } from "./water-sword-body";

export class Runoff {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; private readonly u: U;
  constructor(parent: THREE.Object3D, t: Tone, order: number) {
    this.u = { ...grain(t), uAt: { value: new THREE.Vector2() }, uHow: { value: new THREE.Vector4() }, uLamp: { value: new THREE.Vector4() }, uSelf: { value: new THREE.Vector3() } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(190, 190).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: false, depthWrite: false, depthTest: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: this.u, vertexShader: "uniform vec3 uSelf; varying vec2 vP; void main() { vec4 w = vec4(position + uSelf, 1.); vP = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }", fragmentShader: /* glsl */ `
      uniform sampler2D uNoise; uniform float uTime; uniform vec2 uAt; uniform vec4 uHow, uLamp; varying vec2 vP; // bare as far as (m), dry as far as (m), how much runs, all
      vec3 N3(vec2 p, float l) { return textureLod(uNoise, p, l).rgb; }
      /** Threads of water: one in each sector, never straight, each begins for itself; what they carry runs outward. x: the water, y: the glint on it. */
      vec2 threads(vec2 d, float r, float N, float seed, float wide) { float a = atan(d.y, d.x) * .15915494 + .5 + .020 * sin(r * .33 + seed * 9.), x = a * N, id = floor(x), h = fract(sin(id * 91.7 + seed * 37.1) * 4375.85), h2 = fract(h * 57.3), way = .5 + .42 * (h - .5) + .62 * (N3(vec2(r * .030 + h * 7., h2), 2.).r - .5) + .10 * (N3(vec2(r * .16 + h2 * 5., h), 1.).g - .5), side = (fract(x) - way) * 6.2831853 * r / N, run = N3(vec2(id * .37 + seed, r * .050 - uTime * (.30 + .12 * h2)), 1.).g, w = wide * (1. + .25 * max(0., uHow.z - 1.)) * (.45 + .9 * h) * (.55 + .7 * run) * smoothstep(.24, .46, run) * smoothstep(3.0 + 5. * h2, 5.5 + 7. * h2, r) * step(.40, fract(h * 13.7)); float e = side / max(w, .004), lit = smoothstep(.50, .72, N3(vec2(id * .61 + seed, r * .16 - uTime * .95), .5).b); return vec2(smoothstep(1.05, .35, abs(e)), smoothstep(-.1, .35, e) * smoothstep(.95, .5, e) * lit) * smoothstep(.02, .06, w); }
      void main() {
        vec2 d = vP - uAt; float r = length(d); vec3 n = N3(vP * .045, 1.), m = N3(vP * .16, 0.), f = N3(vP * .47 - normalize(d + 1e-4) * uTime * .22, 0.); if (r > uHow.x + 1.) discard;
        float bare = smoothstep(uHow.x + .6, uHow.x - 1.4, r), wet = smoothstep(uHow.y - 1.4, uHow.y + 2.2, r + 4.2 * (n.r - .5) + 1.6 * (m.g - .5)) * bare * uHow.w; if (wet < .004) discard;
        vec3 l = vec3(uLamp.x - vP.x, uLamp.y, uLamp.z - vP.y); float q = length(l), near = uLamp.w * 70. / (70. + q * q);
        // The stone is dark with water; it stands a little deeper in the hollows and there it carries the sky.
        float pool = smoothstep(.40, .72, .55 * n.g + .33 * m.r + .12 * f.b) * (.35 + .65 * min(1., uHow.z)), al = wet * mix(.46, .74, pool); vec3 c = vec3(.0025, .0095, .0150) * al + wet * vec3(.004, .013, .019) * (.3 + 1.1 * near) * (.4 + 1.2 * smoothstep(.40, .75, n.b)); float ripple = smoothstep(.54, .80, .6 * f.g + .4 * N3(vP * .9 + vec2(uTime * .10, -uTime * .07), 0.).r); c += wet * pool * (vec3(.022, .060, .085) + vec3(.16, .34, .42) * ripple * (.25 + near)) * .62;
        vec2 t1 = threads(d, r, 23., .13, .20), t2 = threads(d, r, 53., .71, .085); vec2 t = max(t1, t2 * .8) * min(1., uHow.z) * wet; float shine = .35 + 1.2 * smoothstep(.45, .75, N3(vec2(atan(d.y, d.x) * 5., r * .30 - uTime * 1.6), 0.).r); c = mix(c, vec3(.006, .045, .068), t.x * .70) + vec3(.55, .84, .94) * t.y * (.20 + 1.1 * near) * (.5 + .5 * shine); al = max(al, t.x * .72);
        gl_FragColor = vec4(c, al); }` })); this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.renderOrder = order; this.mesh.name = "ws-runoff"; parent.add(this.mesh);
  }
  show(at: THREE.Vector3, o: { bare: number; dry: number; runs: number; gain: number; light: number }) { (this.u.uSelf!.value as THREE.Vector3).set(at.x, .04, at.z - 2); (this.u.uAt!.value as THREE.Vector2).set(at.x, at.z); (this.u.uHow!.value as THREE.Vector4).set(o.bare, o.dry, o.runs, o.gain); (this.u.uLamp!.value as THREE.Vector4).set(at.x, 3.2, at.z, o.light); this.mesh.visible = o.gain > .01; }
  hide() { this.mesh.visible = false; }
}
