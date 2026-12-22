import * as THREE from "three";
import { uploadLivePrefix } from "../view/buffer-upload";
import { loadIceArt } from "./ice-meteor-art";

const SKY = "/assets/immortality-cultivation/fx/formation/sigils/ice/ice-";
const SWORD = "/art-src/lab/vfx/flying-sword-v3/";
const vertex = `
  attribute vec4 controls;
  varying vec4 params;
  varying vec2 st;
  varying vec3 eye;
  varying float elevation;
  void main(){
    st=uv;
    params=controls;
    vec3 p=position;
    elevation=(instanceMatrix*vec4(p,1.)).y;
    #ifdef STREAM
      // Every strip samples the same time-parametrized fall. Each cross
      // section is a cupped, banked sheet in the world XZ plane.
      float s=uv.y, across=uv.x-.5, lane=position.z;
      float seed=controls.z+lane*2.39996;
      float flank=step(2.5,lane);
      float lag=s*(.35+.11*sin(seed)+.21*flank);
      float t=clamp(controls.x-lag,0.,1.);
      float travel=t*(.18+.82*t);
      float reach=smoothstep(0.,.15,s)*(.7+.3*sin(4.*s+seed));
      float turn=seed+.41*sin(4.*s+seed+controls.x*3.)+.36*s;
      vec2 radial=vec2(cos(turn),sin(turn));
      float width=mix(.61,1.28,flank)*(.045+smoothstep(0.,.15,s))*(1.-.45*s);
      float offset=(.017+reach*(.11+flank*(.36+.42*s))+.21*across*across);
      vec2 shift=radial*offset+vec2(-radial.y,radial.x)*across*width;
      vec3 source=instanceMatrix[3].xyz, delta=instanceMatrix[0].xyz;
      p=source+travel*delta+vec3(shift.x,0.,shift.y)*controls.y;
      p.x+=instanceMatrix[1].x*travel*(1.-travel);
      params=vec4(lane,seed,controls.x,controls.w*smoothstep(0.,.06,t));
      eye=(modelViewMatrix*vec4(p,1.)).xyz;
    #elif defined(EDGE)
      gl_Position=vec4(position.xy*2.,0.,1.);
      eye=vec3(0.);
      return;
    #else
      eye=(modelViewMatrix*instanceMatrix*vec4(p,1.)).xyz;
    #endif
    gl_Position=projectionMatrix*vec4(eye,1.);
  }`;
