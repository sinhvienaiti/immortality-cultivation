/** xa189 · skills lab only. Positions are world metres, cues are in world seconds. */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { uploadLivePrefix } from "../view/buffer-upload";
import { warmTextures } from "../view/warm-textures";
import { clamp01, smooth01, easeOutCubic, Rand } from "../view/skills/fxkit";
import { ICE_METEOR, type IceMeteorHost } from "../view/skills/ice-meteor-rain-fx";
import type { Tint } from "./ice-meteor-art";
import { loadLayers, aperture, ceiling, drawCrown } from "./ice-meteor-v8-layers";

const launch = [ICE_METEOR.charge, 105/60, 137/60, 175/60, 209/60, 266/60];
export const FINISH = ICE_METEOR.count - 1;
const end = 7.56; // With ScreenFx stop and recovery, about 7.9 s on screen.
const out = (p: number) => easeOutCubic(clamp01(p));
const fade = (t: number, a: number, b: number) => 1 - smooth01((t-a)/(b-a));

const blue: Tint = [.055,.38,.9], pearl: Tint = [.45,.78,.9], white: Tint = [1,1,1];
const hot: Tint = [4.3,5.5,6], glint: Tint = [1.2,2.2,3], shadow: Tint = [.008,.016,.04];
const drop = (beat: number, x: number, z: number, port: number, width: number, radius: number, delay = 0) => {
  const start = launch[beat]!+delay/60;
  const flight = (delay ? 42 : beat === FINISH ? 51 : 47)/60;
  const {y,sz} = aperture(port,z,start);
  return {x,z,port,width,radius,start,flight,hit:Math.round((start+flight)*60)/60,y,sz};
};
// Indices 0..5 follow the pan and priority of the six existing release cues.
const rain = [
  drop(0,-8,-6, 1,2.6,8.5), drop(1,3,-13,-5,2.4,8.2),
  drop(2,10,-4,-2,2.8,8.6), drop(3,-10,-11,2,2.7,8.4),
  drop(4,-3,-4,5,3,8.9), drop(5,2,-8,-4.7,4.9,11),
  drop(0,9,-14,3,1.6,8,19), drop(1,-13,-2,-3,1.9,8,21),
  drop(2,-6,-15,4,1.7,8.1,18), drop(3,12,-9,4,1.8,8,20),
  drop(4,7,-15,-4,2,8.2,20), drop(4,-14,-7,-5,1.65,8,35),
];
const distanceAt = (u:number) => u*(.12+u*(.38+.5*u));
const forward = new THREE.Vector3(0,0,1);

export class IceMeteorV8 {
  readonly revision = "xa189-v8";
  readonly centres = rain.map(d => new THREE.Vector3(d.x,0,d.z));
  readonly radii = rain.map(d => d.radius);
  readonly ready: Promise<void>;
  time = -1;
  private readonly group = new THREE.Group();
  private readonly layers;
  private readonly lights = [new THREE.PointLight(0x79ceff,0,17,1.8), new THREE.PointLight(0x93e2ff,0,19,1.8)];
  private readonly pose = new THREE.Object3D();
  private readonly hand = new THREE.Vector3();
  private readonly p = new THREE.Vector3();
  private readonly axis = new THREE.Vector3();
  private readonly matrix = new THREE.Matrix4();
  private readonly rng = new Rand(184);
  private readonly fragments = Array.from({length:104}, () => ({
    angle:this.rng.range(0,6.283), reach:this.rng.range(.22,1), speed:this.rng.range(3,11),
    delay:this.rng.range(.028,.105), size:this.rng.range(.16,1), roll:this.rng.range(-10,10),
  }));
  private readonly rocks: THREE.InstancedMesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>[] = [];
  private readonly maps = new Set<THREE.Texture>();
  private readonly gain;
  private readonly span;
  private turn = 0;
  private finishAt = 0;
  private disposed = false;

