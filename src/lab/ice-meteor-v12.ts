/** xa194 · Four converging lotuses. Only the FINISH collision owns the priority cue. */
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { Rand } from "../view/skills/fxkit";
import { ICE_METEOR, type IceMeteorHost } from "../view/skills/ice-meteor-rain-fx";
import { WinterArt, blue, ease, fade, mint, out, sat, snow, tau } from "./ice-meteor-v9-art";
import { Drift, Fall } from "./ice-meteor-v9-flight";
import { Lotus } from "./ice-meteor-v12-lotus";

const FINISH=ICE_METEOR.count-1;
const release=ICE_METEOR.charge;
// World frames at 60 Hz: [launch, flower, target column, target row].
// One shot per flower in each line. Tighten the middle, then give the
// last pair space. Any four consecutive hits span at least
// 15 frames, leaving room for three 220 ms impact bodies.
const rain=[
  [69,0,4,0],  [79,1,1,2],  [87,2,2,0],  [95,3,5,2],
  [109,1,0,1], [118,0,3,0], [126,3,4,2], [133,2,1,1],
  [146,2,0,0], [154,3,3,2], [161,1,2,2], [169,0,5,1],
  [180,3,4,1], [187,2,1,0], [194,0,3,1], [201,1,0,2],
  [211,0,5,0], [218,1,2,1], [226,3,5,1], [232,2,0,1],
  [240,3,3,2], [247,0,4,0], [253,2,2,0], [259,1,1,2],
  [266,1,0,0], [271,3,5,2], [277,2,1,1], [282,0,4,1],
  [289,2,0,2], [295,1,2,2], [300,0,3,0], [305,3,5,0],
  [311,0,5,1], [316,2,1,0], [322,3,4,2], [328,1,0,1],
  [340,2,2,0], [348,3,4,1], [358,1,1,2], [371,0,3,1],
] as const;
const dive=420/60, hit=dive+74/60;
export const METEOR_V12_DARK_SECONDS=hit/.786;
const end=hit+2.95;
const launchCues=[rain[0][0],rain[8][0],rain[17][0],rain[29][0],rain[39][0]].map(f=>f/60);
const finishCue=hit-46/60;
const sources=[[-20.25,8.85,-11.5],[14.7,9.25,7.6],[20.25,8.85,-11.5],[-14.7,9.25,7.6]] as const;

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

