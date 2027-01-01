/** The game's plants and foes as the film's `Taken` (element-space.ts) knows them: rows of matrices in the module's own metres. What it writes there is laid on the plants' own
 * matrices and on the picture of each foe just before the crowd takes it (world-touch.ts); where a foe stands, what hits it and when it dies stay the rules'. */
import * as THREE from "three";
import type { BeastState } from "../../../../content/types";
import { CROWD_LOOKS, type CrowdInstance, type CrowdLook } from "../../../crowd";
import { dropTouch, takeTouch, type Toucher } from "../../../world-touch";

/** As much of an instanced mesh as `Taken` reads and writes. */
export interface Rows { readonly id: number; readonly name: string; readonly count: number; readonly instanceMatrix: { readonly array: Float32Array; needsUpdate: boolean } }
export interface Kind { readonly rows: Rows; /** Metres at scale 1. */ readonly high: number; readonly wide: number }

const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), UP = new THREE.Vector3();

// Overlapping cuts write the same instances. Only the last writer to leave
// restores the original field, even when the earlier cast finishes first.
const writers = new WeakMap<THREE.InstancedMesh, Plants[]>();
const hiddenDiscs = new WeakMap<THREE.Object3D, number>();

/** One kind of plant or post of the open field (open-ground.ts `open-scatter-*`), upright cards. */
class Plants implements Rows {
  readonly name: string; readonly array: Float32Array; readonly instanceMatrix: Rows["instanceMatrix"]; private readonly was: Float32Array; private touched = false;
  constructor(readonly id: number, private readonly mesh: THREE.InstancedMesh, private readonly to: THREE.Matrix4, back: THREE.Matrix4) {
    this.name = mesh.name; const from = mesh.instanceMatrix.array as Float32Array; this.was = writers.get(mesh)?.[0]?.was ?? from.slice(); this.array = new Float32Array(from.length); for (let i = 0; i < mesh.count; i++) M.fromArray(from, i * 16).premultiply(back).toArray(this.array, i * 16);
    const flush = () => this.flush(); this.instanceMatrix = { array: this.array, set needsUpdate(on: boolean) { if (on) flush(); }, get needsUpdate() { return false; } };
  }
  get count() { return this.mesh.count; }
  private flush() {
    const active = writers.get(this.mesh) ?? [];
    if (active.at(-1) !== this) {
      if (this.touched) active.splice(active.indexOf(this), 1);
      else writers.set(this.mesh, active);
      active.push(this);
      this.touched = true;
    }
    const a = this.mesh.instanceMatrix.array as Float32Array;
    for (let i = 0; i < this.mesh.count; i++) M.fromArray(this.array, i * 16).premultiply(this.to).toArray(a, i * 16);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  home() {
    if (!this.touched) return;
    this.touched = false;
    const active = writers.get(this.mesh)!;
    const last = active.at(-1) === this;
    active.splice(active.indexOf(this), 1);
    if (!last) return;
    const previous = active.at(-1);
    if (previous) { previous.flush(); return; }
    writers.delete(this.mesh);
    (this.mesh.instanceMatrix.array as Float32Array).set(this.was);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

const SLOTS = 256;
/** The foes: `rest` is where the rules have them, `array` how they are drawn. */
class Foes implements Rows, Toucher {
  readonly id = 31; readonly name = "foes"; readonly count = SLOTS; readonly array = new Float32Array(SLOTS * 16); readonly instanceMatrix = { array: this.array, needsUpdate: false };
  private readonly rest = new Float32Array(SLOTS * 16); private readonly who = new Float64Array(SLOTS).fill(-1); private readonly age = new Uint8Array(SLOTS).fill(255); private touch = -1; private fresh = false; /** Half how wide each stands on the ground, in the frame's metres; 0: he flies. */ readonly wide = new Float32Array(SLOTS); /** Off: they are drawn where they are. */ on = false;
  constructor(private readonly to: THREE.Matrix4, private readonly back: THREE.Matrix4) {}
  open() { if (this.touch < 0) this.touch = takeTouch(this); this.on = true; this.fresh = false; this.who.fill(-1); this.age.fill(255); this.rest.fill(0); this.array.fill(0); }
  shut() { this.on = false; if (this.touch >= 0) { dropTouch(this.touch); this.touch = -1; } }
  /** Before the film's own step: everyone back to where the rules have him. */
  begin() { for (let i = 0; i < SLOTS; i++) if (this.age[i]! < 250 && ++this.age[i]! > 3) { this.age[i] = 255; this.who[i] = -1; this.rest.fill(0, i * 16, i * 16 + 16); } this.array.set(this.rest); this.fresh = true; }
  pose(beast: BeastState, drawn: CrowdInstance): void {
    const i = beast.slot; if (!this.on || i < 0 || i >= SLOTS) return; const o = i * 16, a = this.array, r = this.rest, k = this.to.elements[0]!;
    // What the film did with him in its last step.
    if (this.fresh && this.who[i] === beast.serial && r[o + 5]! > 0) {
      M.fromArray(a, o).decompose(P, Q, S); const size = Math.cbrt(Math.max(0, Math.abs(M.determinant()))) / r[o + 5]!;
      drawn.knockX = (drawn.knockX ?? 0) + (a[o + 12]! - r[o + 12]!) * k; drawn.knockZ = (drawn.knockZ ?? 0) + (a[o + 14]! - r[o + 14]!) * k; drawn.lift = (drawn.lift ?? 0) + (a[o + 13]! - r[o + 13]!) * k; drawn.size *= Math.max(.0005, size);
      if (size > .02) { UP.set(0, 1, 0).applyQuaternion(Q); const on = Math.sin(drawn.heading) * UP.x + Math.cos(drawn.heading) * UP.z; drawn.lean = (drawn.lean ?? 0) - THREE.MathUtils.clamp(Math.atan2(on, Math.max(.05, UP.y)), -1.5, 1.5); }
    }
    this.who[i] = beast.serial; this.age[i] = 0; P.set(drawn.x, 0, drawn.z).applyMatrix4(this.back); const s = 1 / k; r.fill(0, o, o + 16); r[o] = r[o + 5] = r[o + 10] = s; r[o + 12] = P.x; r[o + 13] = 0; r[o + 14] = P.z; r[o + 15] = 1;
    const look = CROWD_LOOKS[beast.species] as CrowdLook | undefined; this.wide[i] = !look || look.hoverM > 0 ? 0 : .5 * Math.max(look.sizeM[0], look.sizeM[2]) * drawn.size * s;
  }
}

export class VoidWorld {
  readonly foes: Foes; private plants: Plants[] = []; private readonly to = new THREE.Matrix4(); private readonly back = new THREE.Matrix4(); private hidden?: THREE.Object3D;
  /** `frame`: the skill's own frame in the world (its place and size). */
  constructor(private readonly scene: THREE.Scene, private readonly frame: THREE.Object3D) { this.foes = new Foes(this.to, this.back); }
  open(): Kind[] {
    this.shut(); this.frame.updateMatrixWorld(true); this.to.copy(this.frame.matrixWorld); this.back.copy(this.to).invert(); this.foes.open(); const kinds: Kind[] = [];
    this.scene.getObjectByName("open-scatter")?.children.forEach((o, i) => { if (!(o instanceof THREE.InstancedMesh)) return; const rows = new Plants(40 + i * 7, o, this.to, this.back); this.plants.push(rows); kinds.push({ rows, high: 1, wide: .42 }); });
    return kinds;
  }
  /** The painted disc round the hero lies on the floor: it is in the picture of the court, so the disc itself is put away while the pieces carry it. */
  disc(shown: boolean) {
    if (shown && this.hidden) {
      const disc = this.hidden;
      this.hidden = undefined;
      const left = hiddenDiscs.get(disc)! - 1;
      if (left) hiddenDiscs.set(disc, left);
      else { hiddenDiscs.delete(disc); disc.visible = true; }
    } else if (!shown && !this.hidden) {
      const disc = this.scene.getObjectByName("open-formation-disc");
      if (!disc || (!disc.visible && !hiddenDiscs.has(disc))) return;
      this.hidden = disc;
      hiddenDiscs.set(disc, (hiddenDiscs.get(disc) ?? 0) + 1);
      disc.visible = false;
    }
  }
  shut() { for (const p of this.plants) p.home(); this.plants = []; this.foes.shut(); this.disc(true); }
}
