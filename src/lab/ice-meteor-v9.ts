/** xa191. One world clock, one shared frost kit, three lab-only performances. */
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { Rand } from "../view/skills/fxkit";
import { ICE_METEOR, type IceMeteorHost } from "../view/skills/ice-meteor-rain-fx";
import { WinterArt, blue, ease, fade, mint, out, sat, snow, tau } from "./ice-meteor-v9-art";
import { Drift, Fall } from "./ice-meteor-v9-flight";
import { SkySeal } from "./ice-meteor-v9-seal";

export type Direction="v9a"|"v9b"|"v9c";
const last=ICE_METEOR.count-1;
const release=ICE_METEOR.charge;
const beat=[69,106,139,171,203,249];
const gap=[0,10,18,25,0,9,16,23,0,8,15,22,0,7,14,21,0,7,14,21,28];
const end=7.48;
const lift=new T.Vector3(0,1,0);

export class IceMeteorV9 {
  readonly revision;
  readonly ready:Promise<void>;
  time=-1;
  private readonly group=new T.Group();
  private readonly lamp=new T.PointLight(0x78dfff,0,18,1.76);
  private readonly art;
  private readonly seal;
  private readonly drift;
  private readonly rng=new Rand(191);
  private readonly drops:Fall[];
  readonly centres;
  readonly radii;
  private readonly gain;
  private readonly rain;
  private readonly lotus;
  private readonly palm=new T.Vector3();
  private readonly focus=new T.Vector3();
  private readonly rocks:T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>[]=[];
  private readonly pose=new T.Object3D();
  private seed=0;
  private flashFrames=0;
  private disposed=false;
  constructor(private readonly host:IceMeteorHost, readonly reduced:boolean, renderer:T.WebGLRenderer,
    readonly direction:Direction, private readonly onLaunch?:()=>void) {
    this.revision="xa191-"+direction;
    this.rain=direction==="v9a"; this.lotus=direction==="v9c";
    this.gain=reduced?.6:1;
    this.drops=Array.from({length:this.rain?gap.length+1:6},()=>new Fall());
    this.centres=this.drops.map(d=>d.to);
    this.radii=this.drops.map((_,k)=>k===last?8.6:this.rain?3.1:0);
    this.group.name=this.revision; this.group.visible=false;
    host.layer.add(this.group,this.lamp);
    this.art=new WinterArt(this.group,renderer);
    this.seal=new SkySeal(this.art,host.camera);
    this.drift=new Drift(this.art,host.camera,direction==="v9b",this.gain);
    this.ready=Promise.all([this.art.ready,this.stones()]).then(()=>undefined);
  }

  private async stones() {
    const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    for(const name of ["cliff-rock-a","cliff-rock-b"]) {
      const model=await loader.loadAsync("/art-src/lab/models/stress-props/"+name+".glb");
      const rock=model.scene.getObjectByProperty("isMesh",true) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
      const geometry=rock.geometry, mat=rock.material;
      for(const value of Object.values(mat)) if(value instanceof T.Texture) value.dispose();
      mat.dispose();
      if(this.disposed){ geometry.dispose();return; }
      const v=geometry.getAttribute("position");
      const pos=new T.Float32BufferAttribute(new Float32Array(v.count*3),3);
      for(let i=0;i<v.count;i++) pos.setXYZ(i,v.getX(i),v.getY(i),v.getZ(i));
      geometry.setAttribute("position",pos); geometry.center(); geometry.computeVertexNormals();
      const size=geometry.boundingBox!.getSize(new T.Vector3());
      geometry.scale(1/size.x,1/size.y,1/size.z);
      const m=new T.InstancedMesh(geometry,new T.MeshStandardMaterial({color:0x476080,roughness:.32,metalness:.23}),32);
      m.frustumCulled=false; m.count=0; m.instanceMatrix.setUsage(T.DynamicDrawUsage);
      this.group.add(m); this.rocks.push(m);
    }
  }