export class IceMeteorV12 {
  readonly revision="xa194-v12";
  readonly direction="v12";
  readonly ready:Promise<void>;
  time=-1;
  private readonly group=new T.Group();
  private readonly lamp=new T.PointLight(0x78dfff,0,18,1.76);
  private readonly art;
  private readonly drift;
  private readonly rng=new Rand(191);
  private readonly drops:Fall[];
  readonly centres;
  readonly radii;
  private readonly gain;
  private readonly flowers;
  private readonly palm=new T.Vector3();
  private readonly rocks:T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>[]=[];
  private readonly pose=new T.Object3D();
  private flashFrames=0;
  private disposed=false;
  constructor(private readonly host:IceMeteorHost, readonly reduced:boolean, renderer:T.WebGLRenderer,
    private readonly onLaunch?:()=>void) {
    this.gain=reduced?.6:1;
    this.drops=Array.from({length:rain.length+1},()=>new Fall());
    this.centres=this.drops.map(d=>d.to);
    this.radii=this.drops.map((_,k)=>k===FINISH?16:3.1);
    this.group.name=this.revision; this.group.visible=false;
    host.layer.add(this.group,this.lamp);
    this.art=new LotusArt(this.group,renderer);
    this.flowers=sources.map(([x,y,z],i)=>new Lotus(this.art,host.camera,this.gain,i,x,y,z));
    // Break the summit flash into fine ice rays using A's painted burst.
    const core=this.art.core.mesh.material;
    core.uniforms.art!.value=this.art.maps.rays;
    core.defines={BLACK:1};
    this.drift=new Drift(this.art,host.camera,false,this.gain);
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
      const m=new T.InstancedMesh(geometry,new T.MeshStandardMaterial({color:0x74bbdf,roughness:.32,metalness:.23}),32);
      m.frustumCulled=false; m.count=0; m.instanceMatrix.setUsage(T.DynamicDrawUsage);
      this.group.add(m); this.rocks.push(m);
    }
  }

  cast() {
    if(this.disposed) return false;
    this.clear();
    const rng=this.rng;
    const big=this.drops[FINISH]!;
    big.start=dive; big.hit=hit;
    big.seed=rng.range(0,tau);
    big.to.set(rng.range(-.52,.52),0,-9.3+rng.range(-.36,.36));
    for(const flower of this.flowers) flower.prepare(big,finishCue);
    // 0..4 lead the volleys. Only index 5 represents the four-way contact.
    let extra=FINISH+1;
    for(let i=0;i<rain.length;i++) {
      const [start,source,col,row]=rain[i]!;
      const volley=Math.floor(i/4);
      const k=i%4===0 && volley<FINISH?volley:extra++;
      const d=this.drops[k]!;
      d.start=start/60; d.hit=(start+48)/60;
      d.seed=rng.range(0,tau); d.size=rng.range(.71,1.19)*(k<FINISH?1.34:1);
      d.to.set((col-2.5)*3.8+rng.range(-.86,.86),0,-3-row*6+rng.range(-.8,.8));
      this.flowers[source]!.source(d);
      d.setup();
    }
    this.group.visible=true; this.time=0;
    return true;
  }

  audioTime() {
    if(this.time<release) return this.time;
    // Stretch the five rain cues over real launches. Preserve the original
    // 46-frame run-up to the collision for the final travel and sweetener.
    if(this.time>=finishCue) return release+ICE_METEOR.stagger*FINISH+(this.time-finishCue);
    let i=launchCues.length-1;
    while(i>0 && this.time<launchCues[i]!) i--;
    return release+ICE_METEOR.stagger*i;
  }

  waveRadius(k:number) {
    const age=this.time-this.drops[k]!.hit;
    return age<0||age>.8?0:this.radii[k]!*(.09+.91*out(age/(k===FINISH?.42:.23)));
  }

  private charge(t:number) {
    const a=this.art, cam=this.host.camera, h=this.palm;
    this.host.hand(h);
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
    const big=this.drops[FINISH]!, after=t-big.hit;
    for(const flower of this.flowers) flower.draw(t);
    if(after>=0) this.flowers[0]!.ground(big,after,fade(after,1.62,end-big.hit));
    for(let k=0;k<this.drops.length;k++) {
      const d=this.drops[k]!;
      if(!this.radii[k] || t<d.start) continue;
      const age=t-d.hit;
      const launch=k===FINISH?finishCue:d.start;
      if(k<=FINISH && prev<launch && t>=launch) this.onLaunch?.();
      if(k!==FINISH && t-d.start<.22) {
        const f=fade(t-d.start,0,.22)*this.gain;
        const p=d.from, scale=(this.reduced?.8:1)*5;
        this.art.flare.stamp(p.x,p.y,p.z,scale,scale*.68,0,snow,f,this.host.camera);
        this.art.glow.stamp(p.x,p.y,p.z,scale,scale,0,blue,.36*f,this.host.camera);
      }
      if(k!==FINISH && age<.14) this.drift.travel(d,t,false);
      if(age<0) continue;
      if(prev<d.hit) {
        if(k===FINISH) {
          this.flashFrames=1; // Hit-stop slows world time, never the HDR pulse.
          this.host.impact(FINISH,d.to.x,d.to.z);
        } else this.host.impact(k,d.to.x,d.to.z);
      }
      this.contact(d,k,age);
    }
    for(const m of this.rocks) {m.visible=m.count>0; m.instanceMatrix.needsUpdate=true;}
    for(const b of this.art.batches) b.flush();
  }

  private contact(d:Fall,k:number,age:number) {
    const big=k===FINISH, r=this.radii[k]!, a=this.art, {x,z}=d.to, cam=this.host.camera;
    const cool=fade(age,big?1.46:.65,big?4.12:2.44)*fade(this.time,end-.93,end);
    if(!cool) return;
    const open=out(age/(big?.41:.19)), cold=fade(age,.13,big?1.98:.92);
    const angle=d.seed;
    const w=r*(big?3.68:3.32+.42*Math.sin(angle*4));
    const depth=w*(big?1:.91+.18*Math.cos(3*angle));
    a.shade.stamp(x,.039,z,w,depth,angle,0x051230,1,undefined,.86*cool);
    a.frost.stamp(x,.047,z,w*open,depth*open,angle,0x3655aa,.72,undefined,.72*cool);
    const lines=big?a.fissure:a.fault;
    lines.stamp(x,.064,z,w*.83,depth*.83,angle,mint,cool*(.52+.38*cold),undefined,.49*open);
    a.floor.stamp(x,.053,z,w,w,0,blue,cold*(big?.21:.091));
    const pulse=fade(age,0,big?.43:.21)*this.gain;
    const scale=(this.reduced?.8:1)*r;
    if(!big) {
      a.glow.stamp(x,.75,z,2*scale,1.41*scale,0,mint,pulse*.46,cam);
      a.spray.stamp(x+.9,.78,z,6.6,3.1,-.35+angle*.08,mint,.59*pulse,cam);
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
    this.flashFrames=0; this.time=-1; this.group.visible=false; this.lamp.intensity=0;
    for(const b of this.art.batches) { b.reset(); b.flush(); }
  }
  dispose() {
    this.clear(); this.disposed=true;
    this.group.removeFromParent();this.lamp.removeFromParent();this.art.dispose();
    for(const m of this.rocks) {m.dispose(); m.geometry.dispose(); m.material.dispose();}
  }
}
