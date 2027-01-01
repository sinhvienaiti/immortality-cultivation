import * as THREE from "three";
import { createFormation, formationPixels, FORMATION_TINTS } from "../fx/formation";
import { heroFormationSpec } from "./hero-formation-table";

/** Two alternating ground arrays. Times are caller seconds; no timers and no sim writes. */
export class HeroFormations {
  private readonly pool;
  private next = 0;
  readonly ready: Promise<unknown>;
  constructor(layer: THREE.Object3D, includeFire = true) {
    const pixels = formationPixels();
    this.pool = Array.from({ length: 2 }, (_, i) => {
      const fx = createFormation({ element: "sword", preloadElements: includeFire ? ["fire"] : ["sword"], radiusM: 3 }, pixels);
      fx.group.name = `hero-skill-formation-${i}`;
      // After the hero's gold floor seal; opaque hero depth still occludes every layer.
      fx.group.renderOrder = 4;
      fx.group.position.y = 0.085;
      fx.group.traverse(o => {
        const mesh = o as THREE.Mesh, mat = mesh.material;
        if (mat instanceof THREE.ShaderMaterial) {
          mat.uniforms.uAlpha!.value = Math.min(0.7, mat.uniforms.uAlpha!.value as number);
          if (mesh.name === "formation-ignition") mat.uniforms.uAlpha!.value = 0.18;
          if (mesh.name === "formation-floor-light") mat.uniforms.uAlpha!.value = 0.16;
          mat.depthTest = true; mat.depthWrite = false;
        }
      });
      const anchor = fx.group.getObjectByName("formation-core") as THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
      anchor.material.addEventListener("dispose", () => { queueMicrotask(() => fx.dispose()); });
      layer.add(fx.group);
      const grid = fx.group.getObjectByName("formation-grid") as THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
      const state = { fx, grid, core: anchor, sword: true, ultimate: false, pulseAt: -Infinity, key: "", skill: "", charging: false, closeAt: Infinity, beats: [] as number[], beat: 0 };
      // setLook snapshots availability; a cast started during image loading must adopt the completed look too.
      void fx.ready.then(() => { const spec = heroFormationSpec(state.skill, 1); if (spec) fx.setLook(spec.element, FORMATION_TINTS[spec.element]); });
      return state;
    });
    this.ready = Promise.all(this.pool.map(f => f.fx.ready));
  }
  charge(key: string, skill: string, time: number, x: number, z: number, chargeSeconds = 0): boolean {
    const spec = heroFormationSpec(skill, chargeSeconds);
    if (!spec) return false;
    const current = this.pool.find(f => f.key === key);
    if (current) return true;
    // Preserve the outgoing array while the next one unfolds (no occupied geometry is teleported).
    const f = this.pool[this.next]!; this.next = (this.next + 1) % 2;
    f.key = key; f.skill = skill; f.charging = true; f.closeAt = Infinity;
    f.sword = spec.element === "sword"; f.ultimate = spec.slot >= 5; f.pulseAt = -Infinity;
    f.beats.length = 0; f.beat = 0;
    f.fx.setLook(spec.element, FORMATION_TINTS[spec.element]); f.fx.setRadius(spec.radiusM);
    f.fx.group.position.set(x, 0.085, z); f.fx.open(time, 0.3);
    return true;
  }
  release(key: string, skill: string, time: number, x: number, z: number, lastBlowSeconds: number, chargeSeconds = 0, beats: readonly number[] = [0]): void {
    if (!this.charge(key, skill, time, x, z, chargeSeconds)) return;
    const f = this.pool.find(f => f.key === key)!;
    f.charging = false; f.beats = beats.map(t => time + t); f.beat = 0; f.closeAt = time + Math.max(0, lastBlowSeconds);
  }
  pulse(skill: string, time: number): void {
    for (const f of this.pool) if (f.skill === skill && !f.charging && time <= f.closeAt) f.fx.pulse(time);
  }
  cancel(key: string, time: number): void {
    const f = this.pool.find(f => f.key === key && f.charging);
    if (f) { f.charging = false; f.fx.close(time, 0.3); f.key = ""; }
  }
  get visible(): boolean { return this.pool.some(f => f.fx.group.visible); }
  sample(time: number, x: number, z: number, reduced = false): void {
    for (const f of this.pool) {
      while (f.beat < f.beats.length && time >= f.beats[f.beat]!) { f.pulseAt = f.beats[f.beat++]!; f.fx.pulse(f.pulseAt); }
      if (time >= f.closeAt) { f.fx.close(f.closeAt, 0.35); f.closeAt = Infinity; }
      f.fx.group.position.set(x, 0.085, z);
      f.fx.setHole(x, z, 1.25);
      f.fx.sample(time, 0.85, time, reduced);
      // Keep the approved sword silhouettes at the perimeter, away from the hero's body.
      if (f.sword) {
        const beat = time >= f.pulseAt ? Math.exp(-(time - f.pulseAt) * 12) : 0;
        f.grid.scale.multiplyScalar((f.ultimate ? 1.12 : 1.2) * (1 + (reduced ? 0 : 0.08 * beat)));
        f.grid.material.uniforms.uI!.value *= 1 + 0.45 * beat;
        f.core.material.uniforms.uI!.value *= 0.45;
      }
    }
  }
  clear(): void {
    for (const f of this.pool) { f.fx.close(-1, 0.1); f.fx.sample(0); f.key = f.skill = ""; f.charging = false; f.closeAt = Infinity; f.beats.length = 0; f.beat = 0; }
  }
  async preload(renderer: THREE.WebGLRenderer): Promise<void> {
    await this.ready;
    for (const item of this.pool) await item.fx.warm(renderer);
  }
  dispose(): void { for (const f of this.pool) f.fx.dispose(); }
}