  cast() {
    if(this.disposed) return false;
    this.clear();
    const rng=this.rng;
    this.seed=rng.range(0,tau);
    if(this.rain) {
      // Keep 0..4 for the leading contacts of the volleys, 5 for the audio
      // graph's priority strike. Other ids own independent victim bits.
      let extra=6;
      for(let i=0;i<gap.length;i++) {
        const volley=Math.min(4,Math.floor(i/4));
        const k=gap[i]===0?volley:extra++;
        const d=this.drops[k]!;
        d.start=(beat[volley]!+gap[i]!)/60; d.hit=(beat[volley]!+gap[i]!+48)/60;
        d.seed=rng.range(0,tau); d.size=rng.range(.71,1.19)*(k<5?1.34:1);
        const x=(((i*5+volley*2)%11)-5)*2.05+rng.range(-.74,.74);
        const z=-3.8-((i*7)%13)*.91+rng.range(-.5,.5);
        d.to.set(x,0,z);
        d.from.set(x-rng.range(14.5,19.3),rng.range(13,16),Math.max(-12.9,z-rng.range(2.6,6.5))); d.setup();
      }
    }
    const d=this.drops[last]!;
    d.start=this.rain?beat[last]!/60:release;
    d.hit=(this.rain?301:this.lotus?207:218)/60;
    d.seed=this.seed; d.size=this.rain?2.25:this.lotus?4.35:4.18;
    d.to.set(rng.range(-.72,.72),0,-9.3+rng.range(-.51,.51));
    d.from.set(this.rain?-17:this.lotus?.7:-7.7, this.lotus?13.6:15.4,this.rain?-12:this.lotus?-1.55:-4.35);
    d.setup();
    this.group.visible=true; this.time=0;
    return true;
  }

  audioTime() {
    if(this.time<release) return this.time;
    // A volley has one launch accent. The solitary seal and cloud hold
    // the first wind cue. Their contacts are triggered separately below.
    if(!this.rain) return release;
    let i=last;
    while(i>0 && this.time<beat[i]!/60) i--;
    return release+ICE_METEOR.stagger*i+(i===last?this.time-beat[i]!/60:0);
  }

  waveRadius(k:number) {
    const age=this.time-this.drops[k]!.hit;
    return age<0||age>.8?0:this.radii[k]!*(.09+.91*out(age/(k===last?.42:.23)));
  }

  private charge(t:number) {
    const a=this.art, cam=this.host.camera, h=this.palm;
    this.host.hand(h);
    const s=ease(t/release), alive=fade(t,release,1.61);
    const flash=t>=release?fade(t,release,1.36)*this.gain:0;
    const r=1.2+3.7*s+flash;
    a.hand.stamp(h.x,.064,h.z,r,r,-t,mint,alive*.65);
    a.floor.stamp(h.x,.06,h.z,8,7,0,blue,alive*(.2+.5*s));
    a.glow.stamp(h.x,h.y,h.z,r,r,0,mint,alive*.45+flash*.38,cam);
    a.flare.stamp(h.x,h.y,h.z,9,6,0,snow,flash,cam);
    this.lamp.position.copy(h).add(lift); this.lamp.intensity=alive*(2+9*s)+flash*18;
    for(let i=0;i<76*this.gain;i++) {
      const u=(t*.91+i*.618)%1, ang=i*2.4+u*2.6, rad=(1-u)*3.55;
      const w=.09+.34*u;
      a.glint.stamp(h.x+rad*Math.sin(ang),h.y+rad*.7,h.z+rad*Math.cos(ang),w,w,ang,mint,alive*Math.sin(Math.PI*u),cam);
    }
  }

