/** What the element labs of 23–24/12/2026 asked of their page, and that page in the game: gestures and sounds are the rules' to give, a trial has none. */
import type * as THREE from "three";
import type { Pass } from "three/examples/jsm/postprocessing/Pass.js";
import type { ForgePage } from "../view";
import type { PageLamp } from "./lamp";
import type { LocalCourt } from "../local-court";
import type { LabHerd } from "./herd";

export interface LabHost {
  camera: THREE.PerspectiveCamera;
  /** The camera that draws the page, and its scene: for parts drawn into a picture of their own. */
  eye: THREE.PerspectiveCamera; scene: THREE.Scene;
  targets: LabHerd; herd: LabHerd; court: LocalCourt;
  lamp(colour: number, power: number, reach: number, decay?: number): PageLamp;
  /** For skills that take a picture of the bare court. The game's foes and plants move through the shared court instead of their matrices. */
  view?: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; actors(): THREE.Object3D[]; foes(): THREE.InstancedMesh[]; props(): THREE.InstancedMesh[]; marks(): THREE.Object3D[] };
  caster(out: THREE.Vector3): THREE.Vector3; hand(out: THREE.Vector3): THREE.Vector3;
  act(p: number, x?: number, z?: number): void; release(x?: number, z?: number): void; glow(rgb: number, k: number): void;
  withDaylight(draw: () => void): void;
  dim(k: number): void; mountPass(pass: Pass): void; upload(t: THREE.Texture): void; jolt(px: number, seconds: number, stop?: number): void; light(at: THREE.Vector3, gain: number): void;
  sound(id: string, ...rest: unknown[]): void;
  /** True if it died of it: never, for a trial. */ blow(i: number, dx: number, dz: number, power: number, color?: number, ...rest: unknown[]): boolean; launch(i: number, dx: number, dz: number): void; knock(i: number, dx: number, dz: number, m: number): void; pull(i: number, dx: number, dz: number, m: number): void; slow(...how: unknown[]): void;
  /** The lab's short stop at the blow. On trial the clock is the film's. */ hush(ms: number): void;
}
const none = () => {};
/** For the pictures of the hero's selves (view.ts `echo`): the ground belongs to his own cast. */
const SILENT = { things: [], standing: 0, open: none, burst: none, blast: none, draw: none, crack: none, light: none, char: none, swallow: none, raise: none, fallen: () => [], clear: none } as unknown as LocalCourt;
export const labHost = (page: ForgePage): LabHost => ({ camera: page.camera, eye: page.eye, scene: page.scene, targets: page.herd, herd: page.herd, court: page.court ?? SILENT, lamp: page.lamp, ...(page.renderer ? { view: { renderer: page.renderer, scene: page.scene, actors: page.alive, foes: () => [], props: () => [], marks: () => [] } } : {}), caster: out => { page.caster(out); return out; }, hand: out => { page.hand(out); return out; }, act: none, release: none, glow: none, dim: page.dim, withDaylight: page.withDaylight, mountPass: page.mountPass, upload: page.upload!, light: page.light, jolt: (px, seconds) => { page.slam(0, px, seconds); }, sound: none, blow: () => false, launch: none, knock: none, pull: none, slow: none, hush: none });
