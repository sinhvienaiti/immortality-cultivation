/** Thunder Dragon: the coiling dragon of lightning, seen in parts. A black cloud lies on the floor under the whirl, two eyes open in it, then the head comes out; before it dives a cloud sinks over the ring, violet from within,
 * and the world goes a quarter darker; one print of ink at the strike. Clock, blows, sound, size and the dragon itself are the coiling dragon's. */
import * as THREE from "three";
import { GO, HIT } from "../../../content/data/dragon-clock";
import { CoilingDragon, type DragonHost } from "./coiling-dragon";
import { InkPrint } from "./ink-print";
import { Omen } from "./omen";
import type { ForgePage } from "./view";
const ease = (v: number) => { const x = Math.max(0, Math.min(1, v)); return x * x * (3 - 2 * x); };
/** A longer breath than the other dragons', in which its eyes open; the whirl goes out faster. Seconds. */
const BREATH = { hush: .48, fade: .10 };

/** Two eyes of light in the dark: slanted almonds with a slit, a hot heart and a tail of light that runs back. */
class Eyes {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; private readonly u = { uOpen: { value: 0 }, uGain: { value: 0 }, uTime: { value: 0 } };
  constructor(parent: THREE.Object3D) {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, .5), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: this.u, vertexShader: "varying vec2 v; void main(){ v = (uv - .5) * vec2(4., 2.); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: /* glsl */ `
      uniform float uOpen, uGain, uTime; varying vec2 v;
      void main() { vec2 p = vec2(abs(v.x) - .78, v.y); p = mat2(.891, -.454, .454, .891) * p; float x = p.x / .46, lid = .17 * uOpen * (1. - x * x) * (1. - .30 * x), up = p.y - .02; float in_ = smoothstep(.03, -.03, abs(up) - max(0., lid)) * step(abs(x), 1.) * step(.02, uOpen); float slit = smoothstep(.055, .02, abs(p.x + .02) + abs(up) * .20), heart = exp(-dot(p, p) * 26.);
        float tail = exp(-abs(up - .06 * max(0., p.x)) * 16.) * smoothstep(.2, .55, p.x) * exp(-max(0., p.x - .35) * 3.4) * uOpen, glow = exp(-dot(p * vec2(1.5, 2.6), p * vec2(1.5, 2.6)) * 3.2) * uOpen;
        vec3 c = vec3(1.9, 1.7, 2.6) * in_ * (.55 + heart) * (1. - .8 * slit) + vec3(.75, .42, 1.9) * (tail * 1.1 + glow * .34); gl_FragColor = vec4(c * uGain, 1.); }` })); this.mesh.renderOrder = 30; this.mesh.visible = false; this.mesh.frustumCulled = false; parent.add(this.mesh);
  }
  show(at: THREE.Vector3, camera: THREE.Camera, wide: number, open: number, gain: number, t: number) { this.mesh.visible = gain > .01 && open > .01; if (!this.mesh.visible) return; this.mesh.position.copy(at); this.mesh.quaternion.copy(camera.quaternion); this.mesh.scale.setScalar(wide); this.u.uOpen.value = open; this.u.uGain.value = gain; this.u.uTime.value = t; }
}

export class ThunderDragon extends CoilingDragon {
  private readonly print: InkPrint; private readonly cloud: Omen; private readonly den: Omen; private readonly eyes: Eyes; private readonly at = new THREE.Vector3(); private readonly own: { quiet: number }; readonly loaded: Promise<void>;
  constructor(parent: THREE.Object3D, host: DragonHost, private readonly page: ForgePage, base: string, reduced: boolean) {
    const own = { quiet: 1 }; super(parent, { ...host, dim: (k: number) => page.dim(k * own.quiet) }, base, reduced, "loi", BREATH); this.own = own;
    this.print = new InkPrint(page, { paper: 0xb7a6ec, ink: 0x07050d }, reduced); this.loaded = this.print.loaded;
    this.cloud = new Omen(this.group, "cloud", 0x030208); this.den = new Omen(this.group, "cloud", 0x020106); this.cloud.glow.setRGB(.50, .30, 1.5); this.den.glow.setRGB(.30, .16, .95); this.eyes = new Eyes(this.group);
  }
  prepareWater(renderer: THREE.WebGLRenderer) { this.print.warm(renderer); }
  override update(dt: number) {
    super.update(dt); if (!this.active) return; const t = this.clock, { port, middle } = this.places, e = t - GO;
    // The den: a black cloud under the whirl; the eyes open in it, look for a third of a second, and go with the head.
    const den = ease((t - .95) / .4) * (1 - ease((e - .25) / .5)); this.den.show(port.x, port.z + 8, 17, 16, 0, .94 * den, 1, t, .2, 0, .22 * den);
    const open = ease((e + .40) / .14) * (1 - .9 * Math.exp(-(((e + .16) / .03) ** 2))), see = ease((e + .40) / .10) * (1 - ease((e - .06) / .10)); this.eyes.show(this.at.set(port.x, 2.9 + 1.2 * ease((e + .1) / .16), port.z), this.page.camera, 10.5, open, 1.5 * see, t);
    const down = ease((t - HIT + .95) / .6) * (1 - ease((t - HIT) / .15)); this.cloud.show(middle.x, middle.z + 21, 46, 42, 0, .88 * down, 1, t, down, .30, .5 + 1.1 * down);
    this.own.quiet = 1 - .28 * (t < HIT ? Math.max(ease((t - HIT + .75) / .4), ease((e + .55) / .3) * (1 - ease(e / .2))) : 0);
    this.group.localToWorld(this.at.copy(middle)); this.at.y = 0; this.print.update(t - HIT, this.at);
  }
  override clear() { super.clear(); this.own.quiet = 1; this.print.hide(); this.cloud.hide(); this.den.hide(); this.eyes.mesh.visible = false; }
  dispose() { this.print.dispose(); }
}
