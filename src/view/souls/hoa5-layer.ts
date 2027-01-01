import type { Scene, WebGLRenderer } from "three";
import type { SoulProjection } from "../../ui/soul-layout";
import { FIRE, type FireName } from "./hoa-book";
import { Batch, FireLayer, type Look } from "./hoa-layer";
import { KNOTS, type Flame } from "./hoa5-flame";
import { ALONG, BODY_VERTEX } from "./hoa5-shader";

const NAMES = Object.keys(FIRE) as FireName[];
const BODIES = 96, BITS = 120, BIT = 14, EMBERS = 260;
export type Tail = "a" | "b" | "c";
/** One card's look, written over by the next call: nothing is allocated while souls fly. */
const LOOK = { heat: 1, smoke: 1, halo: .5, eaten: 0, bend: 0, mirror: 1, dust: 0 } satisfies Look;
export function look(heat = 1, smoke = 1, halo = .5, eaten = 0, bend = 0, mirror = 1, dust = 0): Look {
  LOOK.heat = heat; LOOK.smoke = smoke; LOOK.halo = halo; LOOK.eaten = eaten; LOOK.bend = bend; LOOK.mirror = mirror; LOOK.dust = dust;
  return LOOK;
}
const PLAIN: Look = {};

/** Round 4's layer, and two things more: fires that lie along their own way, and what they leave hanging in the air. */
export class FlameLayer extends FireLayer {
  readonly body: Batch;
  /** xyz, speed xyz, age, life, size, clip, picture, roll, 0 fire 1 smoke, mirror. */
  private readonly bits = new Float32Array(BITS * BIT);
  private next = 0;
  /** Whose the sparks and small fires made now are (0: nobody's), so that they can be drawn in with the souls they fell from. */
  owner = 0;
  /** How long small fires last, against round 5. */
  linger = 1;
  private readonly bitOf = new Uint8Array(BITS);
  private readonly emberOf = new Uint8Array(EMBERS);
  private readonly knots = new Float32Array(KNOTS * 2);
  private long = 1;
  constructor(scene: Scene, gl: WebGLRenderer | null = null, element: import("./element").Element = "jade") {
    super(scene, gl, element);
    const v4 = 4;
    this.body = new Batch(scene, "souls-fire-body", 9997.5, BODIES, { place: v4, shape: v4, light: v4, twist: v4, knotA: v4, knotB: v4, knotC: v4, knotD: v4 }, ALONG, BODY_VERTEX, this.fire.mesh.material.fragmentShader, this.fire.mesh.material.uniforms, "over", false);
  }
  override begin() { super.begin(); this.body.count = 0; }
  override card(name: FireName, x: number, y: number, z: number, roll: number, sx: number, sy: number, frame: number, alpha: number, l: Look = PLAIN, b = this.fire) {
    const c = FIRE[name];
    if (alpha <= .004 || b.count >= b.max) return;
    const n = b.count++, p = b.parts;
    p[0]!.setXYZW(n, x, y, z, roll);
    p[1]!.setXYZW(n, sx, sy, NAMES.indexOf(name), c.loop ? ((frame % c.frames) + c.frames) % c.frames : Math.min(c.frames - 1.001, Math.max(0, frame)));
    p[2]!.setXYZW(n, Math.min(1, alpha), l.heat ?? 1, l.smoke ?? 1, l.halo ?? .5);
    p[3]!.setXYZW(n, l.bend ?? 0, l.eaten ?? 0, l.dust ?? 0, l.mirror ?? 1);
  }
  override ember(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, wide: number, heat: number) {
    const e = this.embers, n = this.born++ % (e.length / 10), i = n * 10;
    this.emberOf[n] = this.owner;
    e[i] = x; e[i + 1] = y; e[i + 2] = z; e[i + 3] = vx; e[i + 4] = vy; e[i + 5] = vz; e[i + 6] = 0; e[i + 7] = life; e[i + 8] = wide; e[i + 9] = heat;
  }
  /** Where this fire's gas lies now; the bodies drawn next lie on it. */
  line(f: Flame, length: number, c: SoulProjection, clock: number, sway: number) { return this.long = f.lay(this.knots, 0, length, c, clock, sway); }
  /** `across`, `along`: scale of the picture; `length`: how much of the line it takes; `taper`: how much it narrows to its end. */
  lie(name: FireName, f: Flame, across: number, along: number, length: number, frame: number, alpha: number, l: Look, taper = 0) {
    const b = this.body, c = FIRE[name];
    if (alpha <= .004 || b.count >= b.max) return;
    const n = b.count++, i = n * 4, p = b.parts, k = this.knots;
    p[0]!.setXYZW(n, f.x, f.y, f.z, this.long);
    p[1]!.setXYZW(n, across, along, NAMES.indexOf(name), ((frame % c.frames) + c.frames) % c.frames);
    p[2]!.setXYZW(n, Math.min(1, alpha), l.heat ?? 1, l.smoke ?? 1, l.halo ?? .5);
    p[3]!.setXYZW(n, Math.min(this.long, length), l.eaten ?? 0, taper, l.mirror ?? 1);
    for (let q = 0; q < 4; q++) for (let j = 0; j < 4; j++) p[4 + q]!.array[i + j] = k[q * 4 + j]!;
  }
  /** Something left in the air: a small fire that burns out where it hangs, or a rag of smoke. */
  leave(kind: 0 | 1, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, roll: number) {
    const e = this.bits, n = this.next++ % BITS, i = n * BIT;
    this.bitOf[n] = this.owner;
    e[i] = x; e[i + 1] = y; e[i + 2] = z; e[i + 3] = vx; e[i + 4] = vy; e[i + 5] = vz; e[i + 6] = 0; e[i + 7] = life * this.linger; e[i + 8] = size;
    e[i + 9] = Math.floor(this.roll() * 3); e[i + 10] = this.roll() * 48; e[i + 11] = roll; e[i + 12] = kind; e[i + 13] = this.roll() < .5 ? 1 : -1;
  }
  /** Moves and draws all of it, under everything drawn after. */
  hang(dt: number) {
    const e = this.bits, drag = Math.exp(-dt * 3.2);
    for (let i = 0; i < e.length; i += BIT) {
      const life = e[i + 7]!;
      if (e[i + 6]! >= life) continue;
      const t = e[i + 6] = e[i + 6]! + dt, k = Math.min(1, t / life), smoke = e[i + 12]! > .5;
      for (let j = 0; j < 3; j++) { e[i + 3 + j] = e[i + 3 + j]! * drag; e[i + j] = e[i + j]! + e[i + 3 + j]! * dt; }
      e[i + 1] = e[i + 1]! + (.35 + .9 * k) * dt;
      const inn = Math.min(1, t / .17), up = inn * inn * (3 - 2 * inn), s = e[i + 8]!, name = NAMES[e[i + 9]!]!, frame = e[i + 10]! + t * 33;
      // Fire: bright, then torn, then only its smoke. Smoke: opens and thins.
      if (smoke) this.card(name, e[i]!, e[i + 1]!, e[i + 2]!, e[i + 11]!, s * (.8 + .7 * k), s * (.8 + .5 * k), frame, .62 * up * (1 - k) ** 1.4, look(1, 1, .35 * (1 - k), 2, 0, e[i + 13]!));
      else this.card(name, e[i]!, e[i + 1]!, e[i + 2]!, e[i + 11]!, s * (1 - .25 * k), s * (1 - .1 * k), frame, up * (1 - k * k * k), look(1 - .3 * k, .7, .55 * (1 - k), .95 * k * k, 0, e[i + 13]!));
    }
  }
  /** What an owner's souls left in the air goes in after them: drawn to the point, faster and faster, and all out `left` seconds from now. */
  pull(owner: number, x: number, y: number, z: number, rate: number, left: number, dt: number) {
    // Sparks only go out, soon: hurrying in a row they would draw a line.
    this.draw(this.bits, BIT, this.bitOf, owner, x, y, z, rate, left, dt); this.draw(this.embers, 10, this.emberOf, owner, x, y, z, 1.5, left * .45, dt);
  }
  private draw(e: Float32Array, size: number, of: Uint8Array, owner: number, x: number, y: number, z: number, rate: number, left: number, dt: number) {
    for (let n = 0, i = 0; n < of.length; n++, i += size) {
      const age = e[i + 6]!, life = e[i + 7]!;
      if (of[n] !== owner || age >= life) continue;
      // It ages at the pace that ends it just then: nothing jumps, and nothing is left.
      const quick = Math.max(0, (life - age) / left - 1) * dt;
      e[i + 6] = left <= dt ? life : age + quick;
      if (size === BIT) e[i + 10] = e[i + 10]! - quick * 33;   // its picture keeps real time
      e[i + 3] = (x - e[i]!) * rate; e[i + 4] = (y - e[i + 1]!) * rate; e[i + 5] = (z - e[i + 2]!) * rate;
    }
  }
  /** Nobody owns them any more. */
  release(owner: number) { for (const of of [this.bitOf, this.emberOf]) for (let i = 0; i < of.length; i++) if (of[i] === owner) of[i] = 0; }
  override end(...a: Parameters<FireLayer["end"]>) { this.body.end(false); super.end(...a); }
  override dispose() { this.body.dispose(); super.dispose(); }
}
