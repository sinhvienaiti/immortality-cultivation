/** Ice Meteor Rain v14 (Claude Opus 5.6, 22/12/2026): the light and the drifting layers of the four ice lotuses.
 * Off unless a cast is given `lotusLight()`; without it v13 draws exactly as approved. Techniques from Returning Sword
 * Aegis v17: light flows inside the material, one heat ramp colours every layer, noise tears the edges, light lands on
 * the ground. One draw per layer for all four flowers. Each flower's last 0.6 s of motion sits in a uniform table, so a
 * layer trails by asking where the heart was `lag` seconds ago. Clock: the cast's own time.
 * Parts table: docs/games/tu-tien/skills/ice-meteor-v6-COMPONENTS.md, section v14. */
import * as T from "three";
import { ease, fade, out, sat, tau, type WinterArt } from "./art";
import { petalShape, type Lotus } from "./lotus";

export type RayLook = "crown" | "fan" | "veil";
/** Everything the looks differ in; the lab may change it between frames. */
export interface LotusTune {
  /** Rays: lean from the flower's axis (rad, first and last), length and width at the end (m), strength. */
  lean0:number; lean1:number; rayLength:number; rayWidth:number; rays:number;
  halo:number; heart:number; silk:number; motes:number; pool:number; petal:number; shards:number;
  /** Drifting ice: orbit radius (first, last, m) and height span (m). */
  orbit0:number; orbit1:number; rise0:number; rise1:number;
}
export const LOOKS:Record<RayLook,LotusTune>={
  crown:{lean0:.08,lean1:.80,rayLength:8.6,rayWidth:1.0,rays:1,halo:1,heart:1,silk:1,motes:1,pool:1,petal:1,shards:1,orbit0:3.5,orbit1:5.9,rise0:-1.3,rise1:2.7},
  fan:{lean0:.75,lean1:1.38,rayLength:7.2,rayWidth:1.5,rays:1,halo:1.25,heart:1,silk:.7,motes:1,pool:1,petal:1,shards:1,orbit0:4.6,orbit1:6.3,rise0:-.7,rise1:1.1},
  veil:{lean0:.25,lean1:.95,rayLength:5.2,rayWidth:2.1,rays:.6,halo:.8,heart:1,silk:1.6,motes:1.3,pool:1,petal:1,shards:1,orbit0:3.2,orbit1:5.4,rise0:-1.6,rise1:3.8},
};

const FLOWERS=4, STEPS=16, STEP=.04;
const RAYS=7, SHARDS=7, MOTES=46, STAMENS=24, SILKS=3, SHEATHS=3;

/** Tileable grain: R fbm, G ridged fbm (filaments), B fine fbm. Built once per cast owner. */
function grain(size=256) {
  const perm=new Uint8Array(512);
  let s=4711;
  const order=Array.from({length:256},(_,i)=>i);
  for(let i=255;i>0;i--) { s=s*16807%2147483647; const j=s%(i+1); [order[i],order[j]]=[order[j]!,order[i]!]; }
  for(let i=0;i<512;i++) perm[i]=order[i&255]!;
  const grad=(h:number,x:number,y:number)=>{ const a=h/256*tau; return Math.cos(a)*x+Math.sin(a)*y; };
  const smooth=(t:number)=>t*t*t*(t*(t*6-15)+10);
  const perlin=(x:number,y:number,n:number,seed:number)=>{
    const xi=Math.floor(x),yi=Math.floor(y),u=x-xi,v=y-yi;
    const at=(i:number,j:number)=>perm[perm[(i%n+seed)&255]!+j%n]!;
    const a=grad(at(xi,yi),u,v),b=grad(at(xi+1,yi),u-1,v),c=grad(at(xi,yi+1),u,v-1),d=grad(at(xi+1,yi+1),u-1,v-1);
    const p=smooth(u),q=smooth(v),l=a+(b-a)*p,m=c+(d-c)*p;
    return (l+(m-l)*q)*1.45;
  };
  const px=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const u=x/size,v=y/size;
    let fbm=0,ridge=0,fine=0,a=.5;
    for(let o=0,n=4;o<5;o++,n*=2,a*=.52) {
      fbm+=a*perlin(u*n,v*n,n,o*31);
      ridge+=a*(1-Math.abs(perlin(u*n,v*n,n,90+o*17))*2.1);
      if(o>1) fine+=a*3*perlin(u*n*2,v*n*2,n*2,160+o*13);
    }
    const i=4*(y*size+x), put=(k:number,w:number)=>{px[i+k]=Math.max(0,Math.min(255,Math.round(w*255)));};
    put(0,.5+fbm*.82); put(1,Math.max(0,ridge/.95)**1.7); put(2,.5+fine*.7); put(3,1);
  }
  const map=new T.DataTexture(px,size,size,T.RGBAFormat);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter; map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true; map.anisotropy=4; map.needsUpdate=true;
  return map;
}

/** Cold heat: night, deep blue, azure, ice, white. Nothing but the heart passes 0.9. */
export const RAMP=/* glsl */`
  vec3 ramp(float h){
    h=clamp(h,0.,1.)*4.;
    vec3 c=mix(vec3(.004,.012,.05),vec3(.010,.095,.37),clamp(h,0.,1.));
    c=mix(c,vec3(.045,.40,.80),clamp(h-1.,0.,1.));
    c=mix(c,vec3(.32,.65,.90),clamp(h-2.,0.,1.));
    return mix(c,vec3(.78,.86,.90),clamp(h-3.,0.,1.));
  }`;
