// Source: captures/tu-tien/space-sword/CHU-DU-AN-DUYET-r19-src/element-space.ts sha256 5bf83f6a483c @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** Space (Claude, 23/12/2026; owner: "thiếu hiệu ứng không gian vỡ ra… lực hút và độ sâu thẳm bóng tối của không gian chưa có").
 * A sword of night and white-violet light gathers beside the hero (element-space-sword.ts, as the third sword of Hoi Kiem); it is driven home as one body
 * of light and tears the air; the picture of the court breaks into slabs that fall into a black heart deep under it, piece by piece; foes, stones, light
 * and the picture itself are drawn in, harder and harder, and drawn out long as they fall; it closes, one beat of nothing, and the greatest blast of all throws
 * everything out. Round 5 (24/12, blind judges 7.5 and 7.0): with it fly large mirrors that show one other sky, join it once, and fold shut one after another, each giving its part
 * of the court back. The sword gathers in the crease of the same pages. Dark is the colour; rose is the second. Round 6 (second judge, 7.5): the whole court takes part in the gathering
 * (plates, cracks that run home, bands from every side, bent paving); the panes are thick cut crystal; the last fold is the greatest blow, over the whole court, and leaves a tear that closes. */
import * as THREE from "three";
import { beat, bindTone, clamp, ease, fade, hash, TAU, UP, type Sword } from "../light-skill-kit";
import { BACK, GATHER, HUSH, NEAR, STEPS, type Act, type Element, type GatherHost, type Moment, type Solo, type Stage } from "./element-gather";
import { Abyss, aimHole, Draft, HEART, holeFrame, RIM, infall, Lens, Stones, Streams, v3, type HoleFrame, type U } from "./element-space-hole";
import { beyondAt, BURSTS, COMES, EARLY, LONG, Shatter, STANDS } from "./element-space-shatter";
import { asStone, Dust } from "./element-space-dust";
import { FOLD_AT, FOLD_END, GULPS, ISLE_LANDS, LASTS_IN, Swept, sweptPieces, tearsAt } from "./element-space-swept";
import { BITES, Court, reachAt } from "./element-space-court";
import { Paving } from "./element-space-paving";
import { Last, lateBolts, Weld, Well } from "./element-space-well";
import { Island, isleStands } from "./element-space-island";
import { Quake, type QuakeFloor, Shadows, uproots } from "./element-space-ground";
import { Ash, Nova, SWALLOW, Swallow } from "./element-space-end";
import { alongAxis, acrossAxis, AXIS, BLAST, CLOSES, ENDS, FAR_END, FLIGHT, FOLDS, GATHERS_AT, hastens, HEALS, HELD, HUSHES, JERK1, JERK2, landsAt, LOOSED, NEAR_END, pourAt, REACHES, SHUTS, STEPS_IN, STILL, TORN, waveAt, wellAt } from "./element-space-clock";
import { columnsNow, girth, holds, JOLTS, kinkAt, lipAt, Rent, slipOf, standing } from "./element-space-rent";
import { Mirrors } from "./element-space-mirror";
import { SpaceSword, Splinters } from "./element-space-sword";
import type { Rows, VoidWorld } from "./void-world";
import { splitSmoke } from "../split-volume";
import { HalfFire } from "../meteor/meteor-fall-half";
import { BALL, BALL_VERTEX, Volume } from "./element-gather-kit";
import { Jets, ShockFront } from "../sword-guard-v17-kit";

const END = BLAST + ENDS; /** How much of the sword is in the ground when it has stopped: two thirds of the blade. */ const DEEP = .49;
/** Where it gathers, from the hero (m): on the line of the thrust, over the court beside her, seen at its full length. */
const HERE = [4.99, .40] as const, UPON = 4.6;
const quakeOrigin = () => [HERE[0], HERE[1] + REACHES] as const;
export interface SpaceFloor { swept: THREE.BufferGeometry; quake: QuakeFloor }
export function* spaceFloor(): Generator<void, SpaceFloor> {
  const swept = yield* sweptPieces();
  yield;
  return { swept, quake: yield* Quake.floor(STEPS, quakeOrigin()) };
}
/** The wound's own breath, seconds after the burst: two pulls while it works, and how far its deep has run down. */
const PULL1 = JERK1, PULL2 = JERK2;
const riftRun = (c: number) => .42 * c + .45 * ease((c - PULL1) / .44) + .62 * ease((c - PULL2) / .52);
const riftPull = (c: number) => Math.max(.88 * Math.sin(Math.PI * clamp((c - PULL1) / .46)), Math.sin(Math.PI * clamp((c - PULL2) / .62)));
const out4 = (x: number) => 1 - (1 - clamp(x)) ** 3;
const smooth = (a: number, b: number, x: number) => ease((x - a) / (b - a));
/** Its power rises in one line from the moment the sword stands (0…1), and each beat on that line is larger than the last (the first is the sword's own arrival). `t` on the gathering's clock. */
const riseAt = (t: number) => clamp((t - .62) / (HUSH - .62)), BEATS = [1, .38, 1.75] as const, beatsAt = (t: number) => STEPS.reduce((k, b, i) => k + BEATS[i]! * beat(t, b + .02, [.07, .08, .105][i]!), 0);

/** The breath before the thrust, 0…1; how far it is drawn back (m, in the gathering's own metres); 1 in its last four frames, when nothing moves and only the blade burns. */
const DRAWN = 5.6, drawnAt = (t: number) => clamp((t - HUSH) / (GATHER - HUSH)), stillAt = (t: number) => smooth(.60, .74, drawnAt(t));

/** Foes on the way in. Their own walk is written by the game each step; this bends it afterwards. */
class Taken {
  private world: VoidWorld | null = null; private meshes: { m: Rows; base: Float32Array | null; prop: number; high: number; wide: number }[] = []; /** Where the sword gathered. */ readonly near = v3(99, 0, 99); /** Where the eye is (world). */ readonly eye = v3(0, 44, 26); private readonly m = new THREE.Matrix4(); private readonly p = v3(); private readonly q = new THREE.Quaternion(); private readonly q2 = new THREE.Quaternion(); private readonly s = v3(); private readonly ax = v3(); private readonly to = v3();
  /** The plants of the open field and the foes, in rows of the module's own (void-world.ts). */
  start(h: GatherHost) { this.stop(); const world = this.world = h.view?.world ?? null; if (!world) return; for (const { rows, high, wide } of world.open()) this.meshes.push({ m: rows, base: rows.instanceMatrix.array.slice(), prop: .60, high, wide }); this.meshes.push({ m: world.foes, base: null, prop: 0, high: 1.3, wide: .45 }); }
  stop() { this.world?.shut(); this.world = null; this.meshes = []; }
  /** Every step, before anything moves: the foes stand where the rules have them now. */
  begin() { this.world?.foes.begin(); }
  /** The disc under the hero is in the picture of the court from the moment the pieces carry it. */
  disc(shown: boolean) { this.world?.disc(shown); }
  static start(rho: number, k: number, heavy: number) { return .20 + .50 * heavy + (rho < .64 ? .72 * (rho / .64) ** 1.25 : (BITES.find(b => rho < b[1])?.[0] ?? 2.72) - .10) + .30 * (hash(k * 1.7) - .5); }
  /** While the sword gathers: everything round it leans to it, harder with each beat, is thrown back by the beat and dragged in again; the small plants
   * lose their hold and go into the steel; all of it throws its shadow away from the light. */
  feel(t: number, hub: THREE.Vector3, hold: number, sh: Shadows, lit: number) {
    const k = clamp(t / HUSH); let out = 0, draw = 0; STEPS.forEach((b, i) => { const q = t - b, a = .5 + .25 * i; if (q > 0) { out += a * Math.sin(Math.min(q * 11, Math.PI)); draw += a * Math.sin(clamp((q - .25) / .45) * Math.PI); } });
    for (const { m, base, prop, high, wide } of this.meshes) { const a = m.instanceMatrix.array as Float32Array, id = m.id % 97; let touched = false; for (let i = 0; i < m.count; i++) { const o = i * 16; if (base && !prop) { base[o + 14]! += 2.6 / 60; if (base[o + 14]! > -9) base[o + 14]! -= 37; } if (base) a.set(base.subarray(o, o + 16), o); if (base) touched = true;
      const x = a[o + 12]! - hub.x, z = a[o + 14]! - hub.z, r = Math.hypot(x, z) || 1; if (r > 24) continue; const key = i * 3.1 + id; this.m.fromArray(a, o); this.m.decompose(this.p, this.q, this.s); if (this.s.x < .01) continue; touched = true;
      let hop = 0; STEPS.forEach((b, j) => { const q = t - b - r * .037; if (q > 0 && q < .27) hop += (.30 + .22 * j) * Math.sin(q / .27 * Math.PI); }); const w = smooth(24, 3, r) * (1 - .45 * prop) * hold, shiver = .035 * w * k * Math.sin(t * 37 + key * 5), lean = w * (.10 + .34 * k + .30 * draw - .55 * out) + shiver, drag = prop ? 0 : w * (.55 * k + .5 * draw - .9 * out); let gone = 0;
      if (uproots(prop, r, key)) { const T = STEPS[1] - .1 + .75 * hash(key + 8), u = clamp((t - T) / .72); gone = u * u * (.3 + .7 * u); }
      if (prop !== 0 || drag) { this.p.x -= x / r * drag; this.p.z -= z / r * drag; } this.p.y += hop * (1 - .5 * prop) * (.6 + .8 * hash(key + 9)); this.ax.set(z / r, 0, -x / r); this.q.premultiply(this.q2.setFromAxisAngle(this.ax, -lean));
      if (gone > 0) { const turn = 2.3 * gone, c = Math.cos(turn), s = Math.sin(turn), rr = r * (1 - gone); this.p.set(hub.x + (x * c - z * s) / r * rr, this.p.y + (hub.y - this.p.y) * gone + .9 * Math.sin(Math.PI * gone) * (1 - gone), hub.z + (x * s + z * c) / r * rr); this.q.premultiply(this.q2.setFromAxisAngle(this.ax.set(hash(key) - .5, .6, hash(key + 1) - .5).normalize(), gone * 7)); this.s.multiplyScalar(Math.max(.0001, 1 - gone)); }
      else if (r < 12) sh.cast(this.p.x, this.p.z, high * this.s.y, Math.min(1.5, wide * this.s.x), hub, lit);
      this.m.compose(this.p, this.q, this.s); this.m.toArray(a, o); } if (touched) m.instanceMatrix.needsUpdate = true; }
  }
  /** The flash of the blow: everything throws one hard shadow away from the point. */
  shade(lamp: THREE.Vector3, sh: Shadows, lit: number) { for (const { m, base, high, wide } of this.meshes) { const a = base ?? m.instanceMatrix.array as Float32Array; for (let i = 0; i < m.count; i++) { const o = i * 16, x = a[o + 12]!, z = a[o + 14]!; if (Math.hypot(x - lamp.x, z - lamp.z) > 14 || Math.abs(a[o + 5]!) < .01) continue; const k = Math.hypot(a[o + 4]!, a[o + 5]!, a[o + 6]!); sh.cast(x, z, high * k, Math.min(1.5, wide * k), lamp, lit); } } }
  /** One path each: bent toward the hole, dragged in, folded away with what is left of the court; thrown out by the burst, each to the side it came from; those that land on the wound stand beside it until it has closed.
   * `split`: 1 while the scene is photographed for the halves of the court (as it lies, without what stands beside the wound), 2 while the halves carry it. */
  step(f: HoleFrame, age: number, strain: number, split = 0, /** Real seconds since the blow let the picture go again. */ blow = -1) {
    const c = age - BLAST; if (c >= 0) { this.thrown(f, c, split); return; }
    for (const { m, base, prop } of this.meshes) { const a = m.instanceMatrix.array as Float32Array, id = m.id % 97; for (let i = 0; i < m.count; i++) {
      const o = i * 16; if (base) a.set(base.subarray(o, o + 16), o); this.m.fromArray(a, o); this.m.decompose(this.p, this.q, this.s); if (prop && age < .8 && uproots(prop, Math.hypot(this.p.x - this.near.x, this.p.z - this.near.z), i * 3.1 + id)) { const back1 = Math.max(.0001, smooth(.1, .7, age)); for (let c = 0; c < 12; c++) if (c % 4 < 3) a[o + c]! *= back1; this.s.multiplyScalar(back1); }
      const x = this.p.x - f.centre.x, z = this.p.z - f.centre.z, r = Math.hypot(x, z), rho = r / reachAt(Math.atan2(z, x)); if (rho > 1.45 && !Swept.holds(x, z) || age < 0 || this.s.x < .01) continue;
      const k = i * 3.1 + id, late = rho >= BITES[2]![1], T = late ? FOLDS + tearsAt(r) + .10 * (hash(k * 1.7) - .5) : Taken.start(rho, k, prop) - (prop > .55 ? .50 : 0), took = late ? Swept.holds(x, z) && !Swept.island(x, z) : true, u = took ? clamp((age - T) / (late ? LASTS_IN + .04 : .60 + .24 * hash(k + 1) + .20 * prop)) : 0, e = u * u * (.35 + .65 * u), near = strain * (took ? smooth(1.2, 0, T - age) : smooth(1.45, .97, rho)), hit = blow - waveAt(r), flung = hit > 0 && r < 23; let dx = 0, dz = 0, up = 0, over = 0; if (flung) { // the wave throws it up and away from the point; it comes down on its side and lies there
        const own = hash(k + 7), power = (1 - .62 * r / 23) * (prop ? .85 - .45 * prop : 1), air = .40 + .24 * own, u1 = clamp(hit / air), push = power * (1.4 + 2.9 * own) * (1 - Math.exp(-hit * 6.5)); dx = x / Math.max(r, .1) * push; dz = z / Math.max(r, .1) * push; up = power * (1.3 + 2.6 * own) * 4 * u1 * (1 - u1) + .22 * smooth(.4, 1, u1) * (prop ? 0 : 1); if (r + push < 7.4) up -= 4.2 * smooth(7.4, 4.6, r + push) * (1 - Math.exp(-hit * 20)) * u1; over = (prop ? .30 + .75 * hash(k + 8) * power : 1.35 + .5 * own) * ease(hit / (air * .9)) + (u1 >= 1 ? .10 * Math.exp(-(hit - air) * 7) * Math.sin((hit - air) * 22) : 0); }
      const y = this.p.y + up + .8 * smooth(0, .3, u) * (.4 + hash(k + 2)) + (prop ? 0 : .06) * near * Math.abs(Math.sin(age * 31 + k)); if (near < .001 && e < .001 && !flung) continue;
      infall(f, x * (1 - .10 * near) + dx, y, z * (1 - .10 * near) + dz, e, late ? .5 : 1.9 + 1.2 * hash(k + 3), this.p); this.ax.set(z / Math.max(r, .1), 0, -x / Math.max(r, .1)); this.q.premultiply(this.q2.setFromAxisAngle(this.ax, over - (.42 + .12 * prop + .05 * Math.sin(age * 23 + k)) * near * (flung ? .45 : 1))); if (u > 0) this.q.premultiply(this.q2.setFromAxisAngle(this.ax.set(hash(k + 4) - .5, .4, hash(k + 5) - .5).normalize(), (6.5 - 2.5 * prop) * u ** 1.4)); const sz = (1 - smooth(prop ? .40 : .66, prop ? .74 : .95, e)) * (1 - .30 * e); this.s.multiplyScalar(Math.max(.0001, sz)); this.m.compose(this.p, this.q, this.s); this.m.toArray(a, o);
      // Nearer the heart it is drawn out along the fall and thin across it.
      const long = 1 + 1.9 * smooth(.26, .80, e); if (long > 1.02) { const thin = 1 / Math.sqrt(long), t = this.to.subVectors(f.hole, this.p).normalize(); for (let c = 0; c < 12; c += 4) { const j = o + c, d = (a[j]! * t.x + a[j + 1]! * t.y + a[j + 2]! * t.z) * (long - thin); a[j] = a[j]! * thin + t.x * d; a[j + 1] = a[j + 1]! * thin + t.y * d; a[j + 2] = a[j + 2]! * thin + t.z * d; } }
    } m.instanceMatrix.needsUpdate = true; }
  }
  /** Out of the point with the burst: straight to where each stood, in an arc, tumbling, and down on its feet. */
  private thrown(f: HoleFrame, c: number, split: number) {
    const none = (a: Float32Array, o: number) => { for (let k = 0; k < 11; k++) a[o + k] = 0; };
    for (const { m, base, prop } of this.meshes) { const a = m.instanceMatrix.array as Float32Array, id = m.id % 97; for (let i = 0; i < m.count; i++) { const o = i * 16;
      if (base) { if (!prop && c > SHUTS + .3) { base[o + 14]! += 2.6 / 60; if (base[o + 14]! > -9) base[o + 14]! -= 37; } a.set(base.subarray(o, o + 16), o); } const x = a[o + 12]! - f.centre.x, z = a[o + 14]! - f.centre.z; const inside = Swept.holds(x, z); if (prop && !inside) { if (split === 2) none(a, o); continue; }
      const u = alongAxis(x, z), y = acrossAxis(x, z), sd = y < 0 ? -1 : 1, near = Math.abs(y) < 5.6 && u > FAR_END - 1 && u < NEAR_END + 1, beside = !prop || near; /* foes are never in the picture: they ride on their half */ if (split && beside === (split === 1)) { none(a, o); continue; } const k = i * 3.1 + id, slips = false as boolean /* the film let a few foes slip into the wound; here life and death are the rules' */, T1 = slips ? (hash(k + 33) < .55 ? JERK1 : JERK2) + .16 * hash(k + 34) : 99, a1 = c - T1; if (a1 > 1.25) { none(a, o); continue; } if (c > SHUTS + .3) continue;
      const r = Math.hypot(x, z), L = Math.max(.34 + .014 * r + .16 * hash(k + 1), landsAt(r) + .03 - .06 * hash(k)), q = split === 1 || !inside ? 1 : clamp((c - .02 - .06 * hash(k)) / L), e = 1 - (1 - q) ** 2.2, since = Math.max(0, c - .02 - .06 * hash(k) - L), go = split === 1 || c < TORN ? 0 : slipOf(sd, c); let away = 0; if (near && split !== 1 && c > TORN) { const lip = lipAt(u, sd, c); away = Math.max(0, lip + (.9 + .6 * hash(k + 2)) * Math.min(1, lip) - sd * (y - kinkAt(u, c))); }
      if (q >= 1 && !go && !away && since > .8) continue; this.m.fromArray(a, o); this.m.decompose(this.p, this.q, this.s); if (this.s.x < .01) continue; const tx = x + AXIS.dx * go - AXIS.dz * sd * away, tz = z + AXIS.dz * go + AXIS.dx * sd * away, dir = Math.max(r, .1);
      this.p.set(f.centre.x + tx * e, this.p.y + (1.8 + 3.6 * hash(k + 4)) * (1 + r / 18) * (1 - .35 * prop) * 4 * q * (1 - q) + .3 * (1 - e), f.centre.z + tz * e); this.ax.set(z / dir, 0, -x / dir); const turn = (1 - e) * (5 + 5 * hash(k + 5)) + .42 * (1 - .4 * prop) * Math.exp(-since * 3.2) * Math.cos(since * 11) * smooth(.85, 1, q) + .03 * Math.sin(c * 43 + k) * (split === 1 || c > SHUTS ? 0 : 1) * (near ? 1 : 0); this.q.premultiply(this.q2.setFromAxisAngle(this.ax, turn)); this.s.multiplyScalar(Math.max(.0001, smooth(0, .16, q)));
      if (a1 > 0 && split !== 1) { // the ground jerks from under it: it slides over the lip and falls away from the eye, turning, smaller and smaller, until it is a point
        const tip = clamp(a1 / .20), b = Math.max(0, a1 - .14), far = 2 * b + 22 * b * b + 170 * b ** 4, near1 = Math.min(far, 34), inn = 2.3 * tip + 1.4 * b; this.p.x += AXIS.dz * sd * inn; this.p.z -= AXIS.dx * sd * inn; this.to.copy(this.p).sub(this.eye).normalize(); this.to.y -= .10; this.p.addScaledVector(this.to, near1); this.s.multiplyScalar((52 + near1) / (52 + far) * Math.max(.0001, 1 - ease((a1 - 1.05) / .2))); this.q.premultiply(this.q2.setFromAxisAngle(this.ax.set(AXIS.dx, .2, AXIS.dz).normalize(), sd * (.9 * tip + 7 * b))); }
      this.m.compose(this.p, this.q, this.s); this.m.toArray(a, o); }
      m.instanceMatrix.needsUpdate = true; }
  }
}

