/** What the approved lab modules of this folder ask of the page that runs them, and the few helpers they shared with older lab files. */
import * as THREE from "three";
import type { TargetField } from "../targets";

export interface FlyingSwordV3Host {
  camera: THREE.PerspectiveCamera;
  targets: TargetField;
  hand(out: THREE.Vector3): void;
  caster(out: THREE.Vector3): void;
  anticipate(progress: number): void;
  release(at: THREE.Vector3): void;
  /** A blow on beast i from (dx, dz); returns true if it died. */
  blow(i: number, dx: number, dz: number, power: number): boolean;
  knock(i: number, dx: number, dz: number, metres: number): void;
  jolt(tier: 0 | 1 | 2): void;
  light(at: THREE.Vector3, intensity: number): void;
  upload?(t: THREE.Texture): void;
  ribbonTex?: THREE.Texture;
  sound?(id: string, at: THREE.Vector3 | null, opts?: { rate?: number; gain?: number }): void;
  /** The rules' own point (sim/forge.ts); without it a module picks one from `targets`. */
  aim?(out: THREE.Vector3): void;
}
/** The crescents' page (their hands alternate, their jolts are in pixels). */
export type CrescentV4Host = Omit<FlyingSwordV3Host, "anticipate" | "release" | "light"> & {
  light(at: THREE.Vector3, gain: number): void;
  anticipate(p: number, cx: number, cz: number, slot?: string): void;
  release(at: { x: number; z: number }, slot?: string): void;
  launch(i: number, dx: number, dz: number): void;
  airY(i: number): number;
  dim?(k: number): void;
  mountPass?(pass: import("three/examples/jsm/postprocessing/Pass.js").Pass): void;
  slam?(ms?: number, px?: number, s?: number): void;
};
/** A baked take of the lab's sound bank. */
export interface FireflyTake { readonly file: string; readonly gain: number; readonly onset: number; readonly fade?: readonly [number, number]; readonly [key: string]: unknown }
export interface LabSound { registerTakes(takes: readonly FireflyTake[]): void; playTake(take: FireflyTake, options?: Record<string, unknown>): void; preDuck(seconds: number, bus: string): void }
export interface LabHerd { hit(i: number, dx: number, dz: number, power: number, rgb: number, seconds?: number): boolean; dieOver(i: number, seconds: number): void }

/** Steel stands in the ground: what is under the floor is not drawn. */
export function buryBelowGround(m: THREE.Material): void {
  m.onBeforeCompile = sh => {
    sh.vertexShader = "varying float vBuryY;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n#ifdef USE_INSTANCING\nvBuryY = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).y;\n#else\nvBuryY = (modelMatrix * vec4(transformed, 1.0)).y;\n#endif");
    sh.fragmentShader = "varying float vBuryY;\n" + sh.fragmentShader.replace("void main() {", "void main() {\n  if (vBuryY < 0.02) discard;");
  };
}
