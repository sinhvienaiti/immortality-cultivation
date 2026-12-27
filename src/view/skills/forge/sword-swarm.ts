// Source: games/.wt-ic-lab-all/src/lab/sword-swarm.ts sha256 97936fe73734 @23/12/2026 (approved films of 23/12; only paths and URL switches changed).
/** Energy sword swarm (owner 11/12/2026: "nên dùng nhiều kiếm nhỏ dạng năng lượng bay xung quanh tự tìm đâm thẳng vào quái").
 * Small copies of the approved platinum sword, drawn additive in pale gold so they read as energy, circle a centre, then each
 * blades weave on breathing loops through the area; a foe a blade passes through takes a hit.
 * Code only places and times the real model; nothing is drawn in code. */
import * as THREE from "three";
import type { TargetField } from "../targets";
import { buryBelowGround } from "./host";

export interface SwarmHost {
  targets: TargetField;
  /** A blow on beast i from (dx, dz); returns true if it died. */
  blow(i: number, dx: number, dz: number, power: number): boolean;
  /** A small strike flash at `at`. */
  struck(at: THREE.Vector3): void;
  /** Blade i has plunged into the ground at `at` (y = 0). */
  landed(i: number, at: THREE.Vector3): void;
}
/** Turn of the blade about its own axis so its flat face looks up (set from the model). */
const FACE = Math.PI / 2; // r17: 0 showed the blade edge-on from the play camera
const N = 18, HIST = 18, LEN = 3.3, TOUCH = 1.3, REACH = 7; // judges r23: blades strayed to the frame corners; keep them on the herd
const hash = (n: number) => { const s = Math.sin(n * 91.7 + 17.3) * 43758.5453; return s - Math.floor(s); };
/** A blade's flying style, rolled per cast (owner 12/12: every cast flew the same pattern): 0 hunter (tight turns, mid height),
 * 1 sweeper (wide low arcs), 2 diver (passes high, swoops down through the foe), 3 roamer (overshoots in a long loop). */
type Style = 0 | 1 | 2 | 3;
type Blade = { start: THREE.Vector3; entry: THREE.Vector3; p: THREE.Vector3; v: THREE.Vector3; d: THREE.Vector3; hist: THREE.Vector3[]; h: number; style: Style; dirn: number; ph: number; turnK: number; speedK: number; alt: number; over: number; target: number; hold: number; yaw: number; yawRate: number; vy: number; roll: number; hunting: boolean; fall: 0 | 1 | 2; gx: number; gz: number; ft: number };
const DOWN = new THREE.Vector3(0, -1, 0);

export class SwordSwarm {
  private mesh: THREE.InstancedMesh | null = null;
  private k = 1;
  private readonly blades: Blade[] = Array.from({ length: N }, () => ({
    start: new THREE.Vector3(), entry: new THREE.Vector3(), p: new THREE.Vector3(), v: new THREE.Vector3(), d: new THREE.Vector3(0, 0, -1),
    hist: Array.from({ length: HIST }, () => new THREE.Vector3()), h: 0, style: 0, dirn: 1, ph: 0, turnK: 1, speedK: 1, alt: 0, over: 0, target: -1, hold: 0, yaw: 0, yawRate: 0, vy: 0, roll: 0, hunting: false, fall: 0, gx: 0, gz: 0, ft: 0,
  }));
  private readonly cool = new Float32Array(4096);
  private readonly near = new Int32Array(256);
  private readonly taken = new Set<number>();
  private readonly ya = new THREE.Vector3(); private readonly za = new THREE.Vector3(); private readonly xa = new THREE.Vector3();
  private readonly ax = new THREE.Vector3(); private readonly qr = new THREE.Quaternion();
  private time = 0;
  /** Per-cast seed: every random choice below hashes it in, so no two casts fly alike. */
  private seed = 0;
  /** The finale's layout this cast: 0 inward spiral, 1 two rings at once, 2 onto the live foes, 3 a sweeping arc. */
  private finale = 0;
  private order: number[] = Array.from({ length: N }, (_, i) => i);
  private r(n: number): number { return hash(n * 1.37 + this.seed * 7.31); }
  hits = 0;
  private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly s = new THREE.Vector3();
  private readonly c = new THREE.Color(); private readonly a = new THREE.Vector3(); private readonly b = new THREE.Vector3();
  constructor(private readonly parent: THREE.Object3D, private readonly host: SwarmHost, private readonly compact = false) {}

