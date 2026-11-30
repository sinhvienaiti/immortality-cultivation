/** Ticket 632: owned B v2 lotus paintings replace every temporary layer from 612. */
import * as THREE from "three";
import type { SimEvent, World } from "../content/types";
import { uToM } from "../sim/fixed";
import type { Renderer3D } from "./renderer";

export function stillMindBaseUrl(base = import.meta.env.BASE_URL): string {
  return (base.endsWith("/") ? base : base + "/") + "assets/immortality-cultivation/fx/still-mind-b/";
}
const FADE_S = .3, PULSE_S = .6;
const PAD_ALPHA = [.55, .65, .75], HALO_ALPHA = [.32, .4];
const VERT = `varying vec2 vUv;
void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`;
const FRAG = `uniform sampler2D map; uniform float uAlpha; varying vec2 vUv;
void main(){
  vec4 art=texture2D(map,vUv);
  gl_FragColor=vec4(min(art.rgb,vec3(0.9)),art.a*uAlpha);
}`;
type Painted = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
const opacity = (mesh: Painted, alpha: number): void => {
  mesh.material.uniforms.uAlpha!.value = alpha;
  mesh.visible = alpha > .00001;
};
const approach = (value: number, goal: number, step: number): number =>
  value < goal ? Math.min(goal, value + step) : Math.max(goal, value - step);

export class StillMindView {
  readonly group = new THREE.Group();
  readonly pads: Painted[];
  readonly halos: Painted[];
  readonly motes: Painted[];
  readonly pulse: Painted;
  private readonly maps: THREE.Texture[] = [];
  private readonly padWeights = [0, 0, 0];
  private readonly haloWeights = [0, 0];
  private readonly behind = new THREE.Vector3();
  private moteWeight = 0;
  private clock = 0;
  private pulseAge = PULSE_S;
  private pulseWeight = 0;
  private pulseTick = -1;
  private disposed = false;
  constructor(private readonly renderer: Pick<Renderer3D, "camera" | "layers">, private readonly seat: number, base = stillMindBaseUrl()) {
    const loader = new THREE.TextureLoader();
    const load = (name: string): THREE.Texture => {
      const map = loader.load(base + name + ".png"); map.colorSpace = THREE.SRGBColorSpace; this.maps.push(map); return map;
    };
    const make = (name: string, map: THREE.Texture, additive = false): Painted => {
      const material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG,
        uniforms: { map: { value: map }, uAlpha: { value: 0 } },
        transparent: true, depthWrite: false, depthTest: true,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
      mesh.name = "still-mind-" + name; mesh.frustumCulled = false; mesh.visible = false;
      this.group.add(mesh); return mesh;
    };
    this.group.name = "still-mind";
    this.pads = [1, 2, 3].map(tier => {
      const name = `lotus-pad-t${tier}`, mesh = make(name, load(name));
      mesh.rotation.x = -Math.PI / 2; mesh.position.y = .075; mesh.scale.setScalar(3.2 + tier * .35);
      return mesh;
    });
    this.halos = [2, 3].map(tier => {
      const name = `halo-t${tier}`, mesh = make(name, load(name));
      mesh.scale.setScalar(tier === 2 ? 2.7 : 3.3); mesh.renderOrder = -1;
      return mesh;
    });
    const moteMap = load("motes-gold");
    this.motes = [-1, 1, -.7, .7].map((side, i) => {
      const mesh = make("mote-" + i, moteMap, true);
      mesh.position.set(side * .9, .25, i % 2 ? -.3 : .3); mesh.scale.setScalar(.24);
      return mesh;
    });
    this.pulse = make("petal-wave", load("petal-wave"), true);
    this.pulse.rotation.x = -Math.PI / 2; this.pulse.position.y = .09;
    this.group.visible = false;
    renderer.layers.actors.add(this.group);
  }
  onEvents(events: readonly SimEvent[]): void {
    if (this.disposed) return;
    for (const e of events) if (e.type === "still-mind" && e.seat === this.seat && e.stage === "pulse" && e.tick > this.pulseTick) {
      this.pulseTick = e.tick; this.pulseAge = 0; this.pulseWeight = 1;
    }
  }
  update(world: World, dt: number, reduced: boolean): void {
    if (this.disposed) return;
    const layer = world.talismans ? world.stillMind?.[this.seat]?.layers ?? 0 : 0;
    const hero = world.heroes?.[world.seats.findIndex(s => s.seat === this.seat)];
    // A legacy world never displays a pending event or a fading talisman layer.
    if (!world.talismans || !hero) {
      this.padWeights.fill(0); this.haloWeights.fill(0); this.moteWeight = this.pulseWeight = 0;
      this.pulseAge = PULSE_S;
      for (const mesh of [...this.pads, ...this.halos, ...this.motes, this.pulse]) opacity(mesh, 0);
      this.group.visible = false; return;
    }
    const elapsed = Math.max(0, dt), fade = elapsed / FADE_S;
    this.group.position.set(uToM(hero.x), 0, uToM(hero.z));
    if (!reduced) this.clock += elapsed;
    this.pulseAge = Math.min(PULSE_S, this.pulseAge + elapsed);
    this.pulseWeight = approach(this.pulseWeight, layer === 3 ? 1 : 0, fade);
    const t = Math.min(1, this.pulseAge / PULSE_S);
    const pulseAlpha = (1 - t) * this.pulseWeight;
    // The wave briefly takes the gold accent, while the persistent lotus recedes.
    const quiet = 1 - .35 * pulseAlpha;
    this.pads.forEach((mesh, i) => {
      const weight = this.padWeights[i] = approach(this.padWeights[i]!, layer === i + 1 ? 1 : 0, fade);
      opacity(mesh, weight * PAD_ALPHA[i]! * quiet);
      if (!reduced) mesh.rotation.z = this.clock * .025;
    });
    // Camera-local -Z is behind the body; depth testing preserves the hero silhouette.
    this.behind.set(0, 0, -.9).applyQuaternion(this.renderer.camera.quaternion);
    this.halos.forEach((mesh, i) => {
      const weight = this.haloWeights[i] = approach(this.haloWeights[i]!, layer === i + 2 ? 1 : 0, fade);
      mesh.quaternion.copy(this.renderer.camera.quaternion);
      mesh.position.copy(this.behind); mesh.position.y += i === 0 ? 1.35 : 1.6;
      opacity(mesh, weight * HALO_ALPHA[i]! * quiet);
    });
    this.moteWeight = reduced ? 0 : approach(this.moteWeight, layer === 3 ? 1 : 0, fade);
    this.motes.forEach((mesh, i) => {
      const life = (this.clock * .24 + i / this.motes.length) % 1;
      mesh.quaternion.copy(this.renderer.camera.quaternion);
      if (!reduced) mesh.position.y = .2 + life * 1.65;
      opacity(mesh, this.moteWeight * .5 * Math.sin(Math.PI * life));
    });
    this.pulse.scale.setScalar(reduced ? 6.5 : 1 + 5.5 * (1 - (1 - t) * (1 - t)));
    opacity(this.pulse, pulseAlpha * .55);
    this.group.visible = this.group.children.some(mesh => mesh.visible);
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true; this.group.removeFromParent();
    for (const mesh of [...this.pads, ...this.halos, ...this.motes, this.pulse]) { mesh.geometry.dispose(); mesh.material.dispose(); }
    for (const map of this.maps) map.dispose();
  }
}
