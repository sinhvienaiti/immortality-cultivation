// Source: captures/tu-tien/fire-sea-r10/r10-src/fire-sea-sun.ts sha256 1954c0692880 @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** The molten sun of Phan Thien Hoa Hai, round 6 (24/12/2026; owner: "kết hợp nhiều thứ như mặt đất, các thứ xung quanh, lửa rực cháy bừng to
 * hơn"). A heart of white-gold melt with crust islands of every size that crack, melt and sink; one volume of real fire round it: a crown two to
 * three times its height, thick arcs that leap off it, six rivers of flame that pour in over the court, the wall of fire of each beat, black
 * smoke between the tongues. A few rough boulders circle, melt and are swallowed. No tiles, no wire loops, no lightning, nothing to the hero. */
import { fireFolds, SplitVolume } from "../split-volume";
import * as THREE from "three";
import { gameModels } from "../../../game-assets";
import { volumeNoise } from "../../volume-noise";
import { clamp, ease, hash } from "../light-skill-kit";
import type { Flares } from "../sword-guard-v17-kit";

/** Black smoke, deep red, red, orange, gold, white gold: every step of the heat has its place in the picture. */
export const HEAT = /* glsl */ `
  vec3 fire(float h) {
    vec3 c=mix(vec3(.0035,.0025,.0025),vec3(.13,.004,.001),smoothstep(.06,.30,h));
    c=mix(c,vec3(.74,.020,.001),smoothstep(.26,.48,h));
    c=mix(c,vec3(1.42,.145,.003),smoothstep(.45,.67,h));
    c=mix(c,vec3(1.84,.50,.010),smoothstep(.64,.86,h));
    c=mix(c,vec3(2.25,1.16,.075),smoothstep(.85,1.06,h));
    return mix(c,vec3(3.5,2.55,1.25),smoothstep(1.05,1.34,h));
  }
`;
const common = /* glsl */ `
  precision highp sampler3D;
  uniform sampler3D grain;
  uniform vec3 centre, look, hero;
  uniform float R, age, seed, stretch, rush; // stretch: how long it is drawn out as it falls · rush: metres its fire has streamed on top of its own rise
  float sat(float a) { return clamp(a,0.,1.); }
  ${HEAT}
  vec4 noise3(vec3 p) { return textureLod(grain,p+seed,0.); }
`;