/** Where flower f's heart was `lag` seconds ago (xyz, w = its scale), and the way it came. */
const TRACK=/* glsl */`
  uniform vec4 uTrack[${FLOWERS*STEPS}];
  uniform vec4 uAxis[${FLOWERS}];   // up axis, w = turn
  uniform vec4 uState[${FLOWERS}];  // open, light, shot pulse, seed
  uniform float uTime,uDive,uLive;
  vec4 heart(int f,float lag){
    float k=clamp(lag/${STEP.toFixed(3)},0.,${(STEPS-1.001).toFixed(3)});
    int a=int(k);
    return mix(uTrack[f*${STEPS}+a],uTrack[f*${STEPS}+a+1],fract(k));
  }
  vec3 wake(int f){
    vec3 d=heart(f,.12).xyz-heart(f,0.).xyz;
    return d/max(length(d),.02);
  }
  float speed(int f){ return length(heart(f,.12).xyz-heart(f,0.).xyz)/.12; }
  mat3 frame(vec3 up){
    vec3 x=normalize(cross(up,vec3(0.,0.,1.)));
    return mat3(x,up,cross(x,up));
  }
  float rnd(float n){ return fract(sin(n*91.3458)*47453.5453); }`;

type Uniforms=Record<string,T.IUniform>;

/** A strip of `n` cells: x along (0–1), y across (−1–1). */
function strip(n:number) {
  const g=new T.InstancedBufferGeometry(),xyz:number[]=[],faces:number[]=[];
  for(let i=0;i<=n;i++) {
    xyz.push(i/n,-1,0,i/n,1,0);
    if(i) { const k=i*2; faces.push(k-2,k-1,k,k,k-1,k+1); }
  }
  g.setAttribute("position",new T.Float32BufferAttribute(xyz,3)); g.setIndex(faces);
  return g;
}
function card() {
  const g=new T.InstancedBufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3)); g.setIndex([0,1,2,0,2,3]);
  return g;
}
/** Filament along +y (0–1) that swells into a drop at its end; x, z are the radius profile. */
function stamen() {
  const g=new T.InstancedBufferGeometry(),xyz:number[]=[],faces:number[]=[],n=14,m=6;
  for(let i=0;i<=n;i++) {
    const u=i/n, bead=Math.max(0,1-((u-.88)/.12)**2);
    const r=i===n?0:.030*(1-.45*u)+.092*Math.sqrt(bead);
    for(let j=0;j<=m;j++) {
      const a=j*tau/m;
      xyz.push(Math.cos(a)*r,u,Math.sin(a)*r);
      if(i<n&&j<m) { const k=i*(m+1)+j; faces.push(k,k+m+1,k+1,k+1,k+m+1,k+m+2); }
    }
  }
  g.setAttribute("position",new T.Float32BufferAttribute(xyz,3)); g.setIndex(faces);
  return g;
}
/** Long six-sided crystal, points unequal, sides uneven: no two faces alike. */
function crystal() {
  const g=new T.InstancedBufferGeometry(),xyz:number[]=[],m=6;
  const ring=(y:number,r:number)=>Array.from({length:m},(_,j)=>{
    const a=j*tau/m, w=r*(1+.24*Math.sin(j*2.7));
    return [Math.cos(a)*w,y+.06*Math.sin(j*4.1),Math.sin(a)*w*.72];
  });
  const low=ring(-.32,.17), high=ring(.38,.21), tip=[.02,1,0], tail=[-.02,-.78,.01];
  for(let j=0;j<m;j++) {
    const k=(j+1)%m;
    xyz.push(...tail,...low[k]!,...low[j]!, ...low[j]!,...low[k]!,...high[k]!, ...low[j]!,...high[k]!,...high[j]!, ...high[j]!,...high[k]!,...tip);
  }
  g.setAttribute("position",new T.Float32BufferAttribute(xyz,3)); g.computeVertexNormals();
  return g;
}

/** Petals of living ice. The heart lights them: faces turned to it take the light, faces turned away let it through in
 * deep blue, thin rims carry the most. Light runs out along the veins; a shot sends one bright front from root to tip.
 * tone.z = phase + 16·tier (0–2 petals, 3 inner bud, 4 folded leaves); tier 5 keeps v13's enamel (the burst). */
