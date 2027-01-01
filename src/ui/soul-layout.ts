import { Matrix4, Vector3, type Camera } from "three";
import type { SoulBubble } from "../content/types";
import type { Rect } from "./screen-zones";

// xm226, jade-soul-v1. Bounds use top-left image coordinates. Measure
// collisions against the body, never the transparent sweep of the tail.
export const SOUL_SKINS = [
  { file:"hon-ngoc-ngan-a", maxAspect:1.75, body:[6/360,6/212,280/360,200/212], inside:[42/360,56/212,208/360,100/212] },
  { file:"hon-ngoc-ngan-b", maxAspect:1.75, body:[54/340,6/212,280/340,200/212], inside:[90/340,56/212,208/340,100/212] },
  { file:"hon-ngoc-vua-a", maxAspect:Infinity, body:[6/491,6/212,420/491,200/212], inside:[61/491,56/212,310/491,100/212] },
] as const;
export const SOUL_HEIGHT=2.1;
export function skinIndex(aspect:number,seed=0) {
  const i=SOUL_SKINS.findIndex(s=>aspect<=s.maxAspect);
  return SOUL_SKINS[i+1]?.maxAspect===SOUL_SKINS[i]!.maxAspect ? i+(seed&1) : i;
}
export function soulWidth(advance:number,em:number) {
  const width=Math.max(2.4*em,advance*1.2+.6*em);
  const skin=SOUL_SKINS[skinIndex(width/(SOUL_HEIGHT*em))]!;
  return Math.max(width,advance*skin.body[2]/skin.inside[2]);
}
const clamp = (n:number, lo:number, hi:number) => Math.min(hi,Math.max(lo,n));
const sat = (n:number) => clamp(n,0,1);
function unit(n:number) {
  n = Math.imul(n ^ n >>> 16, 0x7feb352d);
  n = Math.imul(n ^ n >>> 15, 0x846ca68b);
  return ((n ^ n >>> 16) >>> 0) / 4294967296;
}
export function intersects(x:number,y:number,rx:number,ry:number,r:Rect) {
  return x+rx>r.x && x-rx<r.x+r.w && y+ry>r.y && y-ry<r.y+r.h;
}

const smooth=(t:number)=>{ const k=sat(t); return k*k*(3-2*k); };
export function soulPose() {
  return {
    // Metres. Keep the corpse, resting point and visible centre separate.
    cell:-1, slide:0, displayed:false, draw:new Vector3(), playX:0, playZ:0,
    source:new Vector3(), rest:new Vector3(), centre:new Vector3(), goal:new Vector3(),
    far:0, placed:false, blocked:false, locked:false, phase:0, age:0, elapsed:0, sky:0, fade:1, shake:0,
    emWidth:0, skin:0, wide:false, x:0,y:0,w:0,h:0, ppm:0, em:0,
    left:0,right:0,top:0,bottom:0, retry:0, heldAt:0, heldTicks:0
  };
}
export type SoulPose = ReturnType<typeof soulPose>;

/** The same perspective division as the billboard shader, in CSS pixels. */
export class SoulProjection {
  readonly vp = new Matrix4();
  readonly focus = new Vector3();
  readonly screenUp = new Vector3();
  W=0; H=0; focal=0; min=0; max=0; scale=1;
  set(camera:Camera,w:number,h:number,scale=1) {
    this.screenUp.setFromMatrixColumn(camera.matrixWorld,1);
    this.vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    this.W=w; this.H=h; this.focal=h*camera.projectionMatrix.elements[5]!*.5;
    const k=sat((h-720)/360);
    this.min=28+2*k; this.max=38+6*k; this.scale=scale;
    this.focus.set(0,0,.5).unproject(camera).sub(camera.position);
    this.focus.multiplyScalar(-camera.position.y/this.focus.y).add(camera.position);
    return this;
  }
  project(p:SoulPose,x:number,y:number,z:number) {
    const m=this.vp.elements;
    const k=1/(m[3]!*x+m[7]!*y+m[11]!*z+m[15]!);
    p.x=(1+(m[0]!*x+m[4]!*y+m[8]!*z+m[12]!)*k)*this.W*.5;
    p.y=(1-(m[1]!*x+m[5]!*y+m[9]!*z+m[13]!)*k)*this.H*.5;
    p.ppm=this.focal*k;
    p.em=clamp(.85*p.ppm,this.min,this.max)*this.scale;
    p.w=p.wide ? .46*this.W : p.em*p.emWidth;
    p.h=SOUL_HEIGHT*p.em;
  }
}
const tiers=[1.8,3,4.2];
const directions=Array.from({length:24},(_,i)=>[Math.cos(i*Math.PI/12),Math.sin(i*Math.PI/12)] as const);