  update(dt:number) {
    if(this.time<0) return;
    const prev=this.time;
    const raw=prev+dt, tick=Math.round(raw*60)/60;
    const t=this.time=Math.abs(raw-tick)<1e-8?tick:raw;
    if(t>=end){this.clear();return;}
    if(dt>0 && this.flashFrames>0) this.flashFrames--;
    for(const b of this.art.batches) b.reset();
    for(const m of this.rocks) m.count=0;
    this.lamp.intensity=0;
    if(prev<release && t>=release) this.host.release();
    if(t<1.63) this.charge(t);
    const big=this.drops[last]!, after=t-big.hit;
    if(this.lotus) {
      const p=this.focus.lerpVectors(big.from,big.to,big.progress(t,true));
      this.seal.draw(t,this.direction,p.x,p.y+1,p.z,this.seed,fade(after,0,.28),ease(after/.23));
    } else {
      const p=big.from;
      this.seal.draw(t,this.direction,this.rain?-11:p.x,this.rain?14:p.y,this.rain?-7:p.z,this.seed,
        this.rain?fade(t,1.65,4.54)*(.52+.48*fade(t,1.15,1.74)):fade(t,1.24,2.39),0);
    }
    for(let k=0;k<this.drops.length;k++) {
      const d=this.drops[k]!;
      if(!this.radii[k] || t<d.start) continue;
      const age=t-d.hit;
      if(prev<d.start && k<=last) this.onLaunch?.();
      if(t-d.start<.22) {
        const f=fade(t-d.start,0,.22)*this.gain;
        const p=d.from, scale=(this.reduced?.8:1)*(k===last?12:5);
        this.art.flare.stamp(p.x,p.y,p.z,scale,scale*.68,0,snow,f,this.host.camera);
        this.art.glow.stamp(p.x,p.y,p.z,scale,scale,0,blue,.36*f,this.host.camera);
      }
      if(age<.4) this.drift.travel(d,t,this.lotus);
      if(age<0) continue;
      if(prev<d.hit) {
        if(k===last) this.flashFrames=3; // Stop slows world time, never extend the HDR pulse.
        this.host.impact(k,d.to.x,d.to.z);
      }
      this.contact(d,k,age);
    }
    for(const m of this.rocks) {m.visible=m.count>0; m.instanceMatrix.needsUpdate=true;}
    for(const b of this.art.batches) b.flush();
  }

