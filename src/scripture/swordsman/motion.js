/**
 * The straw-hat swordsman's motion (docs/scripture/NHAN_VAT_DANG.md): one unbroken sword form, driven by typing.
 *
 * A key does not jump to a pose. The form is a curve through every blow: wind-up, contact, follow-through.
 * Each key moves the end of the curve one beat on, and a spring carries the play head there. Between keys it
 * comes to rest in the wind-up of the next blow, so the next key releases a blow that is already drawn back.
 * Hips run ahead of the curve, then chest, arm, blade: the body swings as a chain, not as one block.
 *
 * Units: a head is 100. x forward, y up, angles in degrees (0 forward, 90 up).
 */

const base = {
  hx: 0, hy: 132, ln: 8, cv: 5, hd: -4, // hips, lean, spine bend, head
  ra: -28, rr: 0.66, sw: 38, // sword hand from the shoulder, blade
  la: -50, lr: 0.62, lg: 0, // other hand; lg 1: it holds the hilt too
  ax: 40, ay: 0, bx: -36, by: 0, // front and back foot
  f: 1, sh: 0, // facing; sh 1: blade in the scabbard
};
export const CH = Object.keys(base);
const P = (o) => ({ ...base, ...o });

/** w: wind-up, h: contact, t: follow-through. d: way round the blade goes from w to h (1 up, -1 down, 0 shortest). */
export const MOVES = {
  kesa: { d: -1, w: P({ hx: -8, hy: 137, ln: -10, cv: -10, hd: 6, ra: 134, rr: 0.84, sw: 154, la: 42, lr: 0.72, ax: 36, bx: -42 }),
    h: P({ hx: 16, hy: 106, ln: 22, cv: 12, hd: -10, ra: -6, rr: 0.97, sw: -4, la: 158, lr: 0.8, ax: 72, bx: -52 }),
    t: P({ hx: 20, hy: 98, ln: 29, cv: 16, hd: -14, ra: -46, rr: 0.81, sw: -42, la: 142, lr: 0.86, ax: 74, bx: -54 }) },
  rise: { d: 1, w: P({ hx: -2, hy: 98, ln: 24, cv: 16, hd: -12, ra: -112, rr: 0.78, sw: -158, la: 20, lr: 0.6, ax: 58, bx: -50 }),
    h: P({ hx: 14, hy: 126, ln: -2, cv: -6, hd: 2, ra: 26, rr: 0.97, sw: 34, la: -140, lr: 0.8, ax: 56, bx: -48 }),
    t: P({ hx: 12, hy: 142, ln: -13, cv: -14, hd: 9, ra: 62, rr: 0.95, sw: 106, la: -128, lr: 0.84, ax: 46, bx: -40, by: 5 }) },
  thrust: { d: 0, w: P({ hx: -22, hy: 112, ln: -4, cv: -8, hd: 2, ra: -138, rr: 0.56, sw: 5, la: 6, lr: 0.86, ax: 40, bx: -52 }),
    h: P({ hx: 34, hy: 92, ln: 27, cv: 7, hd: -14, ra: -9, rr: 1, sw: -3, la: 176, lr: 0.9, ax: 96, bx: -64, by: 4 }),
    t: P({ hx: 38, hy: 95, ln: 24, cv: 8, hd: -12, ra: -4, rr: 0.94, sw: -5, la: 168, lr: 0.84, ax: 96, bx: -60, by: 8 }) },
  spin: { d: 0, w: P({ hx: 2, hy: 120, ln: 6, cv: 4, hd: 0, ra: 6, rr: 0.84, sw: 14, la: 168, lr: 0.7, ax: 30, bx: -34, by: 16, f: -1 }),
    h: P({ hx: 14, hy: 112, ln: 13, cv: 6, hd: -6, ra: 24, rr: 1, sw: 26, la: 182, lr: 0.9, ax: 62, bx: -54, f: 1 }),
    t: P({ hx: 16, hy: 108, ln: 17, cv: 9, hd: -8, ra: -20, rr: 0.95, sw: -26, la: 168, lr: 0.88, ax: 64, bx: -56, f: 1 }) },
  low: { d: -1, w: P({ hx: -14, hy: 92, ln: 14, cv: 12, hd: -8, ra: 152, rr: 0.7, sw: 186, la: -18, lr: 0.7, ax: 60, bx: -40 }),
    h: P({ hx: 2, hy: 62, ln: 36, cv: 14, hd: -24, ra: -24, rr: 0.98, sw: 6, la: 146, lr: 0.94, ax: 92, bx: -44 }),
    t: P({ hx: 6, hy: 60, ln: 38, cv: 16, hd: -26, ra: -36, rr: 0.92, sw: -36, la: 138, lr: 0.94, ax: 94, bx: -44 }) },
  leap: { d: 1, w: P({ hx: 0, hy: 78, ln: 30, cv: 20, hd: -18, ra: -123, rr: 0.65, sw: -160, la: -110, lr: 0.8, ax: 46, bx: -42 }),
    h: P({ hx: 12, hy: 196, ln: -6, cv: -12, hd: 4, ra: 70, rr: 0.98, sw: 78, la: -130, lr: 0.84, ax: 62, ay: 96, bx: -26, by: 46 }),
    t: P({ hx: 18, hy: 226, ln: -10, cv: -14, hd: 6, ra: 104, rr: 0.84, sw: 142, la: 78, lr: 0.74, ax: 66, ay: 122, bx: -36, by: 96 }) },
  drop: { d: -1, w: P({ hx: 24, hy: 226, ln: -6, cv: -14, hd: 2, ra: 111, rr: 0.99, sw: 160, la: 100, lr: 0.66, lg: 1, ax: 72, ay: 112, bx: -44, by: 108 }),
    h: P({ hx: 36, hy: 84, ln: 31, cv: 16, hd: -18, ra: -20, rr: 0.97, sw: -20, la: -20, lr: 0.9, lg: 1, ax: 100, bx: -24 }),
    t: P({ hx: 36, hy: 74, ln: 37, cv: 19, hd: -22, ra: -38, rr: 0.9, sw: -33, la: -30, lr: 0.9, lg: 1, ax: 100, bx: -24 }) },
  kick: { d: 0, w: P({ hx: -6, hy: 128, ln: 8, cv: 6, hd: -4, ra: -150, rr: 0.66, sw: 205, la: 26, lr: 0.62, ax: 18, bx: 24, by: 52 }),
    h: P({ hx: 6, hy: 138, ln: -24, cv: -10, hd: 18, ra: -168, rr: 0.86, sw: 196, la: 66, lr: 0.66, ax: 8, bx: 142, by: 134 }),
    t: P({ hx: 4, hy: 136, ln: -19, cv: -6, hd: 14, ra: -160, rr: 0.84, sw: 202, la: 54, lr: 0.64, ax: 10, bx: 118, by: 104 }) },
  /** Word's end: both hands, whole body. */
  finish: { d: -1, w: P({ hx: -14, hy: 142, ln: -15, cv: -15, hd: 10, ra: 122, rr: 0.98, sw: 143, la: 92, lr: 0.8, lg: 1, ax: 46, ay: 24, bx: -46 }),
    h: P({ hx: 34, hy: 86, ln: 29, cv: 13, hd: -16, ra: -23, rr: 1, sw: -22, la: -8, lr: 0.9, lg: 1, ax: 100, bx: -58 }),
    t: P({ hx: 36, hy: 80, ln: 33, cv: 15, hd: -18, ra: -24, rr: 0.97, sw: -27, la: -20, lr: 0.9, lg: 1, ax: 100, bx: -58 }) },
  /** First key after a rest: out of the scabbard in one draw. */
  draw: { d: 1, w: P({ hx: -2, hy: 104, ln: 20, cv: 13, hd: -14, ra: -44, rr: 0.44, sw: -156, la: -62, lr: 0.66, ax: 54, bx: -44, sh: 1 }),
    h: P({ hx: 24, hy: 104, ln: 10, cv: 2, hd: -6, ra: 12, rr: 1, sw: 16, la: -150, lr: 0.84, ax: 84, bx: -56 }),
    t: P({ hx: 24, hy: 114, ln: 1, cv: -6, hd: 0, ra: 56, rr: 0.97, sw: 76, la: -142, lr: 0.86, ax: 82, bx: -54 }) },
};

