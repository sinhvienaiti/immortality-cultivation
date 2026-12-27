import { gameModels } from "../../game-assets";
// Source: src/lab/ice-meteor-v13.ts (xa195, owner-approved v13, sha256 7b45566391b6908941646a4a251b08be67bbbb3a59f92fd8b677a386484ebe3f).
// v14's lotus light added (owner-approved v14 B, sha256 cccc24ee21ec) and the rain's body made a seam (projectile.ts).
// v16's branches added (owner-approved v16s1, sha256 d1da1e2f8634): they run only for a look with its own contact.
// Picture unchanged; the 41 strikes come in as a plan, the cast sits under a translated root, maps and stones can be shared.
/** xa195 · Four converging lotuses. Only the FINISH collision owns the priority cue. */
import * as T from "three";
import { WinterArt, base, blue, ease, fade, mint, out, sat, snow, type Maps } from "./art";
import { Fall } from "./flight";
import { RainImpact, type ImpactMaps } from "./impact";
import { Lotus } from "./lotus";
import type { LotusLight, LotusLightFactory } from "./lotus-light";
import { meteorLook, type ProjectileLook, type ProjectileLookFactory } from "./projectile";

/** Strike index of the four-way contact; 0–4 lead the volleys, 6–40 fill them. */
export const FINISH=5;
export const COUNT=41;
/** Hand charge, and the audio clock's step between its six cues (s). */
export const CHARGE=1.15, STAGGER=.36;
/** The finisher's cue, this long before its contact; the aftermath after it (s). */
export const RUN_UP=46/60, AFTERMATH=2.95;
/** Where the finisher lands in the cast's own space: the root sits at centre − (0, 0, CENTRE_Z). */
export const CENTRE_Z=-9;
/** Rain strikes, in launch order, that carry the audio clock's five steps. */
const cueRows=[0,8,17,29,39];
const release=CHARGE;
const sources=[[-20.25,8.85,-11.5],[14.7,9.25,7.6],[20.25,8.85,-11.5],[-14.7,9.25,7.6]] as const;

/** One strike, times in seconds from the cast, place in the cast's own space (m). */
export interface MeteorStrike {
  readonly k:number; readonly start:number; readonly hit:number; readonly seed:number; readonly size:number;
  readonly x:number; readonly z:number;
  /** 0–3: the lotus that shoots it; ignored for the finisher. */
  readonly flower:number;
}
export interface MeteorHost {
  readonly layer:T.Object3D;
  readonly camera:T.Camera;
  /** World position of the casting palm. */
  hand(out:T.Vector3):void;
  release():void;
  /** World position of a contact, on the frame that first draws it. */
  impact(k:number,x:number,z:number):void;
  /** The host burns `IceMeteorCast.lamp` itself, so the scene's light count never follows the skill. */
  readonly lamps?:boolean;
}
/** Loaded once and shared by every cast; their owner disposes them. */
export interface MeteorAssets { readonly maps:Maps; readonly impact:ImpactMaps; readonly stones:readonly T.BufferGeometry[] }

export const stonePaths=["cliff-rock-a","cliff-rock-b"].map(name=>base+"models/stress-props/"+name+".glb");
/** The two stones' shapes at unit size, positions only. */
export function loadStones(loader=gameModels) {
  return Promise.all(stonePaths.map(async path=>{
    const model=await loader.loadAsync(path);
    const rock=model.scene.getObjectByProperty("isMesh",true) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
    const geometry=rock.geometry, mat=rock.material;
    for(const value of Object.values(mat)) if(value instanceof T.Texture) value.dispose();
    mat.dispose();
    const v=geometry.getAttribute("position");
    const pos=new T.Float32BufferAttribute(new Float32Array(v.count*3),3);
    for(let i=0;i<v.count;i++) pos.setXYZ(i,v.getX(i),v.getY(i),v.getZ(i));
    geometry.setAttribute("position",pos); geometry.center(); geometry.computeVertexNormals();
    const size=geometry.boundingBox!.getSize(new T.Vector3());
    geometry.scale(1/size.x,1/size.y,1/size.z);
    return geometry;
  }));
}

// Pool names are supplied by WinterArt and Drift during construction.
// Even the single-frame HDR layer must have a spare slot.
const capacity:Record<string,number>={
  volume:20, shear:192, powder:176, vapour:224, haze:384, fault:48, summit:2,
};
class LotusArt extends WinterArt {
  override batch(...args:Parameters<WinterArt["batch"]>) {
    args[1]=capacity[args[0]]??args[1];
    return super.batch(...args);
  }
}
const lift=new T.Vector3(0,1,0);

