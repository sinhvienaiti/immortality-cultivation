// Source: games/.wt-ic-meteor-v13/src/view/skills/ice-meteor-v13/lotus-shapes.ts (owner-approved v16s1, sha256 f00b23046888). Unchanged.
/** Ice Meteor Rain v16 (Claude Opus 5.6, 22/12/2026): the six small ice lotuses, as petals placed on a flower of radius 1.
 * Every petal is the big lotus' own petal (`petalShape`) bent by `form` in the vertex shader, so one draw holds every
 * shape and any opening. The flower's axis is +y (its mouth), its heart at the origin. */
import * as T from "three";
import { ease, sat, tau } from "./art";

export const KINDS=["bud","cup","open","full","star","swept"] as const;
export type LotusKind=0|1|2|3|4|5;

/** One ring of petals. tilt: rise from flat (rad); curl: bend over the length, + closes, − throws the tip back. */
interface Ring {
  readonly n:number; readonly tilt:number; readonly len:number; readonly wide:number; readonly cup:number; readonly curl:number;
  /** 0 round tip, 1 drawn to a point. */
  readonly point:number;
  /** Height and distance of the root from the heart; share of a step the ring is turned; pale (+) or deep (−). */
  readonly y:number; readonly root:number; readonly turn:number; readonly pale:number;
  /** Petals drawn hot (the heart's filaments). */
  readonly hot?:number;
  /** Closed tilt and curl (opening 0). */
  readonly shut?:number; readonly bent?:number;
  /** Share of its length a closed petal has. */
  readonly small?:number;
  /** Petals the strike throws. */
  readonly thrown?:boolean;
}
export const SHAPES:readonly (readonly Ring[])[]=[
  [ // Closed bud: a fat pointed drop, its sepals tight on the base. Its opening is a cup: it blooms in the dive.
    {n:5,tilt:.46,len:1.98,wide:1.26,cup:1.25,curl:.86,point:.70,y:-.86,root:.14,turn:0,pale:-.08,shut:1.08,bent:1.12,small:.98,thrown:true},
    {n:5,tilt:.78,len:1.90,wide:1.05,cup:1.2,curl:.74,point:.75,y:-.80,root:.09,turn:.5,pale:.18,shut:1.18,bent:.92,small:1,thrown:true},
    {n:5,tilt:.40,len:.86,wide:1.20,cup:1.1,curl:.55,point:.85,y:-.92,root:.15,turn:.25,pale:-.22,shut:.92,bent:1.15,small:1},
    {n:8,tilt:1.22,len:1.05,wide:.26,cup:.6,curl:-.2,point:.4,y:-.46,root:.07,turn:0,pale:.2,hot:1.8},
  ],
  [ // Half-open goblet: a round bowl with a lit mouth, its lips just parting.
    {n:6,tilt:.50,len:1.62,wide:1.30,cup:1.0,curl:1.02,point:.62,y:-.74,root:.15,turn:0,pale:-.12,thrown:true},
    {n:5,tilt:.72,len:1.34,wide:1.18,cup:1.0,curl:.88,point:.55,y:-.62,root:.10,turn:.5,pale:.18,thrown:true},
    {n:8,tilt:1.22,len:.92,wide:.26,cup:.6,curl:-.2,point:.4,y:-.34,root:.08,turn:0,pale:.2,hot:1.7},
  ],
  [ // Open, one row of broad round petals round a big heart.
    {n:7,tilt:.36,len:1.10,wide:1.72,cup:1.0,curl:.42,point:.30,y:-.16,root:.16,turn:0,pale:0,thrown:true},
    {n:11,tilt:.86,len:.44,wide:.34,cup:.5,curl:-.5,point:.2,y:.0,root:.10,turn:0,pale:.2,hot:1.7},
  ],
  [ // Full bloom: three rows, the lowest lies flat.
    {n:10,tilt:-.02,len:1.16,wide:1.05,cup:.9,curl:.38,point:.75,y:-.16,root:.14,turn:0,pale:-.16,thrown:true},
    {n:8,tilt:.52,len:.98,wide:1.12,cup:1.1,curl:.34,point:.65,y:-.06,root:.11,turn:.5,pale:.04,thrown:true},
    {n:6,tilt:1.0,len:.74,wide:1.10,cup:1.2,curl:.30,point:.6,y:.0,root:.07,turn:.2,pale:.20},
    {n:7,tilt:1.1,len:.42,wide:.28,cup:.5,curl:-.3,point:.2,y:.08,root:.05,turn:0,pale:.2,hot:1.6},
  ],
  [ // Star: long narrow petals with gaps between, short ones standing in the middle.
    {n:8,tilt:.06,len:1.42,wide:.80,cup:1.25,curl:.42,point:.9,y:-.12,root:.12,turn:0,pale:-.16,thrown:true},
    {n:8,tilt:.50,len:1.02,wide:.74,cup:1.2,curl:.30,point:1,y:.0,root:.08,turn:.5,pale:.14},
    {n:6,tilt:1.1,len:.40,wide:.30,cup:.5,curl:-.3,point:.3,y:.06,root:.05,turn:0,pale:.2,hot:1.8},
  ],
  [ // Swept back: the outer row is blown behind the flower, a small crown leads.
    {n:8,tilt:-.18,len:1.72,wide:1.0,cup:1.2,curl:-1.25,point:.85,y:.34,root:.20,turn:0,pale:-.10,shut:-1.2,thrown:true},
    {n:6,tilt:.62,len:.72,wide:1.25,cup:1.2,curl:.55,point:.5,y:.32,root:.14,turn:.5,pale:.16,thrown:true},
    {n:8,tilt:1.2,len:.44,wide:.30,cup:.5,curl:-.2,point:.2,y:.42,root:.06,turn:0,pale:.2,hot:1.8},
  ],
];

