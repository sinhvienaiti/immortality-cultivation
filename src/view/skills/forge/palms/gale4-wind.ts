// Source: captures/tu-tien/van-phong-chuong-DUYET-r6-src/gale4-wind.ts sha256 f95e3494a223 (26/12/2026, approved r6).
// Flowing strips from the silk-wind flipbook. Each root stays in a real print.
// Above the stones the roots join three folds of the same rising vortex.
import { gameImages } from "../../../game-assets";
import * as THREE from "three";
import { type Blow, soft, hash, PAIR } from "./gale4-plan";
const TAU=Math.PI*2;
export class ReturnWind {
  readonly group=new THREE.Group();
  private readonly time={value:0};
  private readonly root=new THREE.InstancedBufferAttribute(new Float32Array(32*4),4);
  private readonly veil:THREE.Mesh<THREE.InstancedBufferGeometry,THREE.ShaderMaterial>;
  private readonly petals:THREE.InstancedMesh;
  readonly loaded:Promise<void>;
  private readonly obj=new THREE.Object3D();
  constructor(parent:THREE.Object3D,base:string,vol:THREE.IUniform,private reduced:boolean){
    parent.add(this.group);
    const g=new THREE.InstancedBufferGeometry(), plane=new THREE.PlaneGeometry(1,2,60,6);
    g.setAttribute("position",plane.attributes.position!);g.setAttribute("iRoot",this.root);g.setIndex(plane.index);
    const silk={value:null as THREE.Texture|null};
    const m=new THREE.ShaderMaterial({uniforms:{uT:this.time,flow:silk,field:vol},transparent:true,depthWrite:false,side:THREE.DoubleSide,
      vertexShader:`
      uniform float uT;
      attribute vec4 iRoot;
      varying vec3 coord; varying float opacity;
      void main(){
        float u=position.x+.5,s=position.y,seed=iRoot.w;
        float t=uT-.055*seed;
        float h=smoothstep(0.,.4,u);
        float a=iRoot.z-5.6*u-2.9*t+.32*sin(6.*u+seed*7.);
        float r=3.5+16.*pow(u,1.23)+2.7*seed;
        vec3 root=vec3(iRoot.x,.28,iRoot.y);
        vec3 radial=vec3(cos(a),0.,sin(a));
        vec3 p=vec3(0.,.25+u*13.,-5.+u*4.)+radial*vec3(r,0.,r*.68);
        p=mix(root,p,h)+vec3(0.,3.*sin(3.14*u)*seed,0.);
        float width=(.95+3.85*h)*(1.+.26*sin(u*9.+seed*11.-t*6.));
        p+=width*s*(radial*.87+vec3(0.,.65*sin(a+u*9.),0.));
        coord=vec3(u,s,seed);
        opacity=smoothstep(.0,.13,t)*(1.-smoothstep(.55,1.,t))*
          smoothstep(.0,.13,1.8*t-u)*(1.-smoothstep(.84,1.,u))*smoothstep(.0,.11,u);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
      fragmentShader:`
      precision highp sampler3D;
      varying vec3 coord; varying float opacity; uniform float uT;
      uniform sampler3D field; uniform sampler2D flow;
      float silk(vec2 uv,float f){
        return texture2D(flow,(clamp(uv,.008,.992)+vec2(mod(f,8.),3.-floor(f/8.)))/vec2(8.,4.)).a;
      }
      void main(){
        if(opacity<.002)discard;
        float u=coord.x,s=coord.y,k=coord.z;
        vec3 uv=vec3(u*1.1-uT*.85,s*.21,k*.43+uT*.12);
        vec4 d=texture(field,uv),e=texture(field,uv*3.8+.19*d.r);
        float fog=smoothstep(.22,.78,d.r*.66+e.r*.29+.18*d.a);
        float t=mod(uT*38.+k*28.,32.);
        vec2 uv2=vec2(u,.5+.39*s+.09*(d.r-.5));
        float thread=mix(silk(uv2,floor(t)),silk(uv2,mod(floor(t)+1.,32.)),fract(t));
        float alpha=opacity*(1.-s*s)*(.115*fog+.37*thread);
        vec3 col=mix(vec3(.97,.55,.17),vec3(1.23,1.18,1.),smoothstep(-.8,.8,s+e.r-.45));
        gl_FragColor=vec4(col+vec3(.65,.57,.36)*thread,alpha);
      }`});
    m.forceSinglePass=true;
    this.veil=new THREE.Mesh(g,m);this.veil.frustumCulled=false;this.veil.renderOrder=8;
    const leaf=new THREE.MeshBasicMaterial({transparent:true,side:THREE.DoubleSide,depthWrite:false,alphaTest:.05});
    this.petals=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),leaf,reduced?44:120);
    this.petals.renderOrder=10;this.petals.frustumCulled=false;
    for(let i=0;i<this.petals.count;i++)this.petals.setColorAt(i,new THREE.Color(i%4?0xffbe52:0xa6edcc));
    this.group.add(this.veil,this.petals);
    const load=(s:string)=>gameImages.loadAsync(base+s);
    this.loaded=Promise.all([load("silk-wind/flipbook/silk-wind-v4.8x4-256x144.png"),load("wood-ult/leaf.png")]).then(([f,l])=>{
      silk.value=f;leaf.map=l;leaf.needsUpdate=true;
    });
  }
  plan(list:Blow[]){
    list.forEach((b,i)=>this.root.setXYZW(i,b.x,b.z,TAU*(i%3)/3+.46*(hash(i)-.5),hash(i+42)));
    this.root.needsUpdate=true;this.veil.geometry.instanceCount=list.length;
  }
  update(f:number){
    const t=this.time.value=(f-PAIR-60)/155;
    this.group.visible=t>0&&t<1.05;
    if(!this.group.visible)return;
    for(let i=0;i<this.petals.count;i++){
      const k=hash(i*1.7), u=(t-.18*k)*1.35, a=TAU*(i%3)/3-5.6*u-2.9*t+hash(i)*1.3;
      const r=1+u*15+hash(i+15)*6;
      const p=this.obj;
      p.position.set(Math.cos(a)*r,1+u*13+2*k,-5+4*u+Math.sin(a)*r*.69);
      p.rotation.set(a*.61+2*k,a+k*5,a*1.4);
      p.scale.setScalar((.43+.61*k)*soft(u*6)*(1-soft((u-.78)*4)));
      p.updateMatrix();this.petals.setMatrixAt(i,p.matrix);
    }
    this.petals.instanceMatrix.needsUpdate=true;
  }
}
