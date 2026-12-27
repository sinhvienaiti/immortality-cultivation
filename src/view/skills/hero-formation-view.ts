import * as THREE from "three";
import type { FrameInfo } from "../../app/contracts";
import { skillById, skillIn } from "../../content/data/skill-registry";
import type { SimEvent, SkillDef, SkillId, World } from "../../content/types";
import { uToM } from "../../sim/fixed";
import { HeroFormations } from "./hero-formations";

/** Derive presentation lifetimes from the actual content; never duplicate or change sim numbers. */
export function formationTimeline(def: SkillDef): { last: number; beats: readonly number[] } {
  const e = def.effect;
  switch (e.kind) {
    case "line-volley": return { last: (e.firstHitTick + (e.swords - 1) * e.staggerTicks) / 60, beats: [0] };
    case "line": return { last: e.hitTick / 60, beats: [0, 1, e.hitTick / 60] };
    case "zone": {
      const count = Math.ceil((e.fallTick - e.firstBeatTick) / e.beatTicks);
      const beats = Array.from({ length: count }, (_, i) => (e.firstBeatTick + i * e.beatTicks) / 60);
      return { last: e.fallTick / 60, beats: [e.openTick / 60, e.releaseTick / 60, e.stakeTick / 60, ...beats, e.fallTick / 60] };
    }
    case "ultimate": return { last: Math.max(...e.hitTicks) / 60, beats: [0, ...e.hitTicks.map(t => t / 60)] };
    case "crescent-barrage":
      return { last: (Math.max(...e.launchTicks) + e.heavyFlightTicks) / 60, beats: e.launchTicks.map(t => t / 60) };
    case "dash": return { last: e.unpushableMs / 1000, beats: [0] };
    default: return { last: 0.1, beats: [0] };
  }
}

/** What scene-dim.ts leaves on the disc while the idle ward yields: its own opacity and the level. */
interface WardYield { readonly opacity: number; readonly level: number }

/** Main-host adapter: typing and resolved casts share one two-array pool for the local hero. */
export class HeroFormationView {
  private readonly fx: HeroFormations;
  private typingKey = "";
  private typingAge = 0;
  private typingSkill = "";
  private typingWordId = "";
  private typingStart = 0;
  private readonly heldCharges = new Map<number, number>();
  private backdropWeight = 1;
  private presence: THREE.Object3D | undefined;
  private floor: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial> | undefined;
  private floorOpacity = 1;
  private floorEmission = 0;
  constructor(layer: THREE.Object3D, private readonly seat: number, private readonly actors?: THREE.Object3D, private readonly ground?: THREE.Object3D) {
    // The live registry has no flame-slash slot. Elemental skills supply their own formations.
    this.fx = new HeroFormations(layer, false);
  }
  preload(renderer: THREE.WebGLRenderer): Promise<void> { return this.fx.preload(renderer); }
  onEvents(events: readonly SimEvent[], world: World): void {
    for (const event of events) {
      if (event.type !== "cast" || event.seat !== this.seat || typeof event.slot !== "number") continue;
      const heldAge = this.heldCharges.get(event.actionId);
      const matchesTyping = heldAge === undefined && event.wordId === this.typingWordId;
      if (event.state === "held") {
        if (matchesTyping) this.heldCharges.set(event.actionId, Math.max(this.typingAge, event.tick / 60 - this.typingStart));
        continue;
      }
      if (event.state === "fizzled") {
        this.heldCharges.delete(event.actionId);
        if (matchesTyping) { this.fx.cancel(this.typingKey, event.tick / 60); this.typingKey = ""; }
        continue;
      }
      if (event.state !== "resolved") continue;
      const { def } = event.skill !== undefined ? skillById(event.skill as SkillId) : skillIn(world.seats[this.seat]!.loadout, event.slot);
      const key = matchesTyping && this.typingKey ? this.typingKey : `cast:${event.actionId}`;
      const timeline = formationTimeline(def);
      const age = matchesTyping ? Math.max(this.typingAge, event.tick / 60 - this.typingStart) : heldAge ?? 0;
      this.heldCharges.delete(event.actionId);
      this.fx.release(key, def.id, event.tick / 60, uToM(event.origin.x), uToM(event.origin.z), timeline.last, age, timeline.beats);
      if (matchesTyping) { this.typingKey = ""; this.typingAge = 0; this.typingSkill = this.typingWordId = ""; }
    }
  }
  frame(world: World, info: FrameInfo, reduced: boolean): void {
    const time = (world.tick + info.alpha) / 60, x = uToM(info.local.x), z = uToM(info.local.z);
    const word = world.words?.live.find(w => w.seat === this.seat && w.slot !== null && w.state === "typing");
    let key = "";
    if (word && word.slot !== null) {
      const { def } = skillIn(world.seats[this.seat]!.loadout, word.slot);
      key = `word:${word.index}:${word.firstKeyTick}`;
      if (this.typingKey && this.typingKey !== key) this.fx.cancel(this.typingKey, time);
      this.typingKey = key; this.typingSkill = def.id; this.typingAge = Math.max(0, time - word.firstKeyTick / 60);
      this.typingWordId = word.wordId; this.typingStart = word.firstKeyTick / 60;
      this.fx.charge(key, def.id, time, x, z, this.typingAge);
    }
    if (!key && this.typingKey) { this.fx.cancel(this.typingKey, time); this.typingKey = ""; this.typingAge = 0; this.typingSkill = this.typingWordId = ""; }
    this.fx.sample(time, x, z, reduced);
    // PlayerView has just sampled its approved gold presence (stage.ts presenter order).
    // Yield its light to the skill's array, keeping the paintings and its idle look intact.
    this.backdropWeight += ((this.fx.visible ? 0.12 : 1) - this.backdropWeight) * (1 - Math.exp(-Math.max(0, info.dt) * 12));
    this.presence ??= this.actors?.getObjectByName("player")?.getObjectByName("fx-presence-kit");
    this.presence?.traverse(o => {
      const mat = (o as THREE.Mesh).material;
      if (!(mat instanceof THREE.ShaderMaterial)) return;
      if (mat.uniforms.uAmt) mat.uniforms.uAmt.value *= this.backdropWeight;
      if (mat.uniforms.uFlare) mat.uniforms.uFlare.value *= this.backdropWeight;
    });
    if (!this.floor) {
      const floor = this.ground?.getObjectByName("open-formation-disc");
      if (floor instanceof THREE.Mesh && floor.material instanceof THREE.MeshStandardMaterial) {
        this.floor = floor; this.floorOpacity = (floor.userData.ward as WardYield | undefined)?.opacity ?? floor.material.opacity;
      }
    }
    if (this.floor) {
      // The permanent gold map disc also yields to the cast; its source art stays unchanged.
      this.floorEmission = this.floor.material.emissiveIntensity;
      this.floor.material.opacity = this.floorOpacity * this.backdropWeight * ((this.floor.userData.ward as WardYield | undefined)?.level ?? 1);
      this.floor.material.emissiveIntensity *= this.backdropWeight;
    }
  }
  clear(): void {
    this.fx.clear(); this.heldCharges.clear(); this.typingKey = this.typingSkill = this.typingWordId = ""; this.typingAge = 0; this.backdropWeight = 1;
    if (this.floor) { this.floor.material.opacity = this.floorOpacity; this.floor.material.emissiveIntensity = this.floorEmission; }
  }
  dispose(): void { this.clear(); this.fx.dispose(); }
}