  private contact(d:Fall,k:number,age:number) {
    const big=k===last, r=this.radii[k]!, a=this.art, {x,z}=d.to, cam=this.host.camera;
    const cool=fade(age,big?1.46:.65,big?4.12:2.44)*fade(this.time,end-.93,end);
    if(!cool) return;
    const open=out(age/(big?.41:.19)), cold=fade(age,.13,big?1.98:.92);
    const w=r*3.32, angle=d.seed;
    a.shade.stamp(x,.039,z,w,w,angle,0x051230,1,undefined,.86*cool);
    a.frost.stamp(x,.047,z,w*open,w*open,angle,0x3655aa,.72,undefined,.72*cool);
    const lines=big?a.fissure:a.fault;
    lines.stamp(x,.064,z,w*.83,w*.83,angle,mint,cool*(.52+.38*cold),undefined,.49*open);
    a.floor.stamp(x,.053,z,w,w,0,blue,cold*(big?.24:.091));
    const pulse=fade(age,0,big?.43:.21)*this.gain;
    const scale=(this.reduced?.8:1)*r;
    a.glow.stamp(x,.75,z,2*scale,1.41*scale,0,mint,pulse*.46,cam);
    if(!big) a.spray.stamp(x+.9,.78,z,6.6,3.1,-.35+angle*.08,mint,.59*pulse,cam);
    if(big) {
      const shock=this.waveRadius(k)*3.21;
      a.shock.stamp(x,.092,z,shock,shock,-age,0x9eeaff,fade(age,.2,.74)*.85);
      a.shock.stamp(x,.12,z,27.6,27.6,angle+age,snow,fade(age,.025,.44)*.55);
      a.fault.stamp(x+2,.08,z-1,21,18,-angle,snow,cool*.69,undefined,.48*open);
      a.core.stamp(x,1,z,scale,scale*.94,0,snow,this.flashFrames>0?4*this.gain:0,cam);
      this.lamp.position.set(x,2.55,z); this.lamp.intensity=92*pulse;
      if(age<.64) for(let j=0;j<5;j++){
        const ang=j*2.4+angle;
        const stretch=this.rain ? .48 : this.lotus ? .88 : .66;
        const spread=(this.lotus?2.4:4.7)*open;
        const lift=this.lotus ? 3.8*open : .35;
        const extent=(this.lotus?15:this.rain?12:19)*(.51+open*.68);
        a.spray.stamp(x+Math.cos(ang)*spread,1+lift+j*.29,z+Math.sin(ang)*spread,
          extent,extent*stretch,this.rain ? ang*.37 : ang,snow,.77*pulse,cam);
      }
      this.eject(d,age,cool);
    }
    const count=big?(this.lotus?820:460):37;
    for(let j=0;j<count*this.gain;j++) {
      // Keep flight time independent of azimuth, or the snow settles in a dotted arc.
      const f=(.754877666*j+d.seed)%1;
      const ang=angle+j*2.39996+.23*Math.sin(j*75.1), dx=Math.sin(ang), dz=Math.cos(ang);
      const life=big?.64+f*1.46:.38+.51*f;
      const u=sat(age/life), dist=r*(.27+f*.95)*(1-(1-u)**2);
      const rise=(big?(this.lotus?5.4:this.rain?3.65:2.36):1.24)*(1+.69*Math.cos(j*13));
      const carry=this.rain ? u*(big?2.1:1.35) : 0;
      const px=x+dist*dx+carry, pz=z+dist*dz;
      const size=(big?.147:.109)*(1.36+Math.sin(j*32.7+age*11));
      if(u<1) a.glint.stamp(px,.22+4*u*(1-u)*rise,pz,size,size*(1+1.8*(1-u)),ang,snow,fade(u,.37,1)*.89,cam);
      if(j<(big?18:3)) {
        const drift=age/(big?2.45:1.12);
        const height=(big?1.22:.48)+rise*(this.lotus?.85:.43)*ease(age/.47);
        const radius=dist*(this.rain?.81:this.lotus?.94:1.18)+r*.24;
        const width=(big?6.2:2.75)*(1+.43*f)*(.59+.41*open);
        a.mist.stamp(x+radius*dx,height,z+radius*dz,width,width*(this.lotus?1.14:.69),ang*.16,
          0x76bbff,(big?(this.lotus?.62:this.rain?.48:.86):.57)*this.gain*fade(drift,.32,1),cam,1+drift*43);
        a.fleck.stamp(px,height,pz,width,width,ang+age*.41,mint,.26*fade(drift,.08,.87),cam);
      }
      if(big && j<180) {
        const q=sat((age-.14-f*.45)/(this.lotus?3.27:2.4));
        const h=(1-q)*(3+7*((j*.41421+d.seed)%1));
        a.glint.stamp(x+dx*r*f+q*1.66,h,z+dz*r*f,size*1.5,size*1.5,ang,mint,ease(q/.14)*fade(q,.58,1)*cool,cam);
      }
    }
  }

  private eject(d:Fall,t:number,cool:number) {
    if(t<.033 || this.rocks.length<2) return;
    for(let j=0;j<54;j++) {
      const mesh=this.rocks[j%2]!, p=this.pose, a=j*2.4+d.seed;
      const f=(j*.56984+d.seed)%1;
      const u=sat((t-.033)/(.53+.55*f)), bounce=sat((t-.57-.55*f)/.28);
      const radius=(1.5+6*f)*(.23+.73*u+.04*bounce);
      const x=d.to.x+radius*Math.sin(a), z=d.to.z+radius*Math.cos(a);
      if(z>-2.75) continue;
      const s=(.16+.41*f)*cool*ease((t-.033)/.065);
      p.position.set(x,.13*s+u*(1-u)*(4+8*f)+1.3*bounce*(1-bounce),z);
      p.rotation.set(j+u*7,a+4*bounce,u*11);p.scale.set(s,s*(.42+.44*f),s*.66);
      p.updateMatrix();mesh.setMatrixAt(mesh.count++,p.matrix);
    }
  }

  clear() {
    this.flashFrames=0; this.time=-1; this.group.visible=false; this.lamp.intensity=0;
    for(const b of this.art.batches) { b.reset(); b.flush(); }
  }
  dispose() {
    this.clear(); this.disposed=true;
    this.group.removeFromParent();this.lamp.removeFromParent();this.art.dispose();
    for(const m of this.rocks) {m.dispose(); m.geometry.dispose(); m.material.dispose();}
  }
}