function petals(enamel:T.ShaderMaterial,shared:Uniforms,uniforms:Uniforms) {
  const old=enamel.fragmentShader;
  const mat=new T.ShaderMaterial({
    uniforms:{...enamel.uniforms,...shared,...uniforms},
    transparent:true,side:T.DoubleSide,depthWrite:true,
    vertexShader:enamel.vertexShader.replace("varying vec3 N;","varying vec3 N,vW,vN;").replace("vTone=tone;",`
      vTone=tone; vec4 world=modelMatrix*instanceMatrix*vec4(position,1.); vW=world.xyz;
      vN=mat3(modelMatrix)*mat3(instanceMatrix)*normal;`),
    fragmentShader:old.replace("void main(){",RAMP+`
      uniform sampler2D uGrain;
      uniform vec3 uCore,uUp;
      uniform float uTime,uLight,uFront,uShot,uBurst,uOpen;
      varying vec3 vW,vN;
      vec3 living(float u,float v,float tier,float ph,out float tear){
        float s=2.*v-1., side=abs(s), t=uTime;
        vec3 view=normalize(cameraPosition-vW), n=normalize(vN+vec3(1e-5));
        if(dot(n,view)<0.) n=-n;
        vec3 to=uCore-vW; float d=length(to); to/=max(d,.001);
        float rise=dot(vW-uCore,uUp);
        // Light through ice: the wall is thick along the keel and near the root, thin at the rim and the tip.
        float thick=(1.-side*side)*(1.-.62*u);
        float w=texture2D(uGrain,vec2(u*.42+ph*.13,v*.5+ph*.31)).r-.5;
        float lit=dot(n,to), near=1./(1.+d*d*.17);
        float face=pow(clamp(lit*.8+.2,0.,1.),1.3), through=pow(clamp(.35-lit,0.,1.),.7)*(1.-.72*thick);
        // Filaments stream from the root to the tip, slower in the keel.
        float f1=texture2D(uGrain,vec2(v*.52+w*.34+ph*.21,u*.36-t*.13+ph*.17)).g;
        float f2=texture2D(uGrain,vec2(v*1.25-w*.5+ph*.11,u*.8-t*.27)).g;
        float flow=f1*.62+f2*.38;
        // Nine veins fan out from the root and close at the tip.
        float lane=(s+w*.22*u)*4.5, cell=abs(fract(lane)-.5)*2.;
        float vein=smoothstep(.80-.9*fwidth(lane),.985,cell)*smoothstep(.02,.2,u)*(1.-smoothstep(.72,1.,u))*(1.-.5*side);
        float run=texture2D(uGrain,vec2(u*.5-t*.24+ph*.37,floor(lane+.5)*.137+ph*.2)).r;
        run=smoothstep(.44,.72,run);
        float keel=exp(-s*s*340.)*(1.-.55*u);
        float rim=smoothstep(.90,.985,side)*smoothstep(.04,.3,u)+smoothstep(.955,.995,u);
        float rimRun=smoothstep(.36,.66,texture2D(uGrain,vec2(u*.33-t*.17+ph*.7,s*.05+ph*.4)).r);
        // One front per shot, from the heart outwards.
        float ring=(d-uFront*15.)/1.15, front=exp(-ring*ring)*uShot;
        float power=uLight*(1.+.30*front);
        float heat=.075+.05*u+.05*clamp(rise*.25,-.5,1.);
        heat+=power*near*(.95*face+.70*through);
        heat+=(flow-.40)*(.46+.62*power*near+.16*u);
        heat+=vein*(.05+.30*run*power)+keel*(.10+.24*run);
        heat+=.30*front*(.35+.65*flow)+.10*rim+.42*rim*rimRun*(.45+.55*power);
        // Upper tiers shade the roots below them; folded leaves stay in the dark.
        heat*=mix(1.,.62+.38*smoothstep(.12,.5,u),step(tier,1.5));
        heat-=.10*step(3.5,tier);
        // A soft shoulder: the brightest ice keeps its grain instead of going white.
        heat=heat<.58?heat:.58+.36*(1.-exp(-(heat-.58)/.42));
        vec3 r=reflect(-view,n);
        float spec=pow(max(dot(r,normalize(vec3(-.42,.82,.36))),0.),26.)+.55*pow(max(dot(r,normalize(vec3(.66,.42,-.5))),0.),38.);
        float fres=pow(max(0.,1.-max(dot(n,view),0.)),3.);
        vec3 c=ramp(heat);
        // Frost facets catch the light one by one as the flower turns.
        vec3 facet=texture2D(ice,vec2(u*.9+ph*.17,v*.55+ph*.31)).rgb;
        float spark=smoothstep(.55,.95,facet.r)*pow(max(0.,sin(dot(vW,vec3(2.1,1.3,1.7))+facet.g*21.+t*1.6)),10.);
        c+=vec3(.10,.42,.66)*fres*(.14+.36*power)+vec3(.72,.82,.90)*(spec*(.18+.60*smoothstep(.35,.7,f2))+.55*spark);
        c+=vec3(.02,.10,.20)*facet.r*facet.r*(.4+power*near*2.);
        // A breath of violet where the light is weakest keeps the blues apart.
        c+=vec3(.030,.012,.075)*(1.-smoothstep(.05,.4,heat));
        tear=texture2D(uGrain,vec2(v*.8+ph,u*.9)).r;
        return min(vec3(.9),c);
      }
      void main(){
        float tier=floor(vTone.z/16.+.001), ph=vTone.z-tier*16.;`)
      .replace("vTone.z);","ph);").replace(".08*vTone.z",".08*ph")
      .replace("gl_FragColor=vec4(min(vec3(.9),col),vTone.y);",`
        vec3 shown=min(vec3(.9),col);
        float burst=max(uBurst,step(4.5,tier));
        if(burst<.999){ float tear; shown=mix(living(u,v,tier,ph,tear),shown,burst); }
        gl_FragColor=vec4(shown,vTone.y);`),
  });
  mat.forceSinglePass=true;
  return mat;
}

/** Built by the cast when it is given `lotusLight()`. */
export class LotusLight {
  readonly tune:LotusTune;
  readonly draws=9;
  /** Also read by the small lotuses. */
  readonly noise=grain();
  private readonly group=new T.Group();
  private readonly shared:Uniforms;
  private readonly petal:Uniforms[]=[];
  private readonly track=Array.from({length:FLOWERS*STEPS},()=>new T.Vector4());
  private readonly axis=Array.from({length:FLOWERS},()=>new T.Vector4(0,1,0,0));
  private readonly state=Array.from({length:FLOWERS},()=>new T.Vector4());
  private readonly meshes:T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>[]=[];
  private shots:number[][]=[[],[],[],[]];
  private readonly up=new T.Vector3();
  private readonly home=new T.Vector3();
  constructor(private readonly art:WinterArt,root:T.Object3D,look:RayLook,public reduced:boolean) {
    this.tune={...LOOKS[look]};
    this.shared={uGrain:{value:this.noise},uTrack:{value:this.track},uAxis:{value:this.axis},uState:{value:this.state},
      uTime:{value:0},uDive:{value:0},uLive:{value:0},uStar:{value:art.maps.star},uGain:{value:1}};
    this.group.name="lotus-light"; this.group.visible=false; root.add(this.group);
    this.pool(); this.halo(); this.ice(petalShape(12,12),0,5); this.ice(crystal(),1,SHARDS-1);
    this.stamens(); this.rays(); this.silk(); this.glow(); this.dust();
  }

  /** The flower's own petals, one material per flower. */
  material(index:number,enamel:T.ShaderMaterial) {
    const own:Uniforms={uCore:{value:new T.Vector3()},uUp:{value:new T.Vector3(0,1,0)},uLight:{value:0},uFront:{value:9},uShot:{value:0},uBurst:{value:0},uOpen:{value:0}};
    this.petal[index]=own;
    const mat=petals(enamel,{uGrain:this.shared.uGrain!,uTime:this.shared.uTime!},own);
    enamel.dispose();
    return mat;
  }