const STRINGS = [
  ["kesa", "rise", "spin", "thrust"], ["low", "rise", "kesa", "kick", "thrust"], ["thrust", "kesa", "rise", "spin", "low"],
  ["low", "leap", "drop", "rise", "spin"], ["kick", "kesa", "leap", "drop", "rise"], ["spin", "low", "leap", "drop", "thrust"],
];

const STAND = P({ hx: 0, hy: 141, ln: 1, cv: -3, hd: 2, ra: -38, rr: 0.42, sw: -156, la: -62, lr: 0.8, ax: 41, bx: -37, sh: 1 });
const SIT = P({ hx: 0, hy: 30, ln: 2, cv: 2, hd: -2, ra: -66, rr: 0.66, sw: -176, la: -44, lr: 0.66, ax: 40, bx: -40, sh: 1 });

const near = (from, to, d = 0) => { let v = ((to - from) % 360 + 540) % 360 - 180; if (d > 0 && v < -20) v += 360; if (d < 0 && v > 20) v -= 360; return from + v; };
const TURNS = ["ra", "sw", "la"];
/** How far ahead of the blade each part runs, in beats. */
const LEAD = { hx: 0.07, hy: 0.06, ln: 0.045, cv: 0.02, ax: 0.1, ay: 0.1, bx: 0.1, by: 0.1, f: 0.05, hd: -0.03, ra: 0.02, rr: 0.02, la: -0.02, lr: -0.02, lg: 0.03, sw: -0.02, sh: -0.02 };

