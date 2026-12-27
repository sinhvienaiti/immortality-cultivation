// Source: captures/tu-tien/van-phong-chuong-DUYET-r6-src/gale5-hands.ts sha256 01b036336de3 (26/12/2026, approved r6).
/** Vạn Phong Vân Chưởng r5: the golden hand of r2, its matter untouched (gale2-hands). Added round it: it is drawn in front of everything in the world, it is a little shaded while it is not its turn, and it goes as one whole, not in pieces. */
import * as THREE from "three";
import { type HandForm, Hands } from "./gale2-hands";
/** Slices of depth, near to far: a hand in the open, the cloud a hand is born from, a hand being born, a hand that is going. Everything in the world lies behind all four. */
export const NEAR = { open: .975, cloud: .94, born: .90, going: .86 } as const;
const swap = (s: string, a: string, b: string) => { if (!s.includes(a)) throw new Error("gale5: the hand shader has changed: " + a); return s.replace(a, b); };
export class ClearHands extends Hands {
  private i = 0;
  constructor(parent: THREE.Object3D, form: HandForm, time: THREE.IUniform, sun: THREE.Vector3) {
    super(parent, form, time, sun);
    /* iS.z gone 0…1 · iS.w light 0…1, less 2 while it is being born */
    for (const m of [this.depth, this.mesh]) { const s = m.material as THREE.ShaderMaterial; s.vertexShader = swap(s.vertexShader, "gl_Position = projectionMatrix * viewMatrix * w;", `gl_Position = projectionMatrix * viewMatrix * w; gl_Position.z = gl_Position.z * .02 - gl_Position.w * (iS.w < 0. ? ${NEAR.born.toFixed(3)} : iS.z > 0. ? ${NEAR.going.toFixed(3)} : ${NEAR.open.toFixed(3)});`); }
    const skin = this.mesh.material as THREE.ShaderMaterial; skin.fragmentShader = swap(skin.fragmentShader, "float alpha=a*(.926+.053*line);", "float alpha=a*(.926+.053*line)*(1.-vS.z); k*=vS.w<0.?vS.w+2.:vS.w;");
  }
  override begin() { super.begin(); this.i = 0; }
  /** `gone` 0…1 as one whole; `light` 1 for the palm whose turn it is. */
  lay(m: THREE.Matrix4, born: number, gone: number, bend: number, heat: number, seed: number, mirror: boolean, light: number, fresh: boolean) { super.put(m, born, 0, bend, heat, seed, mirror); this.s.setZ(this.i, gone); this.s.setW(this.i, fresh ? light - 2 : light); this.i++; }
}
