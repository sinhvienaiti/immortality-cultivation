import * as THREE from "three";
import type { BeastState, FeedbackTier, HitSource, SimEvent } from "../../src/content/types";
import type { Renderer3D } from "../../src/view/renderer";
function renderer(): Renderer3D {
  return { layers: { actors: new THREE.Group(), ground: new THREE.Group(), fx: new THREE.Group() } } as unknown as Renderer3D;
}
function beast(slot = 0, over: Partial<BeastState> = {}): BeastState {
  return { slot, serial: slot + 100, alive: true, freed: false, species: "phong-lang", tier: "small", elite: null,
    general: false, boss: false, cluster: -1, x: 0, z: -600_000, y: 0, mode: "walk", seal: -1,
    posture: null, hardUntil: -1, slows: [], ...over } as BeastState;
}
function hit(b: BeastState, source: HitSource = "auto", tier: FeedbackTier = 5): SimEvent {
  return { tick: 1, type: "hit", seat: 0, beast: { slot: b.slot, serial: b.serial }, source, tier, x: 0, z: -10, amount: 1, damageType: "physical" } as SimEvent;
}

export { renderer, beast, hit };
