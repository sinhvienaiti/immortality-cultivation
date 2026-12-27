// Source: src/lab/ice-meteor-v13-impact.ts (xa195, owner-approved v13, sha256 6dcaf4ca249581f775dfe2c5f608e7abd045221c8e46821178497ff7c0f6dfe2). Picture unchanged; public URLs, optional shared maps, snow in the cast's space.
// `bare` and `snowing` added from v16 (owner-approved v16s1, sha256 783971853517); its snow follows the play camera, which moves in the game.
/** xa195 · contact layers have their own pools. The lab's hit tests never read them. */
import * as T from "three";
import { warmTextures } from "../../warm-textures";
import { Rand } from "../fxkit";
import { Batch, WinterArt, base, ease, fade, out, sat, vertex } from "./art";
import { SnowField, type SnowClock } from "./snow";
import type { Fall } from "./flight";

const sword="flying-sword-v3/";
export const impactPaths = {
  flakes:base+"vfx/ice-snow/snowflakes-atlas.png", dust:base+"vfx/"+sword+"rings-v1/dustring-a.v1.png",
  veinB:base+"vfx/"+sword+"recolor/crack-b.v1-white.png", veinF:base+"vfx/"+sword+"recolor/crack-f.v1-white.png",
  puff:base+"vfx/ice-snow/snow-puff-atlas.png", soft:base+"vfx/ice-snow/snowflakes-soft-atlas.png",
};
type ImpactKey = keyof typeof impactPaths;
export type ImpactMaps = Record<ImpactKey,T.Texture>;
/** Loads the 6 contact maps once; whoever calls this disposes them. */
export function loadImpactMaps(loader=new T.TextureLoader()) {
  const maps={} as ImpactMaps;
  const loads=(Object.keys(impactPaths) as ImpactKey[]).map(key=>new Promise<void>((resolve,reject)=>{
    maps[key]=loader.load(impactPaths[key],()=>resolve(),undefined,reject);
  }));
  return {maps, ready:Promise.all(loads).then(()=>undefined)};
}

const header = `
  varying vec4 vTone;
  varying vec2 vUv;
  vec2 cell(vec2 p,float i,float n){
    return (clamp(p,.018,.982)+vec2(mod(i,n),n-1.-floor(i/n)))/n;
  }
`;

// Lift the painted fronts off the paving. Advect their ridges separately
// through the ice grain so they break up as the pressure falls.
const crest = vertex.replace("vec4(position,1.)", `vec4(position.xy,
  position.z + vTone.z * texture2D(dust,uv).r, 1.)`);
const surge = header + `
  uniform sampler2D ring, dust, ice;
  void main(){
    vec2 p=vUv-.5;
    float u=vTone.x;
    vec2 flow=texture2D(ice,vUv*.84+vec2(.14*u,vTone.y)).rg-.5;
    vec2 q=p+flow*(.026+.04*u);
    vec3 spray=texture2D(dust,clamp(.5+q*(.94+.16*u),.0,1.)).rgb;
    float ridge=texture2D(ring,.5+q.yx*.99).r;
    float foam=texture2D(dust,.5+q.yx*.84).r;
    vec3 c=vec3(.15,.53,.74)*spray.r+vec3(.65,.84,.90)*ridge+vec3(.08,.19,.31)*foam;
    gl_FragColor=vec4(min(c*vTone.w,vec3(.9)),1.);
  }`;
const frost = header + `
  uniform sampler2D veinA,veinB,veinE,veinF,flakes;
  void main(){
    vec2 p=vUv-.5;
    float key=abs(vTone.z)-1.;
    if(vTone.z<0.)p.x=-p.x;
    float variant=mod(key,4.);
    vec2 uv=p+.5;
    float a=variant<.5?texture2D(veinA,uv).r:
            variant<1.5?texture2D(veinB,uv).r:
            variant<2.5?texture2D(veinE,uv).r:texture2D(veinF,uv).r;
    float d=length(p);
    float growth=1.-smoothstep(vTone.x,vTone.x+.045,d);
    vec2 petal=p*(1.95+.13*variant)+.5;
    float flake=texture2D(flakes,cell(petal,mod(floor(key/4.),16.),4.)).b;
    float bloom=flake*(1.-smoothstep(.17,.24,d))*.42;
    vec3 colour=mix(vec3(.055,.23,.38),vec3(.66,.88,.9),vTone.y);
    gl_FragColor=vec4(min(vec3(.9),colour*(1.28*a+bloom)*growth*vTone.w),1.);
  }`;