export class IceMeteorCast {
  readonly revision:string="xa195-v13";
  readonly direction="v13";
  readonly ready:Promise<void>;
  time=-1;
  /** Moved to the cast's place, never turned or scaled, never hidden: hiding the lamp would relink every lit material. */
  readonly group=new T.Group();
  /** Everything drawn, without the lamp. */
  readonly shapes=new T.Group();
  /** In the scene only without `host.lamps`; the game burns it through its four permanent lamps (skill-lamps.ts). */
  readonly lamp=new T.PointLight(0x78dfff,0,18,1.76);
  private readonly art;
  private readonly body:ProjectileLook;
  private readonly drops:Fall[];
  readonly centres;
  readonly radii;
  private gain;
  private readonly flowers;
  /** v14's light on the lotuses, only when asked for. */
  readonly light:LotusLight|null;
  private readonly impacts;
  private readonly palm=new T.Vector3();
  private readonly rocks:T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>[]=[];
  private readonly pose=new T.Object3D();
  private readonly ownsStones;
  /** Starts of the rain strikes that move the audio clock on. */
  private cues:readonly number[]=[];
  private finishCue=0;
  private end=0;
  private flashFrames=0;
  private disposed=false;
  constructor(private readonly host:MeteorHost, public reduced:boolean, renderer:T.WebGLRenderer|null,
    private readonly onLaunch?:()=>void, assets?:MeteorAssets, light?:LotusLightFactory, body:ProjectileLookFactory=meteorLook) {
    this.gain=reduced?.6:1;
    this.drops=Array.from({length:COUNT},()=>new Fall());
    this.centres=this.drops.map(d=>d.to);
    this.radii=this.drops.map((_,k)=>k===FINISH?16:3.1);
    this.group.name=this.revision;
    this.group.add(this.shapes);
    if(!host.lamps) this.group.add(this.lamp);
    host.layer.add(this.group);
    this.art=new LotusArt(this.shapes,renderer,assets?.maps);
    this.light=light?.(this.art,this.shapes,reduced)??null;
    this.flowers=sources.map(([x,y,z],i)=>new Lotus(this.art,host.camera,this.gain,i,x,y,z,this.light));
    // Break the summit flash into fine ice rays using A's painted burst.
    const core=this.art.core.mesh.material;
    core.uniforms.art!.value=this.art.maps.rays;
    core.defines={BLACK:1};
    this.body=body(this.art,this.shapes,host.camera,this.gain,this.light);
    this.impacts=new RainImpact(this.art,host.camera,renderer,reduced,assets?.impact,!!this.body.ownContact);
    this.ownsStones=!assets;
    if(assets) this.stones(assets.stones);
    this.ready=Promise.all([this.art.ready,assets?undefined:loadStones().then(all=>{
      if(this.disposed) for(const g of all) g.dispose(); else this.stones(all);
    }),this.impacts.ready]).then(()=>undefined);
  }

  private stones(shapes:readonly T.BufferGeometry[]) {
    for(const geometry of shapes) {
      const m=new T.InstancedMesh(geometry,new T.MeshStandardMaterial({color:0x74bbdf,roughness:.32,metalness:.23}),32);
      m.frustumCulled=false; m.count=0; m.visible=false; m.instanceMatrix.setUsage(T.DynamicDrawUsage);
      this.shapes.add(m); this.rocks.push(m);
      this.impacts.addRock(geometry);
    }
  }

  /** Lighter light, snow and debris; may change during a cast. */
  setReduced(on:boolean) {
    this.reduced=this.impacts.reduced=on;
    this.gain=this.body.gain=on?.6:1;
    for(const flower of this.flowers) flower.gain=this.gain;
    if(this.light) this.light.reduced=on;
  }

  /** `plan`: the finisher (k = FINISH) and the 40 rain strikes in launch order. */
  cast(plan:readonly MeteorStrike[]) {
    const last=plan.find(s=>s.k===FINISH);
    if(this.disposed || !last) return false;
    this.clear();
    const big=this.drops[FINISH]!;
    big.start=last.start; big.hit=last.hit;
    big.seed=last.seed;
    big.to.set(last.x,0,last.z);
    this.finishCue=big.hit-RUN_UP; this.end=Math.round((big.hit+AFTERMATH)*60)/60; // on the sim's own tick
    const rain=plan.filter(s=>s.k!==FINISH);
    this.cues=cueRows.map(i=>rain[i]?.start??Infinity);
    this.light?.prepare(rain,this.finishCue);
    for(const flower of this.flowers) flower.prepare(big,this.finishCue);
    // 0..4 lead the volleys. Only index 5 represents the four-way contact.
    for(const s of rain) {
      const d=this.drops[s.k]!;
      d.start=s.start; d.hit=s.hit;
      d.seed=s.seed; d.size=s.size;
      d.to.set(s.x,0,s.z);
      const flower=this.flowers[s.flower]!; flower.source(d);
      d.setup();
      this.body.prepare?.(s.k,d,flower);
    }
    this.time=0;
    return true;
  }