  /** `source`: the centred sword holder (tip on -Y, `len` m long). */
  build(source: THREE.Object3D, len: number): THREE.MeshStandardMaterial | undefined {
    source.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(source.matrixWorld).invert();
    let geo: THREE.BufferGeometry | null = null, src: THREE.Material | null = null;
    source.traverse(o => {
      const mesh = o as THREE.Mesh; if (!mesh.isMesh || geo) return;
      geo = mesh.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld));
      src = mesh.material as THREE.Material;
    });
    if (!geo) return;
    // owner 12/12 (skill game-hero-presence-vfx: "the object stays itself"): the blades show the platinum model's own
    // metal, not an additive white copy that read as a flat stick; the aura (Wind-Silk Mantle) dresses them.
    const base = src as THREE.MeshStandardMaterial | null;
    const mat = base && "metalness" in base ? base.clone() : new THREE.MeshStandardMaterial({ color: 0xdcd6c8, metalness: .9, roughness: .3 });
    mat.emissive = new THREE.Color(.32, .3, .26); mat.emissiveIntensity = .55; mat.side = THREE.DoubleSide;
    buryBelowGround(mat); this.mesh = new THREE.InstancedMesh(geo, mat, N);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.renderOrder = 19; this.mesh.count = 0;
    this.mesh.setColorAt(0, this.c.setRGB(1, 1, 1));
    this.parent.add(this.mesh); this.k = (this.compact ? 2.82 : LEN) / len;
    return mat;
  }
  get ready(): boolean { return this.mesh !== null; }

  /** Start at `centre`: the blades fan out of it. */
  reset(centre: THREE.Vector3, seed = Math.random() * 1000): void {
    this.time = 0; this.hits = 0; this.cool.fill(0); this.taken.clear(); this.seed = seed;
    this.finale = Math.floor(this.r(901) * 3.999);
    if (this.compact) for (let i = 0; i < N; i++) this.order[i] = i;
    // The plunge order is shuffled per cast.
    for (let i = N - 1; i > 0; i--) { const j = Math.floor(this.r(700 + i) * (i + 1)); const t = this.order[i]!; this.order[i] = this.order[j]!; this.order[j] = t; }
    this.blades.forEach((bl, i) => {
      bl.style = Math.floor(this.r(i * 3 + 11) * 3.999) as Style; bl.dirn = this.r(i + 50) < .5 ? -1 : 1; bl.ph = this.r(i + 60) * 6.283;
      bl.turnK = bl.style === 0 ? 1.3 + .3 * this.r(i + 70) : bl.style === 1 ? .85 + .2 * this.r(i + 70) : bl.style === 3 ? .8 + .2 * this.r(i + 70) : 1.05;
      bl.speedK = .85 + .35 * this.r(i + 80) + (bl.style === 2 ? .15 : 0);
      bl.alt = bl.style === 1 ? -.35 : bl.style === 2 ? 1.6 + .8 * this.r(i + 90) : .3 * this.r(i + 90); bl.over = 0;
      bl.p.copy(centre).setY(1.2); bl.v.set(0, 0, 0); bl.h = this.r(i + 7); bl.target = -1; bl.hold = 0; bl.yawRate = 0; bl.vy = 0; bl.roll = 0; bl.hunting = false; bl.fall = 0; bl.ft = 0;
      for (const h of bl.hist) h.copy(bl.p);
    });
  }
  /** Blade i's place on its loop now: a drifting circle whose radius breathes between `r0` and `r1`, so blades weave
   * in and out across the whole area (owner 11/12: glide around and pass through foes; no dive-and-stab). */
  private path(i: number, centre: THREE.Vector3, out: THREE.Vector3, r0: number, r1: number): THREE.Vector3 {
    const bl = this.blades[i]!, dirn = bl.dirn, t = this.time;
    const a = i / N * Math.PI * 2 + bl.ph * .4 + dirn * t * (.9 + .5 * bl.h);
    const r = r0 + (r1 - r0) * (.5 + .5 * Math.sin(t * (.8 + .6 * this.r(i + 3)) + bl.ph));
    return out.set(centre.x + Math.cos(a) * r, .9 + .5 * Math.sin(t * 1.9 + bl.ph * 1.3) + .25 * this.r(i + 5) * 3, centre.z + Math.sin(a) * r * .92);
  }
  /** A new foe for blade i: a random live one within REACH of the centre that no other blade is chasing. */
  private pick(i: number, centre: THREE.Vector3): number {
    const T = this.host.targets; let best = -1, bs = -1; const seed = Math.floor(this.time * 4);
    for (let f = 0; f < T.size; f++) {
      if (!T.alive(f) || this.taken.has(f)) continue;
      const dx = T.x(f) - centre.x, dz = T.z(f) - centre.z; if (dx * dx + dz * dz > REACH * REACH) continue;
      const bl = this.blades[i]!, ex = T.x(f) - bl.p.x, ez = T.z(f) - bl.p.z, el = Math.hypot(ex, ez) || 1;
      const ahead = (Math.cos(bl.yaw) * ex + Math.sin(bl.yaw) * ez) / el; // 1 straight ahead, -1 behind
      // Hunters take what is ahead and near, roamers like far foes, divers and sweepers lean on chance: routes differ per cast.
      const st = bl.style, wAhead = st === 0 ? 1.4 : st === 3 ? .5 : .9, wFar = st === 3 ? .5 : st === 0 ? -.4 : 0;
      const sc = 1.3 * this.r(i * 977 + f * 13.1 + seed) + wAhead * ahead + wFar * el / REACH; if (sc > bs) { bs = sc; best = f; }
    }
    return best;
  }
  /** The finale (owner 12/12: no recall; each blade plunges hard into the ground): blade i leaves its flight, picks a
   * spot just ahead (a foe within 4 m if there is one) and dives into it, gathering speed. */
  /** `seat` ≥ 0: that place of an even double ring round the centre, whatever the layout rolled for the cast. */
  plunge(i: number, centre: THREE.Vector3, seat = -1): void {
    const bl = this.blades[i]!; if (bl.fall) return; bl.fall = 1; bl.ft = 0;
    if (this.compact) {
      bl.start.copy(bl.p);
      bl.entry.copy(bl.p).addScaledVector(bl.v, .085);
      bl.entry.y = Math.max(3.8, bl.entry.y + 1.4);
    }
    if (seat >= 0) {
      const inner = seat % 3 === 0, m = inner ? N / 3 : N * 2 / 3, q = inner ? seat / 3 : seat - 1 - Math.floor(seat / 3), a = this.r(905) * 6.283 + (q + (inner ? .5 : 0)) / m * 6.283 + (this.r(i + 310) - .5) * .16, r = (inner ? 3.7 : 7.1) + (this.r(i + 300) - .5) * .7;
      bl.gx = centre.x + Math.cos(a) * r; bl.gz = centre.z + Math.sin(a) * r * .9; return;
    }
    // judges r23: plunges stay round the planted sword; owner 12/12: the layout changes per cast.
    const k = this.order.indexOf(i), u = k / N, a0 = this.r(905) * 6.283, jr = (this.r(i + 300) - .5) * .9, ja = (this.r(i + 310) - .5) * .35;
    let a = 0, r = 0;
    if (this.finale === 0) { a = a0 + k * 2.39996 * (this.r(906) < .5 ? 1 : -1); r = 7.2 - u * 4.2; } // inward spiral
    else if (this.finale === 1) { const inner = k % 2; a = a0 + (Math.floor(k / 2) / (N / 2)) * 6.283 + inner * .35; r = inner ? 3.4 : 6.6; } // two rings
    else if (this.finale === 3) { a = a0 + (u - .5) * 3.8; r = 4.4 + (k % 3) * 1.2; } // judges r29: random radii clumped // a sweeping arc, one side to the other
    if (this.finale === 2) {
      // Onto the live foes nearest the sword (one blade each); empty ground in a loose ring when foes run out.
      const T = this.host.targets; let best = -1, bd = 1e9;
      for (let f = 0; f < T.size; f++) { if (!T.alive(f) || this.taken.has(-f - 1)) continue; const dx = T.x(f) - centre.x, dz = T.z(f) - centre.z, d = dx * dx + dz * dz; if (d < bd && d < 64) { bd = d; best = f; } }
      if (best >= 0) { this.taken.add(-best - 1); bl.gx = this.host.targets.x(best); bl.gz = this.host.targets.z(best); return; }
      a = a0 + k * 2.39996; r = 4 + 3 * this.r(i + 330);
    }
    a += ja; r = Math.max(2.2, r + jr);
    r = Math.max(r, 2.2); // judges r36: blades piled on the planted sword
    bl.gx = centre.x + Math.cos(a) * r; bl.gz = centre.z + Math.sin(a) * r * .9;
    // At least 1.3 m from every blade already falling (judges r29: overlapping clumps).
    for (let pass = 0; pass < 3; pass++) for (const o of this.blades) { if (o === bl || !o.fall) continue; const dx = bl.gx - o.gx, dz = bl.gz - o.gz, dd = Math.hypot(dx, dz);
      if (dd < 1.3) { const ux = dd > 1e-3 ? dx / dd : Math.cos(a), uz = dd > 1e-3 ? dz / dd : Math.sin(a); bl.gx = o.gx + ux * 1.3; bl.gz = o.gz + uz * 1.3; } }
  }
  /** The great sword struck at `centre`: every blade bursts out of the strike, fanning out in its own direction. */
  scatter(centre: THREE.Vector3): void {
    this.blades.forEach((bl, i) => {
      const a = i / N * 6.283 + this.r(i + 400) * .6, sp = 12 + 8 * this.r(i + 410);
      bl.p.set(centre.x + Math.cos(a) * .6, 1 + .8 * this.r(i + 420), centre.z + Math.sin(a) * .6);
      bl.v.set(Math.cos(a) * sp, 2 + 3 * this.r(i + 430), Math.sin(a) * sp); bl.d.copy(bl.v).normalize();
      for (const h of bl.hist) h.copy(bl.p);
    });
  }
  /** When blade i leaves its flight, in seconds after the finale starts: in the shuffled order, with a little jitter; the two
   * rings land in two waves, the arc sweeps across. */
  plungeDelay(i: number): number {
    const k = this.order.indexOf(i), j = (this.r(i + 340) - .5) * .04;
    if (this.finale === 1) return (k % 2) * .32 + Math.floor(k / 2) * .022 + j;
    if (this.finale === 3) return k * .042 + j;
    return k * .05 + j;
  }
  /** One frame. `alpha` fades the swarm; `harm` turns contact damage on. Without `hunt` the blades loop between radii
   * `r0` and `r1`; with it each blade homes on its own foe with a limited turn rate, sweeps through it, flies on and
   * curves round to the next (owner 11/12: many paths, many targets, not just circling). */
  update(dt: number, centre: THREE.Vector3, harm: boolean, alpha: number, r0 = 2, r1 = 3.2, hunt = false): void {
    if (!this.mesh) return;
    this.time += dt; const T = this.host.targets;
    for (let f = 0; f < this.cool.length; f++) if (this.cool[f]! > 0) this.cool[f]! -= dt;
    for (let i = 0; i < N; i++) {
      const bl = this.blades[i]!;
      if (bl.fall === 2) { for (const h of bl.hist) h.copy(bl.p); continue; }
      if (this.compact && bl.fall === 1) {
        // Cubic approach with a vertical final tangent. Keep the high point over the field,
        // then expose most of the planted model at the 55° play camera.
        bl.ft += dt;
        const u = Math.min(1, bl.ft / (.39 + .07 * bl.h)), v = 1 - u;
        const contact = this.a.set(bl.gx, 1.34, bl.gz), high = this.b.set(bl.gx, 6.2, bl.gz);
        bl.v.copy(bl.p).negate();
        bl.p.copy(bl.start).multiplyScalar(v * v * v).addScaledVector(bl.entry, 3 * v * v * u)
          .addScaledVector(high, 3 * v * u * u).addScaledVector(contact, u * u * u);
        bl.v.add(bl.p).multiplyScalar(1 / Math.max(dt, 1e-5));
        if (bl.v.lengthSq() > 1e-6) bl.d.copy(bl.v).normalize();
        bl.roll *= Math.exp(-dt * 8);
        if (u >= 1) {
          bl.d.copy(DOWN); bl.fall = 2; bl.v.setScalar(0); bl.roll = 0;
          this.host.landed(i, contact.setY(0));
        }
        for (let h = HIST - 1; h > 0; h--) bl.hist[h]!.copy(bl.hist[h - 1]!);
        bl.hist[0]!.copy(bl.p);
        continue;
      }
      if (bl.fall === 1) {
        // Dive: bend toward a point under the spot, speed builds to ~36 m/s, the tip swings down.
        bl.ft += dt; const hx = bl.gx - bl.p.x, hz = bl.gz - bl.p.z, over = hx * hx + hz * hz < 4 || bl.ft > .4;
        const sp = over ? Math.min(42, bl.v.length() + 110 * dt) : Math.min(26, Math.max(14, bl.v.length() + 30 * dt));
        const want = over ? this.b.set(hx * .3, -1, hz * .3).normalize() : this.b.set(hx, 4.5 - bl.p.y, hz).normalize();
        const cur = this.a.copy(bl.v).normalize().lerp(want, Math.min(1, dt * (over ? 12 : 9))).normalize();
        bl.v.copy(cur).multiplyScalar(sp); bl.p.addScaledVector(bl.v, dt); bl.d.copy(cur); if (over) bl.d.lerp(DOWN, .55).normalize(); // judges r37: plunges at random tilts read as clutter bl.roll *= Math.max(0, 1 - dt * 6);
        const sink = LEN * .1; // the blade's middle just above the ground: nearly half of it is buried
        if (bl.p.y <= sink) {
          bl.d.copy(this.b.set(bl.d.x * .25, -1, .5 + bl.d.z * .25)).normalize(); // upright, hilt leaning away from the 55° camera so the buried blade still reads
          bl.p.y = sink; bl.fall = 2; bl.v.set(0, 0, 0);
          this.host.landed(i, this.b.copy(bl.p).addScaledVector(bl.d, (-bl.p.y) / Math.min(-.2, bl.d.y)).setY(0));
        }
        for (let h = HIST - 1; h > 0; h--) bl.hist[h]!.copy(bl.hist[h - 1]!); bl.hist[0]!.copy(bl.p);
        continue;
      }
      if (!hunt) {
        const goal = this.path(i, centre, this.a, r0, r1);
        // Steer to the loop point with a speed cap: smooth when the centre jumps (hero -> target), glides otherwise.
        const want = this.b.copy(goal).sub(bl.p).multiplyScalar(6); if (want.length() > 26) want.setLength(26);
        bl.v.lerp(want, Math.min(1, dt * 8));
      } else {
        // Smooth flight (owner 12/12: turns snapped "thẳng thẳng rồi nghiêng sang"): the heading changes through an eased
        // turn rate (it builds up and settles), height follows a soft spring, and the speed stays steady.
        if (!bl.hunting) { bl.hunting = true; bl.yaw = Math.atan2(bl.v.z, bl.v.x); bl.yawRate = 0; bl.vy = bl.v.y; }
        bl.hold -= dt;
        if (bl.hold <= 0 && (bl.target < 0 || !T.alive(bl.target))) { if (bl.target >= 0) this.taken.delete(bl.target); bl.target = this.pick(i, centre); if (bl.target >= 0) this.taken.add(bl.target); }
        const aim = bl.target >= 0 ? this.a.set(T.x(bl.target), .9, T.z(bl.target)) : this.path(i, centre, this.a, r0, r1);
        const dx = aim.x - bl.p.x, dz = aim.z - bl.p.z, dist = Math.hypot(dx, dz);
        if (bl.target >= 0 && dist < 1.1) {
          this.taken.delete(bl.target); bl.target = -1;
          // After a pass: hunters cut back at once, roamers fly on in a long loop, the rest carry on a beat (rolled per pass).
          bl.hold = bl.style === 3 ? .35 + .25 * this.r(i * 41 + this.hits) : bl.style === 0 ? .08 + .1 * this.r(i * 43 + this.hits) : .16 + .22 * this.r(i * 47 + this.hits);
          bl.over = bl.style === 3 || this.r(i * 53 + this.hits) < .25 ? (this.r(i * 59 + this.hits) < .5 ? -1 : 1) : 0;
        }
        // Too far from the fight: head back toward the centre.
        const ox = centre.x - bl.p.x, oz = centre.z - bl.p.z, far = ox * ox + oz * oz > (REACH - 1) ** 2; // r28: wide-turning blades strayed to the frame edge
        let want = 0;
        if (far) want = Math.atan2(oz, ox) - bl.yaw; else if (bl.hold <= 0) want = Math.atan2(dz, dx) - bl.yaw; else if (bl.over) want = bl.over * 1.2; // a looping overshoot
        want = Math.atan2(Math.sin(want), Math.cos(want)); // wrap to [-pi, pi]
        const maxTurn = (2.6 + 1.2 * bl.h) * bl.turnK * (far ? 1.7 : 1), wantRate = Math.max(-maxTurn, Math.min(maxTurn, want * 2));
        bl.yawRate += (wantRate - bl.yawRate) * Math.min(1, dt * 3.4);
        // Preserve the initial scatter (which sets the wind direction). Bank sooner as a
        // blade approaches the narrow side of the field, before its turning circle escapes.
        const edge = this.compact ? THREE.MathUtils.smoothstep(Math.hypot(ox * .78, oz), 5.1, 8.4) : 0;
        if (edge > 0) {
          const inward = Math.atan2(oz, ox) - bl.yaw;
          const turn = Math.atan2(Math.sin(inward), Math.cos(inward));
          bl.yawRate += (THREE.MathUtils.clamp(turn * 5, -9, 9) - bl.yawRate) * edge * Math.min(1, dt * 18);
        }
        bl.yaw += bl.yawRate * dt;
        // Height by style: sweepers skim low, divers ride high and drop onto the foe in the last metres.
        const speed = (12 + 5 * bl.h) * bl.speedK, cruise = 1.6 + bl.alt, goalY = bl.hold > 0 ? 1.8 + bl.alt * .6 : dist < (bl.style === 2 ? 3.2 : 5) ? .9 + (bl.style === 1 ? -.3 : 0) : cruise;
        bl.vy += ((goalY - bl.p.y) * 2.2 - bl.vy) * Math.min(1, dt * 2.5);
        const cruiseSpeed = speed * (1 - .33 * edge);
        bl.v.set(Math.cos(bl.yaw) * cruiseSpeed, bl.vy, Math.sin(bl.yaw) * cruiseSpeed);
        bl.roll += (Math.max(-.6, Math.min(.6, -bl.yawRate * .3)) - bl.roll) * Math.min(1, dt * 3); // bank into the turn
      }
      bl.p.addScaledVector(bl.v, dt);
      if (bl.hunting) bl.d.copy(bl.v).normalize();
      else if (bl.v.lengthSq() > .5) bl.d.lerp(this.b.copy(bl.v).normalize(), Math.min(1, dt * 7)).normalize();
      if (!hunt) { bl.hunting = false; bl.roll *= Math.max(0, 1 - dt * 3); }
      for (let h = HIST - 1; h > 0; h--) bl.hist[h]!.copy(bl.hist[h - 1]!); bl.hist[0]!.copy(bl.p);
      // Contact: a foe the blade passes through takes a hit (each foe at most every 0.45 s from the whole swarm).
      if (harm && alpha > .3) {
        const n = T.inCircle(bl.p.x, bl.p.z, TOUCH, this.near);
        for (let j = 0; j < n; j++) {
          const f = this.near[j]!; if (f >= this.cool.length || this.cool[f]! > 0 || !T.alive(f)) continue;
          this.cool[f] = .45; let dx = bl.d.x, dz = bl.d.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
          this.host.blow(f, dx, dz, .4); this.host.struck(this.b.set(T.x(f), .8, T.z(f))); this.hits++;
        }
      }
    }
    let n = 0; const sc = this.k * (.85 + .15 * alpha);
    if (alpha > .01) for (const bl of this.blades) {
      // Local -Y (the tip) along d; local Z stays as close to the sky as it can, then the bank rolls it about d.
      const yl = this.ya.copy(bl.d).negate(), zl = this.za.set(0, 1, 0).addScaledVector(yl, -yl.y);
      if (zl.lengthSq() < 1e-4) zl.set(0, 0, 1); zl.normalize(); const xl = this.xa.crossVectors(yl, zl);
      this.m.makeBasis(xl, yl, zl); this.q.setFromRotationMatrix(this.m).multiply(this.qr.setFromAxisAngle(this.ax.set(0, 1, 0), bl.roll + FACE));
      const stake = this.compact ? THREE.MathUtils.smoothstep(bl.ft, .08, .38) : 0;
      const size = sc * (this.compact ? THREE.MathUtils.smoothstep(alpha, 0, .75) : 1);
      this.m.compose(bl.p, this.q, this.s.set(size * (1 + .26 * stake), size * (1 + .5 * stake), size * (1 + .26 * stake)));
      this.mesh.setMatrixAt(n, this.m); this.mesh.setColorAt(n, this.c.setRGB(alpha, alpha, alpha)); n++;
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  /** Where blade i is now, which way its tip points, how fast it moves, and whether it is diving. */
  at(i: number): THREE.Vector3 { return this.blades[i]!.p; }
  dir(i: number): THREE.Vector3 { return this.blades[i]!.d; }
  /** Blade i's place k frames ago (k < 18). */
  past(i: number, k: number): THREE.Vector3 { return this.blades[i]!.hist[k]!; }
  speed(i: number): number { return this.blades[i]!.v.length(); }
  diving(i: number): boolean { return this.blades[i]!.fall === 1; }
  planted(i: number): boolean { return this.blades[i]!.fall === 2; }
  get count(): number { return N; }
  hide(): void { if (this.mesh) this.mesh.count = 0; }
}