const plume = header + `
  uniform sampler2D puff;
  void main(){
    vec3 t=texture2D(puff,cell(vUv,vTone.x,2.)).rgb;
    float a=smoothstep(.035,.74,t.b);
    gl_FragColor=vec4(mix(vec3(.07,.15,.26),vec3(.68,.86,.9),t.g),
      a*vTone.w);
  }`;
const fragment = header + `
  uniform sampler2D ice;
  varying float facet;
  void main(){
    float grain=texture2D(ice,vUv).g;
    vec3 base=mix(vec3(.032,.044,.062),vec3(.075,.31,.55),vTone.x);
    vec3 c=base*(.25+facet*.87+.45*grain)+vec3(.49,.78,.9)*facet*facet*facet*.83;
    gl_FragColor=vec4(min(vec3(.9),c),1.);
  }`;
const shards = "varying float facet;\n"+vertex.replace("vTone=tone;", `
  vTone=tone;
  vec3 n=normalize(mat3(instanceMatrix)*normal+vec3(.00001));
  facet=clamp(.35+dot(n,vec3(-.23,.68,.37)),0.,1.);
`);
const snowfall = header + `
  uniform sampler2D flakes,soft;
  void main(){
    vec2 uv=cell(vUv,vTone.x,4.);
    // 1–2 (v16): a flake close to the lens, out of focus.
    vec3 flake=mix(texture2D(flakes,uv).rgb,vTone.y>1.?texture2D(soft,uv,2.6*(vTone.y-1.)).rgb:texture2D(soft,uv).rgb,min(1.,vTone.y));
    float a=smoothstep(.072,.84,flake.b)*vTone.w;
    if(a<.001)discard;
    gl_FragColor=vec4(mix(vec3(.39,.62,.86),vec3(.84,.89,.90),flake.g),min(.75,a));
  }`;

/** Seconds the snow's frame needs to follow the camera (time constant). */
const FOLLOW=.3;

export class RainImpact {
  readonly ready:Promise<void>;
  private readonly waves;
  private readonly marks;
  private readonly puffs;
  private readonly flakes;
  private readonly rocks:Batch[]=[];
  private readonly owned:T.Texture[];
  private readonly pose=new T.Object3D();
  private readonly origin=new T.Matrix4();
  private readonly size=new T.Vector2();
  private readonly point=new T.Vector3();
  // Independent coordinates avoid the diagonal bands of a shared phase sequence.
  private readonly rng=new Rand(195);
  private readonly field=Array.from({length:720},()=>({
    x:this.rng.range(-.70,.70),y:this.rng.range(-.78,.78),
    speed:this.rng.next(),depth:this.rng.next(),wind:this.rng.next(),
    delay:this.rng.next(),life:this.rng.next(),size:this.rng.next(),
  }));
  private anchored=false;
  private readonly snow=new SnowField();
  /** Cast time of the last `snowing`. */
  private seen=0;
  private readonly lens=new T.Matrix4(); private readonly toLens=new T.Matrix4();
  private readonly at=new T.Vector3(); private readonly at2=new T.Vector3(); private readonly unit=new T.Vector3();
  private readonly turn=new T.Quaternion(); private readonly turn2=new T.Quaternion();
  private readonly controller = new AbortController();
  constructor(private readonly art:WinterArt,private readonly camera:T.Camera,
    renderer:T.WebGLRenderer|null,public reduced:boolean,shared?:ImpactMaps,
    /** v16: the falling look draws the front and the print itself; wider, paler puffs, no ice chips, snow from the cast on. */
    private readonly bare=false) {
    const own=shared?null:loadImpactMaps(), maps=shared??own!.maps, {flakes}=maps;
    this.owned=own?Object.values(maps):[];
    this.waves=this.layer("pressure",16,5,new T.PlaneGeometry(1,1,40,40),
      "uniform sampler2D dust;\n"+crest,surge,
      {ring:art.maps.shock,dust:maps.dust,ice:art.maps.frost},true);
    this.marks=this.layer("rime-veins",40,4,new T.PlaneGeometry(),vertex,frost,
      {veinA:art.maps.cracks,veinE:art.maps.fault,flakes,
       veinB:maps.veinB,veinF:maps.veinF},true);
    this.puffs=this.layer("snow-puff",112,6,new T.PlaneGeometry(),vertex,plume,
      {puff:maps.puff});
    this.flakes=this.layer("snowfall",bare?1900:768,18,new T.PlaneGeometry(),vertex,snowfall,
      {flakes,soft:maps.soft});
    this.ready=own?own.ready.then(()=>this.controller.signal.aborted||!renderer?undefined:warmTextures(renderer,this.owned,undefined,this.controller.signal)):Promise.resolve();
  }

