// Source: captures/tu-tien/sword-storm/r6-src/storm-hand.ts sha256 449bb7dabbfc (25/12/2026).
/** How the hero commands Sword Rain (Claude, 25/12/2026, r6; owner: "tôi cứ cảm giác kiếm tự làm chứ k hề do nhân vật điều khiển"). His arm goes some frames before the swords, the same way as they:
 * it rises and the drops are caught; it sweeps to the right, to the left, and comes down, and the swords go where it went, away from him; it rises once more, calls the bolt, holds the heat in the closed
 * hand, and presses it down: all of them plunge. The light in his palm says when. Seconds of the skill. */
import * as THREE from "three";
import { clamp, ease, fade } from "../light-skill-kit";
import { GUSTS, LAST, STOP } from "./storm-swords";
import { PLUNGE, STRUCK } from "./storm-heat";

/** from: the arm begins to draw back · at: it strikes, four frames before the swords · x, z: where he looks · full: when it has drawn back. */
export interface Order { from: number; at: number; full: number; slot: string; x: number; z: number }
const LEAD = 4 / 60;
export const ORDERS: readonly Order[] = [
  { from: GUSTS[0] - .34, at: GUSTS[0] - LEAD, full: GUSTS[0] - LEAD, slot: "k4", x: 8, z: -6 }, { from: GUSTS[1] - .36, at: GUSTS[1] - LEAD, full: GUSTS[1] - LEAD, slot: "k4", x: -8, z: -6 },
  { from: GUSTS[2] - .36, at: GUSTS[2] - LEAD, full: GUSTS[2] - LEAD, slot: "rain", x: 0, z: -9 }, { from: LAST - .40, at: LAST - LEAD, full: LAST - LEAD, slot: "rain", x: 0, z: -9 },
  { from: STRUCK - .62, at: PLUNGE - LEAD, full: STRUCK - .05, slot: "plunge", x: 0, z: -9 }];
interface Arm { act(p: number, x: number, z: number, slot?: string): void; release(x: number, z: number, slot?: string): void; hand?(out: THREE.Vector3): void; glow?(rgb: number, k: number): void }

export class Palm {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; private readonly p = new THREE.Vector3();
  constructor(scene: THREE.Object3D, order: number) {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { uG: { value: 0 }, uHot: { value: 0 } }, vertexShader: "varying vec2 vP; void main() { vP = position.xy; vec4 p = viewMatrix * modelMatrix * vec4(0., 0., 0., 1.); p.xy += position.xy * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * p; }",
      fragmentShader: "uniform float uG, uHot; varying vec2 vP; void main() { float r = length(vP), k = max(0., 1. - r), s = exp(-abs(vP.x) * 26.) * exp(-abs(vP.y) * 3.4) + exp(-abs(vP.y) * 26.) * exp(-abs(vP.x) * 3.4); vec3 wide = mix(vec3(.45, .62, .95), vec3(1.7, .42, .06), uHot), core = mix(vec3(3.4, 4.0, 4.8), vec3(5., 3.2, 1.3), uHot); gl_FragColor = vec4((wide * k * k * .8 + core * pow(k, 9.) + wide * 1.5 * s * k) * uG, 1.); }" }));
    this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.renderOrder = order; this.mesh.name = "storm-palm"; scene.add(this.mesh);
  }
  hide() { this.mesh.visible = false; }
  /** 0 … 1.2: swells before each order, brightest as it is given; closed over the heat it grows with it. */
  static light(t: number) {
    let k = .45 * ease((t - .15) / 1.2) * fade(t, STOP + .25, .3) + .55 * Math.exp(-(((t - STOP) / .09) ** 2)); for (const o of ORDERS.slice(0, 4)) k = Math.max(k, t < o.at ? .75 * ease((t - o.from) / (o.at - o.from)) : 1.05 * Math.exp(-(t - o.at) * 6)); const l = ORDERS[4]!;
    if (t > l.from) k = Math.max(k, t < l.at ? .35 + .30 * ease((t - l.from) / .4) + .50 * ease((t - STRUCK) / (PLUNGE - STRUCK)) + .4 * Math.exp(-(((t - STRUCK) / .1) ** 2)) : 1.25 * Math.exp(-(t - l.at) * 3.2)); return k;
  }
  /** His body and the light, at `t`; `was` a frame ago. */
  static command(t: number, was: number, arm: Arm, hero: {x:number; z:number}) {
    if (t < ORDERS[0]!.from) arm.act(clamp((t - .30) / (STOP - .42)), hero.x, hero.z - 7, "rain");
    else for (const o of ORDERS) { if (t >= o.from && t < o.at) { const long = o.full < o.at - .1; arm.act(long ? .94 * clamp((t - o.from) / (o.full - o.from)) + .06 * clamp((t - o.full) / (o.at - o.full)) : clamp((t - o.from) / (o.full - o.from)), hero.x + o.x, hero.z + o.z, o.slot); break; } if (was < o.at && t >= o.at) { arm.release(hero.x + o.x, hero.z + o.z, o.slot); break; } }
  }
  give(t: number, arm: Pick<Arm, "glow" | "hand">, still: boolean) {
    const k = Palm.light(t), hot = ease((t - STRUCK - .1) / .8); arm.glow?.(hot > .5 ? 0xff9a50 : 0xa8c8f0, .25 + .5 * k); this.mesh.visible = k > .03 && !!arm.hand; if (!this.mesh.visible) return; arm.hand!(this.p); this.mesh.position.copy(this.p); const beat = still ? 1 : 1 + .06 * Math.sin(t * 41) * hot; this.mesh.scale.setScalar((.32 + .66 * k) * beat); this.mesh.material.uniforms.uG!.value = .22 + .62 * k; this.mesh.material.uniforms.uHot!.value = hot;
  }
  /** The light that runs over the ground from him, the way he struck: where, how wide, how strong. */
  static run(t: number, hero: THREE.Vector3): readonly [number, number, number, number] | null { for (const o of ORDERS) { const u = (t - o.at) / .50; if (u > 0 && u < 1) { const l = Math.hypot(o.x, o.z), d = 1 + 17 * (1 - (1 - u) ** 2); return [hero.x + o.x / l * d, hero.z + o.z / l * d, 3 + 7 * u, 2.4 * ease(u / .15) * (1 - u) ** 1.3]; } } return null; }
}