const heart = /* glsl */ `
  uniform mat4 projectionMatrix;
  uniform mat3 spin;
  uniform float melt, heat, white;
  varying vec3 local;
  // e > 0: crust, by how far inside its shore; w: the slow current that carries it.
  float crust(vec3 q,out vec3 w) {
    w=noise3(q*.20+vec3(0.,age*.030,age*.012)).rgb-.5;
    vec4 a=noise3(q*.31+w*.42+vec3(age*.018,-age*.026,0.)), b=noise3(q*.86+w*.65-vec3(0.,age*.045,0.));
    return .66*a.r+.27*b.r+.07*b.b-mix(.462,.640,melt);
  }
  float height(float e,vec3 q,vec3 w) {
    float swell=noise3(q*.52+w*.5+vec3(0.,-age*.10,0.)).r-.5;
    return 1.+.075*(1.-.55*melt)*smoothstep(-.006,.030,e)+.07*swell*smoothstep(.02,-.05,e);
  }
  void main() {
    vec3 thin=vec3(1.,1./stretch,1.); vec3 eye=(cameraPosition-centre)/R*thin, dir=normalize(local/R*thin-eye);
    float b=dot(eye,dir), miss2=dot(eye,eye)-b*b;
    if(miss2>1.2769) discard;
    float t0=-b-sqrt(1.2769-miss2), t1=miss2<.81?-b-sqrt(.81-miss2):-b+.1, st=(t1-t0)/18., t=t0;
    vec3 p,q,w; float e=0.; bool hit=false;
    for(int i=0;i<18;i++){ t+=st; p=eye+dir*t; float r=length(p); q=spin*(p/r); e=crust(q,w); if(r<height(e,q,w)){ hit=true; break; } }
    if(!hit) discard;
    float lo=t-st, hi=t;
    for(int i=0;i<5;i++){ t=.5*(lo+hi); p=eye+dir*t; float r=length(p); q=spin*(p/r); e=crust(q,w); if(r<height(e,q,w)) hi=t; else lo=t; }
    vec3 d=normalize(p), T=normalize(cross(d,vec3(.13,.97,.21))), B=cross(d,T);
    float s=.022; vec3 w1; vec3 q1=spin*normalize(d+s*T), q2=spin*normalize(d+s*B);
    float h0=height(e,q,w), h1=height(crust(q1,w1),q1,w1), h2=height(crust(q2,w1),q2,w1);
    vec3 n=normalize(d-((h1-h0)*T+(h2-h0)*B)/s*.75);
    float mu=max(0.,dot(d,-dir));
    // The melt: slow warped currents with white threads; whitest in the middle, red towards the limb.
    vec4 c=noise3(q*.56+w*1.15+vec3(0.,-age*.075,age*.05)), f=noise3(q*1.55+(c.rgb-.5)*.55+w-vec3(age*.10,0.,-age*.06));
    float thread=smoothstep(.40,.86,c.a)*.6+smoothstep(.45,.9,f.a)*.4;
    float h=.47+1.10*(c.r-.5)+.45*(f.r-.5)+.40*thread+.50*(mu*mu-.45)+.30*heat+.20*exp(min(e,0.)*26.);
    h=mix(h,1.16+.35*(c.r-.5)+.25*(mu-.6),white);
    vec3 rgb=fire(h);
    // Crust: black, rough, split by its own cracks; its shore burns white, then orange, then red.
    if(e>-.004){
      float in_=max(0.,e);
      vec4 g=noise3(q*2.2+w), k=noise3(q*.95+w*.8+3.1);
      vec3 rock=vec3(.030,.021,.018)*(.25+1.5*g.r)*(.5+1.1*k.b);
      float key=max(0.,dot(n,normalize(vec3(-.5,.8,.35)))), rim=pow(1.-max(0.,dot(n,-dir)),2.4);
      rock=rock*(.25+2.6*key)+vec3(.85,.10,.006)*rim*.32;
      float split=smoothstep(.60-.12*melt,.86,k.a)*smoothstep(.0,.05,in_), shore=exp(-in_*46.);
      float glow=max(shore*(1.02+.25*heat),split*(.62+.40*heat))+.30*melt*(1.-sat(in_*9.))+.16*(g.g-.5);
      vec3 hot=mix(rock,fire(glow),smoothstep(.14,.46,glow));
      rgb=mix(rgb,mix(hot,fire(1.10+.2*(g.r-.5)),white*.92),smoothstep(-.004,.006,e));
    }
    gl_FragColor=vec4(rgb,1.);
    vec4 clip=projectionMatrix*viewMatrix*vec4(centre+R*p*vec3(1.,stretch,1.),1.);
    gl_FragDepth=.5+.5*clip.z/clip.w;
  }
`;