/** Monotone cubic through keys: smooth in speed, never past a key, so a foot stays on the ground and an arm in its reach. */
function curve(keys, c, x) {
  let i = keys.length - 2;
  while (i > 0 && keys[i].at > x) i -= 1;
  const a = keys[i], b = keys[i + 1], h = b.at - a.at, t = Math.min(1, Math.max(0, (x - a.at) / h));
  const slope = (j) => {
    if (j <= 0 || j >= keys.length - 1) return 0;
    const p = keys[j - 1], q = keys[j], r = keys[j + 1], u = (q.p[c] - p.p[c]) / (q.at - p.at), v = (r.p[c] - q.p[c]) / (r.at - q.at);
    if (u * v <= 0) return 0;
    const w1 = 2 * (r.at - q.at) + (q.at - p.at), w2 = (r.at - q.at) + 2 * (q.at - p.at);
    return (w1 + w2) / (w1 / u + w2 / v);
  };
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * a.p[c] + (t3 - 2 * t2 + t) * h * slope(i) + (-2 * t3 + 3 * t2) * b.p[c] + (t3 - t2) * h * slope(i + 1);
}

/** Time keys for what is not a blow: [ms, pose]. */
const CLIPS = {
  dizzy: [[0, P({ hx: 8, hy: 120, ln: 26, cv: 18, hd: -34, ra: -62, rr: 0.8, sw: -40, la: -20, lr: 0.7 })],
    [170, P({ hx: -18, hy: 124, ln: -18, cv: -8, hd: 22, ra: -84, rr: 0.92, sw: -62, la: 84, lr: 0.5, ax: 30, bx: -56 })],
    [430, P({ hx: 8, hy: 122, ln: 12, cv: 8, hd: -16, ra: -78, rr: 0.92, sw: -58, la: 92, lr: 0.5, ax: 46, bx: -40 })],
    [720, P({ hx: -8, hy: 126, ln: -9, cv: -5, hd: 12, ra: -82, rr: 0.92, sw: -60, la: 88, lr: 0.5, ax: 34, bx: -44 })],
    [1040, P({ hx: 0, hy: 130, ln: 4, cv: 2, hd: -4, ra: -70, rr: 0.86, sw: -50, la: 40, lr: 0.5 })]],
  rest: [[0, P({ hy: 130, ra: -14, rr: 0.82, sw: -9, la: -66, lr: 0.62 })],
    [260, P({ hx: 0, hy: 132, ln: 8, cv: 6, hd: -10, ra: -23, rr: 0.8, sw: -112, la: -62, lr: 0.7 })],
    [520, P({ hx: 2, hy: 130, ln: 10, cv: 8, hd: -14, ra: -28, rr: 0.91, sw: -156, la: -62, lr: 0.72, sh: 0.05 })],
    [800, P({ ...STAND, hy: 136, ln: 7, cv: 5, hd: -10, sw: -156, ra: -40, rr: 0.44, sh: 1 })],
    [1200, STAND]],
  sit: [[0, P({ ...STAND, hy: 138, sw: 204 })], [460, P({ ...SIT, hy: 84, ln: 20, cv: 16, hd: -12, sw: 196, ax: 46, bx: -40 })], [900, P({ ...SIT, sw: 186 })]],
};
for (const keys of Object.values(CLIPS)) for (const k of keys) { k.at = k[0]; k.p = k[1]; }