  /** Seconds after the cast: the finisher's contact and the end of the aftermath. */
  get finishAt() { return this.drops[FINISH]!.hit; }
  get endAt() { return this.end; }

  audioTime() {
    if(this.time<release) return this.time;
    // Stretch the five rain cues over real launches. Preserve the original
    // 46-frame run-up to the collision for the final travel and sweetener.
    if(this.time>=this.finishCue) return release+STAGGER*FINISH+(this.time-this.finishCue);
    let i=this.cues.length-1;
    while(i>0 && this.time<this.cues[i]!) i--;
    return release+STAGGER*i;
  }

  /** 0–2: how hard rain strike `k` lands (0 for a look that has no ranks). */
  rank(k:number) { return this.body.rank?.(k)??0; }

  waveRadius(k:number) {
    const age=this.time-this.drops[k]!.hit;
    return age<0||age>.8?0:this.radii[k]!*(.09+.91*out(age/(k===FINISH?.42:.23)));
  }

  private charge(t:number) {
    const a=this.art, cam=this.host.camera, h=this.palm;
    this.host.hand(h); h.sub(this.group.position); // the palm is a world point (B1)
    const s=ease(t/release), alive=fade(t,release,1.61);
    const flash=t>=release?fade(t,release,1.36)*this.gain:0;
    const r=1.2+3.7*s+flash;
    a.floor.stamp(h.x,.064,h.z,r,r,-t,mint,alive*.65);
    a.floor.stamp(h.x,.06,h.z,8,7,0,blue,alive*(.2+.5*s));
    a.glow.stamp(h.x,h.y,h.z,r,r,0,mint,alive*.45+flash*.38,cam);
    a.flare.stamp(h.x,h.y,h.z,9,6,0,snow,flash,cam);
    this.lamp.position.copy(h).add(lift); this.lamp.intensity=alive*(2+9*s)+flash*18;
    for(let i=0;i<76*this.gain;i++) {
      // Keep the intake irregular: a golden-angle step paired with a
      // golden-ratio lifetime would line the snow up in a single arc.
      const u=(t*.91+i*.754877666)%1, ang=i*2.4+u*2.6, rad=(1-u)*3.55;
      const w=.09+.34*u;
      a.glint.stamp(h.x+rad*Math.sin(ang),h.y+rad*.7,h.z+rad*Math.cos(ang),w,w,ang,mint,alive*Math.sin(Math.PI*u),cam);
    }
  }

  /** `spend`: this call draws a new frame, so the one-frame summit flash is over (the game's hit-stop may hold dt at 0). */
  update(dt:number, spend=dt>0) {
    if(this.time<0) return;
    const prev=this.time;
    const raw=prev+dt, tick=Math.round(raw*60)/60;
    const t=this.time=Math.abs(raw-tick)<1e-8?tick:raw;
    if(t>=this.end){this.clear();return;}
    if(spend && this.flashFrames>0) this.flashFrames--;
    for(const b of this.art.batches) b.reset();
    for(const m of this.rocks) m.count=0;
    this.lamp.intensity=0;
    if(prev<release && t>=release) this.host.release();
    if(t<1.63) this.charge(t);
    const big=this.drops[FINISH]!, after=t-big.hit;
    for(const flower of this.flowers) flower.draw(t);
    this.body.begin?.(t);
    this.light?.update(t,this.flowers,big.start,big.hit);
    if(after>=0) this.flowers[0]!.ground(big,after,fade(after,1.62,this.end-big.hit));
    for(let k=0;k<this.drops.length;k++) {
      const d=this.drops[k]!;
      if(k!==FINISH) this.body.travel?.(k,t);
      if(!this.radii[k] || t<d.start) continue;
      const age=t-d.hit;
      const launch=k===FINISH?this.finishCue:d.start;
      if(k<=FINISH && prev<launch && t>=launch) this.onLaunch?.();
      if(k!==FINISH && t-d.start<.22) {
        const f=fade(t-d.start,0,.22)*this.gain;
        const p=d.from, scale=(this.reduced?.8:1)*5;
        this.art.flare.stamp(p.x,p.y,p.z,scale,scale*.68,0,snow,f,this.host.camera);
        this.art.glow.stamp(p.x,p.y,p.z,scale,scale,0,blue,.36*f,this.host.camera);
      }
      if(k!==FINISH && age<this.body.linger) this.body.draw(d,t);
      if(age<0) continue;
      if(prev<d.hit) {
        if(k===FINISH) {
          this.flashFrames=1; // Hit-stop slows world time, never the HDR pulse.
        }
        this.host.impact(k,d.to.x+this.group.position.x,d.to.z+this.group.position.z);
      }
      this.contact(d,k,age);
    }
    for(const m of this.rocks) {m.visible=m.count>0; m.instanceMatrix.needsUpdate=true;}
    if(this.body.ownContact) this.impacts.snowing(t,{gather:big.start,hit:big.hit,end:this.end},big.to);
    if(after>=0) this.impacts.snowfall(after,this.end-big.hit);
    this.body.flush?.(t);
    for(const b of this.art.batches) b.flush();
  }