  private add(geometry:T.InstancedBufferGeometry,n:number,data:(i:number)=>number[],order:number,vertexShader:string,fragmentShader:string,
    extra:Uniforms={},solid=false) {
    const a=new Float32Array(n*4);
    for(let i=0;i<n;i++) a.set(data(i),i*4);
    geometry.setAttribute("seat",new T.InstancedBufferAttribute(a,4)); geometry.instanceCount=n;
    const mat=new T.ShaderMaterial({uniforms:{...this.shared,...extra},transparent:true,depthWrite:solid,toneMapped:false,side:T.DoubleSide,
      blending:solid?T.NormalBlending:T.AdditiveBlending,vertexShader:"attribute vec4 seat;\n"+TRACK+vertexShader,fragmentShader:RAMP+fragmentShader});
    mat.forceSinglePass=true;
    const m=new T.Mesh(geometry,mat);
    m.frustumCulled=false; m.renderOrder=order; this.group.add(m); this.meshes.push(m);
    return mat.uniforms;
  }
  private readonly dials:[T.IUniform,keyof LotusTune][]=[];
  private dial(key:keyof LotusTune) { const u:T.IUniform={value:0}; this.dials.push([u,key]); return u; }

  /** Light through the petals on the ground: a slow ten-fold shadow of the flower and torn caustic threads, no rim. */
  private pool() {
    this.add(card(),FLOWERS,i=>[i,0,0,0],3,`
      varying vec2 vP; varying vec4 vS;
      void main(){
        int f=int(seat.x); vec4 h=heart(f,.05*uDive); vS=uState[f];
        vP=position.xy; float r=mix(8.,8.8,uDive)*(.45+.55*vS.x);
        vS.w=uAxis[f].w;
        gl_Position=projectionMatrix*viewMatrix*vec4(h.x+vP.x*r,.066,h.z+vP.y*r,1.);
      }`,`
      uniform sampler2D uGrain; uniform float uTime,uLive,uDive,uPower; varying vec2 vP; varying vec4 vS;
      void main(){
        float r=length(vP); if(r>1.) discard;
        float w=texture2D(uGrain,vP*.21+uTime*.013).r-.5;
        float a=atan(vP.x,vP.y)-vS.w+w*.28;
        // Light that came through two tiers of petals: soft leaves, blurred by the height, never meeting in a point.
        float l1=abs(fract(a*1.59155)-.5), l2=abs(fract(a*1.27324+.27)-.5);
        float leaf=smoothstep(.46,.10,l1+1.35*abs(r-.58)+.10*w)+.75*smoothstep(.50,.14,l2+2.2*abs(r-.31)+.10*w);
        // Caustics: bright where two drifting swells meet, one continuous net.
        float c1=texture2D(uGrain,vP*.46+vec2(uTime*.021,w*.2)).r, c2=texture2D(uGrain,vP.yx*.39-vec2(uTime*.018,.3)).r;
        float web=pow(max(0.,1.-abs(c1-c2)*2.9),2.6);
        float soft=exp(-r*r*3.)*smoothstep(1.,.5,r);
        float a1=soft*(.20+.40*leaf+.22*web*(.25+leaf))*vS.x*uLive*uPower*(.70*vS.y+.5*vS.z)*(1.-.30*uDive);
        gl_FragColor=vec4(min(vec3(.75),mix(vec3(.030,.17,.62),vec3(.20,.58,.92),clamp(.45*web+.2*leaf,0.,1.))*a1),1.);
      }`,{uPower:this.dial("pool")});
  }

