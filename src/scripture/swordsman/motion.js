/**
 * The straw-hat swordsman's motion (docs/scripture/NHAN_VAT_DANG.md): one unbroken sword form, driven by typing.
 *
 * A key does not jump to a pose. The form is a curve through every blow: wind-up, contact, follow-through.
 * Each key moves the end of the curve one beat on, with a timed contact and a shorter return at speed. Between keys it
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
  kesa: { d: -1,
    w: P({ hx: -32, hy: 133, ln: -21, cv: -14, hd: 10, ra: 131, rr: 0.89, sw: 146, la: 12, lr: 0.68, ax: 49, bx: -76 }),
    h: P({ hx: 38, hy: 101, ln: 38, cv: 19, hd: -21, ra: -13, rr: 0.99, sw: -23, la: -154, lr: 0.99, ax: 131, bx: -76 }),
    t: P({ hx: 46, hy: 88, ln: 44, cv: 19, hd: -25, ra: -47, rr: 0.85, sw: -41, la: -157, lr: 0.96, ax: 131, bx: -76 }),
  },
  rise: { d: 1,
    w: P({ hx: 18, hy: 80, ln: 31, cv: 15, hd: -20, ra: -110, rr: 0.78, sw: -156, la: -29, lr: 0.64, ax: 85, bx: -76 }),
    h: P({ hx: -34, hy: 135, ln: -20, cv: -15, hd: 17, ra: 40, rr: 0.99, sw: 61, la: -123, lr: 0.84, ax: 85, bx: -111 }),
    t: P({ hx: -43, hy: 139, ln: -24, cv: -16, hd: 19, ra: 62, rr: 0.98, sw: 102, la: -112, lr: 0.85, ax: 85, bx: -111 }),
  },
  thrust: { d: 0,
    w: P({ hx: -45, hy: 109, ln: -11, cv: -9, hd: 5, ra: -124, rr: 0.53, sw: 8, la: 4, lr: 0.86, ax: 51, bx: -67 }),
    h: P({ hx: 60, hy: 79, ln: 42, cv: 11, hd: -26, ra: 3, rr: 1, sw: 2, la: -165, lr: 1, ax: 168, bx: -67 }),
    t: P({ hx: 66, hy: 80, ln: 39, cv: 8, hd: -23, ra: 1, rr: 0.98, sw: -2, la: -160, lr: 0.98, ax: 168, bx: -67 }),
  },
  spin: { d: 1,
    w: P({ hx: -33, hy: 116, ln: -9, cv: 4, hd: 4, ra: 103, rr: 0.9, sw: 115, la: -34, lr: 0.74, ax: 65, bx: -47, by: 35, f: -1 }),
    h: P({ hx: -12, hy: 119, ln: -14, cv: -10, hd: 13, ra: 190, rr: 1, sw: 184, la: -25, lr: .88, ax: 65, bx: -103, f: -0.72 }),
    t: P({ hx: 24, hy: 102, ln: 21, cv: 9, hd: -16, ra: 21, rr: 0.96, sw: 27, la: -160, lr: 0.9, ax: 65, bx: -103, f: 1 }),
  },
  low: { d: -1,
    w: P({ hx: -33, hy: 93, ln: 5, cv: 14, hd: 6, ra: 138, rr: 0.76, sw: 158, la: -25, lr: 0.71, ax: 58, bx: -101 }),
    h: P({ hx: 14, hy: 55, ln: 53, cv: 23, hd: -28, ra: -32, rr: 0.99, sw: -5, la: -161, lr: 0.98, ax: 149, bx: -101 }),
    t: P({ hx: 21, hy: 54, ln: 54, cv: 24, hd: -29, ra: -37, rr: 0.96, sw: -12, la: -157, lr: 0.98, ax: 149, bx: -101 }),
  },
  leap: { d: 1,
    w: P({ hx: -16, hy: 76, ln: 36, cv: 20, hd: -19, ra: -117, rr: 0.74, sw: -157, la: -74, lr: 0.8, ax: 70, bx: -72 }),
    h: P({ hx: 18, hy: 234, ln: -13, cv: -12, hd: 13, ra: 57, rr: 0.98, sw: 73, la: -159, lr: 0.95, ax: 78, ay: 176, bx: -77, by: 123 }),
    t: P({ hx: 27, hy: 239, ln: -8, cv: -12, hd: 9, ra: 96, rr: 0.9, sw: 121, la: 61, lr: 0.72, ax: 82, ay: 163, bx: -66, by: 134 }),
  },
  drop: { d: -1,
    w: P({ hx: 28, hy: 230, ln: -4, cv: -16, hd: 1, ra: 112, rr: 0.99, sw: 149, la: 100, lr: 0.66, ax: 82, ay: 150, bx: -62, by: 128, lg: 1 }),
    h: P({ hx: 46, hy: 75, ln: 31, cv: 20, hd: -18, ra: -36, rr: 0.97, sw: -49, la: -20, lr: 0.9, ax: 116, bx: -24, lg: 1 }),
    t: P({ hx: 49, hy: 63, ln: 40, cv: 21, hd: -21, ra: -40, rr: 0.91, sw: -54, la: -30, lr: 0.9, ax: 116, bx: -24, lg: 1 }),
  },
  kick: { d: 0,
    w: P({ hx: -16, hy: 115, ln: 12, cv: 6, hd: -5, ra: -148, rr: 0.72, sw: 202, la: 18, lr: 0.62, ax: -14, bx: 32, by: 64 }),
    h: P({ hx: -2, hy: 139, ln: -33, cv: -13, hd: 23, ra: -163, rr: 0.94, sw: 193, la: 28, lr: 0.64, ax: -14, bx: 163, by: 182 }),
    t: P({ hx: -3, hy: 133, ln: -24, cv: -9, hd: 18, ra: -165, rr: 0.9, sw: 198, la: 39, lr: 0.61, ax: -14, bx: 126, by: 140 }),
  },
  finish: { d: -1,
    w: P({ hx: -25, hy: 136, ln: -22, cv: -17, hd: 15, ra: 116, rr: 0.98, sw: 141, la: 93, lr: 0.8, ax: 44, ay: 35, bx: -92, lg: 1 }),
    h: P({ hx: -19, hy: 114, ln: -11, cv: -5, hd: 8, ra: 5, rr: 1, sw: -26, la: -8, lr: 0.9, ax: 146, bx: -92, lg: 1 }),
    t: P({ hx: 44, hy: 79, ln: 30, cv: 17, hd: -17, ra: -25, rr: 0.96, sw: -28, la: -17, lr: 0.9, ax: 146, bx: -92, lg: 1 }),
  },
  draw: { d: 1,
    w: P({ hx: -15, hy: 95, ln: 24, cv: 14, hd: -11, ra: -45, rr: 0.44, sw: -156, la: -62, lr: 0.66, ax: 54, bx: -64, sh: 1 }),
    h: P({ hx: 33, hy: 109, ln: 23, cv: -6, hd: -13, ra: 9, rr: 1, sw: 22, la: -126, lr: 0.78, ax: 114, bx: -64 }),
    t: P({ hx: 35, hy: 127, ln: 5, cv: -9, hd: -1, ra: 42, rr: 0.96, sw: 67, la: -117, lr: 0.8, ax: 114, bx: -64 }),
  },
};

const STRINGS = [
  ["kesa", "rise", "spin", "thrust"], ["low", "rise", "kesa", "kick", "thrust"], ["thrust", "kesa", "rise", "spin", "low"],
  ["low", "leap", "drop", "rise", "spin"], ["kick", "kesa", "leap", "drop", "rise"], ["spin", "low", "leap", "drop", "thrust"],
];

const STAND = P({ hx: 0, hy: 141, ln: 1, cv: -3, hd: 2, ra: -38, rr: 0.42, sw: -156, la: -62, lr: 0.8, ax: 57, bx: -56, sh: 1 });
const SIT = P({ hx: 0, hy: 30, ln: 2, cv: 2, hd: -2, ra: -66, rr: 0.66, sw: -176, la: -44, lr: 0.66, ax: 40, bx: -40, sh: 1 });

const near = (from, to, d = 0) => { let v = ((to - from) % 360 + 540) % 360 - 180; if (d > 0 && v < -20) v += 360; if (d < 0 && v > 20) v -= 360; return from + v; };
const TURNS = ["ra", "sw", "la"];
// Offset only inside the release so all joints arrive at the same contact.
const LEAD = { hx: .76, hy: .72, ln: .32, cv: .26, hd: -.39, ra: -.14, sw: -.78, f: .26 };
const unit = t => Math.max(0, Math.min(t, 1));
const smooth = t => (t = unit(t), t*t*(3-2*t));

// A1 rig. Use both wrists for the return path and the mesh. The second
// hand can travel much farther when it reaches across to join the grip.
export function swordArm(p, reach=146, hilt=45) {
  const deg=Math.PI/180, lean=(p.ln+p.cv*.12)*deg, yaw=p.ln*.65*deg;
  const chest=[p.hx+82*Math.sin(lean),p.hy+82*Math.cos(lean)];
  const reachForward=smooth((p.rr-.64)/.34)*(1-unit(p.lg));
  const inset=36-60*reachForward;
  const shoulder=[chest[0]-inset*Math.cos(yaw),chest[1]+inset*Math.sin(yaw)];
  const length=reach*Math.max(.25,unit(p.rr)), turn=.52*(1-unit(Math.abs(p.f)));
  const hand=[shoulder[0]+length*Math.cos(p.ra*deg),shoulder[1]+length*Math.sin(p.ra*deg)];
  for(let j=0;j<2;j++) hand[j]+=(chest[j]+32*j-hand[j])*turn;
  const far=[chest[0]+(37-65*reachForward)*Math.cos(yaw),chest[1]-(37-65*reachForward)*Math.sin(yaw)];
  const span=reach*Math.max(.24,unit(p.lr));
  const free=[far[0]+span*Math.cos(p.la*deg),far[1]+span*Math.sin(p.la*deg)];
  const dx=Math.cos(p.sw*deg),dy=Math.sin(p.sw*deg);
  hand[1]=Math.max(hand[1],12-Math.min(13*dy,(13-hilt)*dy));
  const other=free.map((v,j)=>{
    const grip=v+(hand[j]+(21-hilt)*(j?dy:dx)-v)*unit(p.lg);
    const tucked=chest[j]+56*(j?Math.sin(-80*deg):Math.cos(-80*deg));
    return grip+(tucked-grip)*.5*(1-unit(Math.abs(p.f)));
  });
  return {chest,shoulder,hand,far,other,free};
}

// Residual weight transfer and wrist roll. Near the floor the drop
// extends forward, while the low cut draws back towards the hip.
//                 hips   lean   arm   wrist   reach
const CARRY = {
  kesa:   [2,-2, 2,-2, -2.8,0],
  rise:   [-2,2,-2,2,2.6,0],
  thrust: [2,1,2,2,2.7,0],
  spin:   [-2,-1,-2,2,2.8,0],
  low:    [2,-1,2,-2,-2.7,-.078],
  leap:   [2,2,-2,2,2.6,0],
  drop:   [2,-2,2,2,2.8,.02],
  kick:   [-1,-2,2,2,2.7,0],
  finish: [2,-2,2,-2,-2.8,0],
  draw:   [2,2,1,2,2.8,0],
};
const DELAY={hx:0,hy:0,ln:5,cv:5,hd:12,ra:11,rr:11,sw:17,la:10,lr:10,lg:11,f:5};
const BODY=Object.keys(DELAY);
function recoveryTime(c,ms,duration) {
  const delay=DELAY[c];
  return smooth((ms-delay)/(duration-17));
}

// Shorten only the preparatory gesture when the full arc would demand
// a jump. Test the curved path, since the shoulder moves under the arm.
function prepare(a,b,duration) {
  const full={...b}, pose={...a};
  const fit=scale=>{
    for(const c of BODY) {
      // A one-handed cut can cock the blade independently of the arm.
      const weight=c==="sw" && !a.lg && !full.lg ? 1 : scale;
      b[c]=a[c]+(full[c]-a[c])*weight;
    }
    let last=swordArm(a);
    const stride=duration/32;
    for(let i=1;i<=32;i++) {
      for(const c of BODY) pose[c]=a[c]+(b[c]-a[c])*recoveryTime(c,i*stride,duration);
      const next=swordArm(pose);
      for(const c of ["hand","other"]) {
        if(Math.hypot(next[c][0]-last[c][0],next[c][1]-last[c][1])>2.06*stride) return false;
      }
      last=next;
    }
    return true;
  };
  const hip=Math.hypot(a.hx-b.hx,a.hy-b.hy);
  let hi=Math.min(1,.49*(duration-17)/Math.max(1,hip)), lo=0;
  if(fit(hi)) return;
  for(let i=0;i<7;i++){
    const mid=(hi+lo)/2;
    if(fit(mid)) lo=mid; else hi=mid;
  }
  fit(lo);
}

// A step starts and ends vertically. Horizontal travel is measured in world space.
function stepFoot(out, foot, a, b, phase) {
  const x=foot+"x", y=foot+"y", travel=Math.abs(a[x]-b[x]);
  const u=unit(phase), t=smooth(u);
  out[x]=a[x]+(b[x]-a[x])*t;
  const lift=travel<.15 ? 0 : Math.min(32,8+travel*.32);
  out[y]=u===1 ? b[y] : a[y]+(b[y]-a[y])*t + lift*Math.sin(Math.PI*u);
}

function stepPair(out, a, b, u) {
  // Land the raised foot before releasing its support. Only the leap
  // and its landing have both feet off the ground at once.
  const aMoves=Math.abs(a.ax-b.ax)>.001 || a.ay>0 || b.ay>0;
  const bMoves=Math.abs(a.bx-b.bx)>.001 || a.by>0 || b.by>0;
  if(aMoves && bMoves && !(a.ay && a.by) && !(b.ay && b.by)) {
    const frontFirst=a.ay>0 || (b.by>0 && !a.by);
    stepFoot(out,"a",a,b,2*u-(frontFirst?0:1));
    stepFoot(out,"b",a,b,2*u-(frontFirst?1:0));
  } else {
    stepFoot(out,"a",a,b,u);
    stepFoot(out,"b",a,b,u);
  }
}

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
  dizzy: [[0, P({ hx: 22, hy: 98, ln: 33, cv: 19, hd: -36, ra: -42, rr: .82, sw: -34, la: -12, lr: .81, ax: 71, bx: -48 })],
    [185, P({ hx: -56, hy: 109, ln: -29, cv: -12, hd: 27, ra: -126, rr: .98, sw: -122, la: 18, lr: .94, ax: 71, bx: -126 })],
    [408, P({ hx: 37, hy: 104, ln: 24, cv: 15, hd: -19, ra: -66, rr: .9, sw: -41, la: 21, lr: .76, ax: 116, bx: -62 })],
    [657, P({ hx: -27, hy: 115, ln: -15, cv: -9, hd: 16, ra: -94, rr: .91, sw: -76, la: 55, lr: .65, ax: 60, bx: -94 })],
    [899, P({ hx: 10, hy: 126, ln: 10, cv: 6, hd: -9, ra: -77, rr: .9, sw: -46, la: 58, lr: .69, ax: 60, bx: -56 })],
    [1100, P({ hx: 0, hy: 130, ln: 4, cv: 2, hd: -4, ra: -70, rr: .86, sw: -50, la: 23, lr: .6, ax: 57, bx: -56 })]],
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
    this.hit = hit; this.now = 0; this.mode = "rest"; this.began = -5000; this.head = 0; this.beats = 0; this.passed = 0;
    this.keys = []; this.queue = []; this.names = []; this.string = null; this.gap = 200; this.last = 0; this.misses = 0; this.ball = -1e9; this.face = 0;
    this.off = Object.fromEntries(CH.map((c) => [c, 0])); this.vel = { ...this.off }; this.half = 55;
    this.pose = this.raw();
  }

  raw() {
    const t = this.now - this.began, out = {};

    const fight = this.mode === "fight";
    const keys = fight ? this.keys : CLIPS[this.mode];
    const at = fight ? this.head : t;
    let i=1;
    while(i<keys.length-1 && keys[i].at<at) i++;
    const a=keys[i-1], b=keys[i], u=unit((at-a.at)/(b.at-a.at));
    const release=fight && Number.isInteger(b.at);
    for (const c of CH) {
      const offset=release ? (b.at-a.at)*u*(1-u)*(LEAD[c]??0) : 0;
      out[c]=curve(keys,c,at+offset);
    }
    stepPair(out,a.p,b.p,u);
    if(fight && this.recover && at>=this.beats) {
      const ms=this.now-this.last-this.attack;
      const [hit,carry,wind]=keys.slice(1,4).map(k=>k.p);
      for(const c of BODY) {
        // Retain some velocity at contact, then decelerate into the return.
        const t=unit(ms/this.hold);
        const drift=t*(1.88-.88*t);
        out[c]=hit[c]+(carry[c]-hit[c])*drift+
          (wind[c]-carry[c])*recoveryTime(c,ms-this.hold,this.recover);
      }
    }
    if (this.mode === "rest" && this.quiet) Object.assign(out,STAND);
    if (this.mode === "dizzy") {
      out.sh = this.sheathedAtMiss;
      const wobble = Math.sin(t/41)*Math.min(2,this.misses-1);
      out.hd += wobble*3.8;
      out.ln += wobble*1.8;
    }
    if (fight) {
      const elapsed=this.now-this.last;
      const land=smooth((elapsed-150)/155);
      if (out.ay>0 && out.by>0 && this.names[this.beats]==="leap") {
        out.hy+=(125-out.hy)*land;
        out.ay*=1-land; out.by*=1-land;
      }
      // Sink into the next cut while waiting for a slower typist.
      const tension=smooth((elapsed-150)/105);
      const pulse=elapsed/55;
      out.hy+=tension*(5*Math.sin(pulse)-3);
      out.ln+=tension*3*Math.sin(pulse-.5);
      out.cv+=tension*2*Math.cos(pulse);
      out.hd-=tension*3*Math.sin(pulse-.9);
      out.ra+=tension*3*Math.sin(pulse-.6);
      out.sw+=tension*(3*Math.sin(pulse-1)+1.3*Math.sin(elapsed/15));
    } else {
      const breath=Math.sin(this.now/640);
      out.hy+=breath*1.6; out.cv+=breath*1.3;
      out.ra+=Math.sin(this.now/640-.7)*1.6; out.hd+=Math.sin(this.now/640-1)*.9;
    }
    for (const c of TURNS) out[c] += this.wrap[c] ?? 0;
    return out;
  }

  /** What was on screen carries over and dies away: no cut between two states, whenever a key comes. */
  turn(mode, half) {
    if (mode === "rest") {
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
      this.off[c] = ["ax","ay","bx","by"].includes(c) ? 0 : delta - turns;
      this.vel[c] = 0;
    }
    this.half = half;
    this.stepFrom = { ...this.pose };
    this.stepAt = this.now;
    // Resolve an interrupted stance to the next fixed foothold, never
    // to a moving target. Keep the ankle planted for the remainder.
    this.stepDuration=0;
    if(this.mode!=="fight" && !(this.mode==="rest" && this.quiet)) {
      const t=this.now-this.began;
      const next=CLIPS[this.mode].find(k=>k.at>t);
      if(next) {
        this.stepTo=next.p;
        this.stepDuration=next.at-t;
      }
    } else if(this.mode==="rest") {
      this.stepTo=STAND; this.stepDuration=half*2;
    }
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
  // Keep the beat coordinates used by the queue and foot tracks.
  put(n, name) {
    const m=MOVES[name];
    const add=(at,p,d=0)=>{
      const q={...p}, prev=this.keys.at(-1)?.p;
      if(prev) for(const c of TURNS) q[c]=near(prev[c],p[c],c==="sw" || c==="ra" ? d : 0);
      this.keys.push({at,p:q});
    };
    const wind={...m.w};
    const short=unit((148-this.gap)/55);
    if(n && short) {
      for(const c of ["ln","hd","cv","hx","ra","sw"]) {
        const dest=TURNS.includes(c)?near(wind[c],m.h[c],m.d):m.h[c];
        wind[c]+=(dest-wind[c])*.32*short;
      }
    }
    const [hx,hy,ln,ra,sw,rr]=CARRY[name], carry={...m.h};
    for(const [c,delta] of Object.entries({hx,hy,ln,ra,sw,rr})) carry[c]+=delta;
    add(n-.44,wind); add(n,m.h,m.d); add(n+.30,carry);
  }

  key(space) {
    const interval=this.now-this.last;
    const fresh=this.mode!=="fight";
    this.gap=fresh?150:Math.max(50,Math.min(420,interval));
    this.last=this.now; this.misses=0;
    if (fresh) {
      const first=this.mode!=="dizzy" ? "draw" : this.lastHit==="rise"?"kesa":"rise";
      this.queue=[]; this.names=[first]; this.beats=0; this.head=-.44; this.passed=-1;
    } else {
      this.beats++;
      if(space && this.names[this.beats-1]!=="finish") {
        this.names.length=this.beats;
        this.names.push("finish"); this.queue=[];
      }
    }
    const n=this.beats;
    this.need(n+1);
    // Retain the exact pose on interruption. A fast key can cut the recovery
    // short, so do not race through a second full wind-up before striking.
    const start={...this.pose};
    this.keys=[];
    this.put(n,this.names[n]); this.put(n+1,this.names[n+1]);
    const wind=this.keys[0].p;
    for(const c of TURNS) start[c]=near(wind[c],start[c]);
    this.keys[0]={at:this.head,p:start};
    this.from=this.head; this.goal=n+.56;
    this.attack=fresh?48:Math.min(50,this.gap*.34);
    this.hold=Math.min(48,Math.max(18,this.gap-this.attack-60));
    if(this.gap<120) this.hold=Math.max(18,this.gap-this.attack-40);
    this.recover=Math.max(40,Math.min(148,this.gap-this.attack-this.hold));
    prepare(this.keys[2].p,this.keys[3].p,this.recover);
    this.turn("fight",10);
  }

  miss() {
    this.last = this.now; this.misses += 1;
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
      const t=this.now-this.last;
      const u=t+1e-8>=this.attack ? 1 : unit(t/this.attack), pause=unit((t-this.attack)/this.hold);
      const back=unit((t-this.attack-this.hold)/this.recover);
      this.head=u<1 ? this.from+(this.beats-this.from)*u : this.beats+.30*pause+.26*back;
      while (this.passed < Math.floor(this.head)) { this.passed += 1; this.lastHit = this.names[this.passed]; this.hit(this.lastHit); }
    }
    const w = 1.68 / this.half, e = Math.exp(-w * dt), raw = this.raw();
    for (const c of CH) {
      const x = this.off[c], k = this.vel[c] + w * x; this.off[c] = (x + k * dt) * e; this.vel[c] = (this.vel[c] - w * k * dt) * e;
      this.pose[c] = raw[c] + this.off[c];
    }
    const step=this.stepDuration ? (this.now-this.stepAt)/this.stepDuration : 1;
    if (step<1) stepPair(this.pose,this.stepFrom,this.stepTo,step);
    this.pose.hx=Math.max(-110,Math.min(110,this.pose.hx));
    this.face = this.mode === "fight" ? 1 : this.mode === "dizzy" ? 2 : this.mode === "sit" && this.now - this.began > 500 ? 3 : 0;
    return this.pose;
  }
}