export class Motion {
  /** `hit(move)` is told of each contact as the play head passes it. */
  constructor(hit = () => {}, seed = 17) {
    this.seed = seed; this.wrap = {};
    this.hit = hit; this.now = 0; this.mode = "rest"; this.began = -5000; this.head = 0; this.speed = 0; this.beats = 0; this.passed = 0;
    this.keys = []; this.queue = []; this.names = []; this.string = null; this.gap = 200; this.last = 0; this.misses = 0; this.chain = 0; this.ball = -1e9; this.face = 0;
    this.off = Object.fromEntries(CH.map((c) => [c, 0])); this.vel = { ...this.off }; this.half = 55;
    this.pose = this.raw();
  }

  raw() {
    const t = this.now - this.began, out = {};

    if (this.mode === "fight") { for (const c of CH) out[c] = curve(this.keys, c, this.head + LEAD[c]); }
    else { const keys = CLIPS[this.mode]; for (const c of CH) out[c] = curve(keys, c, t); }
    // A pause after a jump must not suspend the character in mid-air.
    if (this.mode === "fight" && this.now-this.last>155) {
      const u = Math.min(1,(this.now-this.last-155)/220);
      const land = u*u*(3-2*u);
      out.hy -= Math.max(0,out.hy-126)*land*Math.min(1,Math.max(out.ay,out.by)/45);
      out.ay *= 1-land; out.by *= 1-land;
    }
    if (this.mode === "rest" && this.quiet) Object.assign(out,STAND);
    if (this.mode === "dizzy") {
      out.sh = this.sheathedAtMiss;
      const wobble = Math.sin(t/41)*Math.min(2,this.misses-1);
      out.hd += wobble*3.8;
      out.ln += wobble*1.8;
    }
    // Lift a relocating foot between planted keys.
    const track = this.mode === "fight" ? this.keys : CLIPS[this.mode];
    for (const foot of ["a","b"]) {
      const x = foot+"x", y = foot+"y", at = this.mode === "fight" ? this.head+LEAD[x] : t;
      const i = track.findIndex(k => k.at >= at);
      if (i <= 0) continue;
      const l = track[i-1], r = track[i];
      const travel = Math.abs(r.p[x]-l.p[x]);
      if (!l.p[y] && !r.p[y]) out[y] += Math.min(22, travel*.46)*Math.sin(Math.PI*(at-l.at)/(r.at-l.at))**2;
    }
    const breath = Math.sin(this.now / 640), calm = this.mode === "fight" ? Math.max(0, 1 - Math.abs(this.speed) * 0.4) * 0.5 : 1;
    out.hy += breath * 1.6 * calm; out.cv += breath * 1.3 * calm; out.ra += Math.sin(this.now / 640 - 0.7) * 1.6 * calm; out.hd += Math.sin(this.now / 640 - 1) * 0.9 * calm;
    if (this.mode === "fight") out.sw += Math.sin(this.now / 420) * 2.4 * calm;
    for (const c of TURNS) out[c] += this.wrap[c] ?? 0;
    return out;
  }

  /** What was on screen carries over and dies away: no cut between two states, whenever a key comes. */
  turn(mode, half) {
    if (mode === "rest") {
      this.chain = 0;
      this.quiet = this.mode === "dizzy" && this.pose.sh > .9;
    }
    this.mode = mode; this.began = this.now;
    this.blend(half);
  }

  blend(half) {
    // Keep the integer revolutions even after the transient has vanished.
    this.wrap = {};
    const target = this.raw();
    for (const c of CH) {
      const delta = this.pose[c] - target[c];
      const turns = TURNS.includes(c) ? 360 * Math.round(delta / 360) : 0;
      this.wrap[c] = turns;
      this.off[c] = delta - turns;
      this.vel[c] = 0;
    }
    this.half = half;
  }

  need(n) {
    while (this.names.length <= n) {
      if (this.queue.length === 0) {
        const all = STRINGS.filter((s) => s !== this.string && s[0] !== this.names.at(-1));
        this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0;
        this.string = all[this.seed % all.length];
        this.queue = [...this.string];
      }
      this.names.push(this.queue.shift());
    }
  }
  /** Keys of beat n: wind-up at n-0.42, contact at n, follow-through at n+0.22. Angles go on from the key before. */
  put(n, name) {
    const m = MOVES[name], last = this.keys.at(-1)?.p, add = (at, p, d) => {
      const q = { ...p }, l = this.keys.at(-1)?.p ?? last;
      if (l) for (const c of TURNS) q[c] = near(l[c], p[c], c === "sw" ? d : c === "ra" && d ? d : 0);
      this.keys.push({ at, p: q });
    };
    add(n - 0.42, m.w, 0); add(n, m.h, m.d); add(n + 0.22, m.t, 0);
  }