const w0 = v3(), w1 = v3(), w2 = v3(), at0 = v3();
class Space implements Act {
  private readonly f: HoleFrame; private readonly court: Court; private readonly abyss: Abyss; private readonly sword: SpaceSword; private readonly lens: Lens; private readonly streams: Streams; private readonly stones: Stones; private readonly draft: Draft; private readonly quake: Quake; private readonly mirrors: Mirrors; private readonly blaze: Volume; private readonly rays: Jets; private readonly tide: Streams; private readonly bed: Draft; private readonly beyond: HoleFrame; private readonly flak: Splinters; private readonly far: Jets; private readonly rim: ShockFront; private readonly nova: Nova; private readonly rent: Rent; private readonly paving: Paving; private readonly well: Well; private readonly weld: Weld; private readonly last: Last; private readonly island: Island; private readonly falls: Streams; private readonly ash: Ash; private readonly dust: Swallow; private readonly fallen: Swallow; private readonly settle: Dust; /** Dust under the slabs of the last wave as they come down. */ private readonly puffs: Dust; private readonly drawn: Splinters; private readonly fold: Swept; private readonly arrival: Shatter; private seen = false; private readonly eyeIn = v3(); private folded = false; private split = 0; private readonly mid = v3(); private readonly along = v3(); readonly loaded: Promise<void>; private readonly shadows: Shadows; private readonly taken = new Taken();
  private readonly root = new THREE.Group(); private readonly hero = v3(); private readonly foe = v3(); private readonly from = v3(); private readonly lampAt = v3(); private readonly under = v3(); private readonly stood = v3(); private placed = false; private shot = false; private raised = false; private marks: THREE.Object3D[] = []; private orders: [THREE.Object3D, number][] = []; private readonly struck = new Set<number>();
  private readonly picture?: HalfFire;
  private readonly volume;
  get apart() { return this.picture?.scenes ?? []; }
  constructor(private readonly s: Stage, split = true) {
    const { tone } = s, P = this.root; P.name = "space-world"; s.g.parent!.add(P); this.f = holeFrame(tone.time, tone.grain);
    this.mirrors = new Mirrors(P, this.f, s.base, s.upload); this.loaded = this.mirrors.loaded; this.court = new Court(P, this.f, this.direct);  this.abyss = new Abyss(P, this.f, this.court.outline, this.mirrors.u.uClouds, this.mirrors.u.uGalaxy); this.ash = new Ash(P, this.f, this.mirrors.u.uClouds!);
    this.mirrors.u.uPrint = this.court.u.uPrint!;
    // The two great blasts, in layers: a white heart seen through the clefts of a blue-white shell, dark matter between them, rose where it thins out. `uLick` is the hollow that eats it from the middle.
    this.blaze = new Volume(P, s.kit, BALL.replace("return d;", "return max(d, uLick - length(o * vec3(1., 1.5, 1.)));"), /* glsl */`
      vec3 o1 = (p - uC - vec3(0., uH * .20, 0.)) * vec3(1., 1.35, 1.); vec3 rd0 = normalize(p - cameraPosition); float rr = mix(length(o1), length(cross(p - uC - vec3(0., uH * .30, 0.), rd0)), .72) / (uR * .50 * uGrow), heart = exp(-rr * rr * 13.), shell = exp(-pow((rr - .42) / .27, 2.)), rim = smoothstep(.72, 1.08, rr + .16 * (soft - .5)), fil = pow(crease, 3.), cl = crease * crease;
      e = vec3(3.6, 3.7, 4.6) * heart * (.25 + 1.1 * cl + .25 * soft) * uHot * 1.35 + mix(vec3(.16, .20, 1.45), vec3(1.25, 1.55, 3.3), fil) * shell * (.05 + 1.15 * cl) * uHot + vec3(.17, .05, .85) * (.05 + .62 * cl) * (1. - heart) * (.35 + .65 * uHot) + vec3(2.1, .30, .80) * rim * (.03 + 1.0 * cl) * (.30 + .70 * uHot);
      s = mix(vec3(.012, .005, .050), mix(vec3(.30, .26, 1.05), vec3(.62, .18, .52), rim), sun * sun) * (.05 + .55 * sun); k = mix(1.25, .30, smoothstep(.15, .8, crease)) * mix(.55, 1., smoothstep(.15, .6, rr));`, 13, s.reduced ? 28 : 44, BALL_VERTEX); this.blaze.u.uTall!.value = .78; this.blaze.u.uRise!.value = 1.2;
    if (split && s.page?.view) {
      this.picture = new HalfFire(P, s.page.view.eye, [13, 13]);
      this.picture.scenes[0].add(this.blaze.mesh);
      this.volume = splitSmoke(this.picture.scenes[0], this.blaze.mesh, "uStep", split);
    }
    // The whole court runs to the gathering sword: broad soft bands from every side, dust under them.
    this.beyond = holeFrame(tone.time, tone.grain); this.beyond.u.uEnd!.value = .45; this.tide = new Streams(P, this.beyond, s.n(42), s.n(28), 4); this.tide.u.uTurn!.value = 0; { const m = this.tide.mesh.material, put = (a: string, b: string) => { if (!(m.fragmentShader + m.vertexShader).includes(a)) throw new Error("element-space: streams moved: " + a); m.fragmentShader = m.fragmentShader.replace(a, b); m.vertexShader = m.vertexShader.replace(a, b); };
      // Here they are broad and soft, strongest half way over the court; at the sword they have thinned out, so the pages of night stay clear.
      m.depthTest = false; put("(.05 + 1.05 * vE * vE)", "(.34 + .70 * vE) * (1. - smoothstep(.70, .90, vE)) * (.40 + 1.05 * pow(.5 + .5 * sin(6.2832 * (vE * 1.55 - uPhase * 1.15 + vK * 7.)), 1.6))"); put("float t = k * smoothstep(.26, .85, n.g * .55 + m.r * .55 + .25 * k);", "float t = k * k * smoothstep(.16, 1.0, n.g * .55 + m.r * .55 + .30 * k);"); put("vec3(1.05, .36, .72), vec3(.62, .56, 1.45), smoothstep(.45, .85, vE)", "vec3(.86, .34, .86), vec3(.62, .56, 1.45), smoothstep(.16, .52, vE)"); put("vec3(.30, .040, .17), vec3(.07, .028, .36), smoothstep(.15, .62, vE)", "vec3(.22, .040, .20), vec3(.07, .028, .36), smoothstep(.08, .40, vE)"); put("vec3 rest = vec3(cos(a0) * iA.x * uTight, iA.z, sin(a0) * iA.x * .82 * uTight)", "vec3 rest = vec3(cos(a0) * iA.x * 1.40, iA.z + 1.1 * fract(iA.w * 5.3), sin(a0) * iA.x * 1.1)"); put("(.05 + .95 * vE * vE)", "(.10 + .50 * vE) * (1. - smoothstep(.74, .97, vE))"); put("y * .55 + vK), 1.)", "y * .26 + vK), 2.)"); put("y * 1.3 + vK * 3.), 1.)", "y * .50 + vK * 3.), 1.5)"); put("float w0 = iB.x *", "float w0 = iB.x * mix(1., 1.9, step(iB.w, 0.)) *"); put("smoothstep(.0, .50, q)", "smoothstep(.0, .20, q)"); put("a0 = iA.y + .75 * u", "a0 = iA.y + .10 * sin(iA.w * 40.)"); put("- uTime * .22 + vK * 5.", "- uPhase * .55 + vK * 5."); put("- uTime * .46,", "- uPhase * 1.1,"); put("(.35 + .85 * q) * (1. - .5 * smoothstep(.80, 1., q))", "(.26 + 1.35 * q * q) * (1. - .45 * smoothstep(.72, .92, q))"); } this.bed = new Draft(P, this.beyond, 3.2, 27, 3); this.bed.mesh.material.fragmentShader = this.bed.mesh.material.fragmentShader.replace("a = vP.x - .10 * l", "a = vP.x");
    this.nova = new Nova(P, this.f, this.mirrors.u.uClouds!, this.mirrors.u.uGalaxy!);  this.fold = new Swept(P, this.f, this.mirrors.u.uClouds!, this.mirrors.u.uGalaxy!, this.direct, s.page?.floor?.swept); this.arrival = new Shatter(P, s.frame.pass.scene, this.f, this.mirrors.u.uClouds!, this.fold.u.uPicture!, this.fold.u.uVP!); this.rent = new Rent(P, this.f, this.mirrors.u.uClouds!, this.mirrors.u.uGalaxy!, this.court, this.fold.u.uPicture!, this.fold.u.uVP!, this.fold.u.uLand!); this.island = new Island(P, this.f, this.fold.u.uPicture!, this.fold.u.uVP!); this.far = new Jets(P); this.rim = new ShockFront(P, s.frame.pass.scene); bindTone(tone, [this.far.mesh, this.rim.mesh]); this.rim.warp.material.uniforms.uTime = tone.time; this.rim.warp.material.uniforms.uNoise = tone.grain;
    // The tear swallows what the blow has left: dust that hangs over the court, broken pieces that lie on it.
    this.paving = new Paving(P, this.f, this.court); this.well = new Well(P, this.f, s.n(340)); this.weld = new Weld(P, this.f, s.n(300)); this.last = new Last(P, s.n(72), BLAST);
    // Dust where a piece strikes the court, and where the halves grind together, step after step.
    this.settle = new Dust(P, this.f, [...this.paving.touches, ...STEPS_IN.flatMap((T, i) => [-1, 1].map(w => { const u = w * (holds(T + .12) - .4 * (i % 2)); return { x: AXIS.dx * u, z: AXIS.dz * u, T: T + .10, r: .75 }; })), { x: 0, z: 0, T: SHUTS, r: 1.1 }], 4);
    // Broken stone the cut drags over the paving and swallows. iA: x, z, height, seed · iB: when it lets go, how long, where on the cut, size.
    this.drawn = new Splinters(P, this.f, s.n(64), { uMid: { value: this.mid }, uAlong: { value: this.along }, uC: { value: -1 }, uDrop: { value: 9 } }, SWALLOW + "\n", /* glsl */ `
        vec3 to; float e = swallow(iA, iB, uC, c, to), since = uC - iB.x + .16; if (since > 0. && e < 1.) { pull = to; out1 = 1.8 * sin(3.14159 * min(1., e * 1.1)); size = iB.w * smoothstep(0., .14, since) * (1. - smoothstep(.55, 1., e)); spin = iA.w * 30. + 22. * e * (.5 + iA.w); hot = .9 * e; }`, 7); asStone(this.drawn);
    this.fallen = new Swallow(P, s.n(420), this.f.centre, v3()); this.fallen.u.uThin!.value = 0; this.dust = new Swallow(P, s.n(600), this.mid, this.along); this.dust.u.uDrop!.value = 9;
    // Dark pieces blown out through the fire, before it to the eye. iA: bearing, reach, height, seed · iB: delay, size, –, seed
    this.flak = new Splinters(P, this.f, s.n(34), { uAt: { value: this.f.centre }, uBack: { value: -1 }, uBig: { value: 1 } }, "uniform vec3 uAt; uniform float uBack, uBig;\n", /* glsl */ `
        float b = uBack - iB.x, L = (.42 + .30 * iA.w); if (b > 0. && b < L) { float go = 1. - exp(-b * (3.4 + 2. * iA.w)); vec3 dir = vec3(cos(iA.x), 0., sin(iA.x) * .86); c = uAt + dir * iA.y * uBig * go + vec3(0., .8 + iA.z * go - 5. * b * b, 0.); pull = normalize(dir * iA.y + vec3(0., iA.z * .4, 0.)); out1 = 1.6 * exp(-b * 6.); size = iB.y * (.8 + .4 * uBig) * smoothstep(2.2, 5.2, distance(c.xz, uAt.xz)) * (1. - smoothstep(L * .7, L, b)); spin = iB.w * 9. + b * (6. + 9. * iA.w); hot = .5 * exp(-b * 5.); }`, 26); { const m = this.flak.mesh.material; m.fragmentShader = m.fragmentShader.replace("lip * (.35 + vHot)", "lip * (.10 + .55 * vHot) * smoothstep(.35, .7, cloud + .2)").replace("vec3(.16, .06, .72) * cloud * cloud", "vec3(.05, .015, .20) * cloud * cloud").replace("vec3(1.2, 1.05, 2.0) * sheen", "vec3(.42, .30, .85) * sheen * sheen"); m.fragmentShader = m.fragmentShader.replace("vec3(1.2, 1.1, 1.9) * st", "vec3(.5, .45, .9) * st * .15"); m.transparent = true; }
    this.rays = new Jets(P); bindTone(tone, [this.rays.mesh]); this.stones = new Stones(P, this.f, s.n(190)); this.streams = new Streams(P, this.f, s.n(60), s.n(36), 20); { const m = this.streams.mesh.material, wind = "a0 = iA.y + .75 * u"; if (!m.vertexShader.includes(wind)) throw new Error("element-space: streams moved"); m.depthTest = false; m.vertexShader = m.vertexShader.replace(wind, wind + " + uPhase * .62"); }
    // When the pull has outgrown the turn the same light falls straight in.
    this.falls = new Streams(P, this.f, s.n(60), s.n(36), 20); this.falls.mesh.material.depthTest = false; this.falls.u.uTurn!.value = .42; this.lens = new Lens(s.frame.pass.scene, this.f); this.draft = new Draft(P, this.f, 4.6, 21, 10); this.sword = new SpaceSword(P, s, this.f); this.quake = new Quake(P, this.f, this.court, STEPS, HUSH, this.sword.hub, quakeOrigin(), s.page?.floor?.quake); this.shadows = new Shadows(P); this.puffs = new Dust(P, { ...this.f, centre: this.quake.at }, this.quake.falls, 3);
    // The picture is bent much harder here than anywhere else: its colours must not part so far. Violet light stays violet in the blur (that line guards gold).
    const post = s.frame.pass.material, grey = "c = mix(c, vec3(dot(c, vec3(.3, .6, .1))) * vec3(1.06, 1., .9), .8 * smoothstep(-.1, .06, (min(c.r, c.b) - c.g) / max(c.r, .02)));"; if (!post.fragmentShader.includes(grey)) throw new Error("element-space: the refraction shader moved"); post.fragmentShader = post.fragmentShader.replace("vUv + w * .9)", "vUv + w * .995)").replace("vUv + w * 1.12)", "vUv + w * 1.006)").replace(grey, "");
    // The pass keeps hot light where it stands and bends only the set round it; over the bending court that cut every bright dot and edge in two. Only the hole needs it.
    const smear = "vec3 q = texture2D(tDiffuse, vUv + w + d * k).rgb;"; if (!post.fragmentShader.includes(smear)) throw new Error("element-space: the blur moved"); post.fragmentShader = post.fragmentShader.replace(smear, "vec3 q = clamp(texture2D(tDiffuse, vUv + w + d * k).rgb, 0., 60.);"); // one broken pixel would be drawn out into a black streak
    const broken = "if (!(c.r + c.g + c.b < 1e4)) c = vec3(0.);"; if (!post.fragmentShader.includes(broken)) throw new Error("element-space: the guard moved"); post.fragmentShader = post.fragmentShader.replace(broken, "if (!(c.r + c.g + c.b < 1e4)) c = clamp(texture2D(tDiffuse, vUv + w + uTexel * vec2(5., 3.)).rgb, 0., 5.);"); // … and a black dot where it stands
    const speck = "step(.72, h) * smoothstep(r,", many = "r = size * (.30 + 1.25 * h2 * h2 * h2)"; if (!post.fragmentShader.includes(speck) || !post.fragmentShader.includes(many)) throw new Error("element-space: the air moved"); post.fragmentShader = post.fragmentShader.replace(speck, "step(.90, h) * smoothstep(r,").replace(many, "r = size * (.16 + 1.9 * h2 * h2 * h2 * h2)"); // a few, most of them tiny: many of one size read as snow
    const keep = "1. - .88 * smoothstep(.4, 1.1"; if (!post.fragmentShader.includes(keep)) throw new Error("element-space: the refraction shader moved"); post.fragmentShader = "uniform float uKeep;\n" + post.fragmentShader.replace(keep, "1. - uKeep * smoothstep(.4, 1.1"); post.uniforms.uKeep = this.keep;
  }
  /** The frame is drawn straight to the canvas (Low): the photographs hold what the screen shows, so the lamps go down on them by the screen's curve. */
  private readonly direct = () => this.s.page?.view?.direct() === true; private lamps(k: number) { return this.direct() ? k ** .82 : k; }
  readonly early = EARLY; readonly thrust = { hush: HUSHES, loosed: LOOSED, flight: FLIGHT, still: STILL, hastens }; readonly ahead = REACHES; readonly beside = HERE; readonly high = UPON;
  arrive(t: number, m: Moment) {
    this.arrival.pose(t, m, this.s.place.toLocal(this.s.eye.getWorldPosition(this.eyeIn))); const r = riseAt(t); if (r <= 0) return;
    // It never only hangs there: it grows with its power, and with every beat it presses deeper down its own line, a step and a little back, the last the deepest.
    const press = (T: number, far: number) => { const q = t - T; return q <= 0 ? 0 : far * (ease(q / .13) + .30 * Math.exp(-q * 6) * Math.sin(Math.min(Math.PI, q * 14))); }; m.pulse = beatsAt(t); m.L *= 1 + .075 * r; m.p.addScaledVector(m.d, .30 * r + press(STEPS[1], .50) + press(STEPS[2], .95)); const x = drawnAt(t), calm = 1 - stillAt(t); m.p.x += .035 * r * calm * Math.sin(t * 47); m.p.y += .028 * r * calm * Math.sin(t * 61 + 1);
    // Drawn back along its own line, fast at first, then held: the arm before the blow (the stage's own slow step back is taken out).
    if (x > 0) m.p.addScaledVector(m.d, BACK / NEAR * x * x * x * (x * (x * 6 - 15) + 10) - DRAWN * out4(x / .66));
  }
  dress() { this.sword.dress(); }
  plan(s: Stage) {
    this.sword.plan(s.seed); s.spray(2.08, 320, { v: [12, 52], up: [1, 12], life: [.26, .80], size: [.022, .085], heat: [.66, 1], g: 9, drag: 2.6, curl: .7, stretch: .75, y: .4, seed: 3 });
    this.rays.plan(); for (let i = 0; i < 16; i++) { const a = (i + .75 * (hash(s.seed + i * 3.9) - .5)) * TAU / 16, h = hash(s.seed * 1.9 + i * 4.7); this.rays.add(w0.set(Math.cos(a), .08 + .5 * h * h, Math.sin(a) * .88).normalize(), 12 + 8.5 * hash(i * 2.3 + s.seed), 1.6 + 6.5 * h, 1.7 + 1.5 * hash(i * 5.9 + s.seed), .05 * hash(i + 4), i * .83 + s.seed); }
    for (let i = 0; i < this.flak.n; i++) { const h = (k: number) => hash(s.seed * 3.7 + i * 2.03 + k * 1.19); this.flak.put(i, [(i + h(0)) / this.flak.n * TAU * 5, 5 + 13 * h(1), 1 + 9 * h(2) ** 1.5, h(3)], [.10 * h(4), .42 + 1.35 * h(5) ** 2.2, 0, h(6)]); } this.flak.done();
    const fly = (h: (k: number) => number, r: number): [number, number] => { const q = h(9); return [STEPS_IN[Math.floor(q ** 1.25 * 5)]! + (.02 + .14 * clamp(r / 19)) * (.4 + .6 * h(3)) + .10 * h(4), .36 + .22 * h(5)]; };
    for (let i = 0; i < this.drawn.n; i++) { const h = (k: number) => hash(s.seed * 6.1 + i * 2.37 + k * 1.43), u = -11 + 22 * h(0), y = (h(1) > .5 ? 1 : -1) * (4.5 + 7 * h(2)), x = AXIS.dx * u - AXIS.dz * y, z = AXIS.dz * u + AXIS.dx * y; this.drawn.put(i, [x, Math.min(z, 11.0), .10, h(3)], [1.30 + 1.10 * h(4), .32 + .18 * h(5), THREE.MathUtils.clamp((u - 1 + 2 * (h(6) - .5)) / 11, -1, 1), .26 + .52 * h(7) ** 2]); } this.drawn.done();
    // What is left of the stars runs into the point while all is dark.
    for (let i = 0; i < this.fallen.n; i++) { const h = (k: number) => hash(s.seed * 7.7 + i * 1.87 + k * 1.23), a = TAU * h(0), r = 2.5 + 15 * Math.sqrt(h(1)), T = .16 + .40 * h(2); this.fallen.put(i, [Math.cos(a) * r, Math.sin(a) * r * .7, .3 + 3.4 * h(3) ** 1.6, h(4)], [T, Math.min(.36, .78 - T) * (.7 + .3 * h(5)), 0, .016 + .085 * h(6) ** 3]); } this.fallen.done();
    for (let i = 0; i < this.dust.n; i++) { const h = (k: number) => hash(s.seed * 4.3 + i * 1.77 + k * 1.29), a = TAU * h(0), r = 1.5 + 17.5 * Math.sqrt(h(1)), x = Math.cos(a) * r, z = Math.sin(a) * r * (Math.sin(a) > 0 ? .72 : .62), [t0, life] = fly(h, r); this.dust.put(i, [x, z, .2 + 5.5 * h(2) ** 1.5, h(6)], [t0, Math.min(life, SHUTS - .08 - t0), THREE.MathUtils.clamp((alongAxis(x, z) - 1) / 11 + .3 * (h(7) - .5), -.95, .95) * Math.min(1, .8 * holds(t0 + .5) / 11), .014 + .080 * h(8) ** 3.2]); } this.dust.done();
    s.linger(2.08 + BLAST + SHUTS, .16, 90, { r: 7, y: .4, rise: [.9, 3.0], life: [.22, .36], size: [.014, .100], heat: [.62, .98], curl: .7, g: -.2, seed: 23 });
    // The greatest blow throws light to the edges of the court; then star dust sinks over all of it.
    this.far.plan(); for (let i = 0; i < 12; i++) { const a = (i + .7 * (hash(s.seed + i * 6.1) - .5)) * TAU / 12, h = hash(s.seed * 2.7 + i * 3.1); this.far.add(w0.set(Math.cos(a), .05 + .20 * h * h, Math.sin(a) * .80).normalize(), 17 + 9 * hash(i * 1.7 + s.seed), 1.2 + 4.5 * h, 2.6 + 2.0 * hash(i * 4.3 + s.seed), .04 * hash(i + 2), i * 1.21 + s.seed); }
    s.spray(2.08 + BLAST, 330, { v: [14, 62], up: [2, 20], life: [.35, .85], size: [.026, .110], heat: [.60, 1], g: 6, drag: 2.0, curl: 1, stretch: .6, y: .4, seed: 9 }); s.linger(2.08 + BLAST + .22, .42, 88, { r: 17, y: 8, rise: [-4.6, -1.8], life: [.8, 1.3], size: [.014, .150], heat: [.70, 1], curl: .7, g: .5, seed: 13 });
  }
  readonly solo: Solo = {
    last: END, kick: .50, plain: true, quiet: true,
    start: (s, h, foe, hero) => { this.folded = false; this.split = 0; if (h.view) this.fold.ready(h.view.renderer); this.hero.copy(hero); this.shot = this.raised = this.seen = this.placed = false; h.camera.getWorldPosition(this.rent.eye); this.taken.eye.copy(this.rent.eye); this.struck.clear(); this.foe.copy(foe); this.f.centre.set(foe.x, 0, foe.z); aimHole(this.f, h.camera, this.f.centre, 1.04, -.30); this.taken.start(h); this.quake.at.set(hero.x + HERE[0], 0, hero.z + HERE[1]); this.lampAt.copy(this.quake.at).setY(UPON); this.taken.near.copy(this.quake.at); this.beyond.centre.copy(this.quake.at); this.beyond.hole.copy(this.lampAt); this.beyond.e1.set(1, 0, 0); this.beyond.e2.set(0, 0, 1); for (const u of [this.tide.u, this.bed.u]) (u.uHero!.value as THREE.Vector3).copy(hero); (this.streams.u.uHero!.value as THREE.Vector3).copy(hero); (this.falls.u.uHero!.value as THREE.Vector3).copy(hero); this.orders = []; for (const g of [...(h.view?.actors() ?? []), ...(h.view?.props() ?? [])]) g.traverse(o => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !Array.isArray(m) && !m.transparent) { this.orders.push([o, o.renderOrder]); } }); void s; },
    step: (t, age, s, h) => {
      if (age < -5) { this.taken.stop(); for (const o of this.marks) o.visible = true; this.marks = []; for (const [o, n] of this.orders) o.renderOrder = n; this.orders = []; s.frame.pass.material.uniforms.uDim!.value = 1; return; }
      const view = h.view;
      // Only plates lit again by the shards need daylight. The fold at
      // FOLD_AT below records the already shaded, broken court as it is.
      if (!this.seen && age < 0 && view) {
        this.seen = true;
        h.withDaylight(() => this.fold.take(view, h.camera, [...this.root.children, s.g], []));
      }
      if (!this.shot && t > -.44 && view) {
        this.shot = true; this.sword.shine(this.foe, 0, 0);
        h.withDaylight(() => this.court.take(view, h.camera, [s.g.parent!.parent, ...view.actors(), ...view.props()]));
        for (const [o] of this.orders) o.renderOrder = 6;
      }
      if (age >= 0 && !this.raised) { this.raised = true; }
      this.keep.value = 0; this.taken.begin(); this.taken.disc(!this.shot);
      // The hero steps aside from blows: his ground goes with him, softly, and the wound keeps clear of it.
      { const now = h.caster(this.stood), k = this.placed ? .18 : 1; this.placed = true; this.hero.lerp(now.setY(0), k); const x = this.hero.x - this.f.centre.x, z = this.hero.z - this.f.centre.z; isleStands.value.set(x, z); standing.u = alongAxis(x, z); standing.y = acrossAxis(x, z); (this.quake.u.uCalm!.value as THREE.Vector2).set(this.hero.x - this.quake.at.x - .61, this.hero.z - this.quake.at.z - 1.2); if (h.view && (this.folded || age >= FOLD_AT - .1) && age < BLAST + ISLE_LANDS) this.fold.stands(h.view.renderer);
        for (const u of [this.tide.u, this.bed.u, this.streams.u, this.falls.u]) (u.uHero!.value as THREE.Vector3).copy(this.hero); }
      // The floor under the sword's light is lit as if its own lamps were up.
      s.frame.pass.material.uniforms.uDim!.value = Math.max(.10, this.solo.dim(t, age));
      // The court, the plants, the stones and the foes answer the sword.
      this.shadows.begin(age >= 0); if (age < 0) { const hold = t < GATHER ? ease(t / .5) : 1 - ease((t - GATHER) / .12); this.taken.feel(t, this.lampAt, hold, this.shadows, hold * (.35 + .65 * clamp(t / 1.2))); this.shadows.cast(this.hero.x, this.hero.z, 1.7, .5, this.lampAt, hold); } else if (s.struck < .22) { const k = 1.7 * fade(s.struck, .07, .15), lamp = this.under.copy(this.f.centre).setY(1.7); this.taken.shade(lamp, this.shadows, k); this.shadows.cast(this.hero.x, this.hero.z, 1.7, .5, lamp, k); } this.shadows.end();
      // From the first beat until it is swept in, the broken slabs are the floor of the court.
      if (this.shot && !this.folded) { const p = STEPS.reduce((k, b, i) => k + (t > b ? [.55, .12, 1.0][i]! * Math.exp(-(t - b) * [3.2, 1.3, 1.5][i]!) : 0), 0), r = riseAt(Math.min(t, HUSH)); const breath = t < GATHER ? 1 - .74 * stillAt(t) : 1; this.quake.set(t, t - GATHER, this.lamps(this.solo.dim(t, age)), (.40 + .12 * clamp(t / HUSH) + 1.55 * r + 1.1 * p) * .50 * breath, this.strain(age), age < 0 ? 0 : ease((age - .10) / .58) * (.7 + .6 * this.strain(age)), (age < 0 ? 1.12 * r ** .6 * (t < GATHER ? 1 : 1.08) + .30 * p * r : (1.25 + .75 * ease(age / .7)) * (.38 + .62 * smooth(.16, .66, age)) * (1 - ease((age - .75) / .75))) * breath, age < 0 ? -1 : Math.max(0, s.since), age < 0 ? 0 : 1.45 * fade(s.struck, .04, .20)); } else this.quake.hide(); this.puffs.show(this.shot && !this.folded && t > STEPS[2] ? t : -1, .30 + .9 * this.solo.dim(t, age));
      if (age >= 0) { const c = age - BLAST, foes: THREE.Object3D[] = h.view?.foes() ?? [], hero = (h.view?.actors() ?? []).filter(o => !foes.includes(o));
        // The halves of the court carry a photograph with the lamps up: first of the bare floor, while things are still in the air; once they have landed, of the scene as it stands.
        if (view) {
          if (c >= 0 && c < SHUTS && !this.split) { this.split = 1; const cu = this.court.u; this.fold.borrow(cu.uPrint!.value as THREE.Texture, cu.uVP!.value as THREE.Matrix4); }
          if (c >= 1.46 && c < SHUTS && this.split === 1) {
            this.split = 2; this.taken.step(this.f, age, 0, 1);
            h.withDaylight(() => this.fold.take(view, h.camera, [...this.root.children, s.g, ...hero], []));
          }
          if (c >= SHUTS + .02) this.split = 0;
        }
        this.taken.step(this.f, age, this.strain(age), this.split === 2 ? 2 : 0, s.since);
        // The bare floor as it lies now, bent and torn, is what is swept in; what stood on it goes on its own.
        if (!this.folded && age >= FOLD_AT && c < 0 && h.view) { this.folded = true; this.abyss.u.uR!.value = 0; this.abyss.u.uDark!.value = 1; this.fold.take(h.view, h.camera, [...this.root.children.filter(o => ![this.court.mesh, this.abyss.mesh, this.quake.pit, this.quake.slabs, this.rent.sky, this.rent.face].includes(o as never)), s.g, ...hero, ...foes, ...h.view.props()], [this.court.mesh, this.abyss.mesh, this.quake.pit, this.quake.slabs, this.rent.sky, this.rent.face]); this.quake.hide(); }
        if (c > 0 && c < .8) this.throw(c, h, 23); }
    },
    // Down hard while the sword gathers; half up for the breaking; out as the heart closes; slowly home.
    dim: (t, age) => age < 0 ? 1 - .80 * ease((t + EARLY) / .24) + .12 * STEPS.reduce((k, b, i) => k + (t > b ? [.5, .30, 1.0][i]! * Math.exp(-(t - b) * [5, 4, 2.2][i]!) : 0), 0) + .13 * riseAt(t) - .20 * smooth(.05, .72, drawnAt(t)) : age < BLAST ? .15 + .20 * fade(this.s.struck, .05, .24) + .27 * smooth(.02, .70, age) - .10 * smooth(1.2, FOLDS, age) - .10 * smooth(HELD - .3, HELD + .1, age) : this.after(age - BLAST),
    air: (t, age) => { const c = age - BLAST; return age < 0 ? [.26 * ease(t / 1.6), .10, 0, 0] : c < 0 ? [.26 + .52 * this.strain(age), .12, 0, 0] : [.9 * fade(c, .7, 1.2), .75 * Math.exp(-c * 2.2), 1.3 * (1 - Math.exp(-c * 3.4)), fade(c, .3, .8)]; },
  };
  /** What is slow only the first time is done here, not on the frame of the fold or the tear: room for both pictures, and the first runs of the two shapes that are worked out on the processor (20-40 ms unwarmed, 3 ms after). */
  warm(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, eye: THREE.PerspectiveCamera) { this.picture?.hook(scene); this.picture?.warm(renderer); const own = [this.fold.sheet, this.fold.eye, this.rent.halves, this.rent.face]; this.quake.pick(true); this.fold.take({ renderer, scene, eye }, camera, own, [this.court.mesh, this.abyss.mesh, this.quake.pit, this.quake.slabs]); this.quake.pick(false); this.court.take({ renderer, scene, eye }, camera, [...this.root.children, this.s.g.parent!.parent]); /* hidden as it is after the cast: with fewer lamps every lit material needs its own version */ for (let i = 0; i < 6; i++) { this.rent.shape(.5 + .3 * i, this.hero, 0, 1); } this.fold.hide(); this.rent.show(false); }
  /** The court's own light after the burst: up with it, then low, so that the wound lights it; whole again as it closes. */
  private after(c: number) { return .08 + .52 * ease(c / .05) - .34 * smooth(.22, 1.50, c) + .10 * smooth(CLOSES - .4, CLOSES + .6, c) + .64 * smooth(CLOSES + .5, SHUTS + .40, c); }
  /** How hard the hole draws: from the stab on, always harder, until all is in. */
  private strain(age: number) { return age < 0 ? 0 : .10 * ease((age - .10) / .3) + .90 * clamp((age - .10) / (FOLDS - .1)) ** 1.8; }
  /** Thrown back over the court, nearest first. */
  private throw(back: number, h: GatherHost, R = 15) {
    const f = h.targets, c = this.f.centre; for (let i = 0; i < f.size; i++) { if (this.struck.has(i) || !f.alive(i)) continue; const x = f.x(i) - c.x, z = f.z(i) - c.z, r = Math.hypot(x, z); if (r > R || back < (R > 15 ? .04 : .16) + .016 * r) continue; this.struck.add(i); const q = 1 / Math.max(r, .4), power = 1 - .4 * r / R; h.blow(i, x * q, z * q, power, this.s.look.foe); if (r < 12) h.blow(i, x * q, z * q, 1, this.s.look.foe); if (r < 10) h.launch(i, x * q, z * q); else h.knock(i, x * q, z * q, 2.2 * power); }
  }
  charge(m: Moment) {
    const s = this.s, t = m.t, at = s.place.toWorld(w0.set(s.at.x, UPON / NEAR, s.at.z)).addScaledVector(s.aim, -.6); this.sword.charge(m, null, riseAt(t)); this.from.copy(this.sword.loosed); this.arrival.show(t, at, s.eye, this.sword.butt, this.sword.tip, s.gain, 1, m.pulse); this.arrives(m, at); this.bloom(m); this.court2(t);
  }
  /** What goes with the arrival: the blow that cracks the air, the light behind the burst, the far point that comes, and, as the sword stops, a ring of pressed air that bends the picture. */
  private arrives(m: Moment, at: THREE.Vector3) {
    const s = this.s, t = m.t, G = s.gain, mid = s.place.toLocal(w1.copy(at)).clone(); { const a = t + EARLY; if (a < .16) { s.flares.add(1, mid, 1.1, 1.3 * fade(a, .02, .12) * G, 1, s.seed); s.flares.add(2, mid, 9, .5 * fade(a, .02, .10) * G, .02); } }
    { const a = t - BURSTS; if (a > -.02 && a < .3) { s.flares.add(0, mid, 6, .08 * fade(a, .02, .10) * G); s.flares.add(1, mid, 2.6, .8 * fade(a, .02, .10) * G, 1, s.seed + 3); if (!s.reduced) s.frame.jolt(t + 5, 9 * Math.exp(-Math.max(0, a) * 12)); } }
    if (t > COMES - .06 && t < STANDS) { const far = beyondAt(t), g = ease((t - COMES + .06) / .08); s.flares.add(1, m.p, .9 + .9 / (1 + far), 1.1 * g * clamp(far / 2) * G, 1, s.seed + 5); s.flares.add(2, m.p, 5, .55 * g * clamp(far / 4) * G, .02); }
    { const a = t - STANDS + .015; if (a > 0 && a < .42) { const q = a / .42, n = w2.copy(this.arrival.near).normalize(); s.flares.add(1, s.place.toLocal(w0.copy(this.sword.tip)), 2.0, 1.1 * fade(a, .02, .16) * G, 1, s.seed + 7); this.rim.set(w1.copy(this.sword.hub), n, { r: 1.2 + 13.5 * (1 - (1 - q) ** 2.6), l: 1.6 * fade(q, .3, .7), bow: .9, tear: .15 + .85 * ease((q - .1) / .85), gain: .34 * G * fade(q, .25, .6), heat: .8, shell: 3.4, bend: s.reduced ? 0 : .034 * smooth(.10, .30, q) * fade(q, .4, .6), lens: true, seed: s.seed + 21, wild: 1.8 }); if (!s.reduced) s.frame.jolt(t + 5, 20 * Math.exp(-a * 11)); } else this.rim.hide(); }
    s.frame.lamp(1, mid, mid, 5, 2.4 * ease((t + EARLY) / .1) * (1 - ease((t - .40) / .3)) * G);
  }
  /** The court's own part in the gathering: with every beat the pull is thrown back and comes again, harder; bands and dust run in from its edges, and its paving bends to the steel. */
  private court2(t: number) {
    const k = clamp(t / HUSH), G = this.s.gain; let out = 0, draw = 0; STEPS.forEach((b, i) => { const q = t - b, a = .5 + .25 * i; if (q > 0) { out += a * Math.sin(Math.min(q * 11, Math.PI)); draw += a * Math.sin(clamp((q - .18) / .46) * Math.PI); } }); const rest = 1 - ease((t - HUSH) / .10), ph = .75 * t + .42 * t * t;
    this.beyond.hole.copy(this.sword.hub); this.tide.set(ph, ease(t / .9) * (.55 + .45 * k), 0, (.26 + .34 * k + 1.15 * draw) * (1 - .70 * Math.min(1, out)) * ease((t - .50) / .5) * rest * G * .12); this.bed.set(.8 * ph, (.35 + .45 * k + .45 * draw) * ease(t / .6) * rest, this.hero);
    if (!this.s.reduced) this.lens.set(this.sword.hub, this.s.eye, .30 * (.010 + .034 * k * k + .042 * draw - .044 * out) * ease((t - STANDS) / .4) * (.35 + .65 * rest), .006 + .010 * k + .010 * draw, .30 + .06 * k, .14 + .16 * draw, this.hero, .24);
  }
  /** Four frames: the whole way in one straight line, the picture itself drawn into it. */
  travel(m: Moment, k: number, s: Stage) {
    this.sword.travel(m, k); const tip = s.steel.toWorld(this.point.copy(m.tip)), cu = this.court.u; cu.uDim!.value = this.lamps(Math.max(.12, this.solo.dim(GATHER, (k - 1) * FLIGHT))); this.fold.borrow(cu.uPrint!.value as THREE.Texture, cu.uVP!.value as THREE.Matrix4); this.rent.show(false);
    this.sword.spear(k * FLIGHT, -1, tip, this.foe); if (s.reduced) return; this.lens.set(tip, s.eye, -.030 * k, 0, .10, 0); s.frame.blur(this.local(this.f.centre, 1.0), .10 + .16 * k); this.shove(-9 * k);
  }
  private readonly point = v3();
  /** The whole picture is pushed along the thrust, as it lies on the screen (px of a picture 1920 wide). */
  private shove(px: number, side = 0) { const s = this.s, c = s.eye, a = w0.copy(this.f.centre).project(c), ax = a.x, ay = a.y, b = w0.copy(this.f.centre).addScaledVector(s.aim, -5).project(c); let x = (ax - b.x) * c.aspect, y = ay - b.y; const l = Math.hypot(x, y) || 1; x /= l; y /= l; (s.frame.pass.material.uniforms.uShake!.value as THREE.Vector2).set(-(x * px - y * side) / 1920, -(y * px + x * side) / 1080); }
  /** The blow. `st` real seconds since the point went in, `q` since the picture moves again: three frames stand still under a white-violet flash; then the shock runs low over the court to its edges, dust stands up behind it, stone and light fly on along the thrust, and the
   * picture is thrown forward and swings to rest. The court's own part is in Quake, the foes' in Taken. */
  private impact(st: number, q: number, s: Stage) {
    const C = this.f.centre, G = s.gain, white = st < 1.5 / 60 ? 1 : st < STILL ? .62 : .40 * fade(q, .0, .13), at = this.local(C, .9).clone(), r = Math.max(0, q);
    if (st < .40) { const slant = this.slant(); s.flares.add(4, at, 13, 1.5 * white * G, .50, slant); s.flares.add(1, at, 8.5, 1.35 * white * G, .95, s.seed + 2); s.flares.add(3, at, 30, 1.15 * white * G, .85, s.seed + 2); s.flares.add(0, at, 17, (.55 * white + .16 * fade(q, .05, .30)) * G); s.flares.add(2, at, 46, 1.6 * white * G, .012, 1); }
    s.frame.lamp(7, at, at, 7.5, (20 * fade(st, .04, .22) + 5 * fade(st, .20, .50)) * G);
    // The bottom of the crater burns on, white in the middle, until the hole opens in it.
    { const b = fade(q, .20, .40) * (st < STILL ? 0 : ease(q / .05)), low = this.local2(C, .3).clone(); if (b > .01) { s.flares.add(1, low, 6.2 * (.7 + .3 * b), 1.35 * b * G, .92, s.seed + 12); s.flares.add(0, low, 8.0, .40 * b * G); s.flares.add(3, low, 15, .50 * b * G, .8, s.seed + 13); } }
    // Two fronts, both low and torn into separate bows of light, never a closed line and never a curtain: the sharp one is at the edges in a fifth of a second, the one behind it bends the picture; dust stands up where they have passed.
    { const w = clamp(r / .20), v = clamp((r - .05) / .26), on = s.way; if (q > 0 && w < 1) this.rim.set(w1.copy(C).addScaledVector(on, 3.5 * w).setY(.12), UPV, { r: 2.0 + 19 * (1 - (1 - w) ** 1.5), l: 1.4, bow: .9, tear: .12 + .80 * ease((w - .40) / .60), gain: 2.6 * G * fade(w, .5, .5), heat: 1.1, shell: 3, bend: s.reduced ? 0 : .034 * fade(w, .5, .5), lens: true, ray: true, along: [on.x, on.z, 1.40], fore: .84, lobe: .14, seed: s.seed + 31 }); else this.rim.hide();
      if (r > .05 && v < 1) s.fronts[0]!.set(this.local(C, .1), UPV, { r: 1.2 + 13 * (1 - (1 - v) ** 1.7), l: 1.4, bow: .9, tear: .30 + .68 * ease((v - .2) / .8), gain: 1.1 * G * fade(v, .4, .6), heat: .84, shell: 3, bend: s.reduced ? 0 : .050 * fade(v, .4, .6), lens: true, ray: true, along: [on.x, on.z, 1.25], fore: .60, lobe: .18, seed: s.seed + 33 }); }
    if (q > 0) s.smoke(q - .05, 26, { from: 5, r: 18, size: 2.6, alpha: .22, life: .70, tint: [.16, .14, .24], tint2: [.10, .07, .20], high: 1.0 });
    this.sword.thrown(C, r, G); this.flak.mesh.visible = false;
    if (s.reduced) return; if (st < STILL + .10) s.frame.blur(at, st < STILL ? [.30, .15, .05][Math.min(2, Math.floor(st * 60 + .01))]! : .12 * fade(q, 0, .10));
    if (q >= 0 && q < .60) { const f = Math.floor(q * 60 + .01), rough = 13 * Math.exp(-q * 9); this.shove(46 * Math.exp(-q * 7.5) * Math.cos(q * 40) + rough * (hash(f * 1.7) - .5) * 2, rough * (hash(f * 2.9 + 4) - .5) * 2); }
  }
  /** Screen angle of the thrust. */
  private slant() { const c = this.s.eye, a = w0.copy(this.f.centre).project(c), x = a.x, y = a.y, b = w0.copy(this.f.centre).addScaledVector(this.s.aim, -5).project(c); return Math.atan2(y - b.y, (x - b.x) * c.aspect); }
  /** Drawn out by its speed on the way; it stops dead with two thirds of its blade in the ground and its hilt quivers; as the hole drinks it swells slowly with it and is drawn deeper, to the guard; when all the rest is in one point it goes in last, down
   * its own line. */
  blade(age: number, s: Stage, sword: Sword) {
    (sword.material as THREE.Material).depthTest = age < .06; this.over0 ??= sword.renderOrder; sword.renderOrder = age < .06 ? this.over0 : 24; const long = sword.scale.x, big = 1 + .16 * smooth(.20, 1.6, age); sword.position.addScaledVector(s.aim, -.5 * long * (big - 1)); sword.scale.multiplyScalar(big); if (age < 0) { const k = clamp(1 + age / FLIGHT), long1 = 1 + .55 * k; sword.position.addScaledVector(s.aim, DEEP * long * k - .5 * long * (long1 - 1) * k); sword.scale.y *= long1; sword.scale.x *= 1 - .12 * k; sword.scale.z *= 1 - .12 * k; this.sword.trail(k, -1); return 0; } this.sword.trail(1, s.struck);
    const quiver = s.reduced ? 0 : .060 * Math.exp(-s.struck * 8) * Math.sin(s.struck * 104), sunk = Math.max(DEEP * long, (.40 * out4(age / .09) + BITES.reduce((k, b, i) => k + [.03, .04, .05][i]! * ease((age - b[0]) / .26), 0) + .05 * ease((age - .10) / .8) + .20 * clamp((age - 1.25) / 1.75) ** 1.25) * .72 * long * big) - .15 * long * ease(age / .06), last = clamp((age - (HELD - .22)) / .24), shake = s.reduced ? 0 : .03 * ease(age / .5) + .075 * this.strain(age) + .035 * smooth(FOLDS - .3, FOLDS + .3, age);
    sword.position.addScaledVector(s.aim, sunk + 8.5 * last * last); sword.position.x += shake * Math.sin(age * 83); sword.position.y += shake * .6 * Math.sin(age * 97 + 1); if (quiver) { sword.position.addScaledVector(s.aim, .5 * long * big); sword.rotateX(quiver); sword.rotateZ(.7 * quiver); sword.position.addScaledVector(w1.set(0, -1, 0).applyQuaternion(sword.quaternion), -.5 * long * big); } if (!s.reduced) sword.rotateZ(.010 * this.strain(age) * Math.sin(age * 71) + .012 * this.strain(age) * Math.sin(age * 5.3)); return last >= 1 ? 1 : 0;
  }
  private over0: number | null = null; private readonly mouth = { at: v3(), way: v3() };
  /** From the stab to the one point (then `out`). */
  burst(age: number, s: Stage) {
    const c = age - BLAST; if (c >= 0) { this.out(c, s, age); return; }
    const C = this.f.centre, G = s.gain, t = age - FOLD_AT, folding = this.folded, strain = this.strain(age), dim = this.solo.dim(9, age), at = this.local(C, .6).clone();
    this.mouth.at.copy(C).addScaledVector(s.aim, .9); this.mouth.way.copy(s.aim).negate(); this.sword.after(age, s.struck, this.foe, this.mouth, strain, 1); this.paving.hide(); this.well.show(-1, 0); this.weld.show(-1, 0); for (const m of [this.nova.mesh, this.dust.mesh, this.drawn.mesh]) m.visible = false; this.ash.under(false); this.ash.set(0, 0, 0, this.hero); this.blaze.hide(); this.far.hide(); this.rays.hide(); this.mirrors.hide(); this.settle.show(-1, 1);
    this.impact(s.struck, s.since, s); this.sword.spear(FLIGHT + s.struck, s.struck, C, this.foe);
    // Its power goes on rising: light stands out of the torn line on the paving beside it, bolts spring from the wound in the ground, wider each time, until the hole has taken over.
    if (age < 1.5) { const f = fade(s.struck, .05, .30); this.sword.shine(f > .02 ? w1.copy(this.sword.hub).lerp(C, f) : this.sword.hub, 1.6 + .8 * f, (330 * f + (52 + 70 * ease(age / .75)) * (1 - ease((age - .8) / .7))) * G); } this.sword.strains(age, C, w2.set(AXIS.dx, 0, AXIS.dz));
    if (age < 1.5) { const g = (.75 + .60 * ease(age / .7)) * (1 - ease((age - .75) / .75)); s.frame.lamp(6, this.local(C, .5).clone(), this.local2(w1.set(C.x + AXIS.dx * GATHERS_AT, 0, C.z + AXIS.dz * GATHERS_AT), .5).clone(), 3.4, 3.6 * g * G); }
    // The hole grows out of that very point; with every bite it is wider and draws harder.
    const live = ease((age - .10) / .58), full = smooth(.36, .82, age), bite = (i: number) => Math.sin(Math.PI * clamp((age - BITES[i]![0] + .04) / .40)), gulp = Math.max(.8 * bite(0), bite(1), 1.25 * bite(2)), step3 = (b: number, i: number) => { const q = clamp((age - b - .03) / .24); return [.24, .27, .30][i]! * (1 - (1 - q) ** 3) * (1 + .35 * Math.sin(Math.PI * clamp((age - b - .14) / .28))); }, girth0 = .52 + BITES.reduce((k, b, i) => k + step3(b[0], i), 0), mad = smooth(FOLDS - .30, FOLDS - .05, age) * (1 - smooth(FOLDS, FOLDS + .1, age)), turns = smooth(.24, .60, age), near = smooth(FOLDS - .22, FOLDS - .02, age);
    const cu = this.court.u; cu.uAge!.value = age; cu.uBack!.value = -1; cu.uDim!.value = this.lamps(dim); cu.uStrain!.value = strain; cu.uSqueeze!.value = 0; cu.uHot!.value = .95 * Math.exp(-age * .9) + .10 * strain; cu.uSeam!.value = 0; (cu.uWave!.value as THREE.Vector2).set(0, 0); (cu.uRuin!.value as THREE.Vector4).set(0, 0, 0, 0); cu.uWell!.value = .25 * full; cu.uGlow!.value = live * (.7 + .6 * strain);
    this.court.mesh.visible = !folding; this.court.over.visible = !folding && age > .1; this.abyss.mesh.visible = !folding;
    const R = HEART * (.08 + .92 * live) * girth0 * (1 + .05 * gulp + mad * (.07 * Math.sin(age * 47) + .05 * Math.sin(age * 71 + 1))) * (1 - .30 * near), eye = 2.29 * R + (3.2 - 2.29 * R) * ease(t / .30), au = this.abyss.u; au.uR!.value = age > .1 ? R : 0; au.uLit!.value = (.35 + .75 * live + .55 * Math.max(strain, .80 * full) + .45 * gulp) * (1 - .97 * near) + .02; au.uFull!.value = full; au.uDark!.value = 0; (au.uWob!.value as THREE.Vector2).set(mad * (.34 * Math.sin(age * 33) + .10 * Math.sin(age * 61)), mad * (.30 * Math.sin(age * 27 + 2) - .12 * Math.sin(age * 53))); au.uVeil!.value = 0; au.uAfter!.value = 0; au.uWell!.value = 0;
    // The same crack opens into the hole: what the hole has not eaten yet still gapes on both sides of it.
    if (!folding) { const run = 1 - (1 - clamp(s.since / .11)) ** 2; if (s.since > 0) this.rent.tear(age, -13.2 * run - .4, age < .12 ? 0 : 2.05 * R, .36 + .40 * ease((age - .02) / .4) + .10 * gulp, this.hero, 1.25, 1.35 * Math.exp(-age * .9), 1.5 + (GATHERS_AT - 1.0) * run); else this.rent.show(false); } else this.rent.show(false);
    if (!s.reduced) aimHole(this.f, s.eye, C, 1.04 - .16 * smooth(.82, 1.12, age) + .22 * smooth(1.14, 1.40, age) - .10 * smooth(1.42, 1.72, age), -.30 + .52 * smooth(.82, 1.12, age) - .78 * smooth(1.14, 1.40, age) + .40 * smooth(1.42, 1.72, age) + mad * .16 * Math.sin(age * 39));
    // One swirl, one way round, always faster; while the court folds over it it winds tighter and is gone under the last sheets.
    const ph = .50 * age + .40 * age ** 2.2 + .16 * BITES.reduce((k, b) => k + smooth(b[0], b[0] + .4, age), 0), tight = (1 - .66 * smooth(.35, 1.22, t)) * (.16 + .84 * smooth(.20, 1.0, age)), gone = 1 - smooth(1.04, 1.24, t); this.f.u.uEnd!.value = (folding ? eye * 1.16 * tight ** .5 : RIM * HEART * live * girth0 * (1 - .30 * near)) + .02; for (const w of [this.streams, this.falls]) { w.u.uTight!.value = tight; w.u.uOver!.value = folding ? 1 : 0; w.mesh.material.depthTest = folding; }
    // A swirl for a second and a quarter only: then the pull has outgrown the turn, and the light, like the court, falls straight in.
    const swirl = 1 - smooth(FOLDS - .34, FOLDS - .04, age), still = Math.min(age, FOLDS - .06), spin = .50 * still + .40 * still ** 2.2 + .16 * BITES.reduce((k, b) => k + smooth(b[0], b[0] + .4, still), 0) + .22 * Math.max(0, age - still);
    const drawn = Math.max(clamp((age - .24) / .7) * (.12 + .88 * strain), .86 * full), bright = (.62 + .20 * smooth(.85, 1.1, age) + .22 * smooth(1.1, 1.3, age) + .24 * smooth(1.35, 1.55, age) + .30 * gulp) * turns * gone; this.falls.set(ph, drawn, 0, bright * (1 - swirl) * .92);
    this.streams.set(ph, Math.max(clamp((age - .24) / .7) * (.12 + .88 * strain), .86 * full), 0, (.62 + .20 * smooth(.85, 1.1, age) + .22 * smooth(1.1, 1.3, age) + .24 * smooth(1.35, 1.55, age) + .30 * gulp) * turns * gone * swirl); this.draft.set(ph, (.25 + .75 * strain) * turns * (1 - near), this.hero); this.stones.set(ph * .8, clamp((age - .1) / .4) * (.45 + .55 * strain) * (1 - near), 0, live); if (near >= 1) this.draft.mesh.visible = this.stones.mesh.visible = false;
    { const rim = this.local(C, 1.2); if (!folding) s.frame.lamp(5, rim, rim, 8.5, 4.2 * live * (.35 + .65 * strain) * G); }
    if (age < FOLDS - .17 || !folding && near <= 0) this.fold.hole(0, 0, 0); if (!folding) { this.fold.sheet.visible = this.fold.under.visible = false; if (age > FOLDS - .18) this.fold.hole(2.29 * R, smooth(FOLDS - .18, FOLDS - .03, age), spin * 1.7); }
    let hit = 0, into = 0; if (folding) {
      // The rest of the court follows, piece after piece along the swirl; every crowd that goes in shakes the picture and lights the brim.
      const low = this.local2(C, 1.2).clone(), held1 = age - FOLD_END; hit = GULPS.reduce((k, g, i) => t > g ? Math.max(k, (.55 + .06 * i) * Math.exp(-(t - g) * 12)) : k, 0); into = smooth(1.05, 1.30, t); this.fold.sweep(t, .30 * smooth(FOLD_END - FOLD_AT, FOLD_END - FOLD_AT + .10, t)); this.island.show(t, ease(t / .55), 1, this.fold.u.uHeart!.value as number); this.fold.hole(eye * tight, 1 - smooth(1.12, 1.24, t), spin * 1.7);
      const fades = 1 - smooth(1.36, 1.50, t); if (fades > 0) { s.frame.lamp(5, low, low, 11, (1.6 * clamp(t / .6) + 5.0 * hit + 6 * into * fades) * G); s.flares.add(0, low, 5 + 9 * into, (.10 * clamp(t / .8) + .10 * hit + .5 * into) * fades * G); if (into > .01) s.flares.add(1, low, 1.4 + 2.2 * into, .9 * into * fades * G, .9, s.seed + 41); }
      // The breath: one point that holds all of it, and trembles.
      if (held1 > -.10) { const g = smooth(-.10, .02, held1), near1 = clamp(held1 / (BLAST - FOLD_END)), tr = s.reduced ? 0 : .10 + .5 * near1 ** 2, w = w0.copy(C).add(w1.set(Math.sin(age * 91), 0, Math.cos(age * 77)).multiplyScalar(.05 * tr)), p = this.local2(w, .4 + 1.3 * near1).clone(); s.flares.add(1, p, (2.0 + 3.0 * near1 ** 2) * (1 + tr * .5 * Math.sin(age * 113)) * g, 1.45 * g * G, 1, s.seed); s.flares.add(0, p, 5 + 5 * near1, (.30 + .35 * near1) * g * G); s.flares.add(2, p, (10 + 7 * near1) * g * (1 + .5 * tr * Math.sin(age * 67)), .85 * g * G, .02); s.frame.lamp(5, p, p, 10, (2.5 + 5 * near1) * g * G); if (!s.reduced) s.frame.jolt(age, 5 * near1 ** 2); }
      this.last.show(age, w0.copy(C).setY(.5 + 1.2 * clamp(held1 / (BLAST - FOLD_END))), age > HELD - .34 ? 1.25 * G : 0);
    }
    { const a = t - .72; this.fallen.mesh.visible = folding && a > .3; this.fallen.u.uC!.value = a; this.fallen.u.uGain!.value = 1.25 * G; }
    if (!s.reduced && age > .1) { this.lens.set(C, s.eye, (.010 * live + .096 * strain + .040 * gulp + mad * .040 * Math.sin(age * 43)) * (1 - .92 * smooth(.02, .34, t)) + .030 * hit + .060 * into * (1 - smooth(1.33, 1.42, t)), (.004 + .026 * strain + .016 * gulp) * turns * (.25 + .75 * swirl) * (1 - smooth(0, .4, t)), .36, .5 + .5 * strain, this.hero); s.frame.jolt(age, Math.max(folding ? 0 : strain > .25 ? 3.4 * strain * strain : 0, folding ? 0 : 11 * gulp * gulp, 15 * mad, 12 * hit)); }
  }
  /** The burning body of a blast, `b` seconds old: R its size, H its height, W half its box, `hollow` metres eaten out of its middle. */
  private fire(b: number, R: number, H: number, W: number, hollow: number, gain: number) {
    const C = this.f.centre, u = this.blaze.u, s = this.s; (u.uC!.value as THREE.Vector3).copy(C).setY(.9); (u.uHero!.value as THREE.Vector3).copy(this.hero); this.blaze.box([C.x - W, .04, C.z - W * .92], [C.x + W, H + 5.4, C.z + Math.min(W * .72, 14.2)]); u.uLick!.value = hollow > .1 ? hollow : -99;
    this.blaze.set({ uR: R, uH: H, uAge: b * 1.35, uGrow: .16 + .84 * (1 - Math.exp(-b * 9)), uErode: .06 + 1.7 * ease((b - .36) / .66), uHot: .52 + 1.0 * fade(b, .22, .44), uGain: gain * s.gain * fade(b, .80, .30), uDense: 1.05, uAmp: 3.6, uFreq: .070, uStep: W > 18 ? 1.45 : .92, uSeed: s.seed * .37 + 3 + H });
  }
  /** It cannot hold that much. The one blast: everything that went in comes out, each thing to the side it came from; when its light thins the wound is there, on the line of the thrust; it works, drinks the debris back and
   * closes from its ends to the point of the stab. c seconds since the burst. */
  private out(c: number, s: Stage, age: number) {
    const C = this.f.centre, G = s.gain, white = c < 2.5 / 60 ? 1 : .32 * fade(c, .05, .16), at = this.local(C, 1.8).clone(), low0 = this.local2(C, 1.0).clone(), run = 1 - (1 - clamp(c / .62)) ** 2.6, dim = this.after(c);
    for (const m of [this.court.mesh, this.court.over, this.abyss.mesh, this.streams.mesh, this.falls.mesh, this.stones.mesh, this.draft.mesh, this.fallen.mesh]) m.visible = false; this.fold.thrown(c, this.lamps(Math.max(dim, .16)) , c > .28 ? slipOf(1, c) : 0, c > .28 ? slipOf(-1, c) : 0); if (c < ISLE_LANDS + .03) this.island.show(-1, Island.settles(c), this.lamps(dim), 2.2 * Math.exp(-c * 3), .46 * pourAt(c) + .24 * wellAt(c)); else if (c < 2.6) this.island.show(-1, 0, this.lamps(dim), 0, .42 * pourAt(c), true);
    if (c < .6) { s.flares.add(1, at, 13 * (1 + 1.4 * c), 1.25 * white * G, .85, s.seed + 5); s.flares.add(3, at, 42, 1.15 * white * G, .8, s.seed + 5); s.flares.add(0, at, 30, .22 * fade(c, .1, .4) * G); }
    if (c < .55) this.fire(c, 31, 7.6, 22.5, 27 * ease((c - .12) / .44), fade(c, .16, .30)); else this.blaze.hide();
    this.picture?.frame(13);
    // The white heart outlasts the fire round it, so the eye keeps its middle; then it sinks into the wound.
    if (c > .10 && c < 1.0) { const h = ease((c - .10) / .10) * (1 - ease((c - .44) / .40)), size = 8.6 * (1 - .80 * ease((c - .26) / .44)); s.flares.add(1, low0, size * 1.25, 1.35 * h * G, .86, s.seed + 7); s.flares.add(1, low0, size * .62, 1.1 * h * G, .9, s.seed + 8); s.flares.add(0, low0, size * 2.2, .42 * h * G); }
    this.nova.set(c, 2 + 23 * run, 23 * ease((c - .34) / .72) ** 1.2, 1.25 * ease(c / .05) * (1 - .78 * smooth(.16, .36, c)) * fade(c, .60, .80) * G, this.hero); this.far.show(w0.copy(C).setY(.6), c, .95, 1.9 * G); this.rays.show(w1.copy(C).setY(.6), c, .90, 1.5 * G); this.sword.tongues.show(w2.copy(C).setY(.5), c, .8, 1.3 * G);
    { const q = clamp(c / .85); if (q < 1) for (let i = 0; i < 2; i++) { const e = clamp(q * (1.1 - .2 * i) - .06 * i); s.fronts[i]!.set(this.local(C, .1), UPV, { r: 1.8 + (21.5 - 6.5 * i) * (1 - (1 - e) ** 3), l: (8.4 - 2.4 * i) * fade(e, .35, .65), bow: .76, tear: ease((e - .14) / .84), gain: (1.55 - .4 * i) * G * fade(e, .42, .58), heat: .80, shell: 3.4, bend: s.reduced ? 0 : .034, lens: true, seed: s.seed + 6 + i, wild: 2.6 }); }
      const w = clamp(c / .60); if (w < 1) this.rim.set(w0.copy(C).setY(.1), UPV, { r: 2 + 24 * (1 - (1 - w) ** 2.2), l: 3.2 * fade(w, .4, .6), bow: .85, tear: ease((w - .2) / .8), gain: 1.2 * G * fade(w, .4, .6), heat: .95, shell: 4.2, bend: s.reduced ? 0 : .022, lens: true, seed: s.seed + 9, wild: 2.2 }); else this.rim.hide(); }
    if (c < 1.0) s.smoke(c, 26, { from: 5, r: 17, size: 4.4, alpha: .18, life: .95, tint: [.10, .070, .22], tint2: [.22, .070, .20], high: 2.2 }); this.flak.u.uBack!.value = c; this.flak.u.uBig!.value = 1.55; this.flak.mesh.visible = c < .8;
    // The wound.
    const live = c >= TORN && c < SHUTS + .02 && this.split > 0, closing = clamp((c - CLOSES) / (SHUTS - CLOSES)), pull = c < CLOSES ? riftPull(c) : 0, now = live ? columnsNow(c) : { power: 0, u: 0 }, jerk = live ? JOLTS.reduce((k, T, i) => i && c > T ? Math.max(k, Math.exp(-(c - T) * 8)) : k, 0) : 0, g = live ? girth(c) : 0, seen = smooth(.55, .85, c), thin = 1 - smooth(CLOSES + .4, SHUTS, c), well = wellAt(c);
    this.mid.set(C.x + AXIS.dx, .25, C.z + AXIS.dz); this.along.set(AXIS.dx, 0, AXIS.dz).multiplyScalar(11); const laid = c >= .28 && c < SHUTS + .02 && this.split > 0; /* the ground comes down before the wound is there */ this.rent.show(laid); this.ash.under(live); if (laid) this.rent.shape(c, this.hero, riftRun(c), (1 + .20 * pull));
    const rift = this.court.u.uRift!.value as THREE.Vector4; rift.set(AXIS.dx * FAR_END, AXIS.dz * FAR_END, AXIS.dx * NEAR_END, AXIS.dz * NEAR_END);
    if (live) { const p = w2.copy(C).add(w0.set(AXIS.dx * now.u, 0, AXIS.dz * now.u)), low = this.local2(p, 1.4).clone(), high = this.local(p, 5).clone(); s.frame.lamp(7, low, high, 7, (.5 * jerk * g * thin + .9 * well) * G); s.frame.lamp(6, this.local(w0.copy(C).addScaledVector(this.along, -.85), .5).clone(), this.local2(w1.copy(C).addScaledVector(this.along, 1.1), .5).clone(), 7.5, (.35 * jerk * seen * thin + .8 * well) * G); }
    // Light and dust out of the deep, bolts along the rim, all on the one line down.
    this.well.show(c, 1.25 * Math.min(1, .35 + well) * G); const bolts = this.sword.bolts; bolts.begin(); if (live && !s.reduced) lateBolts(bolts, c, C, 1.25 * G, s.seed * 3); bolts.end(); this.weld.show(c, 1.5 * G); if (live && c > HEALS) for (const w of [-1, 1]) { const u = w * Math.max(0, holds(c)), hot = STEPS_IN.reduce((k, T) => c > T ? Math.max(k, Math.exp(-(c - T) * 7)) : k, .35); if (Math.abs(u) < 14) { const q = this.local2(w1.set(C.x + AXIS.dx * u, 0, C.z + AXIS.dz * u), .25).clone(); s.flares.add(1, q, 1.0 + 1.1 * hot, (.45 + .9 * hot) * G, .9, s.seed + 60 + w); s.flares.add(0, q, 3.2, .22 * hot * G); } } this.paving.show(c, s.eye.position, G, live);
    // The court under it all; dust and crumbs where a piece strikes and where the halves meet.
    const cu = this.court.u; cu.uDim!.value = this.lamps(dim); cu.uAge!.value = 9; cu.uBack!.value = -1; cu.uHot!.value = 0; (cu.uRuin!.value as THREE.Vector4).set(0, 0, 0, 0); (cu.uWave!.value as THREE.Vector2).set(0, 0); cu.uWell!.value = .02 * thin; this.settle.show(c, .55 + .8 * dim);
    this.dust.u.uC!.value = c; this.dust.u.uGain!.value = 1.15 * G; this.dust.mesh.visible = c > .3 && c < SHUTS; this.drawn.u.uC!.value = c; this.drawn.mesh.visible = live && c < CLOSES + .3;
    this.ash.flow(live ? smooth(.70, .95, c) * (.03 + .13 * pull) * thin * G : 0, riftRun(c), 1, rift); this.ash.set(.45 * smooth(.10, .55, c) * (1 - .48 * smooth(.72, 1.2, c)) * (1 - smooth(CLOSES + .2, SHUTS + .3, c)), .40 * smooth(.42, .70, c) * (1 - smooth(.72, .98, c)) * (1 - smooth(CLOSES, SHUTS, c)), c, this.hero);
    this.crystals(c, s);
    if (c < 1.6) s.frame.lamp(5, at, at, 22, 8.5 * fade(c, .16, .70) * G); this.sword.shine(live && c > .8 ? w2.copy(C).add(w0.set(AXIS.dx * now.u, 0, AXIS.dz * now.u)) : C, live && c > .8 ? 2.6 : 4.2, (170 * fade(c, .14, .7) + 64 * well + 210 * pourAt(c) + (live ? 22 * jerk * seen * thin : 0)) * G);
    // The last of it: a soft pulse where the sword had stood; with it the skill is over.
    { const e = c - SHUTS + .04; if (e > 0 && e < .6) { const low = this.local2(C, .4).clone(); s.flares.add(1, low, 2.4 * (1 + 1.2 * e), .75 * ease(e / .05) * fade(e, .06, .20) * G, .7, s.seed + 21); s.flares.add(0, low, 8, .55 * ease(e / .05) * fade(e, .06, .34) * G); s.frame.lamp(5, low, low, 24, 1.9 * ease(e / .06) * fade(e, .08, .46) * G); } }
    if (!s.reduced) { if (c < .12) s.frame.blur(at, .15 * fade(c, .01, .10)); const grind = STEPS_IN.reduce((k, T) => c > T ? Math.max(k, 8 * Math.exp(-(c - T) * 9)) : k, c > CLOSES ? 2.5 * Math.sin(Math.PI * closing) : 0), lock = c - SHUTS; s.frame.jolt(age, Math.max(42 * Math.exp(-c * 4.0), 13 * jerk, c > 1 ? 6 * pull : 0, grind, lock > 0 ? 7 * Math.exp(-lock * 11) : 0));
      const swing = .105 * Math.exp(-(c - .4) * 1.55) * Math.cos((c - .4) * 8.2) * (1 - smooth(.95, 1.35, c)); this.lens.set(C, s.eye, c < .40 ? -.095 * fade(c, .03, .40) : swing * ease((c - .40) / .15) + .040 * pull * smooth(.9, 1.1, c), 0, c < .40 ? .14 + 1.4 * c : .40, c < .40 ? 0 : .5, this.hero); }
  }
  private readonly q3 = new THREE.Quaternion();
  /** Splinters of the other sky that the burst throws up with everything else: they fall, strike the court, bounce and lie; one after another the wound draws each straight back in. */
  private crystals(c: number, s: Stage) {
    const M = this.mirrors, C = this.f.centre, G = 25; M.begin(); if (c < CLOSES + .4) for (let i = 0; i < (s.reduced ? 8 : 15); i++) {
      const h = (k: number) => hash(i * 4.73 + k * 1.63 + s.seed * .7), size = .26 + .66 * h(0) ** 2.0, floor = .10 + .16 * size, a = TAU * (i * .618 + .08 * h(1)), start = .03 + .12 * h(2); let t = c - start; if (t < 0) continue;
      let x = 1.5 + 2.5 * h(3), y0 = .9, vh = (4.5 + 8.5 * h(4)) * (Math.sin(a) > .3 ? .62 : 1), vy = 8.5 + 7.5 * h(5), spin = (h(6) > .5 ? 1 : -1) * (4 + 7 * h(7)), turn = h(8) * 6, y = floor, lies = 0;
      for (let k = 0; ; k++) { const land = (vy + Math.sqrt(vy * vy + 2 * G * Math.max(0, y0 - floor))) / G; if (k === 3) { lies = 1; break; } if (t < land) { x += vh * t; turn += spin * t; y = y0 + vy * t - .5 * G * t * t; if (k === 2) lies = ease(t / land); break; } t -= land; x += vh * land; turn += spin * land; vy = (G * land - vy) * .40; vh *= .48; spin *= -.55; y0 = floor; }
      at0.set(C.x + Math.cos(a) * x, y, C.z + Math.sin(a) * x * .82); { const hx = at0.x - this.hero.x, hz = at0.z - this.hero.z, hr = Math.hypot(hx, hz) || 1; if (hr < 3.2) { at0.x += hx / hr * (3.2 - hr); at0.z -= Math.abs(hz / hr) * (3.2 - hr); } }
      const rx = at0.x - C.x, rz = at0.z - C.z, u = THREE.MathUtils.clamp(alongAxis(rx, rz), -9, 11), e = clamp((c - .92 - .85 * h(10) - .014 * x) / .54), p = e * e * (.3 + .7 * e), gone = smooth(.50, 1, e), shrink = (1 / (1 + 7 * gone * gone)) * (1 - smooth(.95, 1, e)); if (e > 0) { at0.lerp(w2.set(C.x + AXIS.dx * u, .05, C.z + AXIS.dz * u), p); at0.y += .8 * Math.sin(Math.PI * e) * (1 - p); at0.addScaledVector(w1.copy(at0).sub(this.rent.eye).normalize(), 30 * gone * gone); turn += 9 * p; lies *= 1 - smooth(0, .3, e); } if (shrink < .02) continue;
      // It tumbles as it flies and comes to rest on one of its faces, never quite level.
      this.f0.set(h(11) - .5, h(12) - .5, h(13) - .5).normalize(); this.q.setFromAxisAngle(this.f0, turn); this.q3.setFromAxisAngle(this.f1.set(1, 0, 0), -Math.PI / 2 + (h(14) - .5) * .5).multiply(this.q2.setFromAxisAngle(this.f1.set(0, 0, 1), turn * .4)); this.q.slerp(this.q3, lies); M.pane(at0, this.q, size * shrink, size * (1.25 + .7 * h(15)) * shrink, h(16) + .02, 0, .95, 0, .3); }
    M.sky(at0.set(C.x, 2, C.z), s.eye, 1.6 * this.after(c), c * .5, .62, 1.0); M.end();
  }
  private readonly X = v3(); private readonly Y = v3(); private readonly Z = v3(); private readonly at = v3(); private readonly q = new THREE.Quaternion(); private readonly q2 = new THREE.Quaternion(); private readonly m = new THREE.Matrix4();
  /** Turns a pane so that it looks along Z with its crease along Y (both changed to fit). */
  private face(Y: THREE.Vector3, Z: THREE.Vector3) { this.X.crossVectors(Y, Z).normalize(); Z.crossVectors(this.X, Y).normalize(); return this.q.setFromRotationMatrix(this.m.makeBasis(this.X, Y, Z)); }
  /** The gathering's own matter: slender leaves of the other sky grow out along the blade and open like a flower, more of them with each beat, never before the steel; in the breath they fold back into it. Before that
   * the sheets that slide off the steel as it comes out of the slit. */
  private bloom(m: Moment) {
    const { mirrors: M, s, X, Y, Z, at } = this, t = m.t, { tip, butt, hub } = this.sword, L = tip.distanceTo(butt), guard = tip.distanceTo(hub); M.begin(); const d = this.f0.subVectors(tip, butt).normalize(), toEye = this.f2.subVectors(s.eye.position, hub).normalize(), side = this.f3.crossVectors(d, toEye).normalize(), up = this.f4.crossVectors(side, d).normalize();
    const COUNT = [0, 0, 0] as const, /* its crystals are the splinters of the air (element-space-shatter.ts) */ fold1 = ease((t - HUSH + .20) / .19); let shine = 0; STEPS.forEach((T, b) => { const fresh = t - T; if (fresh > 0) shine = Math.max(shine, Math.exp(-fresh * 9)); if (fresh < -.05) return; const later = STEPS.reduce((k, T2, j) => j > b ? k + out4((t - T2) / .16) : k, 0);
      for (let j = 0; j < COUNT[b]!; j++) { const h = (k: number) => hash(b * 7.9 + j * 3.3 + k * 1.51 + 1), rank = Math.floor(j / 2), sd = j % 2 ? 1 : -1, a = fresh + .03 - .016 * rank - .02 * h(0); if (a <= 0) continue;
        // It pushes out of the steel, springs open a little too far, and breathes; every later beat drives it wider.
        const grow = out4(a / .20) * (1 - .92 * fold1), wide = (.42 + .27 * rank + .09 * b + .10 * h(1) + .12 * later) * (.35 + .65 * out4(a / .24) + .16 * Math.exp(-a * 7) * Math.sin(a * 22)) * (1 - fold1) + .03 * Math.sin(t * 3.4 + j * 1.7 + b), deep = -.12 - .30 * h(2) + (wide > .85 ? .70 * h(3) : 0), long = L * (.175 + .045 * b + .085 * h(4) - .010 * rank) * grow, root = guard * (.34 - .085 * rank + .05 * b + .05 * h(5));
        const out1 = X.copy(side).multiplyScalar(sd * Math.cos(deep)).addScaledVector(up, Math.sin(deep)); Y.copy(d).multiplyScalar(Math.cos(wide)).addScaledVector(out1, Math.sin(wide)).normalize(); at.copy(hub).addScaledVector(d, root).addScaledVector(out1, L * .020).addScaledVector(Y, long); const roll = sd * (.35 + .5 * h(6)) + .22 * Math.sin(t * 2.6 + j * 2.1); Z.copy(toEye).multiplyScalar(Math.cos(roll)).addScaledVector(out1, Math.sin(roll)); this.face(Y, Z);
        M.leaf(at, this.q, long * (.080 + .050 * h(7)), long, h(8) + .03, 0, .85 + .4 * Math.exp(-a * 5) + .2 * m.pulse, .03 + .6 * Math.exp(-a * 11) + 1.2 * fold1 * (1 - fold1) * 4); } });
    const mid = this.f1.copy(butt).lerp(tip, .5); if (shine > .02) M.crease(mid, X.copy(d).multiplyScalar(L * .56), .7, .30 * shine * s.gain); if (fold1 > 0 && t < HUSH + .1) M.crease(mid, X.copy(d).multiplyScalar(L * .56), .8, .8 * fold1 * (1 - ease((t - HUSH + .02) / .10)) * s.gain);
    M.sky(this.f1.copy(hub), s.eye, .4, t * .9, .30 + .30 * clamp(t / HUSH), 1.0, .08); M.end();
  }
  private readonly f0 = v3(); private readonly f1 = v3(); private readonly f2 = v3(); private readonly f3 = v3(); private readonly f4 = v3();
  private readonly tmp = v3(); private local(p: THREE.Vector3, y: number) { return this.s.place.toLocal(this.tmp.copy(p).setY(y)); }
  private readonly keep = { value: .88 }; private readonly tmp2 = v3(); private local2(p: THREE.Vector3, y: number) { return this.s.place.toLocal(this.tmp2.copy(p).setY(y)); }
  /** What hangs in no tree: the photographs, the chart of the landings, the court that is not shown just now. The rest goes with the skill's frame (view.ts). */
  dispose() { this.volume?.dispose(); this.picture?.dispose(); this.taken.stop(); this.court.dispose(); this.fold.dispose(); this.quake.dispose(); }
  hide() { this.settle.show(-1, 1); this.puffs.show(-1, 1); this.arrival.hide(); this.paving.hide(); this.well.show(-1, 0); this.weld.show(-1, 0); this.last.show(0, this.mid, 0); this.island.hide(); this.fold.hide(); this.rent.show(false); this.ash.under(false); this.sword.hide(); this.mirrors.hide(); this.blaze.hide(); this.picture?.hide(); this.rays.hide(); this.far.hide(); this.rim.hide(); this.ash.hide(); this.quake.hide();
    for (const m of [this.drawn, this.fallen, this.court.over, this.court, this.falls, this.nova, this.dust, this.flak, this.tide, this.bed, this.abyss, this.lens, this.streams, this.stones, this.draft, this.shadows] as readonly ({ mesh: THREE.Object3D } | THREE.Object3D)[]) ("mesh" in m ? m.mesh : m).visible = false; }
}
const UPV = v3(0, 1, 0);
export const space: Element = {
  look: { ramp: [[.008, .003, .030], [.09, .025, .46], [.40, .15, 1.55], [1.30, .92, 3.1], [3.7, 3.3, 5.0]], steel: [[.010, .009, .020], [.06, .05, .12], [.25, .22, .40], [.70, .68, .92], [1.4, 1.38, 1.6]], floor: [.56, .40, 1], warm: [.35, .16, .95], hot: [1.4, 1.2, 2.4],
    sword: "c003", length: LONG, foot: 1.2, dark: .66, last: 9, real: .9, vein: .9, flash: .42, rubble: .9, motes: 110, embers: 0, stain: .4, foe: 0x120a2c,
    // Seconds from the cast; 2.08 is the stab.
    sounds: [// The air cracks, bursts; the sword rushes out of the depth and stops hard.
      ["tt-sfx-twin-sword-crack/take4.wav", -.50, -23, 1.45], ["tt-sfx-twin-sword-crack/take4.wav", -.31, -16, 1.05], ["tt-sfx-twin-glint-shimmer/take4.wav", -.30, -20, 1.25], ["tt-sfx-flying-sword-flyby/take3.wav", -.14, -17, .86], ["tt-sfx-kiem-sword-stake/take1.wav", .32, -19, .80], ["tt-sfx-ult-climax-boom/take4.wav", .33, -25, 1.35], ["tt-sfx-twin-glint-shimmer/take4.wav", .39, -26, .95],
      ["tt-sfx-void-charge-long/take1.wav", 0, -19, 1], ["tt-sfx-ult-preverb-swell/take1.wav", .15, -24, .7], ["tt-sfx-mech-thunder-post-chain/take1.wav", .30, -25, 1.05], ["tt-sfx-thunder-hit-light/take1.wav", 1.36, -25, 1.1],
      // It stabs; space cracks; the hole opens and bites.
      // Drawn back: the air is sucked in and is gone; four frames of nothing; then one very heavy strike. Each file starts so much earlier as its own attack is long, so that all of them land on the frame of the blow; the stones come after it.
      ["tt-sfx-reverse-shimmer/take1.wav", .76, -24, 1.25], ["tt-sfx-ult-climax-boom/take4.wav", 2.08 - .143, -13, .70], ["tt-sfx-kiem-sword-stake/take1.wav", 2.08 - .174, -14, .92], ["tt-sfx-void-big-burst/take1.wav", 2.08 - .035, -18, .90], ["tt-sfx-thunder-hit-light/take1.wav", 2.08, -16, .75], ["tt-sfx-twin-sword-crack/take4.wav", 2.08 - .015, -17, .80],
      ...[.07, .15, .22, .31, .43, .58].map((q, i): readonly [string, number, number, number] => ["tt-sfx-confirm-stone/take8.wav", 2.08 + hastens(q), -18 - 1.2 * i, [.52, .66, .48, .60, .72, .56][i]!]), ["tt-sfx-void-pillar/take1.wav", 2.08 + .14, -22, .8], ...BITES.map(([t], i): readonly [string, number, number, number] => ["tt-sfx-ult-climax-boom/take4.wav", 2.08 + t, -25 + 2 * i, 1.12 - .11 * i]),
      // The court folds in, sheet after sheet, into one point.
      ["tt-sfx-reverse-shimmer/take1.wav", 2.08 + HELD - 1.2, -20, .8], ...GULPS.map((g, i): readonly [string, number, number, number] => [i % 2 ? "tt-sfx-confirm-stone/take8.wav" : "tt-sfx-kiem-sword-stake/take3.wav", 2.08 + FOLD_AT + g - .03, -24, .66 + .07 * i]), ["tt-sfx-void-pillar/take1.wav", 2.08 + FOLD_AT - .02, -24, 1.25],
      // The one blast.
      ["tt-sfx-ult-climax-boom/take4.wav", 2.08 + BLAST, -11, .62], ["tt-sfx-void-big-burst/take1.wav", 2.08 + BLAST, -11, .70], ["tt-sfx-void-pillar/take1.wav", 2.08 + BLAST + .06, -15, .85], ["tt-sfx-void-big-burst/take1.wav", 2.08 + BLAST + .10, -15, .55], ["tt-sfx-thunder-hit-light/take1.wav", 2.08 + BLAST, -17, .7], ["tt-sfx-twin-bronze-bell-high/take3.wav", 2.08 + BLAST + .02, -23, .62], ["tt-sfx-twin-pearl-shimmer/take2.wav", 2.08 + BLAST + .45, -23, .7], ["tt-sfx-ult-close-tail/take4.wav", 2.08 + BLAST + .2, -24, 1],
      // The wound works: light wells up, two jerks, it draws.
      ["tt-sfx-void-pillar/take1.wav", 2.08 + BLAST + .72, -26, 1.15], ["tt-sfx-ult-climax-boom/take4.wav", 2.08 + BLAST + PULL1, -19, .95], ["tt-sfx-ult-climax-boom/take4.wav", 2.08 + BLAST + PULL2, -18, .84], ["tt-sfx-void-pillar/take1.wav", 2.08 + BLAST + 1.40, -23, .95],
      // It closes in three steps: stone grinds, the debris locks, piece by piece, to the point of the stab.
      ["tt-sfx-reverse-shimmer/take1.wav", 2.08 + BLAST + SHUTS - 1.05, -24, .95], ...STEPS_IN.map((t, i): readonly [string, number, number, number] => ["tt-sfx-kiem-sword-stake/take3.wav", 2.08 + BLAST + t, -20 - .6 * i, .55 + .05 * i]), ...[.54, .76, .98, 1.20].map((t, i): readonly [string, number, number, number] => ["tt-sfx-confirm-stone/take8.wav", 2.08 + BLAST + t, -20 - i, .50 + .05 * i]), ...[1.04, 1.12, 1.24, 1.38].map((t, i): readonly [string, number, number, number] => ["tt-sfx-confirm-stone/take8.wav", 2.08 + BLAST + t, -25 - i, .62 + .06 * i]), ...[1.08, JERK1 + .02, JERK2 + .04, 2.14, 2.58].map((t, i): readonly [string, number, number, number] => ["tt-sfx-thunder-hit-light/take1.wav", 2.08 + BLAST + t, -23 - 1.8 * i, 1.25 + .08 * i]), ...[.98, 1.12].map((t, i): readonly [string, number, number, number] => ["tt-sfx-confirm-stone/take8.wav", 2.08 + BLAST + CLOSES + t, -27, .80 - .08 * i]),
      ["tt-sfx-twin-bronze-bell-high/take3.wav", 2.08 + BLAST + SHUTS, -23, .80], ["tt-sfx-twin-pearl-shimmer/take2.wav", 2.08 + BLAST + SHUTS, -23, .9], ["tt-sfx-ult-close-tail/take4.wav", 2.08 + BLAST + SHUTS - .1, -27, .9]] },
  build: s => new Space(s),
};
