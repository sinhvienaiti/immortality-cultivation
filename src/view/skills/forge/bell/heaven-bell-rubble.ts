// Source: captures/tu-tien/heaven-bell/r14-final-src/heaven-bell-rubble.ts sha256 0b8d3d721587 @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise; in the game: its rock is loaded, not borrowed; stones stay where they fell when the skill goes with him).
/** Stones the court throws up when the great bell is driven down on it and when it bursts (Claude, 24/12/2026, round 12): a rock model,
 * small, each with its own weight and spin; they leave the broken paving, fall, spring once and lie, and sink away. World metres, seconds. */
import * as THREE from "three";
import { gameModels } from "../../../game-assets";
import { clamp, ease, hash } from "../light-skill-kit";

const CAP = 96, G = 24;
interface Stone { t: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; s: number; ax: THREE.Vector3; w: number; q: THREE.Quaternion; life: number }
export class Rubble {
  private mesh: THREE.InstancedMesh | null = null; private unit = 1; private readonly list: Stone[] = []; private readonly m = new THREE.Matrix4(); private readonly p = new THREE.Vector3(); private readonly q = new THREE.Quaternion(); private readonly s = new THREE.Vector3(); private next = 0;
  constructor(private readonly parent: THREE.Object3D) {}
  /** The small boulder of the skills' art (the lab borrowed the one that stood in its scene). */
  async load(files: string) {
    const gltf = await gameModels.loadAsync(files + "../models/stress-props/rock-boulder.glb"); let rock: THREE.Mesh | null = null; gltf.scene.traverse(x => { if (!rock && x instanceof THREE.Mesh) rock = x; }); const from = rock as THREE.Mesh | null; if (!from) return; from.updateWorldMatrix(true, false);
    const shape = from.geometry.clone().applyMatrix4(from.matrixWorld); shape.computeBoundingSphere(); this.unit = 1 / Math.max(.01, shape.boundingSphere!.radius); this.mesh = new THREE.InstancedMesh(shape, from.material, CAP); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.count = 0; this.mesh.name = "bell-rubble"; this.parent.add(this.mesh);
  }
  /** Where the place of the cast lies now, in the metres of the skill: stones do not go with him. */
  lie(at: THREE.Vector3) { this.mesh?.position.copy(at).setY(0); }
  clear() { this.list.length = 0; this.next = 0; if (this.mesh) this.mesh.visible = false; }
  throw(t: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, seed: number) { const at = this.mesh?.position; const s: Stone = { t, x: x - (at?.x ?? 0), y, z: z - (at?.z ?? 0), vx, vy, vz, s: size, ax: new THREE.Vector3(hash(seed) - .5, hash(seed + 1) - .5, hash(seed + 2) - .5).normalize(), w: 5 + 11 * hash(seed + 3), q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 6.28 * hash(seed + 4)), life: 1.5 + .5 * hash(seed + 5) }; if (this.list.length < CAP) this.list.push(s); else this.list[this.next = (this.next + 1) % CAP] = s; }
  update(t: number) {
    const M = this.mesh; if (!M) return; let n = 0; for (const s of this.list) { const e = t - s.t; if (e < 0 || e > s.life) continue; const low = .22 * s.s, t1 = (s.vy + Math.sqrt(s.vy * s.vy + 2 * G * Math.max(0, s.y - low))) / G, land = G * t1 - s.vy, v2 = .30 * land, t2 = 2 * v2 / G, a = Math.min(e, t1), b = clamp((e - t1) / Math.max(.01, t2)) * t2, run = (1 - Math.exp(-a * .7)) / .7 + .38 * (1 - Math.exp(-Math.max(0, e - t1) * 3.6)) / 3.6, gone = ease((e - s.life + .4) / .4);
      this.p.set(s.x + s.vx * run, (e < t1 ? s.y + s.vy * e - .5 * G * e * e : low + v2 * b - .5 * G * b * b) - .5 * s.s * gone, s.z + s.vz * run); this.q.setFromAxisAngle(s.ax, s.w * (a + .4 * b)).multiply(s.q); M.setMatrixAt(n++, this.m.compose(this.p, this.q, this.s.setScalar(s.s * this.unit * (1 - .4 * gone)))); }
    M.count = n; M.visible = n > 0; if (n) M.instanceMatrix.needsUpdate = true;
  }
}