// One volume for all the fire of the gathering, in metres over the court: the same rising noise eats the crown, the arcs, the rivers and
// the wall of each beat, so they run into one another without joins.
const field = /* glsl */ `
  uniform mat4 projectionMatrix;
  uniform vec3 origin, halfBox;
  uniform float tall, crown, river, inner, wallAt, wallHigh, stepSize, soot;
  uniform vec4 arcD[3], arcT[3];
  varying vec3 local;
  float fall;
  float hash1(float x) { return fract(sin(x*127.1+311.7)*43758.5453); }
  vec3 tongue(vec3 q) {
    vec4 a=noise3(q*.081); vec3 warp=a.rgb-.5;
    vec4 b=noise3(q*.187+warp*.21+vec3(.13,-age*.21,0.)), c=noise3(q*.435+.17*(b.rga-.5)+warp*.21-vec3(0.,age*.32,0.));
    return vec3(.45*a.r+.33*b.r+.22*c.r,.52*a.g+.30*b.g+.18*c.b,c.a);
  }
  float blaze(vec3 p,out vec3 rgb) {
    float rx=length(p.xz);
    vec3 b=p-vec3(0.,centre.y,0.); float rb=length(b*vec3(1.,1./stretch,1.)), h=b.y/(R*stretch), lim=1e3;
    float along=dot(b,look), off=length(b-look*along)/R, open=(1.-smoothstep(.50,1.08,off))*smoothstep(-.1,.4,along/R);
    // Crown: rooted all round the heart, widest a little above it, drawn up to a torn point.
    float top=tall*crown, v=sat((h+.8)/(top+.8));
    float wide=R*(1.12+.62*sin(3.14159*sat(v*1.35))*(1.-.5*v))*mix(1.,.16,smoothstep(.45,1.,v));
    float down=sat((stretch-1.)*1.6); wide=mix(wide,R*mix(1.18,.30,pow(v,.8)),down); open*=1.-.42*down; // falling, it drags one narrow torn tail
    float dC=crown>.01?min(rb-1.14*R,max(rx-wide,max(-b.y-.15*R*stretch,b.y-top*R*stretch))):1e3;
    lim=min(lim,(dC-1.9)*.8);
    // Rivers: six lanes of uneven width and spacing that curl in over the ground and climb into the heart.
    float dR=1e3, lane=0., id=0.;
    if(river>.01 && rx<16. && rx>R*.62 && p.y<centre.y+1.2){
      float climb=smoothstep(min(11.,R+7.5),R*.95,rx), turn=(atan(p.z,p.x)+1.7*log(max(rx,1.)/6.)+age*.62)/6.28318*6.;
      id=mod(floor(turn+.5),6.);
      float off=(hash1(id+seed*9.)-.5)*.55, swell=.60+.45*hash1(id+4.7);
      lane=(turn-floor(turn+.5)-off)*1.0472*rx*.66;
      float up=.30+(centre.y-.25*R)*climb*climb*(1.55-.55*climb);
      float thick=swell*(.75+.55*smoothstep(15.,6.,rx))*river;
      dR=length(vec2(lane,(p.y-up)*(1.1-.45*climb)))-thick*(1.-.25*climb)+3.*smoothstep(inner-1.5,inner-4.,rx);
      dR+=.95*smoothstep(-.5,3.5,p.z)*smoothstep(R+6.5,R+2.5,rx)*smoothstep(3.2,6.5,centre.y); // thin before the eye, so the dark gap under the sun is seen
      lim=min(lim,(dR-1.)*.50);
    }
    // The wall of a beat.
    float Hw=0., safe=1e3;
    if(wallHigh>.03 && p.y<wallHigh*2.1+.3){
      float g=rx+3.4*(noise3(vec3(p.xz*.034,.27)).b-.5)-wallAt;
      Hw=wallHigh*exp(-g*g*(g>0.?1.15:.22));
      lim=min(lim,(p.y-1.8*Hw-.08)*.66); safe=max(.28,(abs(g)-1.7)*.85);
    } else if(wallHigh>.03) lim=min(lim,(p.y-wallHigh*2.1)/fall);
    if(lim>0.) return max(.2,min(lim,safe));

    float depth=-1e3, heat=0., smoke=0.;
    if(dC<1.9){
      float sw=(.20*h+age*.55)*(1.-sat((stretch-1.)*4.)), co=cos(sw), si=sin(sw);
      vec3 q=b; q.xz=mat2(co,si,-si,co)*q.xz*(1.-.10*sat(v)); q.y=b.y*mix(.36,.17,sat(stretch-1.))-age*3.5-rush;
      vec3 n=tongue(q*.86);
      depth=-dC*.80+3.9*(n.x-.5)*(.66+.80*v)-.36*v-2.6*open+.35*down*(1.-v);
      for(int i=0;i<3;i++){
        float g=arcT[i].w; if(g<=.02) continue;
        vec3 o=b-arcD[i].xyz*R*.90; vec3 side=cross(arcD[i].xyz,arcT[i].xyz);
        vec2 a=vec2(dot(o,arcT[i].xyz)/(arcD[i].w*R),dot(o,arcD[i].xyz)/(1.02*R*g+.01)); float ring=length(a);
        float dA=length(vec2((ring-1.)*R*.62*min(arcD[i].w,g),dot(o,side)))-.55-.42*(1.-sat(a.y));
        depth=max(depth,-dA+1.7*(n.x-.5)-.55*(1.-g)*step(.5,a.y)-.2);
      }
      float black=smoothstep(.49,.68,n.y+.10*(n.z-.4));
      heat=.45+.29*sat(depth/1.25)+1.75*(n.x-.5)+.34*(n.z-.43)-.25*v+.34*exp(-max(0.,rb/R-1.)*3.2)+.30*down*(1.-v)*(1.-v)-.46*black*sat(.25+v);
      smoke=soot*smoothstep(-.9,.5,-dC*.7+3.4*(n.y-.47)-.4)*smoothstep(.22,.6,v)*(1.-open);
    }
    if(dR<1.){
      vec3 q=vec3(lane*1.1,rx*.66+age*(7.4+1.6*hash1(id)),p.y*1.1)+id*5.3; vec3 n=tongue(q*1.45);
      float d=-dR+2.3*(n.x-.5)+.10, far=smoothstep(15.6,10.5,rx);
      d-=1.1*(1.-far);
      float g=.38+.34*sat(d/.9)+1.8*(n.x-.5)+.34*(n.z-.43)+.16*smoothstep(8.,R,rx)-.44*smoothstep(.48,.68,n.y);
      heat=mix(heat,g,smoothstep(-.3,.3,d-depth)); depth=max(depth,d);
    }
    if(Hw>.03 && p.y<1.8*Hw+.1){
      float sw=age*.42, co=cos(sw), si=sin(sw);
      vec3 q=p; q.xz=mat2(co,si,-si,co)*q.xz; q.y=p.y*.38-age*2.6; vec3 n=tongue(q);
      float u=p.y/max(Hw,.05), d=.62*Hw*(1.-u)+2.6*(n.x-.5)*min(Hw,2.6)-.12;
      float g=.42+.30*sat(d/.9)+1.7*(n.x-.5)+.30*(n.z-.43)-.22*sat(u-.3)-.40*smoothstep(.50,.70,n.y)*sat(.2+u);
      heat=mix(heat,g,smoothstep(-.3,.3,d-depth)); depth=max(depth,d);
    }
    float density=smoothstep(.0,.72,depth);
    rgb=fire(heat-.17*(1.-density)); // thin fire is deep red, never brown
    if(smoke>density){ rgb=mix(vec3(.006,.004,.004)+.10*fire(heat-.12),rgb,density/max(smoke,.001)); density=mix(density,smoke,.7); }
    if(density<.002) return stepSize;
    return -density;
  }
`;
const blaze = /* glsl */ `${field}
  void main() {
    vec3 eye=cameraPosition-origin, dir=normalize(local-eye);
    vec3 nearT=(-halfBox-eye)/dir, farT=(halfBox-eye)/dir, lo=min(nearT,farT), hi=max(nearT,farT);
    float t=max(max(lo.x,lo.y),lo.z), end=min(min(hi.x,hi.y),hi.z);
    // The heart stands in it: fire before it is drawn, fire behind it is not.
    vec3 o=cameraPosition-centre; float b=dot(o,dir), D=b*b-dot(o,o)+R*R*1.04;
    if(D>0. && stretch<1.05) end=min(end,-b-sqrt(D));
    // Nothing burns across the hero, wherever it stands in the depth of the picture.
    vec3 at=cameraPosition+dir*((cameraPosition.y-.9)/max(.05,-dir.y));
    float clear=smoothstep(1.9,4.2,length(at.xz-hero.xz));
    if(clear<.01) discard;
    float grit=fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*floor(mod(age*60.+.5,64.)),vec2(.06711056,.00583715))));
    t+=stepSize*grit; fall=max(.2,-dir.y);
    vec4 sum=vec4(0.); float first=end; bool lit=false;
    for(int i=0;i<92;i++){
      if(t>=end || sum.a>.97) break;
      vec3 p=eye+t*dir; p.y+=halfBox.y; vec3 rgb;
      float s=blaze(p,rgb);
      if(s>0.){ grit=fract(grit+.618034); t+=s*(.86+.14*grit); continue; }
      grit=fract(grit+.618034);
      float ds=stepSize*(.75+.5*grit), a=(1.-sum.a)*(1.-exp(1.55*s*ds));
      sum+=vec4(rgb,1.)*a;
      if(!lit && sum.a>.002){ first=t; lit=sum.a>.08; }
      t+=ds;
    }
    sum*=clear;
    if(sum.a<.003) discard;
    #ifdef SPLIT_DISTANCE
    gl_FragDepth=first/1024.;
    #else
    vec4 clip=projectionMatrix*viewMatrix*vec4(cameraPosition+first*dir,1.);
    gl_FragDepth=.5+.5*clip.z/clip.w;
    #endif
    gl_FragColor=sum;
  }
`;

