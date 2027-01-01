/** The place is told before the thing is seen (lessons 1 and 4): a shadow, or a glow, on the court. A decal in the metres of the skill, under the foes. */
import * as THREE from "three";
import { volumeNoise } from "../../../volume-noise";
export type OmenShape = "bell" | "cloud";
export class Omen {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly u = { uK: { value: 0 }, uSoft: { value: 1 }, uTime: { value: 0 }, uSmoke: { value: null as THREE.Data3DTexture | null }, uTint: { value: new THREE.Color(0x05030a) }, uClose: { value: 0 }, uHole: { value: 0 }, uVein: { value: new THREE.Color(0x000000) } };
  constructor(parent: THREE.Object3D, shape: OmenShape, tint: THREE.ColorRepresentation = 0x05030a) {
    this.u.uSmoke.value = volumeNoise(); this.u.uTint.value.set(tint);
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: this.u, vertexShader: "varying vec2 v; void main(){v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: /* glsl */ `
      uniform float uK, uSoft, uTime, uClose; uniform highp sampler3D uSmoke; uniform vec3 uTint, uVein; uniform float uHole; varying vec2 v;
      ${shape === "bell" ? /* glsl */ `
      float half_(float y) { /* half width of the bell at height y, both 0…1 */ float body = .245 + .175 * pow(1. - smoothstep(.02, .42, y), 2.) + .015 * sin(y * 5.); float dome = sqrt(max(0., 1. - pow(max(0., y - .60) / .225, 2.2))); float foot = sqrt(max(0., 1. - pow(max(0., .085 - y) / .085, 2.))); return max(body * mix(1., dome, step(.60, y)) * foot, .060 * step(.80, y) * sqrt(max(0., 1. - pow((y - .885) / .080, 2.)))); }
      float cover(vec2 p, float soft) { float s = 0.; for (int i = -2; i <= 2; i++) { float y = p.y + float(i) * soft * .32; s += smoothstep(-soft, soft, half_(clamp(y, 0., .985)) - abs(p.x)) * smoothstep(-soft, soft * .4, y) * (1. - smoothstep(.985 - soft, .985 + soft, y)); } return s / 5.; }` : /* glsl */ `
      float cover(vec2 p, float soft) { vec2 q = p - vec2(0., .5); float r = length(q) * 2.; vec3 n = texture(uSmoke, vec3(q * 1.3 + uTime * .02, uTime * .05)).rgb, m = texture(uSmoke, vec3(q * 3.1 - uTime * .035, .4)).rgb; float d = .62 * n.r + .38 * m.g; float edge = mix(1.0, .74, uClose); return (1. - smoothstep(edge - .52, edge, r + .55 * (d - .5))) * smoothstep(uHole * .8 - .22, uHole * .8 + .22, r + .35 * (d - .5)) * mix(.72, 1., smoothstep(.35, .62, d)); }`}
      void main() { vec2 p = vec2(v.x - .5, v.y); vec3 w = texture(uSmoke, vec3(p * 1.4, uTime * .06)).rgb; p += (w.xy - .5) * .05 * uSoft; float k = cover(p, mix(.012, .11, uSoft)) * uK; k *= smoothstep(0., .06, v.x) * smoothstep(1., .94, v.x) * smoothstep(1., .94, v.y); vec3 z = texture(uSmoke, vec3(p * 2.3 + uTime * .03, uTime * .09)).rgb; float vein = smoothstep(.50, .74, z.g) * smoothstep(.34, .60, w.r); gl_FragColor = vec4(uTint + uVein * vein * vein, k); }` }));
    this.mesh.renderOrder = 3; this.mesh.visible = false; this.mesh.frustumCulled = false; parent.add(this.mesh);
  }
  /** What glows inside the cloud. */ readonly glow = new THREE.Color(0, 0, 0);
  /** Its foot at (x, z), so wide and so long in metres, turned by `yaw`; `k` how dark, `soft` 1 far away … 0 sharp. */
  show(x: number, z: number, wide: number, long: number, yaw: number, k: number, soft: number, time: number, close = 0, hole = 0, vein = 0) {
    this.mesh.visible = k > .004; if (!this.mesh.visible) return; this.mesh.scale.set(wide, 1, long); this.mesh.rotation.y = yaw; this.mesh.position.set(x - Math.sin(yaw) * long / 2, .10, z - Math.cos(yaw) * long / 2); this.u.uK.value = k; this.u.uSoft.value = soft; this.u.uTime.value = time; this.u.uClose.value = close; this.u.uHole.value = hole; this.u.uVein.value.copy(this.glow).multiplyScalar(vein);
  }
  hide() { this.mesh.visible = false; }
}
