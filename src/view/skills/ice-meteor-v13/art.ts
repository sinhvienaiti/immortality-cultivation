// Source: src/lab/ice-meteor-v9-art.ts (xa195, owner-approved v13, sha256 fd3fd32bab5bb8dba451cd1d288128a51eabf0524ed0ed8add51d31e93bdaa68). Picture unchanged; public URLs, optional shared maps, live-prefix uploads.
import * as T from "three";
import { loadPixels } from "../../asset-cache";
import { uploadLivePrefix } from "../../buffer-upload";
import { warmTextures } from "../../warm-textures";

/** Public copies keep the source tree (scripts/copy-ice-meteor-v13-assets.mjs). */
export const base = "/assets/immortality-cultivation/fx/ice-meteor-v13/";
const tex = base+"tex/", vfx = base+"vfx/";
const sigil = "/assets/immortality-cultivation/fx/formation/sigils/ice/";
const sword = vfx + "flying-sword-v3/";
export const paths = {
  arcs: sigil+"ice-arcs.png", vein: sigil+"ice-crack.png", hex: sigil+"ice-hex.png",
  frost: vfx+"ice-ult/cracked-surface.png", dust: vfx+"ice-ult/dust.png",
  mist: vfx+"ice/mist-blender-xm36/atlas/m1a_8x6.png",
  smoke: tex+"smoke_01.png", cut: tex+"trace_06.png", star: tex+"star_07.png",
  light: tex+"circle_05.png", flare: tex+"flare_01.png",
  cracks: sword+"recolor/crack-a.v1-white.png", fault: sword+"recolor/crack-e.v1-white.png",
  shock: sword+"rings-v1/shockring-d.v1.png", rays: sword+"recolor/rays-white.png",
};
type Key = keyof typeof paths;
export type Maps = Record<Key,T.Texture>;

/** Loads the 15 maps once; whoever calls this disposes them. */
export function loadMaps(loader=new T.TextureLoader()) {
  const maps={} as Maps;
  const loads=(Object.keys(paths) as Key[]).map(key=>new Promise<void>((resolve,reject)=>{
    // Share the formation bitmap even when the loadout changes after the opening warmup.
    const map=maps[key]=key==="dust"
      ? loadPixels(paths[key],resolve,()=>reject(new Error(paths[key])))
      : loader.load(paths[key],()=>resolve(),undefined,reject);
    map.name=key;
    if(key==="frost"||key==="smoke") map.wrapS=map.wrapT=T.MirroredRepeatWrapping;
  }));
  return {maps, ready:Promise.all(loads).then(()=>undefined)};
}
export const tau = 2*Math.PI;
export const sat = (u:number) => Math.min(1,Math.max(0,u));
export function ease(u:number) { u=sat(u); return u*u*(3-2*u); }
export const out = (u:number) => 1-(1-sat(u))**3;
export const fade = (t:number,a:number,b:number) => 1-ease((t-a)/(b-a));
export const mint = 0x96efff, snow = 0xe3f5ff, blue = 0x387aff;
export const vertex = `
  attribute vec4 tone;
  varying vec4 vTone;
  varying vec2 vUv;
  void main(){
    vTone=tone; vUv=uv;
    gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
  }`;
const fragment = `
  varying vec4 vTone;
  varying vec2 vUv;
  uniform sampler2D art, ice;
  uniform float ceiling;
  void main(){
    vec2 uv=vUv;
    #ifdef MIST
      float frame=clamp(vTone.w,0.,46.999);
      float i=floor(frame);
      vec2 cell=vec2(8.,6.);
      vec2 pad=clamp(uv,.008,.992);
      vec4 a=texture2D(art,(pad+vec2(mod(i,8.),5.-floor(i/8.)))/cell);
      i++;
      vec4 b=texture2D(art,(pad+vec2(mod(i,8.),5.-floor(i/8.)))/cell);
      float mask=mix(a.a*a.b,b.a*b.b,fract(frame));
    #else
      vec4 t=texture2D(art,uv);
      #ifdef BLACK
        float mask=t.r*t.a;
      #else
        float mask=t.a;
        #ifdef FINE
          mask*=t.r*t.r;
        #endif
      #endif
    #endif
    #ifdef CRACK
      float radius=length(uv-.5);
      mask*=1.-smoothstep(vTone.w,vTone.w+.05,radius);
    #endif
    #ifdef RIME
      vec3 facet=texture2D(ice,uv).rgb;
      gl_FragColor=vec4(facet*vTone.rgb,mask*vTone.w);
    #elif defined(SHADE)
      gl_FragColor=vec4(vTone.rgb,mask*vTone.w);
    #else
      gl_FragColor=vec4(min(vec3(ceiling),vTone.rgb*mask),1.);
      #ifdef MIST
        gl_FragColor.rgb*=.34;
      #endif
    #endif
  }`;