  private contact(d:Fall,k:number,age:number) {
    const big=k===FINISH, r=this.radii[k]!, a=this.art, {x,z}=d.to, cam=this.host.camera;
    const cool=fade(age,big?1.46:.65,big?4.12:2.44)*fade(this.time,this.end-.93,this.end);
    if(!cool) return;
    const open=out(age/(big?.41:.19)), cold=fade(age,.13,big?1.98:.92);
    const angle=d.seed;
    const w=r*(big?3.68:3.32+.42*Math.sin(angle*4));
    const depth=w*(big?1:.91+.18*Math.cos(3*angle));
    const bare=!big&&!!this.body.ownContact; // its own print lies on the paving, not on a blue pool
    a.shade.stamp(x,.039,z,w,depth,angle,0x051230,bare?.22:1,undefined,(bare?.46:.86)*cool);
    a.frost.stamp(x,.047,z,w*open,depth*open,angle,0x3655aa,.72,undefined,(bare?.24:.72)*cool);
    if(big) a.fissure.stamp(x,.064,z,w*.83,depth*.83,angle,mint,cool*(.52+.38*cold),undefined,.49*open);
    a.floor.stamp(x,.053,z,w,w,0,blue,cold*(big?.21:.091));
    const pulse=fade(age,0,big?.43:.21)*this.gain;
    const scale=(this.reduced?.8:1)*r;
    if(!big) {
      this.impacts.strike(d,k,age,cool);
      this.body.shatter?.(k,age,cool);
      const own=bare?.4:1; // its own flash has a shape: no round glow over it
      a.glow.stamp(x,.75,z,2*scale,1.41*scale,0,mint,pulse*.31*own,cam);
      a.spray.stamp(x+.9,.78,z,6.6,3.1,-.35+angle*.08,mint,.46*pulse*own,cam);
    } else {
      const shock=this.waveRadius(FINISH)*3.21;
      a.shock.stamp(x,.092,z,shock,shock,-age,0x77dcff,fade(age,.28,.78)*.79);
      const echo=out((age-.095)/.53)*r*2.64;
      a.shock.stamp(x,.12,z,echo,echo,angle+age,snow,fade(age,.19,.72)*.19);
      a.fault.stamp(x+2,.08,z-1,36,29,-angle,snow,cool*.69,undefined,.48*open);
      if(this.flashFrames) a.core.stamp(x,4.1,z+2.6,1.75*scale,.67*scale,.025,snow,4.5*this.gain,cam);
      a.flare.stamp(x,3.85,z+2.6,1.43*scale,.43*scale,0,mint,.84*fade(age,0,.16)*this.gain,cam);
      this.lamp.position.set(x,2.55,z); this.lamp.intensity=104*pulse;
      this.plumes(d,age,open,pulse);
      this.eject(d,age,cool);
    }
    const count=big?1280:37;
    for(let j=0;j<count*this.gain;j++) {
      // Keep flight time independent of azimuth, or the snow settles in a dotted arc.
      const f=(.754877666*j+d.seed)%1;
      const ang=angle+j*2.39996+.23*Math.sin(j*75.1), dx=Math.sin(ang), dz=Math.cos(ang);
      const life=big?.64+f*1.46:.38+.51*f;
      const u=sat(age/life), dist=r*(.27+f*.95)*(1-(1-u)**2);
      const rise=(big?6.95:1.24)*(1+.69*Math.cos(j*13));
      const carry=u*(big?1.6:1.35);
      const px=x+dist*dx+carry, pz=z+dist*dz;
      const size=(big?.147:.109)*(1.36+Math.sin(j*32.7+age*11));
      if(u<1) a.glint.stamp(px,.22+4*u*(1-u)*rise,pz,size,size*(1+1.8*(1-u)),ang,snow,fade(u,.37,1)*.89,cam);
      if(j<(big?26:3)) {
        const drift=age/(big?2.45:1.12);
        const height=(big?1.22:.48)+rise*(big?.22:.43)*ease(age/.47);
        const radius=big?r*(.23+open*(.47+.48*f))+.78*drift:dist*.81+r*.24;
        const width=(big?8.2:2.75)*(1+.43*f)*(.59+.41*open);
        a.mist.stamp(x+radius*dx,height,z+radius*dz,width,width*(big?.64:.69),ang*.16,
          0x76bbff,(big?.44:.57)*this.gain*fade(drift,.32,1),cam,1+4*f+drift*(43-4*f));
        a.fleck.stamp(px,height,pz,width,width,ang+age*.41,mint,(big?.19:.26)*fade(drift,.08,.87),cam);
      }
      if(big && j<180) {
        const q=sat((age-.14-f*.45)/2.6);
        const h=(1-q)*(3+7*((j*.41421+d.seed)%1));
        a.glint.stamp(x+dx*r*f+q*1.66,h,z+dz*r*f,size*1.5,size*1.5,ang,mint,ease(q/.14)*fade(q,.58,1)*cool,cam);
      }
    }
  }

