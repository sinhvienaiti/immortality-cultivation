// Source: games/.wt-ic-meteor-v13/src/view/skills/ice-meteor-v13/snow.ts (owner-approved v16s1, sha256 92e98e132eb6). Unchanged.
/** Ice Meteor Rain v16: snow over the whole screen from the cast to the last of the aftermath (owner, 22/12/2026). It thickens
 * with the rain, is held and drawn in while the four lotuses gather, and is thrown out by their burst; v13's own snow
 * after the burst falls on top of it. Backdrop only: paler than the flowers, three depths in front of the play camera. */
import * as T from "three";
import { ease, fade, out, sat, tau, type Batch } from "./art";
import { Rand } from "../fxkit";

/** Depth (m), size and fall in pixels of a 1080p screen, strength, how soft (0 crystal – 2 out of focus), share of wind. */
const LAYERS=[
  {n:660,depth:[42,54],px:[7,12],fall:[52,86],power:[.42,.66],soft:.2},
  {n:350,depth:[24,38],px:[12,19],fall:[110,170],power:[.46,.70],soft:.4},
  {n:44,depth:[12,18],px:[22,32],fall:[210,310],power:[.34,.50],soft:.75},
] as const;
/** Seconds the first snow takes to appear; share of the flakes there from the start. */
const IN=.5, FIRST=.30;

export interface SnowClock { readonly gather:number; readonly hit:number; readonly end:number }
/** Share of the flakes in the air, 0–1. */
export function density(t:number,c:SnowClock) {
  // Even steps to the eye: twice the first snow at 4 s, close to three times it when the rain ends, then the finisher's own.
  return FIRST*ease(t/IN)+(.84-FIRST)*sat((t-1.15)/(c.gather-1.15))+.16*ease((t-c.gather+.4)/.8);
}
interface Flake { x:number; y:number; depth:number; px:number; fall:number; power:number; soft:number; rank:number; a:number; b:number }

export class SnowField {
  private readonly flakes:Flake[]=[];
  private readonly at=new T.Vector3(); private readonly pose=new T.Object3D();
  constructor() {
    const r=new Rand(1602);
    for(const l of LAYERS) for(let i=0;i<l.n;i++) this.flakes.push({x:r.next(),y:r.next(),depth:r.range(l.depth[0],l.depth[1]),px:r.range(l.px[0],l.px[1]),
      fall:r.range(l.fall[0],l.fall[1]),power:r.range(l.power[0],l.power[1]),soft:l.soft,rank:(i+.5)/l.n,a:r.range(0,tau),b:r.next()});
  }
  /** `origin`: the camera's frame at the cast, in the root's space; `size`: the frustum's width and height at 1 m; `cx, cy`: the
   * burst on the screen, −0.5..0.5. */
  draw(batch:Batch,origin:T.Matrix4,camera:T.Quaternion,size:T.Vector2,t:number,c:SnowClock,cx:number,cy:number,reduced:boolean) {
    const {at,pose:p}=this, thick=density(t,c)*(reduced?.45:1), after=t-c.hit, calm=reduced?.3:1;
    // It thins flake by flake after the aftermath, and the last of it fades.
    const left=1-1.05*ease((after-1.35)/(c.end-c.hit-1.45)), close=fade(t,c.end-.45,c.end-.02), wide=size.x/size.y;
    // Gusts: the wind's own path, so flakes never jump when it turns.
    const wind=.074*t+.034*Math.sin(t*1.25)+.012*Math.sin(t*2.7+1), pull=ease((t-c.gather)/(c.hit-c.gather))**2*(after<0?1:fade(after,0,.12));
    for(const f of this.flakes) {
      const strength=f.power*sat((Math.min(thick,left)-f.rank)/.10+(thick>=.999&&left>=.999?1:0))*close;
      if(strength<.004) continue;
      const near=f.px/11, down=f.fall/1080;
      let x=f.x+wind*(.6+.5*near)+calm*(.0065*Math.sin(t*(1.1+f.b)+f.a)*(1+near*.4)), y=f.y-down*(t+.10*Math.sin(t*1.7+f.a));
      x=(x-Math.floor(x)-.5)*1.12; y=(y-Math.floor(y)-.5)*1.14;
      // The gathering draws it in; the burst's front throws it out as it passes and it drifts on from there.
      const dx=(x-cx)*wide, dy=y-cy, d=Math.max(.02,Math.hypot(dx,dy));
      let go=-.055*pull*Math.exp(-d*1.4), hot=0;
      if(after>=0) { const q=after-d*.30; go+=.34*Math.exp(-d*1.1)*out(q/.75)*calm; hot=q>0?fade(q,0,.35):0; }
      x+=dx/d*go/wide; y+=dy/d*go;
      if(Math.abs(x)>.56||Math.abs(y)>.57) continue;
      const w=size.y*f.depth, m=f.px/1080*w;
      at.set(x*size.x*f.depth,y*w,-f.depth).applyMatrix4(origin);
      p.position.copy(at); p.quaternion.copy(camera); p.rotateZ(f.a+t*(f.b-.5)*2.4+go*6);
      p.scale.set(m*(.80+.20*Math.cos(t*(1.6+f.b*2)+f.a)),m*(1+1.4*hot*Math.max(0,1-f.soft)),1);
      batch.put(p,Math.floor(f.b*15.99),f.soft,0,strength*(1+.35*hot));
    }
  }
}
