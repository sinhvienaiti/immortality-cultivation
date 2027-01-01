// Source: captures/tu-tien/sword-storm/r6-src/storm-ground.ts sha256 294634afc99e (25/12/2026).
/** The court in the rain (Claude, 25/12/2026): stone goes dark and shines, puddles hold the sky, every drop makes a ring, and after the bolt the water runs off outwards for good. One sheet far
 * larger than the picture, so it has no edge anywhere. */
import * as THREE from "three";
import type { Kit } from "../meteor/element-gather-kit";
import { STORM_ENV } from "./storm-swords";

export class WetCourt {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; private readonly u: Record<string, THREE.IUniform>;
  constructor(parent: THREE.Object3D, kit: Kit, order: number) {
    this.u = { uNoise: kit.tone.grain, uTime: kit.tone.time, uWet: { value: 0 }, uRings: { value: 0 }, uClock: { value: 0 }, uFlash: { value: 0 }, uLamp: { value: new THREE.Vector4() }, uRun: { value: new THREE.Vector4() }, uPale: { value: 0 }, uCalm: { value: 0 } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(170, 130).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: this.u,
      vertexShader: "uniform float uCalm; varying vec3 vW; void main() { vW = position + vec3(0., .030 + .11 * uCalm, -10.); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }",
      fragmentShader: /* glsl */ `uniform sampler2D uNoise; uniform float uTime, uWet, uRings, uClock, uPale, uCalm; uniform vec4 uLamp, uRun; varying vec3 vW; ${STORM_ENV}
      float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      /** Rings of the drops: slope, two sizes of cell, each cell one drop after the other. */
      vec2 rings(vec2 w) { vec2 s = vec2(0.); for (int k = 0; k < 2; k++) { float c = k == 0 ? 1.15 : .72; vec2 g = w / c + float(k) * 7.3, i = floor(g), f = g - i; float h = h2(i + float(k) * 31.), t = uClock * 1.7 + h * 9., n = floor(t), a = t - n; vec2 o = f - .25 - .5 * vec2(h2(i + n * 3.1), h2(i + n * 5.7 + 2.)); float d = length(o), r = a * .42, x = (d - r) / .055; s += o / max(d, .01) * -x * exp(-x * x) * (1. - a) * (1. - a) * smoothstep(.5, .3, d); } return s; }
      void main() {
        vec2 w = vW.xz; float n1 = texture2D(uNoise, w * .021).r, n2 = texture2D(uNoise, w * .075 + .3).g, n3 = texture2D(uNoise, w * .31 + .7).b, low = n1 * .55 + n2 * .33 + n3 * .12, damp = smoothstep(.95 - uWet * 1.05, 1.12 - uWet * 1.05, low + .30 * uWet), pool = smoothstep(.50, .60, low) * damp; vec2 o = w - uRun.xy; float r = length(o); vec2 out1 = o / max(r, .1);
        // Dried from the middle outwards at the end: the front of it runs away and does not come back.
        float dry = uRun.w > 0. ? smoothstep(uRun.w + 2.5, uRun.w - 2.5, r + 5. * (n2 - .5)) : 0.; damp *= 1. - dry; pool *= 1. - dry; if (damp < .004) discard;
        vec2 drift = vec2(.10, .07) * uClock; vec2 wq = w * .085 + drift * .25; float a0 = textureLod(uNoise, wq, 2.).g; vec2 sl = (vec2(textureLod(uNoise, wq + vec2(.030, 0.), 2.).g, textureLod(uNoise, wq + vec2(0., .030), 2.).g) - a0) * .15 + .006 * vec2(sin(w.x * 5.1 + w.y * 2.3 + uClock * 6.), sin(w.y * 6.3 - w.x * 1.7 + uClock * 5.)) + rings(w) * .13 * uRings * (.4 + .6 * pool); if (uCalm > .0) { float f1 = textureLod(uNoise, vec2(w.x * .045, w.y * .30), 0.).r + .5 * textureLod(uNoise, vec2(w.x * .13 + .3, w.y * .9), 0.).g - .75; sl = mix(sl, sl * .16 + vec2(.018, .11) * f1, uCalm); damp = mix(damp, 1., uCalm * uWet); pool = mix(pool, .35 + .65 * smoothstep(.40, .62, low), uCalm); }
        vec3 v = normalize(cameraPosition - vW), n = normalize(vec3(-sl.x * mix(1.6, 1., pool), 1., -sl.y * mix(1.6, 1., pool))), q = reflect(-v, n); float fres = .045 + .955 * pow(1. - max(0., dot(n, v)), 5.); vec3 sky = stormEnv(q), c = sky * (fres * mix(.9, 2.6, pool) + .035 * pool); float al = damp * mix(.52, .74, pool);
        { float glade = max(0., dot(q, normalize(vec3(.02, .755, -.655)))); c += vec3(.42, .56, .68) * (pow(glade, 26.) * .17 + pow(glade, 120.) * .16) * damp * mix(.45, 1.15, pool) * (1. - uCalm); float moon = max(0., dot(q, normalize(vec3(.115, .70, -.70)))); c = mix(c, c * .35 + vec3(.60, .80, .98) * (pow(moon, 60.) * .16 + pow(moon, 420.) * .55) * mix(.35, 1.1, pool), uCalm); al *= mix(1., .62, uCalm); } { float far = smoothstep(-9., -34., w.y); c += vec3(.060, .082, .108) * far * uWet; al = max(al, .55 * far * uWet); } // the pale tear in the sky, lying on the water
        if (uLamp.w > .002) { vec3 l = uLamp.xyz - vW; float d = length(l); l /= d; float sp = pow(max(0., dot(n, normalize(l + v))), 46.); c += vec3(1.25, 1.15, 2.0) * uLamp.w * (sp * 2.4 * mix(.4, 1., pool) + .10 / (1. + d * d * .012)) * damp; }
        // Water on its way out: long streaks that run from the middle over the rim.
        if (uRun.z > .003) { vec2 p1 = o * .050 - out1 * uTime * .34, p2 = o * .13 - out1 * uTime * .62; float s = texture2D(uNoise, p1 + .06 * n2).r * .6 + texture2D(uNoise, p2).g * .4, st = smoothstep(.50, .74, s) * smoothstep(1., 5., r) * uRun.z; c += vec3(.24, .33, .41) * st * .30; al = max(al, st * .30); }
        c += vec3(.62, .72, .80) * uPale * (.05 + .16 * pool) * smoothstep(.34, .70, texture2D(uNoise, w * .016 + .17).g); gl_FragColor = vec4(c * damp, al * .92);
      }` })); this.mesh.renderOrder = order; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = "storm-wet"; parent.add(this.mesh);
  }
  hide() { this.mesh.visible = false; }
  /** `rings` how hard it rains on it, `clock` runs only while drops fall; `run`: 0…1 streaks running out from (x, z), `dry` how far it has dried, m; `lamp` the bolt; `pale` the light through the torn cloud. */
  show(o: { wet: number; rings: number; clock: number; flash: number; x: number; z: number; run: number; dry: number; lamp: THREE.Vector3; power: number; pale: number; calm?: number }) { this.u.uCalm!.value = o.calm ?? 0; const u = this.u; u.uWet!.value = o.wet; u.uRings!.value = o.rings; u.uClock!.value = o.clock; u.uFlash!.value = o.flash; (u.uRun!.value as THREE.Vector4).set(o.x, o.z, o.run, o.dry); (u.uLamp!.value as THREE.Vector4).set(o.lamp.x, o.lamp.y, o.lamp.z, o.power); u.uPale!.value = o.pale; this.mesh.visible = o.wet > .01; }
}