function bounds(p:SoulPose,c:SoulProjection,x:number,y:number,z:number,drift:number) {
  c.project(p,x,y,z);
  const ratio=p.locked?.56:.54;
  const rx=p.w*(p.wide?.50:ratio)+3, ry=p.h*ratio+1+drift*p.ppm;
  p.left=p.x-rx; p.right=p.x+rx; p.top=p.y-ry; p.bottom=p.y+ry;
}
function collides(p:SoulPose,poses:readonly SoulPose[]) {
  for (const q of poses) if (q!==p && q.placed && p.right>q.left && p.left<q.right && p.bottom>q.top && p.top<q.bottom) return true;
  return false;
}
function forbidden(p:SoulPose,c:SoulProjection,hard:readonly Rect[]) {
  if (p.ppm<=0 || p.x<.12*c.W || p.x>.88*c.W || p.left<.015*c.W || p.right>.985*c.W) return true;
  if (p.wide ? p.y<.16*c.H || p.y>.24*c.H : p.y<.18*c.H || p.y>.62*c.H) return true;
  // Reserve the full golden art, including the right tail, before a lock can freeze a word.
  if (!p.wide && p.top<.24*c.H && p.left<.79*c.W && p.right>.26*c.W) return true;
  for (const r of hard) if (p.left<r.x+r.w && p.right>r.x && p.top<r.y+r.h && p.bottom>r.y) return true;
  return false;
}
// At 450 ms a rising drop is closer to the optical axis than its resting point.
// Reserve the horizontal parallax too, especially at the edges of ultrawide views.
function riseEnvelope(p:SoulPose,c:SoulProjection,y:number) {
  const dy=(y-.44)*(.875**3);
  const shift=(c.W*.5-p.x)*.69*dy*p.ppm/c.focal;
  p.left+=Math.min(0,shift); p.right+=Math.max(0,shift);
  const perpendicular=.75+.67*(c.H*.5-p.y)/c.focal;
  p.bottom+=perpendicular*dy*p.ppm;
}
function landing(p:SoulPose,c:SoulProjection,poses:readonly SoulPose[],hard:readonly Rect[],boss:Rect|null,sky:boolean,seal:boolean) {
  const a=p.placed?p.rest:p.source;
  const x0=clamp(a.x,c.focus.x-c.W/c.H*12,c.focus.x+c.W/c.H*12);
  const z0=clamp(a.z,c.focus.z-13,c.focus.z+9);
  let score=Infinity;
  // Grow on the ground in half-metre rings. A candidate owns its vertical
  // approach as well as its lock envelope, so simultaneous drops can pass.
  for(let ring=0;ring<=72;ring++) {
    const d=ring*.5;
    for(let j=0;j<(ring?directions.length:1);j++) {
      const v=directions[j]!, x=x0+d*v[0], z=z0+d*v[1];
      for(let level=0;level<tiers.length;level++) {
        const y=seal && !level ? a.y : tiers[level]!;
        bounds(p,c,x,y,z,.30);
        if (forbidden(p,c,hard) || collides(p,poses)) continue;
        let cost=d+level*.01;
        if (boss && intersects(p.x,p.y,p.w*.56,p.h*.56,boss)) cost+=1000;
        let start=y;
        if (!p.placed && !seal && !p.wide) {
          const base=p.y, ppm=p.ppm;
          if (sky) {
            // Use a shorter descent if the swept strip crosses another
            // ascent. Prefer full-height drops anywhere on the field.
            const high=6+unit(Math.floor(p.phase*1e5))*4;
            const left=p.left,right=p.right,top=p.top;
            for(start=high;;start=Math.max(y,start>6?Math.max(6,start-.5):start-.5)) {
              const dy=(start-y)*ppm;
              const swing=.32*ppm+Math.abs(p.x-c.W/2)*dy/c.focal;
              p.top=top-.81*dy; p.left=left-swing; p.right=right+swing;
              if (start===y || (base-dy*.96>=.12*c.H && !collides(p,poses) && !forbidden(p,c,hard))) break;
            }
          } else riseEnvelope(p,c,y);
          if (collides(p,poses) || forbidden(p,c,hard)) cost+=2000;
          if (sky && start<6) cost+=50+4*(6-start);
        }
        if(cost<score) {
          p.goal.set(x,y,z); score=cost;
          if (!p.placed) p.sky=start;
          if(cost<50) return true;
        }
      }
    }
  }
  return score<Infinity;
}

