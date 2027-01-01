/** The lab's foes as the game answers them: where they stand is the crowd's; hits, deaths and pushes are the rules' (or nobody's, for a skill on trial). */
import * as THREE from "three";
import type { TargetField } from "../../targets";
type Rgb = readonly number[];
interface BurnLook { hot: Rgb; mid: Rgb; deep: Rgb; char: number }
export interface BurnMark { serial: number; kind: number; angle: number; seconds: number; owner: BurnKills }

/** One palette per scene. Uniforms are attached when the crowd warms, before any cast. */
class BurnKills {
  readonly uniforms = { uBurnHot: { value: new THREE.Vector3() }, uBurnMid: { value: new THREE.Vector3() },
    uBurnDeep: { value: new THREE.Vector3() }, uBurnChar: { value: 0 } };
  active = false;
  sparks?: (serial: number, x: number, z: number, angle: number, killed: boolean) => void;
  setBurnKills(look: BurnLook) {
    const u = this.uniforms;
    u.uBurnHot.value.fromArray(look.hot); u.uBurnMid.value.fromArray(look.mid);
    u.uBurnDeep.value.fromArray(look.deep); u.uBurnChar.value = look.char;
  }
  burnKill(serial: number, slow = false, angle = 0): BurnMark {
    return { serial, kind: slow ? 2 : 1, angle, seconds: 1 + .4 * ((serial * .618034) % 1), owner: this };
  }
  cleave(serial: number, angle = 0): BurnMark {
    return { serial, kind: 3, angle, seconds: .95 + .25 * ((serial * .618034) % 1), owner: this };
  }
}
const burns = new WeakMap<THREE.Scene, BurnKills>();
export function burnsFor(scene: THREE.Scene) {
  let b = burns.get(scene);
  if (!b) { b = new BurnKills(); if (scene) burns.set(scene, b); }
  return b;
}
export interface LabHerd extends TargetField {
  /** Read by a few labs to keep foes alive for a film. */ toughness?: number; readonly count?: number;
  airY(i: number): number; dying01(i: number): number;
  hit(i: number, dx: number, dz: number, power: number, rgb?: number, seconds?: number): boolean;
  dieOver(i: number, seconds: number): void; readonly burns: BurnKills;
  cleave(serial: number, angle?: number): BurnMark; burnKill(serial: number, slow?: boolean, angle?: number): BurnMark; setBurnKills(look: BurnLook): void; setElementLook(deep: Rgb | null, hot: Rgb | null): void;
  status(i: number, kind: string, seconds: number, rgb: number): void; soot(i: number, k: number): void; silhouette(i: number): void;
  shove(i: number, dx: number, dz: number, metres: number): void; launch(i: number, dx: number, dz: number, up?: number): void; hop(i: number): void; pull(x: number, z: number, radius: number, seconds: number): void;
}
const none = () => {};
/** Adds to the crowd what the labs ask of their herd beyond a place. */
export const labHerd = (crowd: TargetField, scene: THREE.Scene): LabHerd => {
  const b = burnsFor(scene);
  return Object.assign(crowd, { burns: b, airY: () => 0, dying01: () => 0, hit: () => false, dieOver: none, cleave: b.cleave.bind(b), burnKill: b.burnKill.bind(b), setBurnKills: b.setBurnKills.bind(b), setElementLook: none, status: none, soot: none, silhouette: none, shove: none, launch: none, hop: none, pull: none });
};
