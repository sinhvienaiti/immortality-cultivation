// golden-palm/r17-src/sutra12w.ts · SHA-256 0361c417370a1da79e5732aa11e29cc95a7c9d353a072eadc7b5e78998001ebd
/** Buddha Palm r17. The simulation owns the cast. The film clock advances in whole 60 Hz steps,
 * including skipped display frames, so the cut and the 120-tick rest match the recorded cues. */
import type { ForgePage } from "../view";
import * as THREE from "three"; import { hash } from "../light-skill-kit"; import { Palm26, S9 } from "./palm26"; import { Court26 } from "./court26"; import { Blow26, BURN0, T2 } from "./blow26"; import { GRADE, J16, LIT, LIVE16, LOW, Low26, MID, OVER16, type Stood } from "./low26"; import { AIR17, HOLD17, KH17, PACE } from "./low26"; import { PACE_H } from "./herd26"; import { EYE, Live } from "./live26";
const MATCH = { tilt: 42 * Math.PI / 180, fov: 28 };
const c01 = (x: number) => Math.min(1, Math.max(0, x)), sm = (x: number) => { const k = c01(x); return k * k * (3 - 2 * k); }, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** the match's view until TILT, then one move up into the sky, which stands TURN frames later */ export const TILT = 26, TURN = 42; export const CUTB = 72, CUTD = CUTB + Math.round(S9.over * 60), CUTC = CUTD + LOW, FILM = 473, OVER = FILM + 66; /** the ground is struck this long before the cloud opens */ const SOON = .22; /** the climb, in frames */ const CLIMB = 46; /** so long after the hit opens there is still some of the palm to be seen */ const SEEN = 5.1;
/** THE ONE CLOCK (18.4): how many frames of the film a sixtieth of a second is worth. Through the cloud slowly; the hang; the fall about a second, quicker at its very end; the hit in slow motion until the dust takes the eye; then the match's own time. */
/* r12p's, 30 frames later for the longer way up; from the end of the press on it is new */ const PLAN = [[0, 1], [70, 1], [76, .54], [122, .56], [136, .92], [226, .92], [234.6, .115], [239.2, .115], [242, .38], [244, .38], [246, .22], [262, .24], [268, .44], [276, .82], [283, 1], [999, 1]] as const;
export const RATE = (f: number) => { let i = 1; while (i < PLAN.length - 1 && f >= PLAN[i]![0]) i++; const [a, x] = PLAN[i - 1]!, [b, y] = PLAN[i]!; return x + (y - x) * sm((f - a) / (b - a)); };
/** the hit's eye: pixels a metre at his place, and how far low26 has pushed in when it opens (.10 of 6.63 m) */ const M = 104, PUSH = .66; /** the same eye over the print, so that its middle finger lies where the hand's stood */ const LOWEYE = { x: -1.3, y: 2.51, z: 7.9 };
/** kind, place and distance of the herd at the fingertips: the first three numbers of low26 `thrown` */ const STAND = [[1, 1010, 1.26], [0, 395, 1.30], [1, 1180, 1.50], [0, 300, 1.52], [0, 1110, 1.18], [2, 742, 1.12], [1, 215, 1.80], [0, 1420, 1.85], [2, 1330, 1.40], [1, 1560, 2.1], [0, 90, 2.0], [1, 1000, 2.1], [0, 1270, 1.9], [2, 330, 1.7], [0, 470, 2.0], [1, 1240, 2.3], [0, 700, 2.4], [2, 1080, 1.9], [0, 250, 2.5], [1, 480, 2.6], [0, 1400, 2.6]] as const;
/** r16: those of them that would stand on the middle finger when it lands step out from under it while it comes down: how far, painting pixels */ const ASIDE: Record<number, number> = J16 ? { 0: 62, 11: 125, 16: -120, 17: 110 } : {};
export class Sutra12wFilm {
  private readonly wide = new Live(1920, 1080, 27); private readonly close = new Live(512, 512, 28); /** r16: those of the herd that the fingers come down on or before */ private readonly wideB = new Live(1920, 1080, 27);
  readonly group = new THREE.Group();
  readonly loaded: Promise<void>;
  ready = false;
  error = null;
  active = false;
  clock = 0;
  private tick = 0;
  readonly hero = V(0, 0, 3);
  readonly home = { at: V(), look: V(), fov: 28 };
  private f = 0; private liveB = 0; private liveD = 0; private held = false;
  private readonly palm = new Palm26();
  private readonly court = new Court26();
  private readonly strike = new Blow26(this.court);
  private readonly low = new Low26(this.court.u.tSD);
  private readonly remove: () => void;
  get apart() { return [...this.palm.apart, ...this.low.apart]; }
  constructor(private readonly parent: THREE.Object3D, private readonly host: ForgePage) {
    parent.add(this.group);
    this.group.add(this.court.group, this.strike.group);
    this.group.visible = this.strike.group.visible = false;
    this.remove = host.overlay({
      draw: r => this.draw11(r),
      warm: async r => {
        if (!this.ready || this.active) return;
        // Frame 56 is the first fog-free, linear actor draw. The ordinary
        // scene warm-up uses fog and, on Low, a different output program.
        const scene = host.scene, herd = scene.getObjectByName("crowd") ?? null;
        const hidden: THREE.Object3D[] = [];
        const empty: THREE.InstancedMesh[] = [];
        herd?.traverse(o => {
          if (!(o instanceof THREE.InstancedMesh) || o.name === "crowd-shadows") return;
          if (!o.visible) { hidden.push(o); o.visible = true; }
          if (!o.count && o.instanceMatrix.count) { empty.push(o); o.count = 1; }
        });
        try {
          this.wide.who(scene, herd);
          this.wide.shoot(r, V(0, 5.5, 12), 0, 0, 1672, 941);
        } finally {
          for (const o of hidden) o.visible = false;
          for (const m of empty) m.count = 0;
        }
      },
    });
    this.loaded = this.load();
  }
  private async load() {
    const base = "/assets/immortality-cultivation/vfx/buddha/", up = this.host.upload!;
    this.palm.live.value = this.wide.tex.value;
    this.low.live.value = this.close.tex.value;
    await this.palm.load(base + "palm9/");
    for (const t of this.palm.textures()) up(t);
    await this.court.load(base + "palm10/", base + "art-src/", up);
    await this.strike.load(base + "palm14/", up);
    await this.low.load(base + "palm16/", up);
    this.low.before(this.palm.court, this.wide.tex, this.wideB.tex, this.palm.u as unknown as Record<string, THREE.IUniform>);
    this.ready = true;
  }
  // The overlay is drawn after the composer. Compile the actual canvas
  // variants as well as the linear ones used inside the film.
  async linkFilm(r: THREE.WebGLRenderer) {
    const previous = r.getRenderTarget();
    let links: Promise<THREE.Object3D>[];
    try {
      r.setRenderTarget(null);
      links = this.apart.map(scene => r.compileAsync(scene, this.host.camera));
    } finally { r.setRenderTarget(previous); }
    await Promise.all(links);
  }
  *prepareWater(r: THREE.WebGLRenderer) {
    const target = new THREE.WebGLRenderTarget(8, 8);
    const draw = (job: () => void) => {
      const was = r.getRenderTarget(), auto = r.autoClear;
      try { r.setRenderTarget(target); job(); }
      finally { r.autoClear = auto; r.setRenderTarget(was); }
    };
    try {
      this.low.view(this.host.camera, this.court.rim);
      draw(() => this.low.warm(r));
      for (const t of [-.2, .7, 2.78, 2.86]) {
        yield;
        this.palm.update(t);
        draw(() => this.palm.touch(r));
      }
      this.palm.update(0);
    } finally { target.dispose(); }
  }
  dispose() {
    this.clear(); this.remove();
    this.wide.dispose(); this.close.dispose(); this.wideB.dispose();
    this.palm.dispose(); this.low.dispose();
  }
  private readonly cloth: { c: THREE.Color; was: THREE.Color }[] = [];
  private readonly dark = new THREE.Color(.20, .15, .11);
  private inked(k: number) {
    if (!this.cloth.length && k > 0) this.host.scene.getObjectByName("hero-a3")?.traverse(o => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      for (const q of Array.isArray(m.material) ? m.material : [m.material]) {
        const c = (q as THREE.MeshStandardMaterial).color;
        if (c?.isColor && !this.cloth.some(p => p.c === c)) this.cloth.push({ c, was: c.clone() });
      }
    });
    for (const p of this.cloth) p.c.copy(p.was).lerp(this.dark, k);
    if (!k) this.cloth.length = 0;
  }
  clear() {
    if (!this.active) return;
    this.group.visible = this.active = false;
    this.taken = []; this.low.stood = [];
    Object.assign(this.low.hold, { off: 0, h: 0, r: 0 });
    this.palm.u.uFront.value = -1;
    this.low.off(); this.court.show(false); this.court.shade(0);
    this.court.u.uCloud.value = this.court.u.uFade.value = this.court.u.uDie.value = 0;
    this.strike.group.visible = false;
    this.inked(0); this.f = 0; this.host.dim(1);
  }
  cast() {
    if (!this.ready) return;
    this.clear();
    this.court.u.uHero.value.copy(this.hero);
    this.group.visible = this.active = true;
    this.clock = this.tick = this.liveB = this.liveD = this.f = 0;
    this.held = false;
    this.court.show(true); this.court.update(0, -1, 0);
  }
  update(dt: number) {
    this.clock += dt;
    while (this.active && this.tick < Math.floor(this.clock * 60 + 1e-6)) {
      ++this.tick;
      this.advance(1 / 60);
    }
  }
  private advance(dt: number) {
    if (!this.active) return; const was = this.f, H17 = this.low.hold, d17 = dt * 60, rest = was >= CUTD + KH17 && H17.h < HOLD17, rate = rest ? AIR17(H17.h) : RATE(was), f = this.f = rest ? was : (was < CUTD && was + dt * 60 * rate >= CUTD ? CUTD + 2.92 /* r14: one frame it falls, on the next it has struck */ : was + dt * 60 * rate), C = this.court, H = this.host; PACE.k = PACE_H.k = rate; if (was < CUTB && f >= CUTB) { this.palm.tilt(0, 1, 1, 0); } if (was < CUTB) this.liveB = 0; else this.liveB += dt * 60; if (was < CUTD) this.liveD = 0; else this.liveD += dt * 60; /* r17: the hand's clock waits, the air's runs on */ if (rest) { H17.h = Math.min(HOLD17, H17.h + d17); H17.off += rate * d17; } if (H17.h > 0) H17.r += d17; if (f >= OVER) { this.clear(); return; } if (J16 && was < CUTD && f >= CUTD) this.stand16();
    const b = (f - CUTC) / 60 + SOON; C.u.uPit.value = f < CUTC - 6 ? 0 : .52 * (1 - sm((f - CUTC - 18) / 32)); /* the painted shots cover the whole view: neither court nor lab is drawn under them */ this.court.group.visible = f < CUTB || f >= CUTC - 6;
    if (f < CUTB + 6) { const w = this.rising(f); this.low.rise(w.e, w.v, f, TILT - 8); } else if (f < CUTD) this.low.off(); else if (f < CUTC) this.low.hitAt(f - CUTD, this.liveD); else { const w = this.rising2(f); this.low.open(f - CUTC); this.low.climb(w.e < .97 ? { k: f - CUTD, live: this.liveD, ...w } : null); }
    if (f < CUTB) { /* A (r12s): his call is answered by the weather: a wind, soft shades of cloud over the floor, the light goes gold, grit and gold leave the ground, the beasts stop and look up. No shape in any of it. */ const f_ = f * 34 / TILT, g = sm(f_ / 34), w = this.rising(f); C.update(f / 60 + 3, -1, .30 + .70 * g); C.shade(0); C.u.uCloud.value = sm(f_ / 16); C.u.uDay.value = 1 - .20 * g; C.u.uGold.value = .62 * sm((f_ - 5) / 26); C.u.uLift.value = sm((f_ - 6) / 22); H.dim(1 - .16 * g); if (f >= TILT) { this.palm.tilt(w.down, w.zoom, w.show, w.far); this.palm.update((f - CUTB) / 60, (f - CUTB) / 60); } }
    else if (f < CUTD + SEEN) { const near = this.near_(f); this.palm.stand(near.x, near.y, near.z, near.k); this.palm.update((f - CUTB) / 60, this.liveB / 60); if (was < CUTB) { H.dim(1); C.shade(0); C.u.uCloud.value = 0; } if (f >= CUTD && was < CUTD) { C.again(); H.dim(.24); } }
    if (f >= CUTC - 6) { /* the real court, under the dust until the hand has let go of it */ if (!this.held) { this.held = true; C.again();  } const a = Math.max(b, .04) + T2, day = sm((f - FILM + 32) / 30); C.shade(0); C.u.uDie.value = sm((f - FILM - 2) / 26); C.u.uFade.value = c01((f - FILM - 8) / (OVER - FILM - 14)); this.strike.update(a); C.update(f / 60, a, 0, day); /* the painted light goes with us */ { const g = GRADE(Math.max(0, f - CUTC - 14)); C.u.uDay.value += .26 * g; C.u.uGold.value = Math.max(C.u.uGold.value, .30 * g); H.dim(.22 + .56 * sm((b - .3) / 1.2) + .22 * day + .40 * g * (1 - sm((b - .3) / 1.2))); } this.inked(1 - sm((b - .45) / .9)); }
  }
  /** under the palm: the eye goes in from the painter's place to the one the hit is seen from, close behind him and to his right, so that man, herd and floor stand there already when the light opens */
  private near_(f: number) { const o = this.hero, k0 = c01((f - (CUTB + 163.6)) / (CUTD - CUTB - 163.6)), k = k0 * k0 * (3 - 2 * k0) * .55 + k0 * .45 * k0; return { x: o.x + (836 - 618) / M * k, y: EYE.h + (261 / M - EYE.h) * k, z: o.z + EYE.back + (800 / M - PUSH - EYE.back) * k, k }; }
  // Crowd compacts its slots and shares one instance buffer with the outline and rim.
  // Borrow the matrices only during a Live pass. Nothing is written back into the sim.
  private taken: { c: Stood; on: { m: THREE.InstancedMesh; i: number; was: THREE.Matrix4 }[] }[] = [];
  private man16 = 99;
  private readonly offset = V();
  private gather() {
    this.offset.setFromMatrixPosition(this.parent.matrixWorld);
    const rows: { m: THREE.InstancedMesh; i: number; was: THREE.Matrix4; kind: number; g: number }[] = [];
    const buffers = new Set<THREE.InstancedBufferAttribute>();
    this.host.scene.getObjectByName("crowd")?.traverse(o => {
      const m = o as THREE.InstancedMesh;
      if (!m.isInstancedMesh || !m.visible || buffers.has(m.instanceMatrix) || m.name === "crowd-shadows") return;
      buffers.add(m.instanceMatrix);
      const kind = /boar|pig/.test(m.name) ? 1 : /kama|crow/.test(m.name) ? 2 : 0;
      for (let i = 0; i < m.count; ++i) {
        const was = new THREE.Matrix4();
        m.getMatrixAt(i, was);
        if (Math.abs(was.determinant()) < 1e-6) continue;
        const p = V().setFromMatrixPosition(was).sub(this.offset);
        was.setPosition(p);
        rows.push({ m, i, was, kind, g: -1 });
      }
    });
    const free = new Set(rows.filter(row => V().setFromMatrixPosition(row.was).distanceTo(this.hero) <= 26));
    for (const [j, [kind, x0, z0]] of STAND.entries()) {
      const x = (836 - 618) / M + (x0 - 836) * z0 / 120.6, z = 3 + 800 / M - z0 * 800 / 120.6;
      let best, score = Infinity;
      for (const row of free) {
        const p = row.was.elements, d = Math.hypot(p[12]! - x, p[14]! - z) + (row.kind === kind ? 0 : 12);
        if (d < score) { best = row; score = d; }
      }
      if (!best) break;
      free.delete(best); best.g = j;
      const p = V().setFromMatrixPosition(best.was), k = sm((this.liveB - 176 - 14 * hash(j * 3.3)) / 100);
      p.x += (x - p.x) * k + (ASIDE[j] ?? 0) * z0 / 120.6 * sm((this.liveB - 244) / 42);
      p.z += (z - p.z) * k;
      best.was.setPosition(p);
    }
    return rows;
  }
  private stand16() {
    const e = this.near_(CUTD);
    this.low.stood = [];
    for (const row of this.gather()) {
      const p = row.was.elements, d = e.z - p[14]!, g = row.g;
      if (d < 1 || d > 27) continue;
      const k = 800 / d, x = 836 + (p[12]! - e.x) * k, y = 638 + e.y * k;
      if (x < -160 || x > 1832) continue;
      const c: Stood = { kind: row.kind, x, y, k, flip: p[0]! >= 0 ? -1 : 1, way: 0, size: 1, g,
        at: Low26.when(x, y), seed: this.low.stood.length + 1, back: g < 0 && y < (x < 330 ? 768 : x > 1370 ? 750 : 884),
        over: ASIDE[g] ? 20 : OVER16, now: null, gone: false };
      this.low.stood.push(c);
      this.taken.push({ c, on: [row] });
    }
    this.man16 = this.low.man16 = Low26.when(618, 899);
  }
  /** puts one half of the herd where it is now; the other half is not there */
  private put16(back: boolean) { const e = this.near_(CUTD), none = new THREE.Matrix4().makeScale(0, 0, 0), M_ = new THREE.Matrix4(), A = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q0 = new THREE.Quaternion(), I = new THREE.Quaternion(), ax = (x: number, y: number, z: number, a: number) => new THREE.Quaternion().setFromAxisAngle(V(x, y, z), a), dirty = new Set<THREE.InstancedMesh>();
    for (const { c, on } of this.taken) for (const o of on) { let m: THREE.Matrix4 = o.was; if (c.gone || c.back !== back) m = none; else if (c.now) { const w = c.now, d = 800 * c.size / w.m, high = MID[c.kind as 0 | 1 | 2] * c.size, P = V(e.x + (w.x - 836) * d / 800, e.y - (w.y - 638) * d / 800, e.z - d), roll = ax(0, 0, 1, -w.rot).multiply(ax(1, 0, 0, w.turn * Math.PI * 2)); if (w.free) Q.copy(roll); else { const s = V(); o.was.decompose(V(), Q0, s); const yaw = w.side > 0 ? -w.way * Math.PI / 8 : Math.PI + w.way * Math.PI / 8; Q.copy(roll).multiply(ax(0, 1, 0, yaw)).multiply(Q0.invert()); Q.copy(I.identity().slerp(Q.clone(), w.e)); } M_.makeRotationFromQuaternion(Q).setPosition(P); A.makeTranslation(-o.was.elements[12]!, -high, -o.was.elements[14]!).multiply(o.was); m = M_.multiply(A).clone(); }
      if (o.i >= o.m.count) continue; o.m.setMatrixAt(o.i, m === none ? m : m.clone().setPosition(V().setFromMatrixPosition(m).add(this.offset))); dirty.add(o.m); } for (const m of dirty) m.instanceMatrix.needsUpdate = true; }
  /** the one move of the eye, at frame f: it comes down out of the match's place to the painter's (faster, so that it stands when the painted ground comes in) and tilts up without a halt. e = how far the horizon has come, v = speed */
  private rising(f: number) { const T = (x: number) => { const k = c01(x); return k * k * k * (k * (k * 6 - 15) + 10); }, x = (f - TILT) / TURN, k = T(x), kp = T(x / .84), tan1 = 167.5 / 800, a0 = -MATCH.tilt, a1 = Math.atan(tan1), at = (q: number) => { const a = a0 + (a1 - a0) * q, half = MATCH.fov / 2 * Math.PI / 180, th = Math.tan(half) + (470.5 / 800 - Math.tan(half)) * q, zoom = 470.5 / 800 / th; return { a, th, zoom, hy: 470.5 - Math.tan(a) / th * -470.5 }; }, n = at(k), h0 = at(0).hy, h1 = at(1).hy, e = (n.hy - h0) / (h1 - h0), pos = V().lerpVectors(this.home.at, V(this.hero.x, EYE.h, this.hero.z + EYE.back), kp); return { ...n, e: x > 1 ? 1 + (x - 1) * .8 : e, v: x <= 0 || x >= 1 ? 0 : 16 * k * (1 - k) * k * (1 - k) + 0, pos, down: 167.5 - 800 * Math.tan(n.a), show: sm((x - .77) / .20), far: 1.75 * 800 * pos.y / 96 + 46 }; }
  /** the way back, one move: from where the hit was seen (over the print as it was over the hand) up to the match's place, looking down more and more. e = how far, down = the tilt in picture pixels, zoom = the lens, far = where the court ends, in the picture */
  private rising2(f: number) { /* a > 0 looks up */ const x = c01((f - CUTC + 3) / CLIMB), e = x * x * x * (x * (x * 6 - 15) + 10), a0 = Math.atan(167.5 / 800), a1 = -MATCH.tilt, half = Math.tan(MATCH.fov / 2 * Math.PI / 180), q = Math.min(1, e), a = a0 + (a1 - a0) * q, th = 470.5 / 800 + (half - 470.5 / 800) * q, pos = V().lerpVectors(V(LOWEYE.x, LOWEYE.y, LOWEYE.z), this.home.at, q); return { e, a, th, pos, zoom: 470.5 / 800 / th, down: 167.5 - 800 * Math.tan(a), far: 470.5 + 800 * Math.tan(a + Math.atan(pos.y / (pos.z + 36.5))) + 167.5 - 800 * Math.tan(a) }; }
  cameraLift(cam: THREE.PerspectiveCamera) {
    if (!this.active) return;
    const f = this.f, h = this.home;
    h.at.copy(cam.position);
    h.look.copy(h.at).add(V(0, 0, -1).applyQuaternion(cam.quaternion));
    const L = h.look.clone(), w = f > TILT && f < CUTB + 2 ? this.rising(f) : f >= CUTC - 6 && f < CUTC - 3 + CLIMB ? this.rising2(f) : null; if (w) { cam.position.copy(w.pos); cam.fov = 2 * Math.atan(w.th) * 180 / Math.PI; L.copy(w.pos).add(V(0, Math.sin(w.a), -Math.cos(w.a))); }
    if (w) {
      cam.lookAt(L);
      cam.updateProjectionMatrix();
      // ForgeFrame owns a manual camera. Low26 reads its inverse before drawing the veil.
      cam.updateMatrix(); cam.updateMatrixWorld(true);
    }
  }
  // The live insert borrows these arrays synchronously. Reuse the backups
  // across frames, without keeping a retired herd or its attributes alive.
  private readonly backups = new WeakMap<THREE.InstancedBufferAttribute, Float32Array>();
  private film18(r: THREE.WebGLRenderer, f: number) {
    const scene = this.host.scene, herd = scene.getObjectByName("crowd") ?? null;
    this.offset.setFromMatrixPosition(this.parent.matrixWorld);
    if (f >= TILT + TURN * .7 && (f < CUTD || this.liveD < LIVE16)) {
      const e = this.near_(f), at = V(e.x, e.y, e.z).add(this.offset);
      const rows = this.gather(), saved = new Map<THREE.InstancedMesh, Float32Array>();
      try {
        for (const { m, i, was } of rows) {
          if (!saved.has(m)) {
            const attr = m.instanceMatrix;
            let backup = this.backups.get(attr);
            if (!backup || backup.length !== attr.array.length) {
              backup = new Float32Array(attr.array.length);
              this.backups.set(attr, backup);
            }
            backup.set(attr.array);
            saved.set(m, backup);
          }
          if (f < CUTD) {
            m.setMatrixAt(i, was.setPosition(V().setFromMatrixPosition(was).add(this.offset)));
            m.instanceMatrix.needsUpdate = true;
          } else m.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
        }
        if (f >= CUTD) {
          this.put16(true);
          this.wideB.who(scene, herd, false);
          this.wideB.shoot(r, at, 0, 0, 1672, 941);
          this.put16(false);
        }
        this.wide.who(scene, herd, f < CUTD || this.liveD < this.man16);
        this.wide.shoot(r, at, 0, 0, 1672, 941);
      } finally {
        for (const [mesh, buffer] of saved) {
          mesh.instanceMatrix.array.set(buffer);
          mesh.instanceMatrix.needsUpdate = true;
        }
      }
    }
    if (f >= CUTD && f < CUTD + 28) {
      this.close.who(scene, null);
      this.close.shoot(r, V((836 - 618) / M, 261 / M, 3 + 800 / M).add(this.offset), 508, 699, 728, 919);
    }
  }
  private draw11(r: THREE.WebGLRenderer) {
    if (!this.active) return;
    const f = this.f;
    this.film18(r, f);
    if (f >= CUTC - 10 || (f > TILT - 10 && f < CUTB + 14)) this.low.view(this.host.camera, this.court.rim); if (f >= CUTC) { const w = this.rising2(f); this.low.open(f - CUTC); this.low.climb(w.e < .97 ? { k: f - CUTD, live: this.liveD, ...w } : null); }
    { /* r16: the palm's court and herd stay in the hit until the light is over them, moved by the hit's own jolt */ const n = f >= CUTD && f < CUTC ? this.liveD : 99, u = this.palm.u, on = J16 && n < 7, k = this.low.u.uKick.value; u.uFront.value = on ? LIT(n) : -1; if (on) { u.uFit.value.copy(this.low.u.uFit.value); u.uEye.value.x = u.uEye.value.x * Math.max(0, 1 - n / 3) + k.x / .6; u.uEye.value.y = u.uEye.value.y * Math.max(0, 1 - n / 3) + k.y / .6; } }
    if (f >= TILT && f < CUTD) { this.palm.draw(r); this.low.draw(r); } else this.low.draw(r);
  }
}
