/** The shared court (world-court.ts) as a lab module of this folder sees it: places and lengths in the module's own frame, time on its own clock. */
import * as THREE from "three";
import { WorldCourt, type CourtHost, type CourtMaterial, type Thing } from "../world-court";
import type { SkillViewHost } from "../skill-views";
import type { ForgeFrame } from "./frame";

/** The page of the shared court for a view of the game. */
export const courtHost = (host: SkillViewHost) => ({ layer: host.layer, scene: host.scene, stage: host.stage, reduced: () => host.reduced(), low: () => host.stage.quality?.() === "low", warm: (o: THREE.Object3D) => host.warm(o) });

export class LocalCourt {
  readonly world: WorldCourt;
  private readonly p = new THREE.Vector3();
  private readonly q = new THREE.Vector3();
  private readonly own: Thing[];
  constructor(host: CourtHost, private readonly frame: ForgeFrame) { this.world = new WorldCourt(host); this.own = this.world.things.map(t => ({ ...t })); }
  private get size(): number { return this.frame.root.scale.x; }
  private at(p: THREE.Vector3): THREE.Vector3 { return this.frame.toWorld(this.p.copy(p)); }
  get things(): readonly Thing[] { return this.own; }
  get standing(): number { return this.world.standing; }
  /** `bare`: the skill breaks the ground itself; the court only moves, lights and shades what stands on it. */
  open(at: THREE.Vector3, hero?: THREE.Vector3, bare = false): void {
    if (this.world.live) return;
    this.world.open(this.at(at), hero && this.frame.toWorld(this.q.copy(hero)), this.size, bare);
    for (let i = 0; i < this.world.standing; i++) { const from = this.world.things[i]!, to = this.own[i]!, k = 1 / this.size; Object.assign(to, from); this.frame.toLocal(this.p.set(from.x, 0, from.z)); to.x = this.p.x; to.z = this.p.z; to.tall *= k; to.wide *= k; to.d *= k; }
  }
  burst(at: THREE.Vector3, radius: number, strength: number, late = 0): void { this.open(at); this.world.burst(this.at(at), radius * this.size, strength, late); }
  draw(at: THREE.Vector3, radius: number, k: number): void { this.open(at); this.world.draw(this.at(at), radius * this.size, k); }
  crack(at: THREE.Vector3, radius: number, material: CourtMaterial): void { this.open(at); this.world.crack(this.at(at), radius * this.size, material); }
  light(at: THREE.Vector3, colour: THREE.Color, height: number, power?: number, glow?: number): void { this.world.light(this.at(at), colour, height * this.size, power, glow); }
  /** `bend` radians, `speed` metres a second of the module. */
  blast(at: THREE.Vector3, radius: number, bend: number, speed: number): void { this.open(at); this.world.blast(this.at(at), radius * this.size, bend, speed * this.size); }
  char(at: THREE.Vector3, radius: number, k: number): void { this.world.char(this.at(at), radius * this.size, k); }
  swallow(at: THREE.Vector3, radius: number, k: number): void { this.world.swallow(this.at(at), radius * this.size, k); }
  /** `height` in the middle, falling off as exp(-`fall` r²); low round `man`. */
  raise(at: THREE.Vector3, height: number, fall: number, man: THREE.Vector3): void { this.world.raise(this.at(at), height * this.size, fall / this.size ** 2, this.frame.toWorld(this.q.copy(man))); }
  private readonly ash: { x: number; z: number; gone: number; id: number }[] = [];
  /** Those who fell on the burning court and still lie there. */
  fallen(): readonly { readonly x: number; readonly z: number; readonly gone: number; readonly id: number }[] {
    const { ashes } = this.world; this.ash.length = Math.min(this.ash.length, ashes.length); ashes.forEach((a, i) => { this.frame.toLocal(this.p.set(a.x, 0, a.z)); const to = this.ash[i] ??= { x: 0, z: 0, gone: 0, id: 0 }; to.x = this.p.x; to.z = this.p.z; to.gone = a.gone; to.id = a.id; }); return this.ash;
  }
  clear(seconds?: number): void { this.world.clear(seconds); }
}