const boulder = /* glsl */ `
  uniform sampler2D map;
  varying vec3 vO, vN, vW; varying vec2 vT; varying float vH;
  void main() {
    float id=floor(vH+.001), hot=vH-id;
    vec4 g=noise3(vO*.17+id*3.1), g2=noise3(vO*.50+id);
    vec3 skin=texture2D(map,vT).rgb;
    vec3 L=centre-vW; float d=length(L); L/=d; vec3 n=normalize(vN);
    float lam=max(0.,dot(n,L)), wrap=max(0.,dot(n,normalize(vec3(-.4,.85,.3))));
    vec3 c=skin*(.05+.10*wrap)+skin*lam*vec3(7.5,2.1,.42)*30./(30.+d*d);
    // It cracks from the side that faces the sun, then runs.
    float m=smoothstep(.56-.30*hot,.30-.24*hot,g.g+.22*(g2.g-.5)-.22*hot*dot(n,L))*(.45+.75*hot)+smoothstep(.62,1.,hot+.25*(g2.r-.5))*.95;
    c=mix(c,fire(m),smoothstep(.16,.5,m));
    gl_FragColor=vec4(c,1.);
  }
`;
const shimmer = /* glsl */ `
  uniform float gain;
  varying vec2 vQ;
  void main() {
    float r=length(vQ-vec2(0.,.12)), k=smoothstep(.30,.42,r)*(1.-smoothstep(.55,1.,r))*gain;
    vec4 a=noise3(vec3(vQ*.40-vec2(0.,age*.34),age*.10)), b=noise3(vec3(vQ*1.05-vec2(0.,age*.75),age*.2));
    vec2 w=(a.rg-.5)*.7+(b.rb-.5)*.5;
    gl_FragColor=vec4(w*vec2(.010,.016)*k,0.,1.);
  }
`;