  /** Soft light behind the flower: an uneven corona of frost, stretched back in the dive. */
  private halo() {
    this.add(card(),FLOWERS,i=>[i,0,0,0],8,`
      varying vec2 vP; varying vec4 vS; varying float vF;
      void main(){
        int f=int(seat.x); vec4 h=heart(f,.03*uDive); vS=uState[f]; vP=position.xy; vF=seat.x;
        vec3 X=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),Y=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]),Z=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
        float r=7.4*(.35+.65*vS.x);
        vec3 p=h.xyz+(X*vP.x+Y*vP.y)*r-Z*3.4+vec3(0.,.4,0.);
        vec3 back=wake(f); vec2 b=vec2(dot(back,X),dot(back,Y));
        float along=max(0.,dot(vP,b)/max(length(b),.01));
        p+=back*along*min(speed(f)*.22,6.)*uDive;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,`
      uniform sampler2D uGrain; uniform float uTime,uLive,uPower; varying vec2 vP; varying vec4 vS; varying float vF;
      void main(){
        float r=length(vP); if(r>1.) discard;
        float a=atan(vP.x,vP.y)/6.28318;
        float w=texture2D(uGrain,vec2(a*2.+vF*.3,r*.22-uTime*.03)).r-.5;
        float n=texture2D(uGrain,vec2(a*3.+vF*.37+w*.16,r*.30-uTime*.045)).g;
        float m=texture2D(uGrain,vec2(a*7.+vF*.11,r*.12-uTime*.03)).r;
        float reach=.62+.55*w+.20*(m-.5);
        float body=exp(-r*r*5.5), wisp=n*n*smoothstep(reach+.30,reach-.28,r)*smoothstep(.10,.42,r);
        float g=(body*.52+wisp*1.05)*smoothstep(1.,.72,r)*(.6*vS.y+.45*vS.z)*vS.x*uLive*uPower;
        vec3 c=mix(vec3(.030,.15,.60),vec3(.13,.50,.92),clamp(body+wisp*.7,0.,1.));
        gl_FragColor=vec4(min(vec3(.8),c*g),1.);
      }`,{uPower:this.dial("halo")});
  }

  /** Loose ice around the flower: petal flakes (kind 0) and crystals (kind 1), each on its own slow round. */
  private ice(geometry:T.BufferGeometry,kind:number,n:number) {
    const g=geometry instanceof T.InstancedBufferGeometry?geometry:new T.InstancedBufferGeometry().copy(geometry as T.InstancedBufferGeometry);
    this.add(g,FLOWERS*n,i=>[i%FLOWERS,(Math.floor(i/FLOWERS)+.5)/n,(i*.618034+kind*.37)%1,(i*.754878+kind*.21)%1],9,`
      uniform vec4 uOrbit; uniform float uShow;
      varying vec3 vN,vW,vTo; varying vec4 vK;
      mat3 turn(vec3 e){ vec3 s=sin(e),c=cos(e);
        return mat3(c.y*c.z,c.y*s.z,-s.y, s.x*s.y*c.z-c.x*s.z,s.x*s.y*s.z+c.x*c.z,s.x*c.y, c.x*s.y*c.z+s.x*s.z,c.x*s.y*s.z-s.x*c.z,c.x*c.y); }
      void main(){
        int f=int(seat.x); vec4 S=uState[f]; float id=seat.y,q=seat.z,k=seat.w, t=uTime+S.w*3.;
        vec4 h=heart(f,(.03+.26*q)*uDive);
        float a=6.28318*(id+.13*q+seat.x*.21)+${kind===0?"":"2.4+"}t*(.13+.17*k);
        float R=mix(uOrbit.x,uOrbit.y,k)*(1.+.07*sin(t*.7+q*20.))*mix(.25,1.,S.x);
        // Each piece rides its own swell, a little behind the flower's.
        float y=mix(uOrbit.z,uOrbit.w,q)+(.30+.22*k)*sin(t*(1.1+.7*q)+k*21.)+.10*sin(t*2.7+q*33.);
        R*=1.-.45*uDive; y*=1.-.5*uDive;
        float grow=smoothstep(.12+.5*q,.45+.55*q,S.x)*uShow;
        float size=${kind===0?"mix(.62,1.45,k*k)":"mix(.42,1.25,q*q)"}*grow*uLive;
        vec3 e=vec3(t*(.31+.5*k)+q*9.,t*(.23+.37*q)+k*17.,t*.4*(k-.5)+q*5.);
        mat3 r=turn(e);
        vec3 c=h.xyz+frame(normalize(uAxis[f].xyz))*vec3(sin(a)*R,y,cos(a)*R);
        vec3 p=r*((position-${kind===0?"vec3(0.,.15,.5)":"vec3(0.)"})*size);
        // Pulled long by the dive.
        vec3 back=wake(f); p+=back*dot(p,back)*min(speed(f)*.05,1.7)*uDive;
        vW=c+p; vN=r*normal; vTo=heart(f,0.).xyz-vW; vK=vec4(q,k,S.y+.9*S.z,${kind===0?"uv.x":"position.y*.5+.5"});
        gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);
      }`,`
      uniform sampler2D uGrain; uniform float uTime,uDive; varying vec3 vN,vW,vTo; varying vec4 vK;
      void main(){
        vec3 v=normalize(cameraPosition-vW),n=normalize(vN+vec3(1e-5)); if(dot(n,v)<0.) n=-n;
        float d=length(vTo); vec3 to=vTo/max(d,.01); float lit=dot(n,to), near=1./(1.+d*d*.030);
        float grain=texture2D(uGrain,vW.xz*.31+vW.y*.27+vK.x*7.).g;
        float fres=pow(max(0.,1.-max(dot(n,v),0.)),2.2);
        float heat=.31+.10*uDive+vK.z*near*(.80*max(lit,0.)+.66*max(-lit,0.))+.62*(grain-.35)+.26*fres+.10*sin(uTime*1.7+vK.y*30.);
        vec3 r=reflect(-v,n);
        float spec=pow(max(dot(r,normalize(vec3(-.42,.82,.36))),0.),18.)+pow(max(dot(r,to),0.),14.)*near*vK.z;
        gl_FragColor=vec4(min(vec3(.62,.82,.90),ramp(heat)+vec3(.36,.60,.80)*spec*.55),1.);
      }`,{uOrbit:{value:this.orbit},uShow:this.dial("shards")},true);
  }
  private readonly orbit=new T.Vector4();

  /** The heart: a crown of glass stamens. Their drops are the only lights over 0.9. */
  private stamens() {
    this.add(stamen(),FLOWERS*STAMENS,i=>[i%FLOWERS,Math.floor(i/FLOWERS),(i*.618034)%1,(i*.754878)%1],9,`
      varying float vU; varying vec3 vN,vV; varying vec4 vK;
      void main(){
        int f=int(seat.x); vec4 S=uState[f]; vec4 h=heart(f,0.); float n=seat.y,q=seat.z,u=position.y;
        float a=n*2.39996+uAxis[f].w, ring=n/${STAMENS.toFixed(1)};
        float open=smoothstep(.35,1.,S.x);
        float len=mix(1.25,2.05,ring)*(.9+.2*q)*open;
        float lean=(.16+.62*ring)*open+.05*sin(uTime*1.3+n*1.7);
        mat3 F=frame(normalize(uAxis[f].xyz));
        vec3 dir=vec3(sin(a),0.,cos(a));
        // Bends outwards along its length, and the drops lag behind the flower.
        float bend=lean*(.55+.75*u);
        vec3 axis=normalize(vec3(0.,cos(bend),0.)+dir*sin(bend)), sidev=normalize(cross(axis,vec3(.01,1.,.02)+dir));
        vec3 p=dir*(.10+.24*ring)+axis*u*len, r=sidev*position.x+cross(axis,sidev)*position.z;
        p+=r*smoothstep(0.,.35,open); vU=u; vN=F*r; vK=vec4(q,S.y,S.z,S.w);
        vec3 w=h.xyz+F*p+(heart(f,.05*u).xyz-h.xyz)*u; vV=cameraPosition-w;
        gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
      }`,`
      uniform float uTime,uLive,uPower; varying float vU; varying vec3 vN,vV; varying vec4 vK;
      void main(){
        float bead=smoothstep(.76,.82,vU), f=max(dot(normalize(vN+vec3(1e-5)),normalize(vV)),0.);
        float beat=.72+.28*sin(uTime*1.9-vK.x*5.+vK.w);
        float lap=(fract(uTime*.45+vK.x)-vU)*5., run=exp(-lap*lap);
        vec3 stem=ramp(.34+.30*run+.25*vU);
        vec3 drop=mix(vec3(.30,.95,1.55),vec3(1.95,2.3,2.5),smoothstep(.35,.95,f))*(.42+.44*beat*vK.y+.45*vK.z)*uPower;
        gl_FragColor=vec4(mix(stem,min(drop,vec3(2.5)),bead)*uLive,uLive);
      }`,{uPower:this.dial("heart")},true);
  }

  /** Shafts of light from the heart, unequal, slowly turning, broken by drifting frost. */
  private rays() {
    this.add(strip(14),FLOWERS*RAYS,i=>[i%FLOWERS,(Math.floor(i/FLOWERS)+.5)/RAYS,(i*.618034+.11)%1,(i*.754878+.4)%1],12,`
      uniform vec4 uRay; varying vec2 vP; varying vec4 vK; varying float vL;
      void main(){
        int f=int(seat.x); vec4 S=uState[f]; vec4 h=heart(f,.02*uDive); float id=seat.y,q=seat.z,k=seat.w,u=position.x;
        float a=6.28318*(id+.09*(q-.5))+uTime*.11+S.w;
        float lean=mix(uRay.x,uRay.y,q)+.05*sin(uTime*.5+k*9.);
        vec3 dir=frame(normalize(uAxis[f].xyz))*vec3(sin(a)*sin(lean),cos(lean),cos(a)*sin(lean));
        dir=normalize(mix(dir,wake(f)+dir*.35,uDive*.86));
        float len=uRay.z*(.55+.62*k)*(.92+.08*sin(uTime*.8+q*12.))*smoothstep(.25,1.,S.x)*(1.+.16*S.z+.55*uDive);
        vec3 p=h.xyz+uAxis[f].xyz*.25+dir*(u*len+.25);
        vec3 sidev=normalize(cross(dir,cameraPosition-p)+vec3(1e-5,0.,0.));
        p+=sidev*position.y*(.16+uRay.w*u*(.6+.7*q));
        vP=vec2(u,position.y); vK=vec4(q,k,S.y+.75*S.z,id+seat.x*.31); vL=len;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,`
      uniform sampler2D uGrain; uniform float uTime,uLive,uPower,uDive; varying vec2 vP; varying vec4 vK; varying float vL;
      void main(){
        float u=vP.x,s=vP.y;
        // Fine inner shafts, then clouds of frost that hide parts of the length.
        float fine=texture2D(uGrain,vec2(s*.17+vK.w*3.1,u*.05+uTime*.012+vK.x)).r;
        fine=smoothstep(.30,.72,fine);
        float gap=texture2D(uGrain,vec2(u*vL*.075-uTime*.055+vK.y*5.,s*.12+vK.w)).r;
        gap=smoothstep(.33,.62,gap);
        float edge=exp(-s*s*3.4)*smoothstep(1.,.7,abs(s));
        float along=smoothstep(0.,.10,u)*pow(max(0.,1.-u),1.35);
        float g=edge*along*(.10+1.25*fine*fine)*(.16+.84*gap)*smoothstep(.02,.30,u)*vK.z*uLive*uPower;
        vec3 c=mix(vec3(.10,.44,.92),vec3(.66,.90,.95),pow(max(0.,1.-u),1.6)*fine);
        gl_FragColor=vec4(min(vec3(.85),c*g*2.0),1.);
      }`,{uRay:{value:this.ray},uPower:this.dial("rays")});
  }
  private readonly ray=new T.Vector4();

