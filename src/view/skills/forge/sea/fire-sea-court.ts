import { finish } from "../finish";
import { forMatch } from "../../../match-resources";
// Source: captures/tu-tien/fire-sea-r10/r10-src/fire-sea-court.ts sha256 50c4805be64f @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** The court takes part in the gathering of Phan Thien Hoa Hai (round 6, 24/12/2026; owner: "kết hợp nhiều thứ như mặt đất, các thứ xung quanh"):
 * slabs cut out of the court's own paving crack outward with every beat, hop, tilt over the melt and are sucked up; the middle sinks into a
 * glowing bowl; trees bend to the fire and lose burning leaves, grass and flowers catch and fly, stones roll, foes are dragged and throw long
 * shadows. It gives everything back when the skill ends.
 * In the game (25/12/2026): the slabs wear the field's own paving and the painted disc that lies on it (../lab/field.ts); the field has no front edge, so nothing is cut off
 * there; what stands on it (pines, ruins, lanterns) and the foes move, burn and are lit through the shared court (../local-court.ts) instead of the lab's props and herd. */
import * as THREE from "three";
import { SHUT, HIT } from "../../../../content/data/fire-sea-clock";
import { volumeNoise } from "../../volume-noise";
import { FieldDisc, fieldEdges, FIELD_FRAGMENT, FIELD_VERTEX, fieldPaving } from "../lab/field";
import type { LabHerd } from "../lab/herd";
import { ease, fade, hash, TAU } from "../light-skill-kit";
import type { LocalCourt } from "../local-court";
import { HEAT } from "./fire-sea-sun";

/** Seconds of the three beats, how far each one breaks the court (m). */
export interface Beats {
  at: readonly [number, number, number];
  reach: readonly [number, number, number];
}
const EDGE = 13.6;
/** When the ring of beat `k` passes `r` metres. The slabs' shader holds the same curve. */
export const passes = (b: Beats, k: number, r: number) => b.at[k]! + 0.3 * (1 - (1 - Math.min(1, r / b.reach[k]!)) ** (1 / 2.4));

/** The middles of the plates: small in the middle of the court, broad outside. */
let middles: [number, number][] | null = null;
function sites() {
  if (middles) return middles;
  const at: [number, number][] = [];
  for (let i = 0; i < 9000 && at.length < 330; i++) {
    const r = (EDGE + 2.6) * Math.sqrt(hash(i * 1.31 + 5)),
      a = TAU * hash(i * 2.17 + 9),
      x = r * Math.cos(a),
      y = r * Math.sin(a),
      gap = (0.95 + 0.075 * r) * (0.55 + 1.25 * hash(i + 77) ** 1.6);
    if (at.every(([u, v]) => Math.hypot(u - x, v - y) > gap)) at.push([x, y]);
  }
  return (middles = at);
}
/** Metres the map of the cracks covers. */
export const CRACKS = 34;
/** Those same plates from above: R nearness to a joint, G to its very middle, B slow noise, A one shade a plate. All fire on the ground reads it,
 * so it burns in the cracks that are there. Built once at load. */
let map: THREE.DataTexture | null = null;
export function crackMap(): THREE.DataTexture { return finish(seaSteps()); }
export function* seaSteps() {
  if (map) return forMatch(map);
  const S = 384,
    px = new Uint8Array(S * S * 4),
    at = sites(),
    cell = (x: number, y: number, k: number) => hash(x * 12.9898 + y * 78.233 + k * 37.719),
    value = (x: number, y: number, k: number) => {
      const X = Math.floor(x),
        Y = Math.floor(y),
        u = ease(x - X),
        v = ease(y - Y),
        a = cell(X, Y, k),
        b = cell(X + 1, Y, k),
        c = cell(X, Y + 1, k),
        d = cell(X + 1, Y + 1, k);
      return a + (b - a) * u + (c - a + (a - b - c + d) * u) * v;
    };
  for (let y = 0, o = 0; y < S; y++) {
    yield;
    for (let x = 0; x < S; x++, o += 4) {
      const u = (x / S - 0.5) * CRACKS,
        v = (y / S - 0.5) * CRACKS;
      let a = 1e9,
        b = 1e9,
        i = 0,
        j = 0;
      for (let k = 0; k < at.length; k++) {
        const d = (at[k]![0] - u) ** 2 + (at[k]![1] - v) ** 2;
        if (d < a) {
          b = a;
          j = i;
          a = d;
          i = k;
        } else if (d < b) {
          b = d;
          j = k;
        }
      }
      const e = (b - a) / (2 * Math.max(0.2, Math.hypot(at[i]![0] - at[j]![0], at[i]![1] - at[j]![1])));
      px[o] = 255 * Math.max(0, 1 - e / 0.85);
      px[o + 1] = 255 * Math.max(0, 1 - e / 0.26);
      px[o + 2] = 255 * (0.62 * value(u / 5.3, v / 5.3, 13) + 0.38 * value(u / 2.1, v / 2.1, 14));
      px[o + 3] = 255 * hash(i * 5.1);
    }
  }
  map = new THREE.DataTexture(px, S, S);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return forMatch(map);
}
/** The joint nearest to (x, z). */
export function nearCrack(x: number, z: number, out: THREE.Vector2) {
  const { data, width: S } = crackMap().image as { data: Uint8Array; width: number };
  let best = -1e9;
  for (let i = 0; i < 48; i++) {
    const a = i * 2.39996,
      d = 0.22 * Math.sqrt(i),
      u = x + d * Math.sin(a),
      v = z + d * Math.cos(a),
      g = data[(Math.floor((0.5 + u / CRACKS) * S) + Math.floor((0.5 + v / CRACKS) * S) * S) * 4 + 1]! - d * 20;
    if (g > best) {
      best = g;
      out.set(u, v);
    }
  }
}