  constructor(private readonly host: IceMeteorHost, readonly reduced: boolean, renderer: THREE.WebGLRenderer,
    private readonly hero: { readonly x:number; readonly z:number }, private readonly onLaunch?: () => void) {
    this.gain = reduced ? .6 : 1;
    this.span = reduced ? .8 : 1;
    this.group.name = "ice-meteor-v8";
    this.group.visible = false;
    host.layer.add(this.group, ...this.lights);
    this.layers = loadLayers(this.group,host.camera);
    this.ready = Promise.all([this.layers.ready,this.loadRocks()]).then(async () => {
      if (!this.disposed) await warmTextures(renderer,[...this.layers.textures,...this.maps]);
    });
  }

  private async loadRocks() {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    await Promise.all(["rock-boulder","cliff-rock-a","cliff-rock-b"].map(async (name,i) => {
      const {scene} = await loader.loadAsync("/art-src/lab/models/stress-props/"+name+".glb");
      const part = scene.getObjectByProperty("isMesh",true) as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
      const g = part.geometry, pos = g.getAttribute("position");
      if (pos.normalized) {
        const xyz = new THREE.Float32BufferAttribute(new Float32Array(pos.count*3),3);
        for (let j=0;j<pos.count;j++) xyz.setXYZ(j,pos.getX(j),pos.getY(j),pos.getZ(j));
        g.setAttribute("position",xyz);
      }
      g.center();
      const extent = g.boundingBox!.getSize(this.p);
      g.scale(1/extent.x,1/extent.y,1/extent.z);
      const mat = part.material;
      for (const t of Object.values(mat)) if (t instanceof THREE.Texture) {
        if (this.disposed) t.dispose(); else this.maps.add(t);
      }
      if (this.disposed) { g.dispose(); mat.dispose(); return; }
      // Keep the cliff's relief but grade its moss and the rock to the
      // same cold slate. A saturated patch reads as a green pickup in flight.
      mat.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `
          #include <map_fragment>
          float slate = dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
          diffuseColor.rgb = vec3(.53,.69,.87) * (.036 + .94 * slate);
        `);
      };
      mat.roughness = .68;
      const mesh = new THREE.InstancedMesh(g,mat,144);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      this.rocks[i] = mesh;
      this.group.add(mesh);
    }));
    // At 55 degrees these fragments cover at most about 65 pixels.
    // GLTFLoader owns local ImageBitmaps here, with unflipped UVs.
    await Promise.all([...this.maps].map(async map => {
      const src = map.image;
      if (!(src instanceof ImageBitmap) || src.width <= 256) return;
      const small = await createImageBitmap(src, { resizeWidth: 256,
        resizeHeight: Math.round(256*src.height/src.width), resizeQuality: "high" });
      if (this.disposed) { small.close(); return; }
      map.image = small;
      map.needsUpdate = true;
      src.close();
    }));
  }

  cast() {
    if (this.disposed) return false;
    this.clear();
    this.turn = this.rng.range(0,Math.PI*2);
    for (let i=0;i<rain.length;i++) {
      const d = rain[i]!;
      this.centres[i]!.set(d.x+.68*Math.sin(this.turn+i),0,d.z+.65*Math.cos(this.turn+2*i));
    }
    this.time = 0;
    this.group.visible = true;
    return true;
  }
  clear() {
    this.time = -1;
    this.group.visible = false;
    for (const lamp of this.lights) lamp.intensity=0;
  }
  dispose() {
    if (this.disposed) return;
    this.disposed=true;
    this.clear();
    this.group.removeFromParent();
    for (const lamp of this.lights) lamp.removeFromParent();
    this.layers.dispose();
    for (const m of this.rocks) if (m) { m.dispose(); m.geometry.dispose(); m.material.dispose(); }
    for (const t of this.maps) {
      t.dispose();
      if (t.image instanceof ImageBitmap) t.image.close();
    }
  }

  audioTime() {
    const t = this.time;
    if (t < launch[0]!) return t;
    let i=0;
    while (i<FINISH && t>=launch[i+1]!) i++;
    const elapsed=t-launch[i]!;
    const local=i===FINISH ? elapsed : elapsed*ICE_METEOR.stagger/(launch[i+1]!-launch[i]!);
    return ICE_METEOR.charge+i*ICE_METEOR.stagger+local;
  }

  waveRadius(i:number) {
    const d=rain[i]!, age=this.time-d.hit;
    return age<0 || age>.55 ? 0 : d.radius*out((age+.012)/(i===FINISH?.36:.28));
  }

  update(dt:number) {
    if (this.time<0) return;
    const prev=this.time;
    const next=prev+dt, tick=Math.round(next*60)/60;
    const t=this.time=Math.abs(next-tick)<1e-9 ? tick : next;
    if (t>=end) { this.clear(); return; }
    this.layers.begin();
    for (const mesh of this.rocks) mesh.count=0;
    for (const lamp of this.lights) lamp.intensity=0;
    if (prev<launch[0]! && t>=launch[0]!) this.host.release();
    this.charge(t);
    let nearest=-1, remaining=.29;
    for (let i=0;i<rain.length;i++) {
      const d=rain[i]!, c=this.centres[i]!;
      if (prev<d.start && t>=d.start && i<=FINISH) this.onLaunch?.();
      if (prev<d.hit && t>=d.hit) {
        if (i===FINISH) this.finishAt=t;
        this.host.impact(i,c.x,c.z);
      }
      if (t>=d.start-.13 && t<d.hit+.16) {
        this.fall(i,t-d.start);
        if (t<d.hit && d.hit-t<remaining) { nearest=i; remaining=d.hit-t; }
      }
      if (t>=d.hit) this.impact(i,t-d.hit);
    }
    // Never steal a lamp from the hand or impact. Both slots already exist
    // in v6, and only one descending head is close enough to light the floor.
    if (nearest>=0) {
      const lamp=this.lights[0]!.intensity===0 ? this.lights[0]! : this.lights[1]!;
      if (lamp.intensity===0) {
        const d=rain[nearest]!, c=this.centres[nearest]!;
        const s=distanceAt(1-remaining/d.flight);
        const bend=4*Math.sin(this.turn+nearest*4.3);
        lamp.position.set(d.port+(c.x-d.port+bend*(1-s))*s,2.35+d.y*(1-s),d.sz+(c.z-d.sz)*s);
        lamp.intensity=5.4*d.width*smooth01(1-remaining/.29)*this.gain;
      }
    }
    for (const mesh of this.rocks) {
      mesh.visible=mesh.count>0;
      uploadLivePrefix(mesh.instanceMatrix,mesh.count);
    }
    this.layers.end();
  }

  private charge(t:number) {
    const l=this.layers, art=l.base, y=ceiling(t), dt=t-launch[0]!;
    const strength=smooth01(t/.38)*fade(dt,.01,.4);
    if (strength>0) {
      this.host.hand(this.hand);
      const {x,y:h,z}=this.hand;
      const light=this.lights[0]!;
      light.position.copy(this.hand);
      light.intensity=12*strength*this.gain;
      if (!this.reduced) l.edge.ground(0,0,0,1,0,.135*strength);
      art.light.put(false,x,h,z,4,4,0,blue,strength);
      art.light.put(true,x,.07,z,8,8,0,blue,.76*strength);
      art.spray.put(true,x,.12,z,8,7,-t,pearl,.8*strength);
      art.star.put(false,x,h,z,2.2,2.2,t,glint,strength);
      art.drift.put(true,x,.15,z,9,8,-t,white,.48*strength*this.gain,t*20);
      if (dt>=0) {
        const w=10*this.span;
        art.flash.put(false,x,h,z,w,w*.78,0,hot,this.gain*fade(dt,.024,.16));
        art.vapour.put(false,x,h+dt*7,z,4,5,0,white,.5*this.gain*strength,dt*34);
      }
      for(let j=0;j<Math.round(104*this.gain);j++) {
        const u=clamp01((t-j/(95*this.gain))/.46), a=j*2.4+u*2.3;
        const r=3*(1-u)**2, w=.22+.07*(j%7);
        art.star.put(false,x+r*Math.sin(a),.12+u*h,z+r*Math.cos(a),w,w,a,glint,Math.sin(u*Math.PI)*strength);
        const v=clamp01((t-.24-j/(125*this.gain))/.55), b=Math.sin(v*Math.PI);
        art.star.put(false,x*(1-v)+b*Math.cos(a)*1.3,h+v*v*(y-h),z+(-2.7-z)*v,w,w*(1+v*2),0,glint,b*strength);
      }
    }
    drawCrown(l,t,this.gain,rain);
    for(let j=0;j<Math.round(126*this.gain);j++) {
      const a=j*2.4, u=(j*.618+t*.32)%1, r=4+(j%13)*.96;
      const w=.16+.42*Math.sin(a+t*3)**6;
      art.star.put(false,r*Math.cos(a)+u, (1-u)*18, -7+r*Math.sin(a),w,w,a,pearl,
        Math.sin(u*Math.PI)*smooth01(t/.6)*fade(t,5.7,end));
    }
  }

  private fall(i:number,age:number) {
    const d=rain[i]!, c=this.centres[i]!, l=this.layers, art=l.base;
    const u=age/d.flight, v=clamp01(u), travel=distanceAt(v);
    const bend=4*Math.sin(this.turn+i*4.3), dx=c.x-d.port, dz=c.z-d.sz;
    const x=d.port+dx*travel+bend*travel*(1-travel), z=d.sz+dz*travel;
    const w=d.width, seed=i*2.4+this.turn;
    const flame=smooth01((age+.13)/.13)*fade(age,.02,.24);
    art.light.put(false,d.port,d.y,d.sz,w*2.7,w*2.7,0,blue,flame*.62);
    if (age<0) return;
    const flash=fade(age,.025,.16)*this.gain;
    art.flash.put(false,d.port,d.y,d.sz,w*4*this.span,w*2.6*this.span,0,hot,flash);
    art.light.put(true,d.port,.05,d.sz,10,10,0,blue,.41*flash);
    const tail=fade(age-d.flight,0,.16);
    // The mesh carries source, displacement, bend and fall time per instance.
    this.matrix.set(dx,bend,0,d.port, -d.y,d.flight,0,d.y, dz,this.gain,0,d.sz, 0,0,0,1);
    l.stream.put(this.matrix,u,w,seed,tail*smooth01(age/.11));
    const power=fade(age-d.flight,0,.05)*smooth01(age/.12);
    // Small billows follow the curved wake, with a clean leading edge.
    for(let j=0;j<Math.round(11*this.gain);j++){
      const b=distanceAt(clamp01(u-.08-.036*j));
      const phase=seed+j*2.4+age*3.1;
      const swirl=w*(.093+.041*j);
      const px=d.port+b*dx+bend*b*(1-b)+swirl*Math.sin(phase);
      const py=d.y*(1-b), pz=d.sz+b*dz+swirl*Math.cos(phase);
      const strength=smooth01(b*8)*tail*(1-j/12)*(.52+.48*smooth01(u*2));
      art.vapour.put(false,px,py,pz,w*.86,w*.95,phase,blue,.34*strength,12+age*11+j);
      art.spray.put(false,px,py,pz,w*.77,w*.79,phase,pearl,.31*strength);
    }
    const glow=power*(.12+.88*travel);
    l.support.shade.put(true,x,.06,z,4.7*w,3.9*w,seed,shadow,.68*glow);
    art.light.put(true,x,.08,z,w*(5-travel),w*(4.2-travel),0,blue,.86*glow);
    art.light.put(true,x,.09,z,w*2.3,w*2,0,pearl,.85*glow*travel);
    // Lag increases with particle age. Their downwards speed is lower than
    // the head's, even as the radius grows. Keep the nose free of sprites.
    for(let j=0;j<Math.round((i===FINISH?94:66)*this.gain);j++){
      const particle=this.fragments[(j+17*i)%this.fragments.length]!;
      const f=(particle.reach+age*(1.19+.046*particle.speed))%1;
      const a=seed+particle.angle+.08*f*particle.roll;
      const q=clamp01(u-.106-.51*f), b=distanceAt(q);
      const r=(.34+f)*w*(.38+.47*particle.size), alpha=Math.sin(f*Math.PI)*smooth01(q*6)*tail;
      const px=d.port+b*dx+bend*b*(1-b)+r*Math.sin(a), py=d.y*(1-b)-f*f, pz=d.sz+b*dz+.58*r*Math.cos(a);
      const size=(.19+w*.054)*(.62+.27*(j%5));
      const shine=.28+.72*Math.sin(13*age+a)**6;
      art.star.put(false,px,py,pz,size,size*1.35,a,pearl,alpha*shine*1.35);
      if(j%6===0) art.spray.put(false,px,py,pz,size*2,size*3,a+age*particle.roll,pearl,.86*alpha);
      if(j%9===0) {
        art.vapour.put(false,px,py,pz,w*.95,w*1.21,a,pearl,.24*this.gain*alpha,6+f*36);
        art.spray.put(false,px,py,pz,w*.96,w*.88,a,pearl,.44*alpha);
      }
      if(j%18===0) art.light.put(false,px,py,pz,w*2.7,w*2.7,a,blue,.17*alpha);
    }
  }

  private impact(i:number, age:number) {
    const big=i===FINISH, side=i>FINISH, power=big?1:side?.47:.68;
    const c=this.centres[i]!, {x,z}=c, r=this.radii[i]!, a=this.turn+i*2.4;
    const l=this.layers, art=l.base, soft=this.gain;
    const cool=fade(age,1.52,3.86)*fade(this.time,6.5,end);
    if (cool<=0) return;
    const heat=fade(age,.23,2.35);
    if(big) art.light.put(true,x,.064,z,17,15,a,blue,.24*cool*fade(age,1.1,2.3));
    const size=big?29:side?12.5:18;
    // Locked UVs, outward reveal, then cool the exposed lip. Overlay a second
    // fault across the centre so the final blow joins the surrounding craters.
    l.support.freeze.put(true,x,.052,z,size*.59,size*.5,a,pearl,.85*cool,.59*out(age/.31),heat*.44);
    l.fault[i%4]!.ground(x,.07,z,size,a,cool,.56*out(age/.34),heat);
    if(big) l.fault[2]!.ground(x,.073,z,34,a+1.36,.88*cool,.55*out(age/.46),heat);
    this.scatter(i,age,cool);
    if(age>2.48) return;
    if(age<(big?.41:.29)){
      const lamp=this.lights[i>FINISH?1:0]!;
      lamp.position.set(x,2.35,z);
      lamp.intensity=(big?124:side?43:67)*soft*fade(age,.026,big?.41:.29);
    }
    if(age<.95){
      // ScreenFx advances the world at 5% during the freeze. Let the
      // initial flash decay over the first three displayed frames at 60 Hz.
      const early=big ? fade(this.time-this.finishAt, .00085, .0025) : fade(age,.022,.075);
      const glow=fade(age,.05,.38);
      const flash=power*this.span;
      art.flash.put(false,x,.86,z,(big?33:24)*flash,(big?21:16)*flash,0,hot,soft*early);
      art.star.put(false,x,1.1,z,10*flash,10*flash,a,hot,soft*glow);
      art.light.put(false,x,1,z,15*flash,14*flash,0,blue,soft*glow);
      art.light.put(true,x,.09,z,22*flash,20*flash,0,blue,soft*fade(age,.09,.58));
      // The painted outer ring is visible on contact. The raised inner front
      // and the victims share the same expanding world radius.
      const outer=r+1.1*out(age/.53), wave=this.waveRadius(i);
      l.shock.ground(x,.11,z,outer*1536/471,a,(big?.91:side?.35:.57)*fade(age,.06,.44));
      l.support.crest.put(true,x,.14,z,wave/.384,wave/.384,a,pearl,.83*fade(age,.12,.46),0,0,1.35*power);
      if(age>.033) l.dust.ground(x,.12,z,(r+1.6*out(age/.71))*1536/364,a,
        .235*soft*smooth01((age-.033)/.08)*fade(age,.13,.75));
      if(big && age>.085) l.shock.ground(x,.16,z,6+31*out((age-.085)/.65),a+1,.52*fade(age,.21,.66));
      const cap=power*(1.5+8*out(age/.33));
      this.matrix.makeScale(cap,cap*.6,cap).setPosition(x,.03,z);
      l.dome.put(this.matrix,.09+.36*out(age/.42),0,0,.69*soft*fade(age,.06,.36));
      const w=power*(10+7*out(age/.48))*this.span;
      this.pose.position.set(x,(1.6+1.2*out(age/.28))*power,z);
      this.pose.quaternion.copy(this.host.camera.quaternion);
      this.pose.rotateZ(a);
      this.pose.scale.set(w,w*(1+.19*Math.sin(a)),1);
      this.pose.updateMatrix();
      l.burst.put(this.pose.matrix,Math.min(31,age*35),0,0,soft*fade(age,.105,.52));
      // Angle the painted streaks away from the origin. Each fan has a
      // distinct height, reach and azimuth, leaving gaps for flying stones.
      const fans=big?7:side?3:5;
      if(age<.33) for(let j=0;j<fans;j++){
        const f=this.fragments[i*7+j]!, theta=a+j*2.4;
        const travel=out(age/.29), reach=(1.3+f.reach*2.4)*(1+travel)*flash;
        this.pose.position.set(x+reach*Math.sin(theta),.47+reach*(.27+.48*f.size),z+reach*Math.cos(theta));
        this.pose.rotation.set(-.35-.41*f.size,theta-Math.PI/2,-.24-.38*f.reach,"YXZ");
        this.pose.scale.setScalar((7+5*f.size)*flash*(1+.42*travel));
        this.pose.updateMatrix();
        l.rays.put(this.pose.matrix,1.7,3.4,4.6,soft*(.67*early+.58*fade(age,.085,.33)));
      }
      const count=Math.round((big?100:side?29:54)*soft);
      for(let j=0;j<count;j++){
        const f=this.fragments[j]!, u=clamp01(age/(.36+.57*f.reach)), turn=a+f.angle;
        const dist=r*f.reach*out(u), h=.25+u*(1-u)*(5+16*f.size)*power;
        const px=x+dist*Math.sin(turn), pz=z+dist*Math.cos(turn), width=.26+f.size*.76;
        art.star.put(false,px,h,pz,width,width,turn+age*6,glint,fade(u,.32,1));
        if(j%4===0) art.spray.put(false,px,h,pz,1.8*width,1.32*width,turn+age*f.roll,pearl,fade(u,.41,.93));
        if(j<Math.round(21*power*soft) && age<.4){
          this.axis.set(Math.sin(turn),.16+f.size*1.6,Math.cos(turn)).normalize();
          this.pose.quaternion.setFromUnitVectors(forward,this.axis);
          this.pose.rotateZ(f.angle);
          l.support.jets.put(false,x,.28,z,(.52+f.size)*power,1,0,glint,soft*fade(age,.044,.32),
            0,0,(3+9*f.reach)*power*(.61+.39*out(age/.19)),this.pose.quaternion);
        }
      }
    }
    const m=big?17:side?6:9;
    for(let j=0;j<m;j++){
      const f=this.fragments[(i*7+j)%104]!, b=age-.052-.07*f.reach;
      if (b<=0) continue;
      const turn=a+j*2.4+.35*f.roll, dx=Math.sin(turn), dz=Math.cos(turn);
      const dist=power*(1+6.7*f.reach)*out(b/.53);
      const lift=power*(1.8+6.4*f.size)*out(b/.42)*fade(b,.39,1.32);
      const width=(6.3+5*f.size)*power, height=width*(1.38+f.reach*.66);
      const puff=smooth01(b/.1)*fade(b,.39,1.29)*soft;
      // Tilt the billows outwards. A horizontal eye line sees their
      // height, while the play camera sees light on their upper folds.
      this.pose.rotation.set(-.45-.29*f.size,turn+b*.37,.25*Math.sin(turn),"YXZ");
      l.support.plume.put(false,x+dx*dist,.32+lift,z+dz*dist,width,height,0,white,
        .84*puff,Math.min(47,4+b*28),0,width,this.pose.quaternion);
      const rim=dist*1.45;
      if(j%2===0) art.drift.put(true,x+rim*dx,.16,z+rim*dz,width*1.44,width*1.13,turn,white,
        .43*soft*smooth01(b/.15)*fade(b,.72,2.31),Math.min(35,b*15+f.size*3));
      if(j>=Math.round(m*soft)) continue;
      art.spray.put(false,x+dx*dist,lift+.28,z+dz*dist,width,width*.77,turn,pearl,.52*puff);
      const twinkle=.36+.57*Math.sin(b*7+turn)**6;
      art.star.put(false,x+dx*rim,.24+lift,z+dz*rim,twinkle,twinkle,turn,pearl,cool*smooth01(b/.09)*fade(b,1.3,2.34));
    }
  }

  private scatter(i:number, age:number, cool:number) {
    const big=i===FINISH, side=i>FINISH;
    const count=big?67:side?9:17;
    const c=this.centres[i]!, p=this.pose;
    for(let j=0;j<count;j++){
      const id=j+13*i, f=this.fragments[id%104]!, elapsed=age-f.delay;
      if(elapsed<0) continue;
      let t=elapsed, vy=f.speed*(big?1.19:side?.68:.91), speed=1, distance=0, height=0;
      for(let bounce=0;bounce<3;bounce++){
        const dt=Math.min(t,vy/12);
        height=dt*(vy-12*dt);
        distance+=speed*dt;
        t-=dt;
        if(t<=0) break;
        speed*=.52;
        vy*=.32;
      }
      distance+=speed*.24*out(t/.6);
      const a=this.turn+i*2.4+f.angle, r=.54+distance*(3+5*f.reach);
      const x=c.x+r*Math.sin(a), z=c.z+r*Math.cos(a);
      const w=(big?1.28:side?.58:.9)*f.size*cool*smooth01(elapsed/.051);
      if(w<.008) continue;
      // Reject the whole ray if even the closest point could clip the caster.
      const hx=this.hero.x-c.x, hz=this.hero.z-c.z;
      const near=Math.max(0,hx*Math.sin(a)+hz*Math.cos(a));
      if(Math.hypot(hx-near*Math.sin(a),hz-near*Math.cos(a))<2.5+f.size*1.35) continue;
      const mesh=this.rocks[id%2===0?0:1+((id%4)>>1)]!;
      const roll=distance*f.roll;
      p.rotation.set(roll,a,.71*roll,"YXZ");
      p.scale.set(w*(.73+.12*(id%5)),w*(.31+.13*(id%4)),w*(.39+.12*(id%3)));
      p.updateMatrix();
      const m=p.matrix.elements;
      p.matrix.setPosition(x,height+.44*Math.hypot(m[1]!,m[5]!,m[9]!),z);
      mesh.setMatrixAt(mesh.count++,p.matrix);
      if(height<.68) this.layers.support.shade.put(true,x,.081,z,w*3,w*2.5,a,shadow,.91*fade(height,0,.68));
    }
  }
}