  private layer(name:string,n:number,order:number,geom:T.BufferGeometry,vs:string,fs:string,
    maps:Record<string,T.Texture>,add=false,solid=false) {
    const material=new T.ShaderMaterial({
      uniforms:Object.fromEntries(Object.entries(maps).map(([key,value])=>[key,{value}])),
      vertexShader:vs,fragmentShader:fs,transparent:!solid,depthWrite:solid,toneMapped:false,
      blending:add?T.AdditiveBlending:T.NormalBlending,
    });
    const batch=this.art.batch(name,n,geom,material,order);
    batch.mesh.name="xa195/"+name;
    return batch;
  }
  addRock(geom:T.BufferGeometry) {
    // The geometry needs an independent instance attribute, not the summit's.
    this.rocks.push(this.layer("debris-"+this.rocks.length,104,0,geom.clone(),shards,fragment,
      {ice:this.art.maps.frost},false,true));
  }

  strike(d:Fall,k:number,t:number,cool:number) {
    const {x,z}=d.to, a=d.seed, p=this.pose, gain=this.reduced?.6:1, wide=this.bare?1.4:1;
    const scale=7.7+2.2*Math.sin(a*7);
    p.rotation.set(-Math.PI/2,0,a);
    p.position.set(x,.072,z);
    p.scale.set(scale,scale*(.78+.35*Math.abs(Math.cos(3*a))),1);
    const key=(k%4)+4*((k*7+Math.floor(a*3))%16);
    if(!this.bare) this.marks.put(p,.49*out(t/.24),fade(t,.08,1.35),(k%3?1:-1)*(1+key),cool);
    if(t<16/60 && !this.bare){
      for(let i=0;i<2;i++){
        if(t<.032*i)continue;
        const u=sat((t-.032*i)/(16/60-.032*i));
        const radius=(i?2.82:3.27)*out(.11+.89*u);
        const w=radius*3.21;
        p.position.set(x,.082+i*.065,z);
        p.scale.set(w,w*(1-.045*i),1);
        p.rotation.set(-Math.PI/2,0,a+i*1.73+u*(i?-.51:.27));
        this.waves.put(p,u,a,.56*fade(u,.29,1),gain*fade(u,.38,1)*(i?.26*ease(u/.15):.62));
      }
    }
    if(t>.98)return;
    for(let j=0;j<(this.reduced?4:7);j++){
      const f=(a+j*.75488)%1, dir=a+j*2.4;
      const u=sat((t-.012-.051*f)/(.58+.31*f));
      if(!u||u>=1)continue;
      const r=(1.67+1.45*f)*out(u*1.65)+.42*u;
      const w=(2.08+1.67*f)*(.35+.65*out(u*1.8))*wide;
      p.position.set(x+r*wide*Math.sin(dir),.39+.64*Math.sin(Math.PI*u),z+r*wide*Math.cos(dir));
      p.scale.set(w,w*(.55+.24*f),1);
      p.quaternion.copy(this.camera.quaternion);p.rotateZ(.42*Math.sin(dir)+.27*u);
      this.puffs.put(p,(j+k)%4,0,0,(this.bare?.42:.79)*gain*ease(u/.11)*fade(u,.19,1));
    }
    if(this.rocks.length!==2 || t<.016)return;
    for(let j=0;j<(this.reduced?6:12);j++){
      const f=(j*.56984+a)%1, g=(j*.41421+3*a)%1;
      const dir=a+2.4*j+.44*Math.sin(j*91), ice=j%3!==0;
      const age=t-.016, life=.43+.31*f, air=Math.min(life,age);
      const bounce=sat((age-life)/.18);
      const r=.24+(3.2+3.3*g)*(air+.056*bounce);
      const s=(.17+.27*g)*ease(age/.045)*fade(age,life+.028,life+.21);
      if(s<.001)continue;
      p.position.set(x+r*Math.sin(dir),s*.36+16*air*(life-air)+.78*bounce*(1-bounce),z+r*Math.cos(dir));
      p.scale.set(s*(ice?.58:1),s*(ice?1.43:.59+.42*f),s*(.45+.47*f));
      p.rotation.set(dir+air*13,j+age*(6+11*g),4*a+age*12);
      this.rocks[j%2]!.put(p,ice?1:0,0,0,1);
    }
  }

