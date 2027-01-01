/**
 * Four point lights every skill shares (skills3-ingame B7). They are made once
 * with the scene and never hidden, only turned to 0: a light that comes or
 * goes in a fight relinks every lit material. A skill holds a lamp under its
 * own name and index while it burns; when all four burn, a stronger ask takes
 * the weakest one.
 */
import * as THREE from "three";

export const SKILL_LAMPS = 4;

interface Holder { owner: unknown; index: number; power: number }

export class SkillLamps {
  readonly lights: readonly THREE.PointLight[];
  private readonly held: (Holder | null)[] = Array.from({ length: SKILL_LAMPS }, () => null);
  constructor(scene?: THREE.Object3D) {
    this.lights = this.held.map((_, i) => {
      const light = new THREE.PointLight(0xffffff, 0, 16, 2);
      light.name = "skill-lamp-" + i;
      if (typeof scene?.add === "function") scene.add(light);
      return light;
    });
  }
  /**
   * Burns `owner`'s lamp number `index` at `at` with `power` this frame; 0 gives
   * it back. False when every lamp is taken by something stronger.
   */
  set(owner: unknown, index: number, at: THREE.Vector3, colour: THREE.Color, power: number, distance = 16, decay = 2): boolean {
    let i = this.held.findIndex(h => h !== null && h.owner === owner && h.index === index);
    if (power <= 0) { if (i >= 0) this.release(i); return true; }
    if (i < 0) i = this.held.indexOf(null);
    if (i < 0) {
      i = this.held.reduce((weak, h, k) => h!.power < this.held[weak]!.power ? k : weak, 0);
      if (this.held[i]!.power >= power) return false;
    }
    this.held[i] = { owner, index, power };
    const light = this.lights[i]!;
    light.position.copy(at); light.color.copy(colour); light.intensity = this.paused ? 0 : power; light.distance = distance; light.decay = decay;
    return true;
  }
  private release(i: number): void { this.held[i] = null; this.lights[i]!.intensity = 0; }
  /** Lights to leave out of a film's reference picture. */
  others(owner: unknown): readonly THREE.PointLight[] {
    return this.lights.filter((light, i) => light.intensity > 0 && this.held[i]?.owner !== owner);
  }
  private paused = false;
  setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    this.lights.forEach((light, i) => { light.intensity = paused ? 0 : this.held[i]?.power ?? 0; });
  }
  /** The skill ended, was cleared or disposed. */
  drop(owner: unknown): void { this.held.forEach((h, i) => { if (h?.owner === owner) this.release(i); }); }
  clear(): void { this.paused = false; for (let i = 0; i < this.held.length; i++) this.release(i); }
  dispose(): void { this.clear(); for (const light of this.lights) { light.removeFromParent(); light.dispose(); } }
}