function reserve(p:SoulPose,c:SoulProjection) {
  const r=p.locked?p.centre:p.rest;
  bounds(p,c,r.x,r.y,r.z,p.locked?0:.30);
  if (p.locked || p.wide) return;
  if(p.age<.45 && p.sky===p.rest.y) {
    riseEnvelope(p,c,r.y);
    c.project(p,p.centre.x,p.centre.y,p.centre.z);
    return;
  }
  const {x,y,z}=p.centre;
  const l=p.left,t=p.top,b=p.bottom,right=p.right;
  bounds(p,c,x,y,z,0);
  p.left=Math.min(l,p.left); p.top=Math.min(t,p.top); p.bottom=Math.max(b,p.bottom); p.right=Math.max(right,p.right);
}
export function soulLayout(seed:number,clock:number,bubbles:readonly SoulBubble[],poses:readonly SoulPose[],c:SoulProjection,
  hard:readonly Rect[],boss:Rect|null,dt:number,reduced=false,play?:{x:number;z:number}) {
  for(const p of poses) {
    // Translate the landing and its lock together, before reserving any cells.
    // The corpse stays in the world. Never integrate shake or the film camera.
    if(play) {
      if(p.placed) {
        const dx=play.x-p.playX, dz=play.z-p.playZ;
        p.rest.x+=dx; p.rest.z+=dz;
        p.centre.x+=dx; p.centre.z+=dz;
        p.goal.x+=dx; p.goal.z+=dz;
      }
      p.playX=play.x; p.playZ=play.z;
    }
    if(p.placed) reserve(p,c);
  }
  for(let i=0;i<bubbles.length;i++) {
    const p=poses[i]!, b=bubbles[i]!, sky=b.from==="sky", seal=b.from==="seal";
    const hash=seed^Math.imul(b.id,0x9e3779b1);
    if (!p.placed) p.heldTicks=0;
    if (p.locked && !b.typed) p.heldTicks+=clock-p.heldAt;
    if (!p.locked && b.typed) p.heldAt=clock;
    // Hit-stop can stall the simulation for two ticks while the flash plays.
    // Keep the release and the attached tail on presentation time.
    p.elapsed=p.placed?p.elapsed+dt:Math.max(0,(clock-b.born)/60);
    const age=p.age=Math.max(0,((b.typed?p.heldAt:clock)-b.born-p.heldTicks)/60);
    p.fade=b.typed?1:sat((b.until-clock)/120);
    p.phase=unit(hash)*Math.PI*2;
    const fresh=!p.placed;
    if (fresh) {
      p.skin=skinIndex(p.emWidth/SOUL_HEIGHT,hash);
      if(sky) p.source.set(c.focus.x+(unit(hash+1)-.5)*c.W/c.H*18,0,c.focus.z+unit(hash+2)*10-4);
      if (!landing(p,c,poses,hard,boss,sky,seal)) p.goal.set(c.focus.x,3,c.focus.z);
      p.far=sky||seal ? 0 : Math.hypot(p.goal.x-p.source.x,p.goal.z-p.source.z);
      p.rest.copy(p.goal); p.placed=true; p.blocked=false; p.retry=0;
    }
    const r=p.rest;
    if(!fresh && b.typed) { p.locked=true; p.blocked=false;
      reserve(p,c); continue; }
    p.locked=!!b.typed;
    if (!fresh && (seal || age>=.45 || reduced)) {
      bounds(p,c,r.x,r.y,r.z,.30);
      const danger=forbidden(p,c,hard) || collides(p,poses);
      const displaced=seal && r.distanceToSquared(p.source)>.0001;
      p.blocked=danger;
      if (danger && clock>=p.retry) {
        if(!landing(p,c,poses,hard,boss,false,seal)) p.goal.copy(r);
        p.retry=clock+15;
      }
      if (!danger) {
        p.retry=0;
        if(seal) p.goal.copy(p.source);
        else p.goal.set(c.focus.x,r.y,c.focus.z+7.55);
      }
      const length=r.distanceTo(p.goal);
      if (length && (!reduced || danger) && (danger || displaced || age>=1.6)) {
        const f=Math.min(1,(danger||seal?5:.27)*dt/length);
        const x=r.x+(p.goal.x-r.x)*f,y=r.y+(p.goal.y-r.y)*f,z=r.z+(p.goal.z-r.z)*f;
        bounds(p,c,x,y,z,.30);
        if(!collides(p,poses) && (danger || !forbidden(p,c,hard))) r.set(x,y,z);
      }
    }
    // Slow down, quicker up (measured on the owner's recording).
    const beat=p.phase+age*2*Math.PI/(4.5+.5*unit(hash+3));
    p.centre.copy(r);
    // The word keeps its own place from the first tick, unseen: its energy flies there and becomes it (view/souls/flight.ts).
    if(!reduced && !p.wide) p.centre.y+=.30*Math.sin(beat+.32*Math.cos(beat))*smooth((age-.9)/1.6);
    reserve(p,c);
  }
  return poses;
}