  /** v16: snow from the cast on; `burst` is the finisher's place in the cast's space. */
  snowing(t:number,clock:SnowClock,burst:T.Vector3) {
    this.anchor(Math.max(0,t-this.seen)); this.seen=t;
    const p=this.point.copy(burst).applyMatrix4(this.toLens.copy(this.origin).invert()), far=Math.max(1,-p.z);
    this.snow.draw(this.flakes,this.origin,this.camera.quaternion,this.size,t,clock,p.x/far/this.size.x,p.y/far/this.size.y,this.reduced);
  }
  /** The camera's frame in the cast's space (the flakes live under its translated root, B1): taken at the first call. The lab's camera
   * stands still; the game's follows the hero for the 12 s of a cast, so the frame goes after it, too slowly to show a kick or a roll. */
  private anchor(dt=0) {
    const cam=this.camera, root=this.art.root, k=this.anchored?1-Math.exp(-dt/FOLLOW):1;
    if(k<=0) return;
    root.updateWorldMatrix(true,false);
    const to=this.lens.copy(root.matrixWorld).invert().multiply(cam.matrixWorld), {at,turn,at2,turn2,unit}=this;
    const w=2/cam.projectionMatrix.elements[0]!, h=2/cam.projectionMatrix.elements[5]!;
    if(k===1) { this.origin.copy(to); this.size.set(w,h); this.anchored=true; return; }
    this.origin.decompose(at,turn,unit); to.decompose(at2,turn2,unit);
    this.origin.compose(at.lerp(at2,k),turn.slerp(turn2,k),unit.set(1,1,1));
    this.size.set(this.size.x+(w-this.size.x)*k,this.size.y+(h-this.size.y)*k);
  }

  snowfall(age:number,life:number) {
    const cam=this.camera,p=this.pose;
    // Freeze the reference frustum once (`bare`: see anchor). Camera kick, roll and FOV continue
    // independently. Gravity moves flakes down AND away from the lens.
    this.anchor();
    const n=this.reduced?280:this.field.length;
    for(let i=0;i<n;i++){
      const seed=this.field[i]!,f=seed.speed,g=seed.depth,h=seed.wind;
      // A short front dies first, leaving a slower, sparser fall. The
      // last cohort shares the exact world end of the lotus collision.
      const until=seed.life<.32?.66+seed.life*.94:Math.min(life,1.01+(seed.life-.32)*3.64);
      const strength=ease((age-.25*seed.delay+.032)/.24)*fade(age,until-(seed.life<.32?.21:.46),until);
      if(strength<.0001)continue;
      const depth=10+34*g, w=this.size.x*depth, height=this.size.y*depth;
      const speed=1.23+1.07*f, phase=i*5.9+age*(1.4+h);
      const drift=(.32+.39*h)*age+(this.reduced?0:.16*Math.sin(phase));
      const x=seed.x*w+drift;
      const y=seed.y*height+1.3-speed*age;
      const z=depth+age*speed*1.31;
      if(Math.abs(x)>.56*z*this.size.x || Math.abs(y)>.56*z*this.size.y)continue;
      this.point.set(x,y,-z).applyMatrix4(this.origin);
      const size=Math.min((.108+.19*seed.size)*(1.13-.38*g),height*25.4/1080);
      const pulse=i%7===0?.79+.21*Math.sin(phase*3):1;
      p.position.copy(this.point);p.quaternion.copy(cam.quaternion);
      p.rotateZ(i+age*(1.15-2.6*f));
      p.scale.set(size*(.86+.14*Math.cos(phase)),size,1);
      this.flakes.put(p,(i*13)%16,fade(g,.09,.33),0,strength*pulse*(.54+.20*f));
    }
  }
  reset(){this.anchored=false; this.seen=0;}
  dispose(){this.controller.abort(); for(const t of this.owned)t.dispose();}
}