/** Uneven plates that fill the court without a gap. One mesh. */
function plates(): THREE.BufferGeometry {
  const at = sites();
  const wave = (x: number, y: number, k: number) => Math.sin(x * 1.9 + k) * Math.cos(y * 1.6 - k * 2) + 0.5 * Math.sin(x * 4.3 - y * 3.7 + k * 3);
  const P: number[] = [],
    N: number[] = [],
    C: number[] = [],
    K: number[] = [],
    E: number[] = [];
  at.forEach(([cx, cy], id) => {
    if (Math.hypot(cx, cy) > EDGE + 1.6) return;
    let poly: [number, number][] = [
      [cx - 6, cy - 6],
      [cx + 6, cy - 6],
      [cx + 6, cy + 6],
      [cx - 6, cy + 6],
    ];
    for (const [ox, oy] of at) {
      if (ox === cx && oy === cy) continue;
      const nx = ox - cx,
        ny = oy - cy,
        m = (ox * ox + oy * oy - cx * cx - cy * cy) / 2,
        side = (p: [number, number]) => p[0] * nx + p[1] * ny - m,
        next: [number, number][] = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i]!,
          b = poly[(i + 1) % poly.length]!,
          u = side(a),
          v = side(b);
        if (u <= 0) next.push(a);
        if (u * v < 0) next.push([a[0] + ((b[0] - a[0]) * u) / (u - v), a[1] + ((b[1] - a[1]) * u) / (u - v)]);
      }
      poly = next;
      if (poly.length < 3) return;
    }
    // Rough edges, the same for both neighbours.
    const rim: [number, number][] = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]!,
        b = poly[(i + 1) % poly.length]!,
        n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.3));
      for (let j = 0; j < n; j++) {
        const x = a[0] + ((b[0] - a[0]) * j) / n,
          y = a[1] + ((b[1] - a[1]) * j) / n;
        rim.push([x + 0.13 * wave(x, y, 1) + 0.05 * wave(x * 3.1, y * 3.1, 2), y + 0.13 * wave(x, y, 4) + 0.05 * wave(x * 3.1, y * 3.1, 5)]);
      }
    }
    const deep = 0.34 + 0.3 * hash(id * 3.3),
      push = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
        P.push(x, y, z);
        N.push(nx, ny, nz);
        C.push(cx, cy, hash(id * 5.1), hash(id * 7.9 + 2));
        K.push(y / -deep);
        E.push(x === cx && z === cy ? 0 : 1);
      };
    for (let i = 0; i < rim.length; i++) {
      const a = rim[i]!,
        b = rim[(i + 1) % rim.length]!,
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
        nx = (b[1] - a[1]) / l,
        nz = -(b[0] - a[0]) / l,
        s = 0.8 + 0.12 * wave(a[0] * 2, a[1] * 2, 7),
        q = 0.8 + 0.12 * wave(b[0] * 2, b[1] * 2, 7),
        la: [number, number] = [cx + (a[0] - cx) * s, cy + (a[1] - cy) * s],
        lb: [number, number] = [cx + (b[0] - cx) * q, cy + (b[1] - cy) * q];
      // top, side, underside
      push(cx, 0, cy, 0, 1, 0);
      push(b[0], 0, b[1], 0, 1, 0);
      push(a[0], 0, a[1], 0, 1, 0);
      push(a[0], 0, a[1], nx, 0.2, nz);
      push(b[0], 0, b[1], nx, 0.2, nz);
      push(lb[0], -deep, lb[1], nx, -0.3, nz);
      push(a[0], 0, a[1], nx, 0.2, nz);
      push(lb[0], -deep, lb[1], nx, -0.3, nz);
      push(la[0], -deep, la[1], nx, -0.3, nz);
      push(cx, -deep, cy, 0, -1, 0);
      push(la[0], -deep, la[1], 0, -1, 0);
      push(lb[0], -deep, lb[1], 0, -1, 0);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((P.length / 3) * 2), 2));
  g.setAttribute("aC", new THREE.Float32BufferAttribute(C, 4));
  g.setAttribute("aK", new THREE.Float32BufferAttribute(K, 1));
  g.setAttribute("aE", new THREE.Float32BufferAttribute(E, 1));
  return g;
}