  key(space) {
    const landing = this.now-this.last>155;
    this.gap = this.gap * 0.65 + Math.min(420, Math.max(50, this.now - this.last)) * 0.35; this.last = this.now; this.misses = 0; this.chain += 1;
    if (this.mode !== "fight") {
      const first = this.mode !== "dizzy" ? "draw" : this.lastHit === "rise" ? "kesa" : "rise";
      this.keys = []; this.queue = []; this.names = [first]; this.beats = 0; this.head = -0.5; this.speed = 0; this.passed = -1;
      this.need(2); this.put(0, this.names[0]); this.put(1, this.names[1]); this.put(2, this.names[2]);
      this.turn("fight", first === "draw" ? 23 : 26); this.goal = 0.56; return;
    }
    this.beats += 1;
    // A word's end changes the blow that is about to fall, and the rest of the curve after it.
    if (space && this.chain > 1 && this.names[this.beats - 1] !== "finish") { const n = this.beats; this.swap(n, "finish"); }
    this.need(this.beats + 2);
    while (this.keys.at(-1).at < this.beats + 2) {
      const n = Math.round(this.keys.at(-1).at - 0.22) + 1;
      this.put(n, this.names[n]);
    }
    while (this.keys.length > 14 && this.keys[3].at < this.head - 1.5) this.keys.shift();
    this.goal = this.beats + 0.56;
    if (landing) this.blend(26);
  }
  swap(n, name) {
    this.names.length = Math.min(this.names.length, n); this.need(n - 1); this.names[n] = name; this.queue = [];
    this.keys = this.keys.filter((k) => k.at < n - 0.43 || k.at <= this.head - 0.3);
    this.put(n, name); this.need(n + 2); this.put(n + 1, this.names[n + 1]); this.put(n + 2, this.names[n + 2]);
    // The wind-up was for another blow: the difference fades while the finisher falls.
    this.blend(24);
  }

  miss() {
    this.last = this.now; this.misses += 1; this.chain = 0;
    if (this.mode === "dizzy") {
      if (this.now >= this.began) {
        if (this.now - this.began > 430) this.began = this.now - 170;
        this.blend(55);
      }
      return;
    }
    this.ball = this.now; this.sheathedAtMiss = this.pose.sh;
    this.mode = "dizzy"; this.began = this.now+90;
    for (const c of CH) this.off[c] = this.vel[c] = 0;
  }

  step(dt) {
    const end = this.now + dt;
    while (this.now < end) {
      const impact = this.mode === "dizzy" && this.now < this.ball+90;
      const next = impact ? this.ball+90 : this.last + ({ fight: 760, dizzy: 1250, rest: 5600, sit: Infinity })[this.mode];
      const at = Math.min(end, next);
      if (!impact) this.advance(at - this.now);
      this.now = at;
      if (at === next && impact) { this.blend(24); this.face = 2; }
      else if (at === next) this.turn(this.mode === "rest" ? "sit" : "rest", this.mode === "fight" ? 90 : 110);
    }
    return this.pose;
  }

  advance(dt) {
    this.now += dt;
    if (this.mode === "fight") {
      // Critically damped, exact for any frame length. Faster typing, tighter spring.
      const w = Math.min(0.06, Math.max(0.032, 3.6 / this.gap)), x = this.head - this.goal, e = Math.exp(-w * dt), k = this.speed + w * x;
      this.head = this.goal + (x + k * dt) * e; this.speed = (this.speed - w * k * dt) * e;
      while (this.passed < Math.floor(this.head)) { this.passed += 1; this.lastHit = this.names[this.passed]; this.hit(this.lastHit); }
    }
    const w = 1.68 / this.half, e = Math.exp(-w * dt), raw = this.raw();
    for (const c of CH) {
      const x = this.off[c], k = this.vel[c] + w * x; this.off[c] = (x + k * dt) * e; this.vel[c] = (this.vel[c] - w * k * dt) * e;
      this.pose[c] = raw[c] + this.off[c];
    }
    this.face = this.mode === "fight" ? 1 : this.mode === "dizzy" ? 2 : this.mode === "sit" && this.now - this.began > 500 ? 3 : 0;
    return this.pose;
  }
}
