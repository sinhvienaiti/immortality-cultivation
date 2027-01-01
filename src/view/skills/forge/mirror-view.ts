/** Mirror Selves in the game: the lab module on the world's axes, its clock the sim's, its bodies the hero's own bones. */
import * as THREE from "three";
import type { FrameInfo } from "../../../app/contracts";
import type { MirrorFx, World } from "../../../content/types";
import type { RefractPass } from "./sword-guard-v17-kit";
import type { SkillViewHost } from "../skill-views";
import { disposeParts } from "../../dispose-tree";
import { freePass } from "./view";
import { MirrorSelves } from "./mirror-selves";

export class MirrorView {
  readonly ready: Promise<void>;
  private module: MirrorSelves | null = null;
  private pass?: RefractPass;
  private castTick = -1;
  private seat = -1;
  constructor(private readonly host: SkillViewHost) { this.ready = Promise.resolve(); }
  get live(): boolean { return this.module?.active === true; }
  /** Made at the first frame a hero stands on the field: its bodies are copies of his skinned meshes. */
  private make(): MirrorSelves | null {
    if (this.module) return this.module;
    const { host } = this, body = host.hero(host.seat);
    // No rigged body yet (the model is still loading): ask again next frame.
    let rigged = false; body?.traverse(o => { rigged ||= o instanceof THREE.SkinnedMesh && o.visible; });
    if (!body || !rigged) return null;
    const own = (): number => this.seat < 0 ? host.seat : this.seat;
    const module = new MirrorSelves(host.layer, {
      camera: host.camera, body, caster: out => { host.feet(own(), out); out.y = 0; }, act() {}, release() {}, glow() {}, play() {},
      dim: k => { if (k > .995) host.stage.dim.drop("phan-than"); else host.stage.dim.ask("phan-than", { light: k, props: k, sky: k, grade: Math.min(1, (1 - k) * 2.2) }); },
      mountPass: mounted => { this.pass = mounted; host.stage.mount(mounted); }, jolt: (px, seconds) => { if (own() === host.seat) host.jolt(px, seconds); },
    }, {}, [], host.reduced());
    if (!module.ready) { module.group.removeFromParent(); this.freeOwnPass(); return null; }
    module.told = true;
    module.prepareBodies();
    void host.warm(module.group, [], this.pass).catch(error => console.warn("Mirror prewarm failed", error));
    return this.module = module;
  }
  onEvent(fx: MirrorFx, seat: number, world: World): void {
    void world;
    const module = this.make();
    if (!module) return;
    if (fx.stage === "mirror-open") { this.seat = seat; this.castTick = fx.castTick; module.cast(1 + fx.castId % 97); }
    else if (fx.castTick !== this.castTick) return;
    else if (fx.stage === "mirror-call") module.call(fx.delays.map(d => d / 60));
    else module.home();
  }
  frame(world: World, info: FrameInfo): void {
    const module = this.make();
    if (!module?.active) return;
    const dt = (world.tick + info.alpha - this.castTick) / 60 - module.clock;
    if (dt > 2) { this.clear(); return; }
    for (let left = Math.max(0, dt); module.active;) { const step = Math.min(left, 1 / 30); module.update(step); left -= step; if (left <= 1e-6) break; }
  }
  clear(): void { this.module?.clear(); this.castTick = -1; this.host.stage.dim.drop("phan-than"); }
  private freeOwnPass(): void { if (!this.pass) return; this.host.stage.unmount(this.pass); freePass(this.pass, this.host.stage.compiled); this.pass = undefined; }
  dispose(): void {
    this.clear();
    // The bodies share the hero's geometry and maps; everything else is this skill's own.
    const parts: THREE.Object3D[] = [];
    // Each copy has its own bone texture. Its shader is shared across the hero's mesh parts.
    const shaders = new Set<THREE.Material>();
    this.module?.group.traverse(o => {
      if (o instanceof THREE.SkinnedMesh) {
        o.skeleton.dispose();
        for (const mat of Array.isArray(o.material) ? o.material : [o.material]) shaders.add(mat);
      } else parts.push(o);
    });
    for (const shader of shaders) shader.dispose();
    disposeParts(parts, [], this.host.stage.compiled); this.freeOwnPass();
    this.module?.group.removeFromParent(); this.module = null;
  }
}
