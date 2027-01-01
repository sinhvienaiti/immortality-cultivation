// Source: captures/tu-tien/van-phong-chuong-DUYET-r6-src/gale5-beats.ts sha256 4ec12bc9013e (26/12/2026, approved r6).
// r5: flakes, sparks and wrist cloud of r4, fewer, and every one of them drawn before the hands (render order under 6.9). All contact graphics are driven by the same ticks as sound and the court.
import { gameImages } from "../../../game-assets";
import { FORGE } from "../light-skill-kit";
import * as THREE from "three";
import { InkShards } from "./gale4-shards";
import { CloudOmen } from "./cloud-omen";
import { type Blow, soft, hash } from "./gale5-plan";
import type { Works } from "./wind-cloud-palm-stage";
export class Beats {
  readonly loaded: Promise<void>;
  private readonly splinters:InkShards[];
  private readonly last:InkShards[]; // of the last pair: few, far out, behind the hands
  private readonly hit=[0,0,0,0,0,0]; // when each set of flakes was thrown
  private readonly omens:CloudOmen[];
  private readonly stars:THREE.InstancedMesh;
  private readonly brightness=new THREE.InstancedBufferAttribute(new Float32Array(160),1);
  private readonly p=new THREE.Vector3();
  private readonly axis=new THREE.Vector3(0,0,1);
  private readonly local=new THREE.Object3D();
  private count=0;
  constructor(parent:THREE.Object3D,vol:THREE.Data3DTexture,private reduced:boolean){
    this.splinters=Array.from({length:4},()=>new InkShards(parent,vol,new THREE.Color(0xffc154),3.7,6.5));
    this.omens=[new CloudOmen(parent,vol),new CloudOmen(parent,vol)];
    this.last=[0,1].map(()=>new InkShards(parent,vol,new THREE.Color(0xffc154),1.12,6.45));
    for(const k of [...this.splinters,...this.last]){k.enabled=true;k.intensity=.9;}
    for(const k of this.omens){k.enabled=true;k.intensity=.35;}
    const g=new THREE.PlaneGeometry(1,1);g.setAttribute("weight",this.brightness);
    const tex={value:null as THREE.Texture|null};
    const loader=gameImages;
    this.loaded=loader.loadAsync(FORGE + "vfx/palms/burst-star-mask.png").then(t=>{tex.value=t;});
    const mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,depthTest:false,blending:THREE.AdditiveBlending,uniforms:{stamp:tex},
      vertexShader:`attribute float weight; varying float k; varying vec2 v;
        void main(){ v=uv;k=weight;vec4 q=viewMatrix*instanceMatrix[3];q.xy+=mat2(instanceMatrix)*position.xy;gl_Position=projectionMatrix*q; }`,
      fragmentShader:`uniform sampler2D stamp; varying float k; varying vec2 v;
        void main(){float g=texture2D(stamp,v).r;gl_FragColor=vec4(vec3(3.7,2.72,1.22)*g,k);}`});
    this.stars=new THREE.InstancedMesh(g,mat,160);
    this.stars.frustumCulled=false;this.stars.renderOrder=6.86;parent.add(this.stars);
  }
  prewarm(r:THREE.WebGLRenderer,list:Blow[],geo:THREE.BufferGeometry){
    this.omens.forEach((o,i)=>{
      const b=list[list.length-2+i]!;
      const m=new THREE.Matrix4().makeRotationY(b.yaw).scale(this.p.set(b.left?b.size:-b.size,b.size,b.size));
      o.bake(r,geo,m,b.size*.29);
    });
  }
  plan(list:Blow[]){
    this.omens.forEach((o,i)=>{
      const b=list[list.length-2+i]!;
      o.start(this.p.set(b.x,0,b.z),b.f0-24,b.f0,b.f1);
    });
  }
  strike(b:Blow){
    const i=b.pair?(b.left?4:5):b.n%4, k=[...this.splinters,...this.last][i]!; this.hit[i]=b.f1-1;
    k.start(this.p.set(b.x,b.size*.05,b.z),b.f1-1,b.size*(b.pair?.24:.15)); // they start beside the hand and fly away from it
  }
  private star(at:THREE.Vector3,size:number,rot:number,amount:number){
    if(this.count>=160)return;
    const o=this.local;o.position.copy(at);o.scale.setScalar(size);o.quaternion.setFromAxisAngle(this.axis,rot);o.updateMatrix();
    this.stars.setMatrixAt(this.count,o.matrix);this.brightness.setX(this.count++,amount*(this.reduced?.33:1));
  }
  flight(m:THREE.Matrix4,b:Blow,f:number,u:number){
    const age=f-b.f1, gain=soft((f-b.f0)/7)*(1-soft((age-(b.pair?b.hold:2))/8));
    for(let i=0;i<8;i++){ // a few golden sparks beside it
      const k=hash(b.seed+i*13),t=(f/40+k)%1,side=i%2?1:-1;
      const a=k*31+f*.067;
      this.p.set(side*(.40+.10*hash(i)+.03*Math.cos(a)),.04+.03*Math.sin(a),.50-.90*t).applyMatrix4(m);
      const glint=Math.pow(Math.sin(t*Math.PI),5);
      this.star(this.p,b.size*(b.pair?.6:1)*(.34+.66*u)*(i%5?.023:.064)*glint,a,gain*glint*.83);
    }
  }
  begin(){this.count=0;}
  show(list:Blow[],f:number,w:Works){
    for(const b of list){
      const age=f-b.f1-(b.pair?4:0);if(b.pair&&age<0)continue;
      if(age<0&&age>-11){ // its light grows on the stone as it comes down
        this.p.set(b.x,.6,b.z);w.frame.lamp(1,this.p,this.p,b.size*.62,.85*soft(1+age/11)*w.gain);break; }
      if(age<0||age>=3)continue; // three frames; the last pair after its four ticks of ink
      this.p.set(b.x,.6,b.z);w.frame.lamp(1,this.p,this.p,b.size*.60,1.5*[1,.7,.35][Math.floor(age)]!*w.gain);
    }
    // a third of r4's flakes, gone in half the time
    this.splinters.forEach((k,i)=>{k.update(this.hit[i]!+(f-this.hit[i]!)*2,this.reduced);k.mesh.geometry.instanceCount=this.reduced?2:4;});
    for(const k of this.last){k.update(f,this.reduced);k.mesh.geometry.instanceCount=this.reduced?2:3;}
    for(const k of this.omens)k.update(f,this.reduced);
    this.stars.count=this.count;this.stars.visible=this.count>0;
    this.stars.instanceMatrix.needsUpdate=this.brightness.needsUpdate=true;
  }
  // The shade targets live outside the mesh tree released by ForgeView.
  dispose() { for (const omen of this.omens) omen.dispose(); }
  clear(){for(const k of [...this.splinters,...this.last,...this.omens])k.clear();this.stars.visible=false;}
}