/** One contiguous range per material. No object per snowflake. */
export class Batch {
  readonly mesh:T.InstancedMesh<T.BufferGeometry,T.ShaderMaterial>;
  private readonly data:T.InstancedBufferAttribute;
  private readonly pose=new T.Object3D();
  private readonly colour=new T.Color();
  enabled=true;
  intensity=1;
  constructor(root:T.Group, name:string, size:number, geometry:T.BufferGeometry, material:T.ShaderMaterial, order:number) {
    this.data=new T.InstancedBufferAttribute(new Float32Array(size*4),4).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute("tone",this.data);
    const m=this.mesh=new T.InstancedMesh(geometry,material,size);
    m.name="xa191/"+name; m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    m.frustumCulled=false; m.renderOrder=order; m.count=0; m.visible=false;
    root.add(m);
  }
  reset() { this.mesh.count=0; }
  put(p:T.Object3D,r:number,g:number,b:number,a:number) {
    const m=this.mesh, i=m.count;
    if(!this.enabled || i>=this.data.count) return;
    p.updateMatrix(); m.setMatrixAt(i,p.matrix);
    this.data.setXYZW(i,r,g,b,a); m.count++;
  }
  stamp(x:number,y:number,z:number,w:number,h:number,angle:number,c:number,power:number,axis?:T.Camera|T.Quaternion,param=1) {
    if(power<.001 || w<=0 || h<=0) return;
    const p=this.pose;
    p.position.set(x,y,z); p.scale.set(w,h,1);
    if(axis) p.quaternion.copy(axis instanceof T.Camera ? axis.quaternion : axis);
    else p.rotation.set(-Math.PI/2,0,0);
    p.rotateZ(angle);
    const col=this.colour.setHex(c,T.LinearSRGBColorSpace).multiplyScalar(power*this.intensity);
    this.put(p,col.r,col.g,col.b,param);
  }
  flush() {
    const m=this.mesh;
    if((m.visible=m.count>0)) { uploadLivePrefix(m.instanceMatrix,m.count); uploadLivePrefix(this.data,m.count); }
  }
  dispose() { this.mesh.dispose(); this.mesh.material.dispose(); this.mesh.geometry.dispose(); }
}

export class WinterArt {
  readonly maps:Maps;
  readonly ready:Promise<void>;
  readonly batches:Batch[]=[];
  readonly glow; readonly floor; readonly shade; readonly fleck; readonly glint;
  readonly mist; readonly frost; readonly fissure; readonly fault; readonly shock;
  readonly flare; readonly core; readonly spray; readonly wind; readonly hand;
  private readonly controller = new AbortController();
  private readonly owns:boolean;
  /** `shared`: maps another owner loads, warms and disposes; without them this art owns its own set. */
  constructor(readonly root:T.Group, renderer:T.WebGLRenderer|null, shared?:Maps) {
    this.owns=!shared;
    const own=shared?null:loadMaps();
    this.maps=shared??own!.maps;
    this.ready=own?own.ready.then(()=>this.controller.signal.aborted||!renderer?undefined:warmTextures(renderer,Object.values(this.maps),undefined,this.controller.signal)):Promise.resolve();
    const layer=(name:string,key:Key,n:number,order:number,flags:string[]=[])=>{
      const normal=flags.includes("SHADE")||flags.includes("RIME");
      const material=new T.ShaderMaterial({
        uniforms:{art:{value:this.maps[key]},ice:{value:this.maps.frost},ceiling:{value:name==="summit"?4.5:.9}},
        defines:Object.fromEntries(flags.map(f=>[f,1])), vertexShader:vertex,fragmentShader:fragment,
        transparent:true, depthWrite:false, toneMapped:false,
        blending:normal?T.NormalBlending:T.AdditiveBlending, side:T.DoubleSide,
      });
      material.forceSinglePass=true;
      return this.batch(name,n,new T.PlaneGeometry(),material,order);
    };
    this.shade=layer("shade","light",64,1,["SHADE"]);
    this.frost=layer("rime","light",64,2,["RIME"]);
    this.floor=layer("reflection","light",64,3);
    this.fissure=layer("cracks","cracks",32,4,["BLACK","CRACK"]);
    this.fault=layer("fault","fault",32,4,["BLACK","CRACK"]);
    this.shock=layer("shock","shock",8,5,["BLACK"]);
    this.hand=layer("hand","hex",3,6,["BLACK"]);
    this.mist=layer("vapour","mist",185,7,["MIST"]);
    this.glow=layer("haze","light",96,8);
    this.wind=layer("shear","cut",180,11);
    this.fleck=layer("powder","dust",110,12,["FINE"]);
    this.glint=layer("snow","star",2200,13);
    this.flare=layer("source","flare",36,14);
    this.spray=layer("spray","rays",64,15,["BLACK"]);
    this.core=layer("summit","light",1,16);
  }
  batch(name:string,n:number,geom:T.BufferGeometry,material:T.ShaderMaterial,order:number) {
    const b=new Batch(this.root,name,n,geom,material,order);
    this.batches.push(b); return b;
  }
  dispose() {
    this.controller.abort();
    for(const b of this.batches) b.dispose();
    if(this.owns) for(const t of Object.values(this.maps)) t.dispose();
  }
}