  private plumes(d:Fall,t:number,open:number,pulse:number) {
    if(t>1.5) return;
    const {art:a,gain}=this, cam=this.host.camera, {x,z}=d.to;
    for(let j=0;j<10;j++) {
      const h=j*2.4+d.seed, f=(j*.75488+d.seed)%1;
      const radius=(3.8+9.6*f)*open;
      const dx=Math.sin(h), dz=Math.cos(h), lift=(4+9*f)*out(t/.63);
      const w=3.25+f*2.9;
      if(j<9) a.spray.stamp(x+dx*radius,1+lift*.54,z+dz*radius,
        w*1.09,w*(1.45+open*2.8),-.88*dx,snow,pulse*.42,cam);
      const life=sat((t-.032*f)/1.5);
      a.mist.stamp(x+radius*dx,.48+lift*.86,z+radius*dz,w,w*(.65+open),
        -.38*dx,0xbcefff,gain*.39*ease(life/.08)*fade(life,.25,1),cam,1+life*44+1.8*f);
    }
  }

  private eject(d:Fall,t:number,cool:number) {
    if(t<.033 || this.rocks.length<2) return;
    for(let j=0;j<54;j++) {
      const mesh=this.rocks[j%2]!, p=this.pose, a=j*2.4+d.seed;
      const f=(j*.56984+d.seed)%1;
      const u=sat((t-.033)/(.53+.55*f)), bounce=sat((t-.563-.55*f)/.28);
      const radius=(2.2+10.6*f)*(.23+.73*u+.04*bounce);
      const x=d.to.x+radius*Math.sin(a), z=d.to.z+radius*Math.cos(a);
      if(z>-2.75) continue;
      const s=(.12+.31*f)*cool*ease((t-.033)/.065);
      p.position.set(x,.13*s+u*(1-u)*(7+16*f)+1.3*bounce*(1-bounce),z);
      p.rotation.set(j+u*7,a+4*bounce,u*11);p.scale.set(s,s*(.42+.44*f),s*.66);
      p.updateMatrix();mesh.setMatrixAt(mesh.count++,p.matrix);
    }
  }

  clear() {
    this.impacts.reset(); this.light?.clear(); this.body.clear?.();
    this.flashFrames=0; this.time=-1; this.lamp.intensity=0;
    for(const m of this.rocks) {m.count=0; m.visible=false;}
    for(const b of this.art.batches) { b.reset(); b.flush(); }
  }
  dispose() {
    this.clear(); this.disposed=true;
    this.group.removeFromParent();this.art.dispose();this.impacts.dispose();this.light?.dispose();this.body.dispose?.();
    for(const m of this.rocks) {m.dispose(); if(this.ownsStones) m.geometry.dispose(); m.material.dispose();}
  }
}