/** Heat left in the ground at `r` metres, 1…0: it cools from the rim inwards. */
const COOL = /* glsl */ `
  uniform float uAge; uniform vec3 uCool;
  float warm(float r) { return 1.-clamp((uAge-uCool.x-uCool.y*(1.-r/14.))/1.9,0.,1.); }
`;
const slabMove = /* glsl */ `
  uniform vec4 uVent, uRush; varying float vEdge, vChar;
  attribute vec4 aC; attribute float aK, aE;
  uniform vec3 uFoot, uBall, uHero, uMan; uniform float uT, uPull, uGone, uPress; uniform vec3 uAt, uReach;
  varying float vHot, vDeep, vBroke; varying vec3 vWorld; varying vec2 vFlat;
  mat3 turnBy(vec3 k,float a) { float c=cos(a),s=sin(a),o=1.-c; return mat3(o*k.x*k.x+c,o*k.x*k.y+k.z*s,o*k.x*k.z-k.y*s, o*k.x*k.y-k.z*s,o*k.y*k.y+c,o*k.y*k.z+k.x*s, o*k.x*k.z+k.y*s,o*k.y*k.z-k.x*s,o*k.z*k.z+c); }
  float mild(float x) { x=clamp(x,0.,1.); return x*x*(3.-2.*x); }
  float trod() { return smoothstep(2.4,4.4,length(aC.xy-uMan.xz+uFoot.xz)); } // he walks while it burns: where he treads the slabs settle, and rise again behind him
  // After the blow. What the sun swallowed is hurled back and falls into its old bed; what stayed is thrown up as the front passes. From then on it is
  // crust afloat on the melt: heaved up before each pillar, torn off and flung round it, and at last it sinks back level, from the rim inwards.
  void after(bool taken,float calm,out vec3 shift,out mat3 turn,out float size,out float broke,out float hot) {
    vec2 c=aC.xy, man=uHero.xz-uFoot.xz, slip=vec2(0.); float r=length(vec2(c.x,c.y*(c.y>0.?1.35:1.))), h1=aC.z, h2=aC.w, h3=fract(h1*7.31+h2*3.17), h4=fract(h1*13.7+h2*5.9);
    float bed=smoothstep(14.4,12.,r+1.6*(h3-.5)), hold=mix(.30,1.,min(calm,trod()))*bed, e=uAge-r/62.; // beyond the bed the court never broke
    vec3 ax=normalize(vec3(h1-.5,0.,h2-.5)+1e-3); float tilt=(.04+.27*h3*h3)*hold, y=(.09+.66*h4*h4*h4)*hold, spin=0.; hot=0.; size=1.; mat3 lean=mat3(1.);
    vChar=bed*smoothstep(0.,.05,e);
    if(taken){
      float T=.34+.028*r+.22*h4, s=clamp(uAge/T,0.,1.); slip=-c*pow(1.-s,1.35); y=mix(1.4,y,s)+(2.0+3.8*h2)*4.*s*(1.-s); spin=(1.-s)*(5.+6.*h1); size=smoothstep(.48,.78,s); hot=.62*exp(-max(0.,uAge-T)*2.6);
    } else if(e>0.){ float s=clamp(e/(.32+.14*h3),0.,1.); y+=(.4+1.5*h2)*4.*s*(1.-s)*hold; tilt+=.40*h1*exp(-e*4.6)*hold; hot=.18*exp(-e*2.4)*bed; }
    // The melt stirs in the middle and presses outwards under it: every plate heaves as it passes and stays up; the whole crust swells into a dome.
    vec2 o=c-uVent.xy; float d=length(o), R=uVent.w, k=uAge-uVent.z-.012*d, x1=r-uRush.x-1.6*(h3-.5); vec2 w=o/max(d,.2);
    float firm=mix(.25,1.,trod()); // the swell parts round him: he is not buried in it
    y+=firm*uRush.y*(.55*exp(-x1*x1*(x1>0.?.55:.10))+.20*smoothstep(.5,-2.,x1)*h2)*(.5+h2)*hold; tilt+=uRush.y*(.13*exp(-x1*x1*.3)+.05*smoothstep(.5,-2.,x1))*sin(uAge*38.+h1*30.)*hold;
    float up=firm*uRush.z*exp(-d*d*.021); y+=up*hold; slip+=w*up*.12; lean=turnBy(vec3(w.y,0.,-w.x),atan(.042*d*up)*hold);
    float torn=0.;
    if(k>0.){
      if(d<R*(.74+.42*h3) && calm>.6){
        float vy=8.+9.*h2, T=vy/9.5, s1=min(k,T), go=4.+7.5*h1; slip+=w*go*s1; y+=vy*s1-9.5*s1*s1; spin+=(3.+6.*h4)*s1; tilt+=.25*step(T,k); hot=max(hot,.7*exp(-k*1.5)); torn=1.;
        size*=mix(1.,smoothstep(2.6,4.2,length(c+w*go*T-man)),smoothstep(.5,1.,s1/T)); // none lands on the hero
      } else if(d<R*1.75 && h4<.40 && calm>.6 && k>.95+1.55*h2){
        float s1=min(1.,(k-.95-1.55*h2)/(.42+.25*h1)), a=1.35*s1*s1; lean=turnBy(vec3(w.y,0.,-w.x),-a*hold); slip-=w*(d-R*.45)*s1*s1*s1; y+=.35*s1-3.2*s1*s1*s1; spin+=.6*(h1-.5)*s1; hot=max(hot,.55*s1); torn=1.; size*=1.-smoothstep(.9,1.,s1);
      } else if(d<R*2.1){ float q=clamp(1.-(d-R*.8)/(1.3*R),0.,1.)*hold, a=.58*q*(1.-exp(-k*8.)*cos(k*15.)); lean=turnBy(vec3(w.y,0.,-w.x),a)*lean; y+=.34*q*(1.-exp(-k*10.)); hot=max(hot,.34*q*exp(-k*1.6)); }
      y+=1.1*exp(-pow((d-15.*(1.-exp(-k*2.6)))/1.5,2.))*exp(-k*2.2)*hold; // the shock runs out under the rest
    }
    // Shut: from the rim inwards the stone comes back level. What was flung away has sunk; its bed closes from below.
    float cl=mild((uAge-uCool.z-.55*(1.-r/14.)-.28*h3)/.34), lost=torn*smoothstep(uCool.z-.75,uCool.z-.25,uAge);
    size*=1.-lost; if(torn>.5 && cl>0.){ size=cl; slip=vec2(0.); y=.05*(1.-cl); spin=0.; tilt=.5*h1; lean=mat3(1.); } // new crust that grows over the hole
    shift=vec3(slip.x,y,slip.y)*(1.-cl); if(torn>.5 && cl>0.) shift.y=y;
    turn=turnBy(normalize(cross(vec3(0.,1.,0.),lean*vec3(0.,1.,0.))+vec3(1e-4,0.,0.)),acos(clamp((lean*vec3(0.,1.,0.)).y,-1.,1.))*(1.-cl))*turnBy(ax,(tilt+spin)*(1.-cl));
    broke=(.12+2.5*h3*h3)*bed*(1.-cl); float old=1.-mild((cl-.45)/.55); vChar*=old; hot*=old; // (in the lab the heat of the sunken slabs stayed to the last frame and went out in one)
  }
  // Where this slab is now: shift, turn, size. The three beats lift it in turn; then it is drawn up into the heart.
  void slab(out vec3 shift,out mat3 turn,out float size,out float broke,out float hot) {
    float r=length(vec2(aC.x,aC.y*(aC.y>0.?1.35:1.))); vec3 out_=vec3(aC.x,0.,aC.y)/max(r,.1);
    float hop=0., lean=0.; broke=0.;
    for(int k=0;k<3;k++){
      float reach=uReach[k]; if(r>reach) continue;
      float e=uT-(uAt[k]+.3*(1.-pow(1.-r/reach,1./2.4))-.03); if(e<0.) continue;
      float a=(.80+.55*float(k))*(1.2-r/reach)*(.5+aC.z), s=clamp(e/(.34+.10*float(k)),0.,1.);
      hop+=a*4.*s*(1.-s); broke=max(broke,mild(e/.12));
      lean+=(.17+.10*float(k))*(aC.w-.4)*mild(e/.2)*(1.25-r/reach)*2.+a*.40*exp(-e*4.2)*sin(e*12.)*(aC.z>.5?1.:-1.);
    }
    // Where the hero stands the court holds: it cracks, it does not rise in front of him.
    float calm=smoothstep(2.4,4.4,length(aC.xy-uHero.xz+uFoot.xz)); float still=min(calm,trod()); hop*=still; lean*=.15+.85*still;
    shift=vec3(0.,hop+.07*broke+still*broke*(-.04+.46*aC.z*aC.z*(1.2-r/14.)),0.);
    vec3 axis=normalize(vec3(-out_.z,.12*(aC.w-.5),out_.x)+.7*vec3(aC.z-.5,0.,aC.w-.5));
    turn=turnBy(axis,lean);
    if(uPress>0.){ // the slabs are pressed over, away from it, before it is there: their inner edges stand up
      float q=uPress*exp(-r*r*.012)*calm*smoothstep(.4,1.6,r), a=(.85+.5*aC.w)*q; turn=turnBy(vec3(out_.z,0.,-out_.x),-a)*turn; shift+=vec3(out_.x*.7*q,(.8+.8*aC.z)*q,out_.z*.7*q);
    } size=1.; hot=0.;
    // Taken: the middle first, two in three of those within ten metres.
    float leave=uAt.x+.34+max(0.,r-1.2)/8.5*1.05+.38*aC.w; bool taken=r<11. && aC.z+.035*r<1.02 && calm>.5; vChar=0.;
    if(uAge>=0.){ after(taken,calm,shift,turn,size,broke,hot); return; }
    if(taken && broke>.5){
      float s=clamp((uT-leave)/(1.10+.45*aC.z)+uPull*1.1,0.,1.);
      if(s>0.){
        float rise=s*s*(.45+.55*s), a=1.7*rise+.5*s, rad=length(aC.xy)*(1.-.20*s-.74*s*s*s), th=atan(aC.y,aC.x)+a;
        vec3 to=vec3(cos(th)*rad,(uBall.y+.6)*pow(s,.85)*(.75+.5*aC.w*(1.-s)),sin(th)*rad);
        shift=mix(shift,to-vec3(aC.x,0.,aC.y),mild(s/.12));
        turn=turnBy(normalize(vec3(aC.z-.5,.35,aC.w-.4)),6.5*s*s+lean); size=(1.-.62*rise)*(1.-smoothstep(.93,1.,s)); hot=s*s;
      }
    }
    size*=1.-uGone;
  }
`;
const pit = /* glsl */ `
  precision highp sampler3D;
  uniform sampler3D grain; uniform sampler2D crack; uniform vec3 uFoot, uAt, uReach; uniform float uT, uGlow, uBowl, uOut, uPull, uShade; uniform vec4 uVent, uRush, uSplash[20];
  varying vec3 vW;
  ${HEAT}
  ${COOL}
  // The melt the crust floats on, seen down between the plates. It boils where it runs, and goes dark from the rim inwards.
  void lava(vec2 p) {
    vec4 s=textureLod(grain,vec3(p*.052,.41),0.); float r=length(vec2(p.x,p.y*(p.y>0.?1.35:1.))), edge=13.7+2.6*(s.r-.5)-r; if(edge<0.) discard;
    float shut=(uAge-uCool.z-.55*(1.-r/14.)-.62)/.06; if(shut>1.) discard;
    vec3 v=normalize(vW-cameraPosition); vec2 q=p+v.xz/max(.25,-v.y)*.85;
    // Where the melt broke out the hole goes deep: its far wall is dark rock, lit from the bottom.
    float pitwall=0., k=uAge-uVent.z; vec2 o=p-uVent.xy; if(k>0.){ float R=uVent.w*.72, n=1.+.9*(s.g-.5)+.5*(textureLod(grain,vec3(o*.16,.29),0.).r-.5), in1=smoothstep(R*n,R*n-.4,length(o)); vec2 deep=o+v.xz/max(.25,-v.y)*(2.6+1.2*smoothstep(1.,2.6,k)); float side=smoothstep(R*n*.66,R*n*.98,length(deep)); q=mix(q,uVent.xy+deep,in1); pitwall=in1*side*smoothstep(1.,1.6,k); }
    float hot=warm(r), boil=0., hole=exp(-dot(o,o)/(uVent.w*uVent.w*1.2))*max(uRush.w*uRush.z*.42,smoothstep(0.,.05,k)*exp(-max(0.,k-1.2)*.7));
    // The glow that spreads: whitest over the middle, a bright edge where it has just come to; dark crust beyond it.
    float x1=r-uRush.x-3.4*(textureLod(grain,vec3(p/max(length(p),.1)*.55,.37),0.).r-.5)*smoothstep(0.,6.,uRush.x), spent=uRush.w*smoothstep(-.6,1.8,x1); boil=uRush.y*(smoothstep(.4,-1.6,x1)*(.30+.80*exp(-r*r*.022))+.45*exp(-x1*x1*.9));
    for(int i=0;i<20;i++){ float e=uAge-uSplash[i].z; if(e<0.) continue; vec2 z=p-uSplash[i].xy; boil=max(boil,1.1*exp(-dot(z,z)*1.1)*exp(-e*1.3)); }
    vec2 flow=q+vec2(.35,-.22)*uAge*.5; float zone=smoothstep(.36,.60,textureLod(grain,vec3(p*.040,.83),0.).r); vec4 a=textureLod(grain,vec3(flow*.062,uAge*.11),0.), b=textureLod(grain,vec3(flow*.17+.3*(a.rg-.5),uAge*.17),0.), d=textureLod(grain,vec3(flow*.47+.22*(b.rb-.5),uAge*.21),0.);
    float skin=smoothstep(.46,.62,.55*a.g+.45*b.g+.12*(d.r-.5)), thread=smoothstep(.45,.9,b.a);
    float h=.64+.70*(a.r-.5)+.46*(d.r-.5)+.30*thread-.46*skin*(1.-.7*hole)+.62*boil+.44*hole+.30*exp(-uAge*2.2)-.20*(1.-zone)*(1.-hole)*hot;
    h*=1.-.80*spent;
    if(k>1.) h+=.34*exp(-dot(o,o)*.075)*pow(sin(k*4.2-4.7),2.)*exp(-(k-1.)*.55); // it wells up again, lower each time
    // It cools for a long time: embers go on breathing in the joints until the stone shuts over them.
    h=h*mix(.62,1.,hot)-.04*(1.-hot)+.12*(1.-hot)*sin(uAge*3.1+20.*a.r+9.*s.g); h-=.30*smoothstep(1.2,.0,edge);
    h=mix(h,h*.34+.10*(d.r-.5),pitwall); vec3 stone=vec3(.010,.0085,.0085)*(.5+1.4*d.r)*(1.+2.*pitwall*b.g); vec3 c=mix(stone,fire(h),smoothstep(.13,.42,h));
    float al=smoothstep(0.,.35,edge)*(1.-clamp(shut,0.,1.)); gl_FragColor=vec4(c*al,al);
  }
  void bowl() {
    vec2 p=vW.xz-uFoot.xz; float r=length(vec2(p.x,p.y*(p.y>0.?1.35:1.))), far=0.; // shorter towards the front edge
    for(int k=0;k<3;k++){ float e=clamp((uT-uAt[k])/.3,0.,1.); far=max(far,uReach[k]*(1.-pow(1.-e,2.4))*step(.001,e)); }
    if(r>min(far,13.)-.3) discard;
    // The melt lies deeper towards the middle: look along the ray to where it really is.
    vec3 v=normalize(vW-cameraPosition); float deep=.35+uBowl*2.3*(1.-smoothstep(0.,7.5,r));
    vec2 q=p+v.xz/max(.2,-v.y)*deep; float rq=length(q);
    float th=.32*log(rq+.6)-uT*.10, c=cos(th), s=sin(th); vec2 f=mat2(c,s,-s,c)*q; vec2 in_=f/max(rq,.1);
    vec4 a=textureLod(grain,vec3(f*.060+in_*uT*.045,uT*.035),0.);
    vec4 b=textureLod(grain,vec3(f*.15+in_*uT*.09,uT*.06)+.24*(a.rgb-.5),0.), d=textureLod(grain,vec3(f*.42+in_*uT*.13,uT*.09)+.2*(b.rgb-.5),0.);
    float thread=smoothstep(.42,.9,b.a), skin=smoothstep(.53,.70,.6*a.g+.4*b.g+.10*(d.r-.5));
    float h=.46+.85*(a.r-.5)+.42*(d.r-.5)+.36*thread+.46*uGlow*exp(-rq*rq*.030)-.16*smoothstep(5.,14.,rq)-.70*skin*(1.-.6*exp(-rq*.35))-.20*uPull;
    // The wall of the bowl, in the shade of its own lip.
    float lip=smoothstep(7.8,6.4,r)*(1.-smoothstep(6.4,4.6,r))*uBowl; h-=.20*lip;
    h-=.55*uShade*exp(-rq*rq*.035); gl_FragColor=vec4(fire(h)*(.62+.5*uGlow)*(1.-.62*uPull)*(1.-.45*uShade)*uOut,uOut);
  }
  void main() { if(uAge>=0.) lava(vW.xz-uFoot.xz); else bowl(); }
`;
const SHADOWS = 150;

