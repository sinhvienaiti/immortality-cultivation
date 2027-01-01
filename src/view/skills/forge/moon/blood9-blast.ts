// Source: games/.wt-ic-lab-void/src/lab/blood9-blast.ts sha256 a0fe444a57d9 @25/12/2026 (r4).
/** The last and greatest beat, r9 (Claude, 24/12/2026). `Wall`: the blood the heart held, thrown out in one torn wall that leans over its own foot and runs over the whole court; its height and its reach are never the same twice round the ring,
 * its lip ends in strings. `Blast`: what drives it, marched at half size: for a few frames a white-gold heart, then a front of black-red fire with violet-black smoke on its back, torn open from the middle (the front of the Meteor Fall,
 * meteor-fall-fire.ts SURGE, in blood and gold). World metres; `run` metres the front has gone. */
import * as THREE from "three";
import type { Tone } from "../light-skill-kit";
import { volumeNoise } from "../../volume-noise";
import { OVER } from "./blood9-flower";
import { FAR_OUT, HalfPicture } from "./blood9-half";
import { BLOOD } from "./blood9-matter";

/** How the front bulges: 1 on average; the same for wall and fire. */
const LOBES = [[2, 5.29, .085], [3, 1.49, .095], [5, 5.40, .075], [7, 2.43, .05], [11, 5.17, .03]] as const, LOBE = `float lobe(float w) { return 1. ${LOBES.map(([n, p, k]) => `+ ${k.toFixed(3)} * sin(${n.toFixed(1)} * w ${p < 0 ? "-" : "+"} ${Math.abs(p).toFixed(2)})`).join(" ")}; }`;
export const lobe = (w: number) => LOBES.reduce((s, [n, p, k]) => s + k * Math.sin(n * w + p), 1);
export interface BlastLook { /** 1: no fire, a dark red mist of blood; gold only where it is hotter than 1. */ blood?: number; now: number; run: number; high: number; /** 0 a dome … 1 a front; how hot; 0…1 worn away; gain. */ front: number; hot: number; worn: number; gain: number; seed: number }
export class Blast {
  readonly half: HalfPicture; readonly mesh: THREE.Mesh<THREE.BoxGeometry, THREE.ShaderMaterial>; readonly u;
  constructor(parent: THREE.Object3D, camera: THREE.Camera, t: Tone, order: number) {
    this.half = new HalfPicture(parent, camera, order); this.u = { grain: { value: volumeNoise() }, uTime: t.time, uAt: { value: new THREE.Vector3() }, uHow: { value: new THREE.Vector4() }, uMore: { value: new THREE.Vector4() }, uBlood: { value: 0 } }; // now, run, high, front · hot, worn, gain, seed
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.ShaderMaterial({ ...OVER, depthTest: false, side: THREE.BackSide, uniforms: this.u, vertexShader: "uniform vec3 uAt; uniform vec4 uHow; varying vec3 vL; void main() { float R = uHow.y * 1.42 + 2.5; vL = vec3(position.x * R, (position.y * .5 + .5) * uHow.z * 1.55 + .02, position.z * R); gl_Position = projectionMatrix * viewMatrix * vec4(uAt + vL, 1.); }", fragmentShader: FAR_OUT + /* glsl */ `
      precision highp sampler3D; uniform sampler3D grain; uniform vec3 uAt; uniform vec4 uHow, uMore; varying vec3 vL; ${LOBE}
      float sat(float a) { return clamp(a, 0., 1.); }
      float bump1, soft1, ahead, tall;
      float matter(vec3 p) {
        float r = length(p.xz), w = atan(p.z, p.x), F = uHow.w; vec2 d = p.xz / max(r, .2); float R = max(.4, uHow.y * lobe(w) * (1. + .34 * (textureLod(grain, vec3(d.x * .85, .52, d.y * .85) + uMore.w, 0.).b - .5))); vec4 big = textureLod(grain, vec3(d.x * .30, .21, d.y * .30) + uMore.w * 1.3, 0.);
        float H = uHow.z * mix(1., .34 + 1.30 * big.g, F), x = r - .42 * p.y * F, back = 2.2 + .20 * R; ahead = (R - x) / back;
        // First a dome; then the middle is torn open and a front is left, steep before, long behind.
        float dome = sqrt(max(0., 1. - r * r / (R * R))), wave = x < R ? exp(-pow(max(0., (R - x) / back), 1.25)) : exp(-(x - R) * (x - R) * 1.1), low = .20 * smoothstep(R * 1.02, R * .8, r) * smoothstep(R * (F * 1.05 - .35), R * (F * 1.05 + .10), r); tall = H * mix(dome, max(wave, low), F); if (tall < H * .07 || p.y > tall * 1.5 + .4) return -1.;
        float e8 = .50 + R * .036; vec3 q = vec3(p.x, p.y * 1.1, p.z) / e8 * .115 + vec3(0., -uHow.x * .85, 0.) + uMore.w; vec4 a = textureLod(grain, q, 0.), b = textureLod(grain, q * 2.6 + a.rgb * .18, 0.), c = textureLod(grain, q * 6.1 + b.gbr * .15, 0.); bump1 = a.g * .42 + b.g * .34 + c.g * .24; soft1 = a.r * .46 + b.r * .33 + c.r * .21;
        return (tall - p.y) / max(H, .6) + 3.4 * (soft1 - .52) - 1.6 * uMore.y * (1.25 - soft1); }
      /** Soot, dried blood, blood red, amber gold, white gold. */
      uniform float uBlood;
      vec3 burn(float T) { if (uBlood > .5) { vec3 b = mix(vec3(.0045, .0007, .0015), vec3(.115, .0036, .0044), smoothstep(.16, .62, T)); b = mix(b, vec3(.34, .0110, .0085), smoothstep(.62, 1.0, T)); b = mix(b, vec3(1.7, .42, .10), smoothstep(1.05, 1.30, T)); return mix(b, vec3(4.6, 3.3, 1.7), smoothstep(1.30, 1.75, T)); } vec3 c = mix(vec3(.0035, .0016, .0036), vec3(.26, .0085, .0065), smoothstep(.16, .52, T)); c = mix(c, vec3(1.25, .085, .018), smoothstep(.52, .80, T)); c = mix(c, vec3(2.9, 1.05, .19), smoothstep(.80, 1.08, T)); return mix(c, vec3(4.8, 3.5, 1.9), smoothstep(1.10, 1.50, T)); }
      void main() {
        vec3 eye = cameraPosition - uAt, dir = normalize(vL - eye); float RR = uHow.y * 1.42 + 2.5; vec3 lo0 = (vec3(-RR, .02, -RR) - eye) / dir, hi0 = (vec3(RR, uHow.z * 1.55 + .02, RR) - eye) / dir, lo = min(lo0, hi0), hi = max(lo0, hi0); float t = max(max(lo.x, lo.y), max(lo.z, 0.)), end = min(min(hi.x, hi.y), hi.z), first = end, ST = max(.20, (end - t) / 36.); vec4 sum = vec4(0.);
        t += ST * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
        for (int i = 0; i < 40; i++) { if (t >= end || sum.a > .97) break; vec3 p = eye + dir * t; float d = matter(p); if (d < -.03) { t += ST * (d < -.5 ? 1.8 : 1.); continue; }
          float den = smoothstep(-.03, .30, d), fold = smoothstep(.58, .36, bump1), up = p.y / max(tall, .5), sun = sat(.05 + 3.2 * (bump1 - .46) + .5 * up), T = uMore.x * (.14 + .92 * fold + .62 * exp(-max(0., ahead) * 1.9) * uHow.w + .75 * exp(-dot(p.xz, p.xz) / (4. + uHow.y * uHow.y * .22)) * (1. - uHow.w)) * (1. - .55 * uHow.w * smoothstep(.35, 1.0, up)) * mix(1., .30 + .85 * exp(-max(0., ahead) * .75), uHow.w);
          vec3 c = burn(T) + mix(vec3(.0018, .0012, .0030), vec3(.017, .0075, .019), sun * sun) * (1. - smoothstep(.30, .60, T)); float a = (1. - sum.a) * (1. - exp(-den * ST * 1.5)); sum += vec4(c, 1.) * a; if (sum.a > .12) first = min(first, t); t += ST; }
        sum *= uMore.z; if (sum.a < .004) discard; if (first >= end) first = t; gl_FragColor = sum; farOut = vec4(-(viewMatrix * vec4(cameraPosition + dir * first, 1.)).z * sum.a, 0., 0., sum.a);
      }` })); this.mesh.frustumCulled = false; this.mesh.name = "b9-blast"; this.half.scene.add(this.mesh);
  }
  show(at: THREE.Vector3, o: BlastLook) { const on = o.gain > .01 && o.run > .2; this.half.show(on); this.mesh.visible = on; if (!on) return; this.u.uAt.value.copy(at).setY(0); this.u.uHow.value.set(o.now, o.run, o.high, o.front); this.u.uMore.value.set(o.hot, o.worn, o.gain, o.seed); this.u.uBlood.value = o.blood ?? 0; }
  hide() { this.half.show(false); this.mesh.visible = false; }
}