  /** Aurora silk: open arcs that wind round the flower and taper to nothing; in the dive they unroll behind it. The last
   * strips of each flower are the dive's sheath: the light the flower tears off along its path. */
  private silk() {
    const n=SILKS+SHEATHS;
    this.add(strip(56),FLOWERS*n,i=>{ const k=Math.floor(i/FLOWERS); return [i%FLOWERS,k<SILKS?k/SILKS:(k-SILKS)/SHEATHS,(i*.618034+.27)%1,k<SILKS?0:1]; },12,`
      uniform sampler2D uGrain; varying vec2 vP; varying vec4 vK; varying float vX,vFold,vThin;
      vec3 silkAt(int f,float u,float id,float q,float t,float open){
        float seed=uState[f].w, n=.30*sin(u*3.7+t*.31+q*9.)+.16*sin(u*7.3-t*.47+id*8.), m=.24*sin(u*4.9-t*.42+q*17.)+.12*sin(u*9.1+t*.6+id*5.);
        // Leaves the flower low and close, climbs and widens as it winds out.
        float a=6.28318*(id*1.02+float(f)*.17)+t*(.26+.07*q)-u*(1.75+.8*q);
        float R=(mix(3.0,6.3,u)+.70*sin(u*6.6-t*.8+q*11.)*u+1.0*n)*mix(.35,1.,open)*(1.-.45*uDive*u);
        float y=mix(-.9,1.1,id)+1.9*u*u+(.45+.55*u)*sin(u*5.6+t*.9+q*7.)+1.0*m;
        // Every ribbon winds in a plane of its own, so no two run side by side like grooves.
        vec3 lean=normalize(vec3(.55*sin(q*21.+seed),1.,.55*cos(q*21.+seed)));
        return heart(f,(.05+.42*clamp(u,0.,1.))*uDive).xyz+frame(normalize(uAxis[f].xyz))*frame(lean)*vec3(sin(a)*R,y,cos(a)*R);
      }
      void main(){
        vFold=0.; vThin=1.; int f=int(seat.x); vec4 S=uState[f]; float id=seat.y,q=seat.z,u=position.x,t=uTime+S.w*2.;
        vP=vec2(u,position.y); vK=vec4(id,q,S.y+.6*S.z,seat.w);
        vec3 p,sidev; float width;
        if(seat.w<.5){
          p=silkAt(f,u,id,q,t,S.x);
          vec3 along=silkAt(f,u+.012,id,q,t,S.x)-silkAt(f,u-.012,id,q,t,S.x);
          vec3 toCam=normalize(cameraPosition-p), across=cross(normalize(along+vec3(0.,1e-5,0.)),toCam);
          // Where it runs at the camera it narrows and dims instead of twisting over itself.
          float open=smoothstep(.34,.74,length(across));
          // Faces the camera, then folds away and back like cloth; it never turns edge-on, so it never thins to a wire.
          float tw=u*6.1-t*.7+q*6.;
          sidev=across/max(length(across),.05)*(.72+.28*cos(tw))+toCam*.8*sin(tw);
          width=(.85+.60*q)*pow(max(0.,sin(3.14159*u)),.9)*smoothstep(.3,1.,S.x)*(.12+.88*open); vThin=open*open;
          vFold=pow(max(0.,.5+.5*sin(tw+position.y*1.9)),2.);
          vX=u*7.;
        }else{
          float lag=.52*u; vec4 h=heart(f,lag),ahead=heart(f,max(0.,lag-.05)),behind=heart(f,lag+.05);
          vec3 dir=normalize(behind.xyz-ahead.xyz+vec3(0.,1e-4,0.));
          sidev=normalize(cross(dir,cameraPosition-h.xyz)+vec3(1e-5,0.,0.));
          float n=texture2D(uGrain,vec2(u*.4-t*.5+q,id*.6)).r-.5;
          float off=(id-.333)*3.;
          p=h.xyz+sidev*(off*(1.55-.8*u)+n*1.7*u)+vec3(0.,(.5+n)*u,0.);
          width=(1.75-.35*abs(off))*pow(max(0.,1.-u),.8)*smoothstep(0.,.1,u)*smoothstep(.06,.5,uDive);
          vX=u*speed(f)*.52;
        }
        p+=sidev*position.y*width;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,`
      uniform sampler2D uGrain; uniform float uTime,uLive,uPower,uDive; varying vec2 vP; varying vec4 vK; varying float vX,vFold,vThin;
      void main(){
        float u=vP.x,s=vP.y,g; vec3 c;
        if(vK.w<.5){
          float w=texture2D(uGrain,vec2(vX*.05-uTime*.03+vK.y,s*.10+vK.x)).r-.5, y=s+w*.8;
          // A soft sheet lit along its folds, with a few long wefts of light that part and meet.
          float t1=texture2D(uGrain,vec2(vX*.034-uTime*.05+vK.y*3.,y*.24+vK.x)).g, t2=texture2D(uGrain,vec2(vX*.052-uTime*.09+vK.x,y*.52+w*.5+vK.y)).g;
          float thread=t1*.6+t2*.4, body=exp(-s*s*2.6)*smoothstep(1.,.6,abs(s));
          float tear=smoothstep(.22,.60,texture2D(uGrain,vec2(vX*.07+vK.y*2.-uTime*.02,s*.12+vK.x)).r+.12*body);
          g=body*(.10+.34*vFold+1.15*thread*thread*(.35+.9*vFold))*tear*smoothstep(0.,.28,u)*smoothstep(1.,.62,u)*(.66+.55*vK.z)*vThin;
          c=mix(vec3(.07,.33,.92),vec3(.34,.82,.92),clamp(thread*.9+.35*vFold,0.,1.)); c=mix(c,vec3(.36,.36,.92),.42*smoothstep(.45,1.,u));
        }else{
          float w=texture2D(uGrain,vec2(vX*.05-uTime*1.4+vK.y,s*.2+vK.x)).r-.5;
          float n1=texture2D(uGrain,vec2(vX*.030-uTime*1.5+vK.x,s*.40+w*.35+vK.y)).g,n2=texture2D(uGrain,vec2(vX*.062-uTime*2.4,s*.85+w*.5+vK.x)).g;
          float fil=n1*.6+n2*.4, e=.18+.62*u;
          float cut=smoothstep(e-.12,e+.16,fil*.8+.35*(1.-abs(s)));
          g=exp(-s*s*2.2)*cut*(.10+1.25*fil*fil)*pow(max(0.,1.-u),1.3)*uDive*1.05;
          c=ramp(.42+.52*fil*(1.-.6*u));
        }
        gl_FragColor=vec4(min(vec3(.85),c*g*uLive*uPower),1.);
      }`,{uPower:this.dial("silk")});
  }

  /** Light in front of the heart, small enough to leave every petal readable; a hair-thin flare on a shot only. */
  private glow() {
    this.add(card(),FLOWERS*2,i=>[i%FLOWERS,Math.floor(i/FLOWERS),0,0],14,`
      varying vec2 vP; varying vec4 vS; varying float vKind;
      void main(){
        int f=int(seat.x); vec4 h=heart(f,0.); vS=uState[f]; vP=position.xy; vKind=seat.y;
        vec3 X=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),Y=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]),Z=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
        vec2 r=seat.y<.5?vec2(2.7):vec2(4.6*vS.z+.01,.20);
        vec3 p=h.xyz+uAxis[f].xyz*1.05+(X*vP.x*r.x+Y*vP.y*r.y)*(.4+.6*vS.x)+Z*1.2;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,`
      uniform float uLive,uPower,uTime; uniform sampler2D uGrain; varying vec2 vP; varying vec4 vS; varying float vKind;
      void main(){
        float g; vec3 c;
        if(vKind<.5){
          float r=length(vP); if(r>1.) discard;
          float n=texture2D(uGrain,vP*.23+uTime*.02).r;
          g=(exp(-r*r*17.)*.22+exp(-r*r*4.)*.13*(.5+n))*smoothstep(1.,.6,r)*(.62*vS.y+.30*vS.z);
          c=mix(vec3(.10,.48,.88),vec3(.80,.92,.95),exp(-r*r*16.));
        }else{
          g=exp(-vP.y*vP.y*9.)*pow(max(0.,1.-abs(vP.x)),2.2)*vS.z*.75; c=vec3(.52,.82,.95);
        }
        gl_FragColor=vec4(min(vec3(.9),c*g*uLive*uPower),1.);
      }`,{uPower:this.dial("heart")});
  }

  /** Motes well up from the heart, wind round the flower and go out; one in six opens as a small star. */
  private dust() {
    this.add(card(),FLOWERS*MOTES,i=>[i%FLOWERS,(Math.floor(i/FLOWERS)+.5)/MOTES,(i*.618034)%1,(i*.754878+.13)%1],13,`
      uniform float uGain; varying vec2 vP; varying vec4 vK;
      void main(){
        int f=int(seat.x); vec4 S=uState[f]; float id=seat.y,q=seat.z,k=seat.w;
        float rate=mix(.24,.40,q), life=fract(uTime*rate+id*7.31+k), age=life/rate;
        vec4 h=heart(f,min(age,.02+.55*life*(.5+q)));
        float a=6.28318*k+life*(2.2+1.6*q)+S.w, R=mix(.30,1.,sqrt(life))*mix(.9,4.3,q*q+.15*k);
        vec3 l=vec3(sin(a)*R+.22*sin(age*2.1+q*30.),.55+life*mix(2.6,5.2,k)+.16*sin(age*1.7+k*20.),cos(a)*R);
        vec3 p=h.xyz+frame(normalize(uAxis[f].xyz))*l;
        float star=step(.84,fract(id*13.7+q)), shine=.5+.5*sin(uTime*(3.+4.*q)+k*40.);
        float w=mix(mix(.055,.15,k*k),.34*(.55+.75*shine),star)*smoothstep(0.,.12,life)*(1.-smoothstep(.62,1.,life));
        float keep=step(fract(id*5.3+k),uGain);
        vec4 v=viewMatrix*vec4(p,1.); v.xy+=position.xy*w*keep*smoothstep(.2,.7,S.x);
        vP=position.xy; vK=vec4(star,shine,q,S.y+.5*S.z);
        gl_Position=projectionMatrix*v;
      }`,`
      uniform sampler2D uStar; uniform float uLive,uPower; varying vec2 vP; varying vec4 vK;
      void main(){
        float r=dot(vP,vP); float g=vK.x>.5?texture2D(uStar,vP*.5+.5).a:exp(-r*7.)*(1.-smoothstep(.6,1.,r));
        vec3 c=mix(vec3(.22,.68,.95),vec3(.86,.95,.95),vK.x>.5?.7:exp(-r*14.)*.8);
        gl_FragColor=vec4(min(vec3(.9),c*g*(.45+.5*vK.y)*(.6+.5*vK.w)*uLive*uPower),1.);
      }`,{uPower:this.dial("motes")});
  }

  /** Starts of each flower's shots (s from the cast), and of the last run-up. */
  prepare(shots:readonly {flower:number;start:number}[],runUp:number) {
    this.shots=Array.from({length:FLOWERS},(_,f)=>[...shots.filter(s=>s.flower===f).map(s=>s.start),runUp].sort((a,b)=>a-b));
  }
  private last(f:number,t:number) {
    let at=-9;
    for(const s of this.shots[f]!) if(s<=t) at=s;
    return t-at;
  }
  /** v14's hover over v13's frame: a slow swell of ±0.36 m, a lean that follows it, a dip under each shot. */
  float(pivot:T.Object3D,f:number,t:number,fall:number,seed:number,open:number) {
    const calm=this.reduced?.5:1, k=(1-fall)*open, p=t*1.95+f*1.73;
    const age=this.last(f,t), dip=age<1.2?.26*Math.min(1,age/.07)*Math.exp(-age*4.6)*calm:0;
    pivot.position.y+=(-.21*Math.sin(t*3+seed)+calm*(.33*Math.sin(p)+.055*Math.sin(p*2.3+1)))*k-dip*k;
    pivot.position.x+=.16*Math.sin(p*.61+f)*k*calm;
    pivot.rotation.x+=(.075*Math.cos(p+.6)+.10*dip)*k*calm; pivot.rotation.z+=.070*Math.sin(p*.77+f*2)*k*calm;
  }

  update(t:number,flowers:readonly Lotus[],start:number,hit:number) {
    const age=t-hit, live=fade(age,.0,.13), u=sat((t-start)/(hit-start));
    this.group.visible=live>.001;
    const s=this.shared, dive=ease((u-.30)/.55);
    s.uTime!.value=t; s.uDive!.value=dive; s.uLive!.value=live; s.uGain!.value=this.reduced?.55:1;
    const {tune}=this;
    for(const [d,key] of this.dials) d.value=tune[key];
    this.ray.set(tune.lean0,tune.lean1,tune.rayLength,tune.rayWidth); this.orbit.set(tune.orbit0,tune.orbit1,tune.rise0,tune.rise1);
    // The layers are drawn in world space; the cast's root is only ever moved.
    this.group.getWorldPosition(this.home);
    const {home}=this;
    for(let f=0;f<flowers.length;f++) {
      const flower=flowers[f]!, own=this.petal[f]!;
      for(let k=STEPS-1;k>=0;k--) {
        const b=flower.where(Math.max(0,t-k*STEP));
        this.track[f*STEPS+k]!.set(b.position.x+home.x,b.position.y+home.y,b.position.z+home.z,b.scale.x);
        if(!k) this.up.set(0,1,0).applyQuaternion(b.quaternion);
      }
      const open=flower.opening(t), shot=this.last(f,t), calm=this.reduced?.4:1;
      const pulse=(shot<2?Math.min(1,shot/.034+.25)*Math.exp(-shot*5.2):0)*calm;
      const breath=1+(this.reduced?.05:.13)*Math.sin(t*1.95+f*1.73-.5);
      const light=(.35+.65*open)*breath*(1+.30*pulse+.60*dive);
      this.axis[f]!.set(this.up.x,this.up.y,this.up.z,flower.seed+t*.34);
      this.state[f]!.set(open,light,pulse*(1-dive),f*1.71+.4);
      const c=this.track[f*STEPS]!;
      (own.uCore!.value as T.Vector3).set(c.x,c.y,c.z).addScaledVector(this.up,.72);
      (own.uUp!.value as T.Vector3).copy(this.up);
      own.uLight!.value=light*tune.petal; own.uFront!.value=Math.min(shot,3); own.uShot!.value=calm*fade(shot,.12,.62); own.uBurst!.value=ease(age/.1);
    }
  }
  clear() { this.group.visible=false; }
  dispose() {
    this.noise.dispose(); this.group.removeFromParent();
    for(const m of this.meshes) { m.geometry.dispose(); m.material.dispose(); }
  }
}
/** The switch: `new IceMeteorCast(…, assets, lotusLight("crown"))`. */
export type LotusLightFactory=(art:WinterArt,root:T.Object3D,reduced:boolean)=>LotusLight;
export const lotusLight=(look:RayLook="crown"):LotusLightFactory=>(art,root,reduced)=>new LotusLight(art,root,look,reduced);
