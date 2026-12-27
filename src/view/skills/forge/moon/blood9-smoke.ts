// Source: games/.wt-ic-lab-void/src/lab/blood9-smoke.ts sha256 b260480a91ed @25/12/2026 (r4).
/** Smoke and drops of the blood sword r9 (Claude, 24/12/2026). `Smoke`: one marched body at half size (as the smoke of Meteor Fall): violet-black, rolling out under and behind the sheets with the gold-white light of the
 * heart in its folds; `ring` 1 makes of it the low roll that the last stroke drives over the court.  `Drops`: thick dark drops,
 * each with one wet light, that fly, fall, lie and dry to ash. World metres, seconds. */
import * as THREE from "three";
import type { Tone } from "../light-skill-kit";
import { volumeNoise } from "../../volume-noise";
import { OVER } from "./blood9-flower";
import { FAR_OUT, HalfPicture } from "./blood9-half";

export interface SmokeLook { /** How far it reaches, how high (m); 0 a wide cloud … 1 a ring; width of the ring (m). */ r: number; high: number; ring: number; wide: number; /** Seconds it has rolled; light of the heart; 0…1 worn away; gain; hot light under a ring. */ roll: number; light: number; worn: number; gain: number; under: number; seed: number; /** 0 violet-black … 1 dark red. */ red?: number; /** How wide its light burns (m², 5 if not given). */ heart?: number }
export class Smoke {
  readonly half: HalfPicture; readonly mesh: THREE.Mesh<THREE.BoxGeometry, THREE.ShaderMaterial>; readonly u;
  constructor(parent: THREE.Object3D, camera: THREE.Camera, t: Tone, order: number) {
    this.half = new HalfPicture(parent, camera, order); this.u = { grain: { value: volumeNoise() }, uTime: t.time, uAt: { value: new THREE.Vector3() }, uShape: { value: new THREE.Vector4() }, uLook: { value: new THREE.Vector4() }, uMore: { value: new THREE.Vector4() } };
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.ShaderMaterial({ ...OVER, depthTest: false, side: THREE.BackSide, uniforms: this.u, vertexShader: "uniform vec3 uAt; uniform vec4 uShape; varying vec3 vL; void main() { float R = uShape.x * 1.12 + uShape.w * 1.6 * uShape.z; vL = vec3(position.x * R, (position.y * .5 + .5) * uShape.y * 1.7 + .02, position.z * R); gl_Position = projectionMatrix * viewMatrix * vec4(uAt + vL, 1.); }", fragmentShader: FAR_OUT + /* glsl */ `
      precision highp sampler3D; uniform sampler3D grain; uniform vec3 uAt; uniform vec4 uShape, uLook, uMore; varying vec3 vL; // shape: r, high, ring, wide · look: roll, light, worn, gain · more: under, seed, red
      float sat(float a) { return clamp(a, 0., 1.); }
      float bump, soft;
      float matter(vec3 p) {
        float r = length(p.xz); vec2 d = p.xz / max(r, .2); vec4 lobe = textureLod(grain, vec3(d.x * .21, .13 + uLook.x * .004, d.y * .21) + uMore.y * 1.7, 0.); float R9 = uShape.x * (.62 + .80 * lobe.r), k = r / R9, cloud = mix(.35 + .95 * smoothstep(.10, .62, k), .62 + .5 * lobe.b, uMore.z) * smoothstep(1.10, .52 - .30 * uMore.z, k), e9 = (r - uShape.x * (.86 + .30 * lobe.r)) / uShape.w, roll = exp(-e9 * e9) * (.45 + 1.1 * lobe.g), top = uShape.y * mix(cloud, roll, uShape.z); if (p.y > top * 1.7 + .5) return -1.;
        // The grain is carried outward with the smoke: it grows as the cloud grows, and boils upward.
        float e8 = .42 + uShape.x * .062; vec3 q = vec3(p.x, p.y * 1.25, p.z) / e8 * .105 + vec3(0., -uLook.x * .016, uLook.x * .006) + uMore.y; vec4 a = textureLod(grain, q, 0.), b = textureLod(grain, q * 2.6 + a.rgb * .18, 0.), c = textureLod(grain, q * 6.3 + b.gbr * .16, 0.); bump = a.g * .44 + b.g * .34 + c.g * .22; soft = a.r * .48 + b.r * .33 + c.r * .19;
        return (top - p.y) / max(uShape.y, .5) + 3.6 * (soft - .53) - 1.5 * uLook.z * (1.25 - soft) - .35 * smoothstep(.6, 1., k) * (1. - uShape.z); }
      void main() {
        vec3 eye = cameraPosition - uAt, dir = normalize(vL - eye); float R = uShape.x * 1.12 + uShape.w * 1.6 * uShape.z; vec3 lo0 = (vec3(-R, .02, -R) - eye) / dir, hi0 = (vec3(R, uShape.y * 1.7 + .02, R) - eye) / dir, lo = min(lo0, hi0), hi = max(lo0, hi0); float t = max(max(lo.x, lo.y), max(lo.z, 0.)), end = min(min(hi.x, hi.y), hi.z), first = end, ST = max(.26, (end - t) / 34.); vec4 sum = vec4(0.);
        t += ST * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
        for (int i = 0; i < 38; i++) { if (t >= end || sum.a > .97) break; vec3 p = eye + dir * t; float d = matter(p); if (d < -.02) { t += ST * (d < -.5 ? 1.7 : 1.); continue; }
          float r = length(p.xz), den = smoothstep(-.02, .34, d), crease = smoothstep(.54, .38, bump), sun = sat(.06 + 3.2 * (bump - .46) + .45 * p.y / uShape.y); vec3 heart = p - vec3(0., 2.0, 0.); float q9 = dot(heart, heart), h9 = uMore.w > 0. ? uMore.w : 5., l = uLook.y * h9 / (h9 + q9) * exp(-q9 * .012);
          vec3 c = mix(mix(vec3(.0016, .0011, .0026), vec3(.021, .0105, .027), sun * sun), mix(vec3(.0030, .0005, .0008), vec3(.150, .0095, .0090), sun * sun), uMore.z) + l * (vec3(2.7, 1.62, .74) * (.04 + 1.0 * crease * crease) + vec3(.42, .07, .04) * (1. - crease) * .18) + uMore.x * vec3(.85, .050, .036) * crease * crease * exp(-p.y * 1.6);
          float a = (1. - sum.a) * (1. - exp(-den * ST * 1.35)); sum += vec4(c, 1.) * a; if (sum.a > .12) first = min(first, t); t += ST; }
        sum *= uLook.w; if (sum.a < .004) discard; if (first >= end) first = t; gl_FragColor = sum; farOut = vec4(-(viewMatrix * vec4(cameraPosition + dir * first, 1.)).z * sum.a, 0., 0., sum.a);
      }` })); this.mesh.frustumCulled = false; this.mesh.name = "b8-smoke"; this.half.scene.add(this.mesh);
  }
  show(at: THREE.Vector3, o: SmokeLook) { const u = this.u, on = o.gain > .01 && o.r > .5; this.half.show(on); this.mesh.visible = on; if (!on) return; u.uAt.value.copy(at).setY(0); u.uShape.value.set(o.r, o.high, o.ring, o.wide); u.uLook.value.set(o.roll, o.light, o.worn, o.gain); u.uMore.value.set(o.under, o.seed, o.red ?? 0, o.heart ?? 0); }
  hide() { this.half.show(false); this.mesh.visible = false; }
}