const fragment = `
  uniform sampler2D art, grain, trace;
  varying vec4 params;
  varying vec2 st;
  varying vec3 eye;
  varying float elevation;
  vec4 atlas(vec2 uv,float frame,vec2 grid){
    float f=mod(frame,grid.x*grid.y);
    vec2 cell=vec2(mod(f,grid.x),grid.y-1.-floor(f/grid.x));
    return texture2D(art,(cell+clamp(uv,.014,.986))/grid);
  }
  void main(){
    float a=params.w;
    vec3 c;
    #ifdef STREAM
      float s=st.y, w=st.x-.5, lane=params.x;
      float f=params.z*24.+lane*4.;
      vec2 uv=vec2(.97-.94*s,.5+w*.4);
      vec4 steam=mix(atlas(uv,floor(f),vec2(4.,9.)),atlas(uv,floor(f)+1.,vec2(4.,9.)),fract(f));
      vec2 drift=vec2(sin(params.y+params.z*5.),cos(params.y+params.z*6.))*.13;
      vec3 ice=texture2D(grain,vec2(.5+w*.61,.17+.66*s)+drift).rgb;
      float brush=texture2D(trace,vec2(.5+w*.31,.49+.46*s)).a;
      float air=steam.a*(.54+.46*steam.b);
      float h=clamp(ice.g*2.2+.11,0.,1.);
      float rib=brush*brush*(1.-smoothstep(.0,.39,s));
      float inner=1.-step(2.5,lane);
      c=mix(vec3(.006,.066,.59),vec3(.085,.62,.9),h*h);
      c*=min(1.,air*1.65+brush*.56);
      c+=vec3(3.85,4.95,5.)*rib*(.048+.952*inner)*(.29+.71*h);
      vec3 n=cross(dFdx(eye),dFdy(eye));
      float face=abs(dot(n,eye))/max(.000001,length(n)*length(eye));
      a*=smoothstep(.02,.21,face)*smoothstep(0.,.021,s)*(1.-smoothstep(.14,1.,s))
        *(1.-smoothstep(.13,.49,abs(w)))*(.44+.56*h);
    #elif defined(FAULT)
      float line=texture2D(art,st).r;
      float lip=texture2D(art,st+vec2(.0026,-.0035)).r;
      float cut=smoothstep(.014,.24,line);
      float rim=smoothstep(.026,.31,lip)*(1.-cut);
      float heat=params.y;
      c=vec3(.006,.017,.042)+vec3(.19,.38,.5)*rim+
        vec3(.51,.83,.9)*smoothstep(.18,.86,line)*heat;
      a*=max(cut,rim)*(1.-smoothstep(params.x,params.x+.075,length(st-.5)));
    #elif defined(DOME)
      vec3 fissure=texture2D(art,st).rgb;
      c=vec3(.09,.53,.9);
      a*=smoothstep(.04,.27,st.y)*(1.-smoothstep(.45,.94,st.y))*
        smoothstep(params.x,params.x+.27,fissure.g);
    #elif defined(EDGE)
      c=vec3(.025,.19,.46);
      a*=1.-smoothstep(.005,.32,texture2D(art,.5+(st-.5)*.426).a);
    #elif defined(BLAST)
      float f=params.x;
      vec3 flare=mix(atlas(st,floor(f),vec2(8.,4.)),atlas(st,ceil(f),vec2(8.,4.)),fract(f)).rgb;
      c=vec3(.7,1.5,2.1)*flare.r;
      a*=smoothstep(.02,1.1,elevation);
    #elif defined(RAYS)
      vec4 glints=texture2D(art,st);
      c=params.rgb*glints.b;
      a*=glints.a*smoothstep(.02,1.,elevation);
    #else
      vec4 paint=texture2D(art,st);
      c=params.rgb*max(paint.b,paint.r);
      a*=paint.a;
    #endif
    if(a<.001)discard;
    gl_FragColor=vec4(c,a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function wakeGeometry() {
  const g = new THREE.BufferGeometry();
  const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
  for (let lane = 0; lane < 9; lane++) {
    for (let j = 0; j <= 32; j++) for (let i = 0; i <= 8; i++) {
      const k = positions.length / 3;
      positions.push(0, 0, lane);
      uvs.push(i / 8, j / 32);
      if (i && j) indices.push(k-10,k-9,k, k-10,k,k-1);
    }
  }
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  return g;
}

type Kind = "STREAM" | "FAULT" | "DOME" | "EDGE" | "BLAST" | "RAYS" | "PAINT";
class Layer {
  readonly mesh;
  private readonly control = new THREE.InstancedBufferAttribute(new Float32Array(16 * 4), 4).setUsage(THREE.DynamicDrawUsage);
  private readonly pose = new THREE.Object3D();
  constructor(parent: THREE.Group, kind: Kind, order: number, art: THREE.Texture, grain?: THREE.Texture, trace?: THREE.Texture) {
    const g = kind === "STREAM" ? wakeGeometry() : kind === "DOME"
      ? new THREE.SphereGeometry(1, 48, 16, 0, Math.PI*2, 0, Math.PI/2) : new THREE.PlaneGeometry();
    g.setAttribute("controls", this.control);
    const mat = new THREE.ShaderMaterial({
      uniforms: { art: { value: art }, grain: { value: grain }, trace: { value: trace } },
      defines: { [kind]: 1 }, vertexShader: vertex, fragmentShader: fragment,
      transparent: true, depthWrite: false, depthTest: kind !== "EDGE",
      side: THREE.DoubleSide, forceSinglePass: true,
      blending: kind === "FAULT" || kind === "EDGE" ? THREE.NormalBlending : THREE.AdditiveBlending,
    });
    this.mesh = new THREE.InstancedMesh(g, mat, this.control.count);
    this.mesh.name = "xa184/" + kind;
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.renderOrder = order;
    parent.add(this.mesh);
  }
  put(m: THREE.Matrix4, r: number, g: number, b: number, opacity: number) {
    if (opacity <= .001 || this.mesh.count >= this.control.count) return;
    const k = this.mesh.count++;
    this.mesh.setMatrixAt(k, m);
    this.control.setXYZW(k, r, g, b, opacity);
  }
  ground(x: number, y: number, z: number, span: number, angle: number, alpha: number, r = .42, g = .74, b = .9) {
    const p = this.pose;
    p.position.set(x,y,z);
    p.rotation.set(-Math.PI/2,0,angle);
    p.scale.setScalar(span);
    p.updateMatrix();
    this.put(p.matrix,r,g,b,alpha);
  }
  end() {
    this.mesh.visible = this.mesh.count > 0;
    uploadLivePrefix(this.mesh.instanceMatrix,this.mesh.count);
    uploadLivePrefix(this.control,this.mesh.count);
  }
  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}

export function loadLayers(group: THREE.Group, camera: THREE.Camera) {
  const base = loadIceArt(group,camera,true);
  const layers: Layer[] = [], textures: THREE.Texture[] = [], jobs: Promise<void>[] = [];
  const loader = new THREE.TextureLoader();
  function texture(url: string) {
    let t!: THREE.Texture;
    jobs.push(new Promise<void>((resolve,reject) => {
      t = loader.load(url, () => resolve(), undefined, reject);
    }));
    t.colorSpace = THREE.SRGBColorSpace;
    if (url.includes("atlas")) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
    textures.push(t);
    return t;
  }
  function layer(kind: Kind, order: number, map: THREE.Texture, grain?: THREE.Texture, trace?: THREE.Texture) {
    const l = new Layer(group,kind,order,map,grain,trace);
    layers.push(l);
    return l;
  }
  const support = base.relief!;
  const ice = support.freeze.mesh.material.uniforms.art!.value as THREE.Texture;
  const plume = support.ribbons.mesh.material.uniforms.art!.value as THREE.Texture;
  const trace = support.jets.mesh.material.uniforms.art!.value as THREE.Texture;
  const soft = base.light.mesh.material.uniforms.art!.value as THREE.Texture;
  const sky = ["crack","hex","arcs"].map(id => layer("PAINT",4,texture(SKY+id+".png")));
  const stream = layer("STREAM",7,plume,ice,trace);
  const fault = ["a","b","e","f"].map(id => layer("FAULT",2,texture(SWORD+"recolor/crack-"+id+".v1-white.png")));
  const shock = layer("PAINT",4,texture(SWORD+"rings-v1/shockring-a.v1.png"));
  const dust = layer("PAINT",3,texture(SWORD+"rings-v1/dustring-a.v1.png"));
  const dome = layer("DOME",6,ice);
  const edge = layer("EDGE",20,soft);
  const rays = layer("RAYS",9,texture(SWORD+"recolor/rays-white.png"));
  const burst = layer("BLAST",8,texture(SWORD+"recolor/metal-big-burst-v2-white.atlas.png"));
  // Allocate for projected sizes at 1080p. Keep the same cell aspect and
  // frame count in each smoke atlas. These maps belong to this cast pool.
  const all = [...base.textures,...textures];
  const bitmaps: ImageBitmap[] = [];
  let disposed = false;
  const ready = Promise.all([base.ready,...jobs]).then(()=>Promise.all(all.map(async t => {
    const source = t.image as HTMLImageElement;
    const path = source.src;
    const scale = path.includes("shard-") || path.includes("m4a_") ? .25 :
      path.includes("m3a_") ? .375 :
      path.includes("/tex/") || path.endsWith("/dust.png") ? .5 :
      path.includes("/recolor/crack-") || path.includes("/rings-v1/") ? 512/source.width :
      source.width>=1024 ? .5 : 1;
    if (disposed || scale===1) return;
    const bitmap = await createImageBitmap(source,{ resizeWidth:source.width*scale,
      resizeHeight:source.height*scale, resizeQuality:"high",
      imageOrientation:"flipY", premultiplyAlpha:"none", colorSpaceConversion:"none" });
    if (disposed) { bitmap.close(); return; }
    t.image=bitmap;
    t.needsUpdate=true;
    bitmaps.push(bitmap);
  })));
  return {
    base, support, sky, stream, fault, shock, dust, dome, edge, rays, burst,
    ready, textures:all,
    begin(){ base.begin(); for (const layer of layers) layer.mesh.count=0; },
    end(){ base.end(); for (const layer of layers) layer.end(); },
    dispose(){ disposed=true; base.dispose(); for(const b of bitmaps)b.close(); for (const layer of layers) layer.dispose(); for(const t of textures)t.dispose(); },
  };
}