/** Where petal `i` of ring `r` sits on a flower whose opening is `o` (0 shut, 1 its shape, a little over 1 for wider). */
export function seat(p:T.Object3D,ring:Ring,n:number,i:number,o:number,seed:number,lean:number,form:T.Vector4) {
  const h=(i+ring.turn+.10*Math.sin(i*5.3+seed*3))*tau/n, k=ease(sat(o))+Math.max(0,o-1);
  const wild=Math.sin(i*12.9+seed*7.1+ring.y*9)*(ring.curl>.8?.35:1);
  const shut=ring.shut??1.42, tilt=shut+(ring.tilt-shut)*k+.085*wild+lean*Math.cos(h);
  const small=ring.small??.62, bent=ring.bent??.75, len=ring.len*(small+(1-small)*sat(k))*(1+.07*Math.sin(i*7.7+seed*5));
  p.position.set(ring.root*Math.sin(h),ring.y,ring.root*Math.cos(h));
  p.rotation.set(0,h,0); p.rotateX(-tilt); p.rotateZ(.16*Math.sin(i*3.1+seed*11));
  p.scale.setScalar(len);
  form.set(ring.wide*(1+.06*wild),ring.cup,bent+(ring.curl-bent)*k+.10*wild,ring.point);
  return h;
}

/** The tip of the petal `seat` just placed, in the flower's own space. */
export function tipOf(p:T.Object3D,form:T.Vector4,to:T.Vector3) {
  const k=Math.abs(form.z)<.02?.02:form.z, a=k*1.04;
  return to.set(0,(1-Math.cos(a))/k,Math.sin(a)/k).multiplyScalar(p.scale.x).applyQuaternion(p.quaternion).add(p.position);
}

/** GLSL: the big lotus' petal, bent by form (width, cup, curl, point). Root at the origin, along +z, inner face +y. */
export const LEAF=/* glsl */`
  void leaf(inout vec3 p,inout vec3 n,vec4 f){
    float z=clamp(p.z,0.,1.1), draw=smoothstep(.46,1.06,z);
    p.y-=.05*z+.28*z*z*z; n.z+=(.05+.84*z*z)*n.y;
    float wide=f.x*mix(.62,1.,smoothstep(0.,.42,z))*(1.-.60*f.w*draw*draw);
    p.x*=wide; n.x/=max(wide,.05); p.z+=.12*f.w*draw*draw;
    n.x-=2.*f.y*p.x*n.y; p.y+=f.y*p.x*p.x;
    float k=abs(f.z)<.02?.02:f.z, a=k*p.z, c=cos(a), s=sin(a), y=p.y;
    p.y=(1.-c)/k+y*c; p.z=s/k-y*s;
    n.yz=vec2(n.y*c+n.z*s,n.z*c-n.y*s); n=normalize(n+vec3(1e-5));
  }`;