const BOULDERS = 9;
export interface Blaze {
  /** Metres from the middle of the heart to its surface. */
  R: number;
  /** Height of the crown over the middle of the heart, in R; 0…1 how much of it burns. */
  tall: number;
  crown: number;
  /** 0…1 strength of the rivers; how far in they have come (m from the middle). */
  river: number;
  inner: number;
  /** The wall of the beat: where it stands, how high. */
  wallAt: number;
  wallHigh: number;
  /** 0…1 crust gone; heat; white of the held breath; black smoke. */
  melt: number;
  heat: number;
  white: number;
  soot: number;
  /** Drawn out as it falls (1 = round); how far its fire has streamed (m). */
  stretch?: number;
  rush?: number;
}

export class FireSun {
  private readonly u;
  private readonly h;
  private readonly v;
  private readonly ball;
  private readonly flames;
  private readonly haze;
  private readonly stones: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];
  private readonly spin = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly tilt = new THREE.Vector3(0.36, 0.86, -0.36).normalize();
  private readonly a = new THREE.Vector3();
  private readonly o = new THREE.Object3D();
  readonly volume?: SplitVolume;
  constructor(
    private readonly parent: THREE.Group,
    warp: THREE.Scene,
    soft: THREE.Scene,
    private readonly camera: THREE.Camera,
    private readonly reduced: boolean,
    split = true,
  ) {
    const vec = () => ({ value: new THREE.Vector3() }),
      num = (v = 0) => ({ value: v }),
      four = () => ({ value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] });
    this.u = { grain: { value: volumeNoise() }, centre: vec(), look: vec(), hero: vec(), R: num(1), age: num(), seed: num(), stretch: num(1), rush: num() };
    this.h = { ...this.u, spin: { value: new THREE.Matrix3() }, melt: num(), heat: num(), white: num() };
    this.v = {
      ...this.u,
      origin: vec(),
      halfBox: { value: new THREE.Vector3(1, 1, 1) },
      tall: num(),
      crown: num(),
      river: num(),
      inner: num(),
      wallAt: num(),
      wallHigh: num(),
      stepSize: num(0.3),
      soot: num(),
      arcD: four(),
      arcT: four(),
    };
    const add = (mesh: THREE.Mesh, order: number, name: string) => {
      mesh.renderOrder = order;
      mesh.frustumCulled = mesh.visible = false;
      mesh.name = name;
      parent.add(mesh);
    };
    this.ball = new THREE.Mesh(
      new THREE.BoxGeometry(2, 2, 2),
      new THREE.ShaderMaterial({
        uniforms: this.h,
        side: THREE.BackSide,
        vertexShader: "uniform vec3 centre; uniform float R, stretch; varying vec3 local; void main() { local=position*R*1.16*vec3(1.,stretch,1.); gl_Position=projectionMatrix*viewMatrix*vec4(centre+local,1.); }",
        fragmentShader: common + heart,
      }),
    );
    add(this.ball, 0, "fire-heart");
    this.flames = new THREE.Mesh(
      new THREE.BoxGeometry(2, 2, 2),
      new THREE.ShaderMaterial({
        uniforms: this.v,
        transparent: true,
        premultipliedAlpha: true,
        depthWrite: true,
        side: THREE.BackSide,
        vertexShader: "uniform vec3 origin,halfBox; varying vec3 local; void main() { local=position*halfBox; gl_Position=projectionMatrix*viewMatrix*vec4(origin+local,1.); }",
        fragmentShader: common + blaze,
      }),
    );
    add(this.flames, 8, "fire-blaze");
    soft.add(this.flames); // marched at half size
    if (split) this.volume = new SplitVolume(soft, this.flames, fireFolds(common + field, "blaze", "1.55"));
    this.haze = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: { ...this.u, gain: num() },
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendEquation: THREE.AddEquation,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        vertexShader: "uniform vec3 centre; uniform float R; varying vec2 vQ; void main() { vQ=position.xy; vec4 v=viewMatrix*vec4(centre,1.); v.xy+=position.xy*R*3.; gl_Position=projectionMatrix*v; }",
        fragmentShader: common + shimmer,
      }),
    );
    this.haze.frustumCulled = this.haze.visible = false;
    warp.add(this.haze);
  }
  /** Our own stones with their painted skins. `base`: the props folder. */
  async load(base: string, upload: (t: THREE.Texture) => void) {
    const loader = gameModels;
    await Promise.all(
      ["rock-boulder", "cliff-rock-a", "cliff-rock-b"].map(async (name, i) => {
        const { scene } = await loader.loadAsync(base + name + ".glb");
        scene.updateMatrixWorld(true);
        const source = scene.getObjectByProperty("isMesh", true) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>,
          from = source.geometry.getAttribute("position"),
          uv = source.geometry.getAttribute("uv"),
          g = new THREE.BufferGeometry(),
          p = new THREE.Float32BufferAttribute(new Float32Array(from.count * 3), 3),
          t = new THREE.Float32BufferAttribute(new Float32Array(from.count * 2), 2);
        for (let j = 0; j < from.count; j++) {
          p.setXYZ(j, from.getX(j), from.getY(j), from.getZ(j));
          if (uv) t.setXY(j, uv.getX(j), uv.getY(j));
        }
        g.setAttribute("position", p);
        g.setAttribute("uv", t);
        g.setIndex(source.geometry.index);
        g.applyMatrix4(source.matrixWorld);
        g.center();
        g.computeBoundingBox();
        const s = g.boundingBox!.getSize(this.a),
          m = 1 / Math.max(s.x, s.y, s.z);
        g.scale(m, m, m);
        g.computeVertexNormals();
        const n = Math.ceil(BOULDERS / 3),
          map = source.material.map!;
        upload(map);
        g.setAttribute("iHeat", new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage));
        const mesh = new THREE.InstancedMesh(
          g,
          new THREE.ShaderMaterial({
            uniforms: { ...this.u, map: { value: map } },
            vertexShader:
              "attribute float iHeat; varying vec3 vO, vN, vW; varying vec2 vT; varying float vH; void main() { vO=position*2.; vT=uv; vH=iHeat; mat3 m=mat3(instanceMatrix); vN=m*normal; vec4 w=instanceMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }",
            fragmentShader: common + boulder,
          }),
          n,
        );
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.count = 0;
        mesh.frustumCulled = false;
        mesh.name = "fire-sun-" + name;
        this.parent.add(mesh);
        this.stones[i] = mesh;
      }),
    );
  }
  begin() {
    this.ball.visible = this.flames.visible = this.haze.visible = false;
    for (const m of this.stones) m.count = 0;
  }
  show(at: THREE.Vector3, hero: THREE.Vector3, t: number, seed: number, b: Blaze, flares: Flares) {
    const { u, h, v } = this;
    if (b.R <= 0.02) return;
    u.centre.value.copy(at);
    u.hero.value.copy(hero);
    u.look.value.copy(this.camera.position).sub(at).normalize();
    u.R.value = b.R;
    u.age.value = t;
    u.stretch.value = b.stretch ?? 1;
    u.rush.value = b.rush ?? 0;
    u.seed.value = hash(seed + 5);
    this.turn.setFromAxisAngle(this.tilt, -0.5 * t);
    h.spin.value.setFromMatrix4(this.spin.makeRotationFromQuaternion(this.turn));
    h.melt.value = b.melt;
    h.heat.value = b.heat;
    h.white.value = b.white;
    this.ball.visible = true;
    v.tall.value = b.tall;
    v.crown.value = b.crown;
    v.river.value = b.river;
    v.inner.value = b.inner;
    v.wallAt.value = b.wallAt;
    v.wallHigh.value = b.wallHigh;
    v.soot.value = b.soot;
    v.stepSize.value = 0.145 + 0.010 * b.R;
    // Three thick arcs leap off the heart, each on its own time, always towards the limb where they can be seen.
    for (let i = 0; i < 3; i++) {
      const c = t / (0.85 + 0.2 * i) + i * 0.37,
        n = Math.floor(c),
        k = c - n,
        w = n * 2.399 + i * 2.1 + seed,
        d = v.arcD.value[i]!,
        s = v.arcT.value[i]!;
      d.set(Math.cos(w), 0.25 + 0.55 * hash(n + i * 7), 0.45 * Math.sin(w), 0);
      const l = Math.hypot(d.x, d.y, d.z);
      d.set(d.x / l, d.y / l, d.z / l, 0.42 + 0.22 * hash(n * 3 + i));
      this.a.set(-d.y, d.x, 0.35 * (hash(n + 3 * i) - 0.5)).addScaledVector(this.o.position.set(d.x, d.y, d.z), -(this.a.x * d.x + this.a.y * d.y + this.a.z * d.z)).normalize();
      s.set(this.a.x, this.a.y, this.a.z, b.crown * ease(k / 0.4) * (1 - ease((k - 0.62) / 0.38)));
    }
    const wide = Math.max(b.river > 0.01 ? 14.5 : 0, b.wallHigh > 0.03 ? b.wallAt + 3 : 0, b.R * 1.9 + 2),
      high = Math.max(b.crown > 0.01 ? at.y + b.R * b.tall * b.crown * (b.stretch ?? 1) + 1.5 : 0, at.y + b.R * 1.5, b.wallHigh * 2.2);
    v.halfBox.value.set(wide, high / 2, wide);
    v.origin.value.set(at.x, high / 2 + 0.03, at.z);
    this.flames.visible = b.crown > 0.01 || b.river > 0.01 || b.wallHigh > 0.03;
    this.haze.visible = !this.reduced;
    this.haze.material.uniforms.gain!.value = 0.35 + 0.65 * b.crown;
    flares.add(0, at, b.R * (2.2 + 1.3 * b.white), 0.10 + 0.42 * b.white + 0.05 * b.heat);
  }
  /** A few big stones torn out of the court: they climb, circle the heart, melt from the side that faces it and are swallowed. */
  orbit(at: THREE.Vector3, foot: THREE.Vector3, R: number, t: number, first: number, last: number, seed: number) {
    const { o } = this;
    for (let i = 0; i < BOULDERS; i++) {
      const mesh = this.stones[i % 3];
      if (!mesh) return;
      const h1 = hash(seed + i * 3.1),
        h2 = hash(seed + i * 5.3 + 1),
        h3 = hash(seed + i * 7.7 + 2),
        birth = first + 0.5 * h2,
        v = (t - birth) / (last - birth);
      if (v <= 0 || v >= 1) continue;
      const rise = ease(v / 0.42),
        fall = ease((v - 0.62) / 0.38),
        w = i * 2.399 + 0.6 * h1 + 4.6 * v + 3.2 * fall,
        rad = (6.4 + 3 * h3) * (1 - rise) + R * (1.62 + 0.42 * h1) * rise * (1 - 0.8 * fall),
        size = (1.0 + 1.25 * h1) * ease(v / 0.05) * (1 - 0.65 * fall);
      o.position.set(foot.x + (at.x - foot.x) * rise + Math.cos(w) * rad, 0.1 + (at.y + R * 0.9 * (h2 - 0.6)) * rise * (1 - 0.35 * fall) + 0.35 * at.y * fall * rise, foot.z + (at.z - foot.z) * rise + Math.sin(w) * rad * 0.94);
      o.rotation.set(t * (0.7 + 1.2 * h2) + i, t * (0.5 + 1.1 * h3), i);
      o.scale.set(size * (1 + 0.25 * h2), size * (0.78 + 0.3 * h3), size);
      o.updateMatrix();
      const n = mesh.count++;
      mesh.setMatrixAt(n, o.matrix);
      (mesh.geometry.getAttribute("iHeat") as THREE.InstancedBufferAttribute).setX(n, i + clamp(0.10 + 0.42 * rise + 0.62 * fall) * 0.98);
    }
    for (const m of this.stones) {
      m.instanceMatrix.needsUpdate = true;
      m.geometry.getAttribute("iHeat").needsUpdate = true;
    }
  }
}
