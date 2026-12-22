// Source: src/view/skills/frost-lance.ts hookStillMind (judges: a gold seal under an ice cast), kept for the ice meteor rain (plan M5).
import * as THREE from "three";

/**
 * The hero's gold Still Mind lotus pad and halo recede while an ice cast owns the frame. StillMindView rewrites their
 * alpha every frame, so it is scaled at draw time and put back after.
 */
export class StillMindCool {
  /** 0 the pad as painted … 1 fully receded. */
  level = 0;
  private readonly undo: (() => void)[] = [];
  update(scene: THREE.Object3D | undefined, goal: number, dt: number): void {
    const was = this.level;
    this.level += (goal - this.level) * (1 - Math.exp(-Math.max(0, dt) * 12));
    if (this.level < 1e-3 && goal === 0) this.level = 0;
    if (was === 0 && this.level > 0 && scene) this.hook(scene);
  }
  private hook(scene: THREE.Object3D): void {
    scene.traverse(o => {
      if (!/^still-mind-(lotus-pad|halo)/.test(o.name) || o.userData.iceCool) return;
      o.userData.iceCool = true;
      const before = o.onBeforeRender, after = o.onAfterRender;
      let save = 0, held = false;
      const own: THREE.Object3D["onBeforeRender"] = (...args) => {
        before.apply(o, args);
        const material = args[4] as THREE.ShaderMaterial, alpha = material.uniforms?.uAlpha;
        if (!alpha || this.level <= 0) return;
        held = true; save = alpha.value; alpha.value = save * (1 - 0.8 * this.level); material.uniformsNeedUpdate = true;
      };
      const ownAfter: THREE.Object3D["onAfterRender"] = (...args) => {
        const material = args[4] as THREE.ShaderMaterial, alpha = material.uniforms?.uAlpha;
        if (held && alpha) { held = false; alpha.value = save; material.uniformsNeedUpdate = true; }
        after.apply(o, args);
      };
      o.onBeforeRender = own; o.onAfterRender = ownAfter;
      this.undo.push(() => {
        if (o.onBeforeRender === own) o.onBeforeRender = before;
        if (o.onAfterRender === ownAfter) o.onAfterRender = after;
        delete o.userData.iceCool;
      });
    });
  }
  clear(): void { this.level = 0; }
  dispose(): void { this.clear(); for (const f of this.undo.splice(0)) f(); }
}