const FIRELIGHT = new THREE.Color(0xff8438),
  /** The brightness of the shared court's lamp at power 1 (skills/world-court.ts LAMP). */
  LAMP = 430;

export class FireCourt {
  private readonly slabs: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly bowl: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly shade: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly u = {
    uFoot: { value: new THREE.Vector3() },
    uBall: { value: new THREE.Vector3() },
    /** Where he cast it; where he is. */
    uHero: { value: new THREE.Vector3() },
    uMan: { value: new THREE.Vector3() },
    uT: { value: 0 },
    uPull: { value: 0 },
    uGone: { value: 0 },
    /** 0…1 the air the falling sun drives before it. */
    uPress: { value: 0 },
    uGlow: { value: 0 },
    uBowl: { value: 0 },
    /** 0…1: how high the sun stands over it, so how dark it is right under it. */
    uShade: { value: 0 },
    uOut: { value: 1 },
    uAt: { value: new THREE.Vector3() },
    uReach: { value: new THREE.Vector3() },
    grain: { value: volumeNoise() },
    crack: { value: crackMap() },
    /** Seconds after the blow, below 0 before it. */
    uAge: { value: -1 },
    /** When the rim begins to cool, how much later the middle does, when the rim shuts. */
    uCool: { value: new THREE.Vector3(3.2, 0.9, SHUT - HIT) },
    /** Where the melt breaks out, when, how far the crust is torn. */
    uVent: { value: new THREE.Vector4(0, 0, 99, 1) },
      /** The glow under the crust: how far out it has come (m), its strength, how high the middle stands (m), 0…1 the crust beyond it has gone dark. */
    uRush: { value: new THREE.Vector4(99, 0, 0, 0) },
    /** The heaviest drops: where and when they strike. */
    uSplash: { value: Array.from({ length: 20 }, () => new THREE.Vector4(0, 0, 99, 0)) },
  };
  private readonly o = new THREE.Object3D();
  private readonly hub = new THREE.Vector3();
  private readonly p = new THREE.Vector3();
  private disc: FieldDisc | null = null;
  /** False on a stage without the open field: no ground breaks there. */
  private field = false;
  constructor(
    private readonly parent: THREE.Group,
    private readonly herd: LabHerd,
    private readonly touch: LocalCourt,
    private readonly beats: Beats,
    private readonly reduced: boolean,
  ) {
    const { u } = this;
    u.uAt.value.set(...beats.at);
    u.uReach.value.set(...beats.reach);
    this.bowl = new THREE.Mesh(
      new THREE.PlaneGeometry(31, 31).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        uniforms: u,
        transparent: true,
        premultipliedAlpha: true,
        depthWrite: true,
        vertexShader: "uniform vec3 uFoot; varying vec3 vW; void main() { vW=position+vec3(uFoot.x,.014,uFoot.z); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }",
        fragmentShader: pit,
      }),
    );
    this.slabs = new THREE.Mesh(plates(), new THREE.MeshStandardMaterial());
    this.shade = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        vertexShader: "varying vec2 vQ; varying float vA; void main() { vQ=vec2(position.x*2.,position.z); vA=instanceColor.r; vec4 w=instanceMatrix*vec4(position.x*(.75+.6*position.z),0.,position.z,1.); gl_Position=projectionMatrix*viewMatrix*w; }",
        fragmentShader: "varying vec2 vQ; varying float vA; void main() { float a=smoothstep(1.,.35-.3*vQ.y,abs(vQ.x))*smoothstep(0.,.06,vQ.y)*pow(1.-vQ.y,1.2); gl_FragColor=vec4(.012,.004,.003,a*vA); }",
      }),
      SHADOWS,
    );
    this.shade.setColorAt(0, new THREE.Color());
    this.shade.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.shade.count = 0;
    [this.bowl, this.slabs, this.shade].forEach((mesh, i) => {
      mesh.renderOrder = i === 1 ? 0 : i + 1;
      mesh.frustumCulled = mesh.visible = false;
      mesh.name = ["fire-bowl", "fire-slabs", "fire-shadows"][i]!;
      parent.add(mesh);
    });
    // The bowl is opaque where it shows: draw it with the solid things, under the slabs.
    this.bowl.renderOrder = -1;
  }
  /** The slabs wear the field's own paving: same maps, same place, same light. */
  async load() {
    const field = fieldPaving(this.parent);
    if (!field) return;
    this.field = true;
    const mat = field.material,
      disc = (this.disc = FieldDisc.find(this.parent)),
      edges = fieldEdges();
    mat.side = THREE.DoubleSide;
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.u, field.uniforms, edges.uniforms, disc?.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\n" + FIELD_VERTEX + COOL + slabMove)
        .replace(
          "#include <uv_vertex>",
          `vec3 sShift; mat3 sTurn; float sSize, sBroke, sHot; slab(sShift,sTurn,sSize,sBroke,sHot);
           vec3 sP=position-vec3(aC.x,0.,aC.y); sP.xz*=1.-.075*sBroke; sP.y-=.05*sBroke*step(.001,length(sP.xz))*(1.-step(.001,aK));
           vec3 sW=uFoot+vec3(aC.x,.021,aC.y)+sShift+sTurn*(sP*sSize);
           vec2 sFlat=uFoot.xz+position.xz;
           vField=(uField*vec4(sFlat.x,0.,sFlat.y,1.)).xz;
           #define uv fieldUv(vField)
           #include <uv_vertex>
           #undef uv`,
        )
        .replace("#include <beginnormal_vertex>", "vec3 objectNormal=normalize(sTurn*normal);\n#ifdef USE_TANGENT\n vec3 objectTangent=vec3(1.,0.,0.);\n#endif")
        .replace("#include <begin_vertex>", "vec3 transformed=sW; vHot=sHot; vDeep=aK; vEdge=aE; vBroke=uAge<0.?sBroke:1.; vWorld=sW; vFlat=sFlat;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nprecision highp sampler3D; uniform sampler3D grain; uniform vec3 uFoot; uniform float uT, uGlow; uniform vec4 uRush, uSplash[20]; varying float vHot, vDeep, vBroke, vEdge, vChar; varying vec3 vWorld; varying vec2 vFlat;\n" + FIELD_FRAGMENT + edges.declare + (disc?.declare ?? "") + COOL + HEAT)
        .replace(
          "#include <map_fragment>",
          "#include <map_fragment>\n" + edges.paint + (disc?.paint("vDeep") ?? "") + " vec4 sG=textureLod(grain,vWorld*.13,0.), sF=textureLod(grain,vWorld*.41,0.); diffuseColor.rgb*=mix(1.,.55+.5*sF.r,step(.01,vDeep)); diffuseColor.rgb*=1.-.55*vHot; vec4 sC=textureLod(grain,vec3(vFlat*.31,vWorld.y*.3+.7),0.), sD=textureLod(grain,vec3(vFlat*.95,.2),0.); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.10+vec3(.034,.030,.031)*(.25+1.5*sC.g)*(.5+1.1*sD.b),vChar);",
        )
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
           // Lit from below through the gaps, then molten as it nears the heart.
           float sR=length(vWorld.xz-uFoot.xz), sSide=smoothstep(.02,1.,vDeep)*vBroke;
           float sVein=smoothstep(.30+.5*vHot,.16+.42*vHot,sG.g+.25*(sF.g-.5));
           float sH=sSide*(.42+.34*uGlow-.018*sR)+vHot*(.34+.62*vHot+.55*(sG.r-.5))+sVein*vHot*.75;
           if(uAge>=0.){
             // Charred crust: its flanks glow from the melt below, its broken lip a little, hair cracks while it is young.
             float sW=warm(sR), sLip=smoothstep(.70,1.02,vEdge+.42*(sF.r-.5)), sHair=smoothstep(.62,.88,sC.a)*smoothstep(.35,.65,sD.a);
             float sX=sR-uRush.x, sRun=uRush.y*(smoothstep(.4,-1.6,sX)*(.30+.80*exp(-sR*sR*.022))+.5*exp(-sX*sX*.9)), sFall=0.; for(int i=0;i<20;i++){ float e=uAge-uSplash[i].z; if(e<0.) continue; vec2 z=vWorld.xz-uFoot.xz-uSplash[i].xy; sFall=max(sFall,exp(-dot(z,z)*(1.6+1.5*sF.r))*exp(-e*1.5)); }
             sW*=1.-.75*uRush.w*smoothstep(-.6,1.8,sX);
             sH=vChar*(.55*sRun*(sSide+sLip*step(vDeep,.01))+1.15*sFall*(.55+.9*sF.r)+sSide*smoothstep(.78,1.04,vEdge+.5*(sF.r-.5))*mix(.30,1.,smoothstep(.36,.60,sD.b))*(.22+.44*vDeep)*mix(.45,1.,sW)+sW*(.40*sLip*step(vDeep,.01)*smoothstep(.36,.62,sG.r)+.42*sHair*exp(-uAge*.55)))+vHot*(.50*sLip*smoothstep(.34,.60,sG.r)+1.05*smoothstep(.52,.80,sC.a)+.25*(sG.r-.5));
           }
           totalEmissiveRadiance+=fire(sH)*smoothstep(.10,.42,sH)*(1.-.35*sF.b);${disc?.shine ?? ""}`,
        );
      if (disc) shader.fragmentShader = disc.surface(shader.fragmentShader);
    };
    mat.customProgramCacheKey = () => "fire-sea-slabs" + (disc ? "-disc" : "");
    this.slabs.material.dispose();
    this.slabs.material = mat;
  }
  /** Takes the court round `foot`; what stands on it answers from now on. */
  start(foot: THREE.Vector3, hero: THREE.Vector3) {
    this.stop();
    this.u.uHero.value.copy(hero);
    this.u.uFoot.value.copy(foot).setY(0);
    this.touch.open(foot, hero, true);
  }
  /** After the blow. */
  after(age: number) {
    this.u.uAge.value = age;
  }
  /** Set once a cast: where the melt breaks out, and its heaviest drops. */
  vent(x: number, z: number, at: number, tear: number, lands: readonly { t: number; x: number; z: number }[]) {
    this.u.uVent.value.set(x, z, at, tear);
    this.u.uSplash.value.forEach((v, i) => (lands[i] ? v.set(lands[i].x, lands[i].z, lands[i].t, 0) : v.set(0, 0, 99, 0)));
  }
  /** The air before the falling sun, 0…1; how high it stands, 0…1. */
  under(press: number, high: number) {
    this.u.uPress.value = press;
    this.u.uShade.value = high;
  }
  rush(out: number, strength: number, dome: number, spent: number) {
    this.u.uRush.value.set(out, strength, dome, spent);
    // Foes stand on the swelling crust (the same curve as the slabs').
    const v = this.u.uVent.value,
      foot = this.u.uFoot.value;
    this.touch.raise(this.p.set(foot.x + v.x, 0, foot.z + v.y), dome, 0.021, this.u.uMan.value);
  }
  /** Everything back in its place. */
  stop() {
    this.u.uAge.value = -1;
    this.touch.clear();
    this.disc?.carry(false);
    this.slabs.visible = this.bowl.visible = this.shade.visible = false;
  }
  /** Where he is now. */
  tread(man: THREE.Vector3) {
    this.u.uMan.value.copy(man);
  }
  /** Its light on foes and on what stands here; `power` as the lab's lamp counted it. */
  light(at: THREE.Vector3, power: number) {
    this.touch.light(at, FIRELIGHT, at.y, power / LAMP, 0);
  }
  /** Foes within `radius` are drawn black, `k` 0…1; who dies there goes to ash. */
  char(radius: number, k: number) {
    this.touch.char(this.u.uFoot.value, radius, k);
  }
  /** Those who fell there and still lie: where, how far gone 0…1. */
  fallen() {
    return this.touch.fallen();
  }
  /** What stood where the melt broke out is gone, 0…1. */
  swallow(k: number) {
    const v = this.u.uVent.value,
      foot = this.u.uFoot.value;
    this.touch.swallow(this.p.set(foot.x + v.x, 0, foot.z + v.y), 1.35 * v.w, k);
  }
  private put(x: number, z: number, wide: number, tall: number, ball: THREE.Vector3, k: number) {
    const { shade, o } = this;
    if (shade.count >= SHADOWS || k < 0.02) return;
    const dx = x - ball.x,
      dz = z - ball.z,
      d = Math.hypot(dx, dz);
    if (d < 1.2 || d > 19) return;
    o.position.set(x - (dx / d) * wide * 0.3, 0.052, z - (dz / d) * wide * 0.3);
    o.rotation.set(0, Math.atan2(dx, dz), 0);
    o.scale.set(wide * 1.25, 1, Math.min(9, (tall * d) / Math.max(1.2, ball.y - tall * 0.6)) + wide * 0.6);
    o.updateMatrix();
    shade.setMatrixAt(shade.count, o.matrix);
    shade.instanceColor!.setX(shade.count++, k * fade(d, 11, 8));
  }
  /**
   * One frame of the gathering. `t`: its seconds; `light` 0…1 of the heart; `pull` 0…1 of the held breath; `gone` 0…1 the court given up to the
   * blast. `burn(x, y, z, size, age, id)`: a tongue of flame on something; `shed(...)`: a burning scrap flies.
   */
  update(t: number, ball: THREE.Vector3, light: number, pull: number, gone: number, burn: (x: number, y: number, z: number, size: number, age: number, id: number) => void, shed: (x: number, y: number, z: number, id: number, leaf: boolean) => void) {
    const { u, beats, herd, shade, touch, hub } = this,
      foot = u.uFoot.value;
    u.uT.value = t;
    u.uBall.value.set(0, ball.y, 0);
    u.uPull.value = pull;
    u.uGlow.value = light;
    u.uBowl.value = ease((t - beats.at[1]) / 0.5) * 0.6 + 0.4 * ease((t - beats.at[2]) / 0.4);
    u.uOut.value = 1 - gone;
    this.slabs.visible = this.bowl.visible = this.field && t > beats.at[0] - 0.05;
    this.disc?.carry(this.slabs.visible);
    shade.count = 0;
    // How hard it draws: a breath in after every burst.
    let draw = 0;
    for (let k = 0; k < 3; k++) {
      const e = t - beats.at[k]!;
      if (e > 0) draw = Math.max(draw, (0.45 + 0.27 * k) * ease((e - 0.24) / 0.3));
    }
    draw *= 1 - gone;
    touch.draw(hub.copy(foot).setY(ball.y), 15, draw + pull * (1 - gone));
    if (gone < 0.5)
      for (let i = 0; i < touch.standing; i++) {
        const x = touch.things[i]!,
          dx = (foot.x - x.x) / (x.d || 1),
          dz = (foot.z - x.z) / (x.d || 1),
          h = hash(x.id * 3.7);
        if (x.kind === "tree") {
          // Its leaves catch and are torn off towards the fire.
          if (draw > 0.4 && hash(t * 60 + x.id * 7.1) > 0.45) shed(x.x + dx * 1.6, x.tall * (0.55 + 0.4 * hash(t * 31 + x.id)), x.z + dz * 1.6, x.id, true);
        } else if (x.kind === "plant") {
          // The ring lights the shrubs between the stones.
          let lit = 9;
          for (let k = 0; k < 3; k++) if (x.d < beats.reach[k]!) lit = Math.min(lit, passes(beats, k, x.d));
          const age = t - lit - 0.08 * h;
          if (age > 0 && age < 0.62 && pull < 0.05) for (const side of [-0.3, 0.26]) burn(x.x + side * x.wide + dx * 0.3, 0.16 * x.tall, x.z + dz * 0.3, 1.1 + 0.6 * hash(x.id + side), age, x.id + side);
          if (age > 0.3 && age < 0.9) shed(x.x, 0.5, x.z, x.id, false);
        }
        this.put(x.x, x.z, x.wide * 0.5, x.tall, ball, light * 0.62);
      }
    if (gone < 0.5) for (let i = 0; i < herd.size; i++) if (herd.alive(i)) this.put(herd.x(i), herd.z(i), 1.1 + 0.5 * herd.tier(i), 1.1 + 0.6 * herd.tier(i), ball, light * 0.7);
    shade.visible = shade.count > 0;
    shade.instanceMatrix.needsUpdate = true;
    shade.instanceColor!.needsUpdate = true;
  }
  /** Beat `k` runs out over plants and foes. */
  strike(k: number) {
    this.touch.burst(this.u.uFoot.value, this.beats.reach[k]!, 1 + 0.7 * k);
  }
  /** The blow, and the melt that breaks out: everything that stands bends away from it, swings back and stands. */
  blast(at: THREE.Vector3, radius: number, strength: number, speed: number) {
    this.touch.blast(at, radius, this.reduced ? strength / 2 : strength, speed);
  }
}
