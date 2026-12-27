// Source: games/.wt-ic-meteor-v13/src/view/skills/ice-meteor-v13/lotus-rain.ts (owner-approved v16s1, sha256 853e38821cfa). Picture unchanged; the lab's specimen sheet is out and it enters the cast through projectile.ts.
/** Ice Meteor Rain v16 (Claude Opus 5.6, 22/12/2026): the 40 rain strikes are small ice lotuses of six shapes. Off unless a
 * cast is given `lotusLook`. A small lotus opens out of its big lotus' heart, lifts for a beat, then falls faster and
 * faster on its own path and lands on the strike's own frame and place; there it breaks into its own petals.
 * Interface (projectile.ts): prepare → travel/shatter per strike and frame → flush; clear, dispose. The look owns no timing,
 * hit point or damage. Seven draws: petals (all shapes, whole and thrown), the halo and the sparkles of sparkle.ts, the
 * trail with its two vapours, and the three of lotus-contact.ts. Mist, glow and ground light use the cast's own batches;
 * the snow from the cast on (snow.ts) is drawn by impact.ts.
 * Parts table: docs/games/tu-tien/skills/ice-meteor-v6-COMPONENTS.md, section v16. */
import * as T from "three";
import { uploadLivePrefix } from "../../buffer-upload";
import { blue, ease, fade, mint, out, sat, snow, tau, type Batch, type WinterArt } from "./art";
import type { Fall } from "./flight";
import { petalShape, type Lotus } from "./lotus";
import { LotusContact } from "./lotus-contact";
import { RAMP } from "./lotus-light";
import { LEAF, SHAPES, seat, tipOf, type LotusKind } from "./lotus-shapes";
import type { ProjectileLookFactory } from "./projectile";
import { aura, spark } from "./sparkle";
import { FLIGHT, clocked, flown } from "./tempo";

/** Seconds of glow in the heart before a launch; seconds the trail reaches back. */
const WAKEUP=.14, LAG=.25;
/** Seconds a trail outlives its flower: its tail runs into the hit. */
const GONE=.12;
const TRAILS=18, SAMPLES=18, STRIPS=4, PETALS=1100, SPARKS=2000;
/** Radius of a flower of size 1 (m): about 120 px across at 1080p. */
const RADIUS=1.86;
/** Each shape's own colour inside the family of blues, and where its trail sits between aqua (0) and violet (1). */
const DYES:readonly (readonly [number,number,number,number])[]=[
  [.02,.42,1.66,.62], [.04,.90,1.16,.06], [.36,.76,1.06,.22], [.06,.66,1.50,.42], [.44,.46,1.46,.90], [.05,.84,1.36,.16],
];
/** Colours a glint may take: white, cyan, pale violet, a touch of rose. */
const PRISM=[[1,1,1],[.42,1,1.05],[.70,.66,1.15],[1.02,.76,1.0]] as const;

/** tone: energy, pale (0 deep – 1 pale), seed, melted 0–1. dye: the shape's colour, place of the shine along uSweep (m). */
function petals(noise:T.Texture,time:T.IUniform,sweep:T.IUniform) {
  const mat=new T.ShaderMaterial({
    uniforms:{uGrain:{value:noise},uTime:time,uSweep:sweep}, side:T.DoubleSide, transparent:true, depthWrite:true, toneMapped:false,
    vertexShader:LEAF+`
      attribute vec4 tone,form,dye; uniform vec3 uSweep; varying vec4 vT; varying vec2 vUv; varying vec3 vN,vW,vD; varying float vIn,vS;
      void main(){
        vec3 p=position,n=normal; vT=tone; vUv=uv; vIn=n.y; leaf(p,n,form);
        vN=mat3(modelMatrix)*mat3(instanceMatrix)*n; vec4 o=instanceMatrix*vec4(p,1.), w=modelMatrix*o; vW=w.xyz; vD=dye.rgb; vS=dot(o.xyz,uSweep)-dye.w;
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader:RAMP+`
      uniform sampler2D uGrain; uniform float uTime;
      varying vec4 vT; varying vec2 vUv; varying vec3 vN,vW,vD; varying float vIn,vS;
      void main(){
        float u=vUv.x,s=2.*vUv.y-1.,side=abs(s),e=vT.x,pale=vT.y,ph=vT.z,cut=0.;
        vec4 g=texture2D(uGrain,vec2(u*.42+ph*.13,s*.25+ph*.31));
        if(vT.w>.005){
          float left=g.r*.62+.38*(1.-side*side)*(1.-.4*u)-vT.w*.98; if(left<0.) discard;
          cut=smoothstep(.10,.0,left);
        }
        vec3 v=normalize(cameraPosition-vW),n=normalize(vN+vec3(1e-5)); if(dot(n,v)<0.) n=-n;
        float inner=smoothstep(-.12,.12,vIn), sun=dot(n,normalize(vec3(-.55,.70,.45))), diff=.5+.5*sun, lit=smoothstep(.1,.95,sun);
        float flow=texture2D(uGrain,vec2(s*.26+(g.r-.5)*.34+ph*.21,u*.36-uTime*.55+ph*.17)).g;
        // The heart lights the roots; the middle of the petal is deep, the rim and the tip carry light again.
        float root=exp(-u*2.7)*(.45+.55*inner);
        float lane=(s*(1.-.25*u)+(g.r-.5)*.2)*2.5,w=fwidth(lane)*1.3;
        float vein=smoothstep(.78-w,.98,abs(fract(lane)-.5)*2.)*smoothstep(.03,.2,u)*(1.-smoothstep(.70,.98,u))*(1.-.45*side);
        float keel=exp(-s*s*90.)*(1.-.7*u);
        float rim=smoothstep(.70,.95,side)*smoothstep(.06,.4,u)+smoothstep(.86,.98,u);
        float heat=.09+.10*pale+.34*diff*diff*diff+.62*root+(flow-.42)*.42*(.5+.5*diff);
        heat-=.10*(1.-side*side)*smoothstep(.2,.6,u)*(1.-lit);
        heat+=vein*(.10+.24*flow)+keel*.24+min(1.,rim)*(.20+.34*lit+.10*pale);
        heat+=.16*(pale-.5)+min(e,1.)*(.05+.16*root)+cut*.6-(1.-inner)*.07;
        heat=heat<.60?heat:.60+.36*(1.-exp(-(heat-.60)/.40));
        vec3 r=reflect(-v,n);
        float spec=pow(max(dot(r,normalize(vec3(-.42,.82,.36))),0.),18.)+.5*pow(max(dot(r,normalize(vec3(.66,.52,.1))),0.),30.);
        float fres=pow(max(0.,1.-max(dot(n,v),0.)),3.);
        // One family of blues: sapphire leans to violet, pale ice leans to cyan.
        vec3 c=ramp(heat)*mix(mix(vec3(1.05,.80,1.12),vec3(.98,1.12,.98),pale),vec3(1.),smoothstep(.45,.8,heat));
        float lum=dot(c,vec3(.24,.50,.30)); c=c*.38+vD*lum*(.20+.98*lum);
        c+=vec3(.70,.84,.92)*spec*(.12+1.05*flow*flow)+vec3(.12,.36,.66)*fres*(.2+.3*lit);
        c+=mix(vec3(.030,.045,.36),vec3(.008,.12,.30),pale)*(1.-lit)*(.55+.45*flow)*(1.-.35*u);
        // Filaments, fresh breaks and the last metres burn.
        // Light beats in the heart and runs out along the veins to the lip; the ice glows from inside near it.
        float run=fract(uTime*.95+floor(ph)*.37-u*.62), wave=smoothstep(.74,.96,run)*smoothstep(1.,.965,run);
        c+=vec3(.16,.52,.70)*wave*(.20+1.0*vein+.55*min(1.,rim)+.35*flow)*(1.-vT.w);
        c+=vec3(.05,.30,.42)*exp(-u*1.7)*(.35+.65*inner)*(.7+.6*flow);
        // A blade of light sweeps across the whole flower as it turns.
        float shine=exp(-vS*vS*15.)+.4*exp(-(vS+.62)*(vS+.62)*40.);
        c+=vec3(.50,.80,.98)*shine*(.18+.75*flow*flow+.6*min(1.,rim)+.6*vein)*(1.-vT.w);
        c+=vec3(.50,.72,.82)*max(0.,e-1.)*(.45+.55*flow+.5*root);
        c*=1.+.62*min(0.,e);
        gl_FragColor=vec4(min(vec3(1.6,1.9,2.1),c),1.);
      }`,
  });
  mat.forceSinglePass=true;
  return mat;
}

/** Trail and vapours. cell: along 0–1, side −1..1, half width, strength; mood: seed, metres from the head, colour 0–1 (+2: a vapour), rush. */
function trail(noise:T.Texture,time:T.IUniform) {
  const mat=new T.ShaderMaterial({
    uniforms:{uGrain:{value:noise},uTime:time}, transparent:true, depthWrite:false, toneMapped:false, side:T.DoubleSide,
    blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
    vertexShader:`
      attribute vec3 dir; attribute vec4 cell; attribute vec4 mood; varying vec4 vC,vM;
      void main(){
        vC=cell; vM=mood; vec4 w=modelMatrix*vec4(position,1.);
        vec3 a=normalize(cross(dir+vec3(0.,1e-5,0.),cameraPosition-w.xyz));
        gl_Position=projectionMatrix*viewMatrix*vec4(w.xyz+a*cell.y*cell.z,1.);
      }`,
    fragmentShader:RAMP+`
      uniform sampler2D uGrain; uniform float uTime; varying vec4 vC,vM;
      void main(){
        float u=vC.x,s=vC.y,x=vM.y,ph=vM.x,rush=vM.w,breath=step(1.5,vM.z),hue=vM.z-2.*breath; vec3 c; float a;
        // max(0.) under every pow: a rounded −1e-7 is a NaN, and bloom spreads one into a black box.
        float w=texture2D(uGrain,vec2(x*.05+uTime*.9+ph,s*.16+ph*.7)).r-.5;
        float broad=texture2D(uGrain,vec2(x*.035+uTime*.8+ph,s*.15+w*.25+ph*.3)).r, fil=texture2D(uGrain,vec2(x*.05+uTime*1.4,s*.24+w*.4+ph)).g;
        if(breath<.5){
          // One thick body: a white-hot core behind the flower, the flower's own blue round it, deep sapphire towards the end; its skin is flung off in shreds.
          float across=1.-abs(s+w*(.24+.5*u)), skin=.62*(broad-.45)+.46*(fil-.45), body=smoothstep(.02,.30,across+skin*(.55+.9*u)-u*.24);
          float eat=smoothstep(u*1.42-.72,u*1.42-.44,broad*.55+fil*.30+across*.28);
          float core=smoothstep(.42,1.,across)*pow(max(0.,1.-u),1.6);
          a=body*eat*smoothstep(1.,.58,u);
          float heat=.24+.17*across+.26*fil*(1.-.5*u)+.40*core-.16*u;
          c=ramp(heat)*mix(1.,.62,smoothstep(.10,.75,u));
          vec3 own=mix(vec3(.02,.95,1.10),vec3(.44,.40,1.55),hue);
          c=mix(c*.60+own*dot(c,vec3(.24,.45,.28)),vec3(.012,.055,.42)+c*vec3(.35,.45,.80),smoothstep(.25,.95,u+.35*(1.-across)));
          float hot=pow(max(0.,1.-u*2.5),1.4)*smoothstep(.0,.13,u)*smoothstep(.44,.95,across+.3*(fil-.45));
          c+=vec3(.90,1.12,1.22)*hot*(.45+.75*rush);
          gl_FragColor=vec4(min(vec3(1.7),c)*a*vC.w,a*mix(.74,.46,u)*vC.w);
        }else{
          // Cold breath wound round the body by the flower's turning: broad, soft, folded.
          float body=exp(-s*s*2.6)*smoothstep(1.,.6,abs(s));
          a=body*(.25+1.15*fil)*smoothstep(u*.95-.42,u*.95-.02,fil*.6+broad*.5)*pow(max(0.,1.-u),.8)*smoothstep(.0,.10,u);
          c=mix(mix(vec3(.03,.48,.80),vec3(.24,.24,1.05),hue),vec3(.34,.82,1.08),clamp(fil*1.7-.42,0.,1.));
          gl_FragColor=vec4(min(vec3(.95),c*a*vC.w),a*.05*vC.w);
        }
      }`,
  });
  mat.forceSinglePass=true;
  return mat;
}

/** Where no petal is: the shine is off. */
const FAR=1e3;
/** 0–1 from two numbers; the cast's own random stream is never touched. */
const pick=(a:number,b:number)=>Math.abs(Math.sin(a*12.9898+b*78.233)*43758.5453)%1;

/** Everything one strike's flower keeps from the others. */
export interface Bloom {
  kind:LotusKind; seed:number;
  /** 0.75–1.35, and the radius in metres. */
  size:number; radius:number;
  /** The radius its ice on the ground is measured by (m). */
  foot:number;
  /** Petals more or fewer than the shape's own. */
  extra:number;
  /** Opening when it leaves the lift and when it lands. */
  open0:number; open1:number;
  /** Turn: way and rate (rad/s); lean of the axis and its heading. */
  spin:number; lean:number; bearing:number;
  /** 0 sapphire – 1 pale ice. */
  pale:number;
  /** 0–2: every fourth strike is a heavy blow, the one between two of them a middling one. */
  rank:number;
  /** 0–1: how thick the rain is round it; its light steps back so each flower keeps its shape. */
  crowd:number;
}
interface Shot extends Bloom {
  d:Fall; index:number; way:number;
  /** Path: metres of sideways bow, of extra height, of lift over the heart. */
  bow:number; arc:number; lift:number;
  readonly heart:T.Vector3; readonly end:T.Vector3; readonly side:T.Vector3; readonly fall:T.Vector3;
}

/** Two flowers in a row never share a shape. Hands of nine: the goblet, the open and the full bloom twice, the others once. */
const deck:LotusKind[]=[];
export function hand(index:number):LotusKind {
  while(deck.length<=index) {
    const n=deck.length, left:LotusKind[]=[1,2,3,1,2,3,0,4,5];
    for(const used of deck.slice(n-n%9)) left.splice(left.indexOf(used),1);
    const spread=left.filter(k=>k!==deck[n-1]&&k!==deck[n-2]), free=spread.length?spread:left.filter(k=>k!==deck[n-1]);
    // Whatever is still held twice goes first, so a hand never ends on a pair.
    const twice=free.filter(k=>left.indexOf(k)!==left.lastIndexOf(k)), from=left.length<6&&twice.length?twice:free.length?free:left;
    deck.push(from[Math.floor(pick(n+1.7,n*.37+3.1)*from.length)]!);
  }
  return deck[index]!;
}
/** The flower of strike number `index` in launch order. */
/** `clear`: the thick of the rain keeps its full size (owner, 22/12/2026). */
export function bloom(index:number,seed:number,kind:LotusKind=hand(index),clear=false):Bloom {
  const r=(n:number)=>pick(seed*3.7+index*.91,n), rank=index%4===0?2:index%4===2?1:0, even=(index*.618034+.31)%1, size=rank===2?1.06+.29*even:.75+(rank?.42:.34)*even, late=r(1)<.42;
  // The thick of the rain (strikes 16–35) is made of smaller flowers.
  const crowd=ease((index-13)/4)*(1-ease((index-34)/3)), own=[1.02,1.08,1.12,1.10,1.0,1.0][kind]!, foot=RADIUS*size*(own*(1-.17*crowd));
  const radius=clear?own*(RADIUS*size+crowd*(1.95*Math.max(size,.75+.60*even)-RADIUS*size)):foot;
  return {kind,rank,crowd,seed:seed+index*1.37,size,radius,foot,extra:kind>1?Math.floor(r(2)*3)-1:0,
    open0:kind===0?.02+.08*r(3):late?.45+.15*r(3):.90+.16*r(3), open1:kind===0?.90+.2*r(4):late?1.02+.10*r(4):.96+.14*r(4),
    spin:(r(5)<.5?-1:1)*(1.9+3.6*r(6))*(kind===0||kind===5?1.7:1), lean:.16+.34*r(7), bearing:tau*r(8), pale:[.30,.50,.70,.36,.58,.46][kind]!+.42*(r(9)-.5)};
}

export class LotusRain {
  private readonly time:T.IUniform={value:0}; private readonly sweep:T.IUniform<T.Vector3>={value:new T.Vector3(0,1,0)};
  private readonly dyes:T.InstancedBufferAttribute; private readonly dye=new T.Vector4(0,.8,1.6,FAR);
  private readonly petals:Batch; private readonly aura:Batch; private readonly sparks:Batch;
  private readonly forms:T.InstancedBufferAttribute;
  private readonly trails:T.Mesh<T.BufferGeometry,T.ShaderMaterial>;
  private readonly places; private readonly dirs; private readonly cells; private readonly moods;
  private readonly contact:LotusContact;
  private used=0; private count=0;
  private readonly shots:(Shot|undefined)[]=[];
  private readonly pose=new T.Object3D(); private readonly leaf=new T.Object3D();
  private readonly at=new T.Vector3(); private readonly turn=new T.Quaternion();
  private readonly form=new T.Vector4();
  private readonly q=new T.Quaternion(); private readonly q2=new T.Quaternion();
  private readonly look=new T.Vector3();
  private readonly a=new T.Vector3(); private readonly b=new T.Vector3(); private readonly c=new T.Vector3(); private readonly v=new T.Vector3(); private readonly wind=new T.Vector3();
  constructor(private readonly art:WinterArt,root:T.Object3D,private readonly camera:T.Camera,noise:T.Texture,public reduced:boolean,
    /** The slow rain: flowers as large in its thick as elsewhere, less light over them in the fall, a drift and then a hard dash. */
    private readonly clearer=false) {
    const shape=petalShape(12,16);
    this.petals=art.batch("small-lotus",PETALS,shape,petals(noise,this.time,this.sweep),9.4);
    this.forms=new T.InstancedBufferAttribute(new Float32Array(PETALS*4),4).setUsage(T.DynamicDrawUsage); shape.setAttribute("form",this.forms);
    this.dyes=new T.InstancedBufferAttribute(new Float32Array(PETALS*4),4).setUsage(T.DynamicDrawUsage); shape.setAttribute("dye",this.dyes);
    this.aura=art.batch("small-lotus-aura",48,new T.PlaneGeometry(),aura(noise,this.time),8.9);
    this.sparks=art.batch("small-lotus-sparkle",SPARKS,new T.PlaneGeometry(),spark(),14.4);
    const n=TRAILS*STRIPS*SAMPLES*2, g=new T.BufferGeometry(), faces:number[]=[];
    const buffer=(name:string,size:number)=>{ const at=new T.BufferAttribute(new Float32Array(n*size),size).setUsage(T.DynamicDrawUsage); g.setAttribute(name,at); return at; };
    this.places=buffer("position",3); this.dirs=buffer("dir",3); this.cells=buffer("cell",4); this.moods=buffer("mood",4);
    for(let s=0;s<TRAILS*STRIPS;s++) for(let i=1;i<SAMPLES;i++) { const k=(s*SAMPLES+i)*2; faces.push(k-2,k-1,k,k,k-1,k+1); }
    g.setIndex(faces); g.setDrawRange(0,0);
    this.trails=new T.Mesh(g,trail(noise,this.time));
    this.trails.name="small-lotus-trail"; this.trails.frustumCulled=false; this.trails.renderOrder=clearer?9.3:9.6; this.trails.visible=false; // under the petals: no trail washes over a flower
    root.add(this.trails);
    this.contact=new LotusContact(art,camera,noise);
  }

  prepare(k:number,d:Fall,flower:Lotus) {
    const index=this.count++, s:Shot=this.shots[k]=Object.assign(this.shots[k]??{heart:new T.Vector3(),end:new T.Vector3(),side:new T.Vector3(),fall:new T.Vector3()} as Shot,bloom(index,d.seed,hand(index),this.clearer));
    s.d=d; s.index=index;
    // Out of the heart, a little to this flower's own side of it.
    const f=flower.where(d.start); s.heart.set(.9*Math.sin(s.bearing),1.0,.9*Math.cos(s.bearing)).multiplyScalar(f.scale.x).applyQuaternion(f.quaternion).add(f.position);
    d.from.copy(s.heart); d.setup();
    s.end.copy(d.to); s.end.y=.34*s.radius;
    s.fall.subVectors(s.end,s.heart).normalize(); s.way=Math.atan2(s.fall.x,s.fall.z);
    this.camera.getWorldDirection(this.look); s.side.crossVectors(s.fall,this.look).normalize();
    // Four ways down: straight, bowed left, bowed right, high over.
    const way=(index*3+Math.floor(index/4))%4, r=pick(s.seed,11);
    s.bow=way===1?3.0+1.8*r:way===2?-3.0-1.8*r:.8*(r-.5); s.arc=way===3?4.2+1.8*r:0; s.lift=2.5+1.3*pick(s.seed,12);
    // From a flower at the top edge a bow goes down the screen, never out of it.
    if(d.from.z<0) { s.lift*=.42; if(s.arc) s.arc*=.35; if(this.v.set(0,1,0).applyQuaternion(this.camera.quaternion).dot(s.side)*s.bow>0) s.bow*=-.8; }
  }

  /** Seconds the flower has lived by its own clock, and its flight by that clock: a longer flight is flown slower, not longer. */
  private own(s:Shot,t:number) { const f=s.d.hit-s.d.start, age=t-s.d.start; return Math.abs(f-FLIGHT)<1e-6?age:flown(age,f); }
  private span(s:Shot) { const f=s.d.hit-s.d.start; return Math.abs(f-FLIGHT)<1e-6?f:FLIGHT; }
  private part(s:Shot,t:number) { return sat(this.own(s,t)/this.span(s)); }
  /** Middle of the flower at `u` of its flight: up out of the heart, a held beat in clear air, then down, the last two fifths of the way in 0.12 s. */
  private place(s:Shot,u:number,to:T.Vector3) {
    // The slow rain drifts on instead of hanging still, and spends half the way in those last 0.12 s.
    const go=this.clearer?.27*u*(1.7-.7*u)+.73*sat((u-.34)/.66)**4.2:.09*ease(u/.30)+.91*sat((u-.27)/.73)**2.45, calm=this.reduced?.5:1, over=Math.sin(Math.PI*go**.75);
    to.lerpVectors(s.heart,s.end,go).addScaledVector(s.side,s.bow*calm*over);
    to.y+=s.lift*out(u/.21)*(1-ease((u-.33)/.50))+s.arc*calm*over;
    return to;
  }
  /** Heading of the fall at `u`. */
  private heading(s:Shot,u:number,to:T.Vector3) {
    this.place(s,Math.min(1,u+.02),to).sub(this.place(s,Math.max(0,u-.02),this.b));
    return to.lengthSq()<1e-6?to.copy(s.fall):to.normalize();
  }
  /** this.at, this.turn, this.wind for the flower at `t`; returns its opening and scale. */
  private stand(s:Shot,t:number) {
    const u=this.part(s,t), calm=this.reduced?.5:1, {a,b,look}=this;
    this.heading(s,u,this.wind); this.place(s,u,this.at);
    this.camera.getWorldDirection(look);
    const rush=ease((u-.36)/.5), age=this.own(s,t);
    // Along the fall as the play camera sees it, so a shape is read from the side and not end on.
    const w=b.copy(this.wind).addScaledVector(look,-.72*this.wind.dot(look)).normalize();
    a.set(0,.55,0).addScaledVector(look,-.60);
    if(s.kind===0) a.lerp(w,.80*ease((u-.16)/.26)*(1-.45*ease((u-.55)/.35)));
    else if(s.kind===1) a.multiplyScalar(1-.25*rush).addScaledVector(w,.42*rush);
    else if(s.kind===5) a.multiplyScalar(1-.10*rush).addScaledVector(w,.40*ease((u-.2)/.3));
    else a.addScaledVector(w,-.28*rush);
    // The axis leans its own way and nods slowly round.
    const nod=s.bearing+age*s.spin*.55*calm, lean=s.lean*(s.kind===0?.4:1)*(1-.3*rush);
    a.normalize().add(this.c.set(Math.sin(nod)*lean,0,Math.cos(nod)*lean)).normalize();
    this.turn.setFromUnitVectors(this.v.set(0,1,0),a).multiply(this.q2.setFromAxisAngle(this.v.set(0,1,0),s.seed+s.spin*calm*(age+.9*age*age)));
    const grown=ease(u/.25), over=1+.14*Math.sin(Math.PI*sat((u-.12)/.30));
    return {u,rush,open:s.open0*ease(u/.28)+(s.open1-s.open0)*(s.kind===0?ease((u-.50)/.34):ease((u-.34)/.5)),scale:s.radius*(.24+.76*grown)*over};
  }

  /** One petal, its seat already in this.leaf, on a flower at `at`, `turn`, `scale`. */
  private put(at:T.Vector3,turn:T.Quaternion,scale:number,energy:number,pale:number,seed:number,melt:number) {
    const l=this.leaf,p=this.pose, i=this.petals.mesh.count;
    if(i>=PETALS) return;
    p.position.copy(l.position).multiplyScalar(scale).applyQuaternion(turn).add(at);
    p.quaternion.copy(turn).multiply(l.quaternion); p.scale.copy(l.scale).multiplyScalar(scale);
    this.forms.setXYZW(i,this.form.x,this.form.y,this.form.z,this.form.w); this.dyes.setXYZW(i,this.dye.x,this.dye.y,this.dye.z,this.dye.w);
    this.petals.put(p,energy,pale,seed,melt);
  }
  /** The petals drawn from here on wear this flower's colour; `shine` −1..1 puts the sweep on it (at, radius). */
  private wear(b:Bloom,shine=FAR,at?:T.Vector3,radius=0) {
    const c=DYES[b.kind]!, k=.90+.2*pick(b.seed,17), h=.16*(pick(b.seed,18)-.5);
    this.dye.set(c[0]*k+Math.max(0,h),c[1]*k+h,c[2],at&&Math.abs(shine)<1.5?this.sweep.value.dot(at)+shine*radius*1.35:FAR);
  }
  /** A whole flower. `wind` presses its petals back by `push` and draws the trailing ones long. */
  draw(b:Bloom,at:T.Vector3,turn:T.Quaternion,scale:number,open:number,heat:number,wind:T.Vector3|null=null,push=0) {
    const rings=SHAPES[b.kind]!, into=this.c;
    if(wind) into.copy(wind).applyQuaternion(this.q.copy(turn).invert());
    for(let r=0;r<rings.length;r++) {
      const ring=rings[r]!, n=ring.n+(r<2&&!ring.hot?b.extra:0);
      for(let i=0;i<n;i++) {
        const h=(i+ring.turn)*tau/n, lean=wind&&b.kind!==0?push*.34*(into.x*Math.sin(h)+into.z*Math.cos(h)):0;
        seat(this.leaf,ring,n,i,open*(b.kind===5?1:1-.12*push),b.seed,0,this.form); this.leaf.rotateX(-lean);
        if(wind&&push) { const back=-(into.x*Math.sin(h)+into.z*Math.cos(h)); if(back>0) this.leaf.scale.z*=1+.42*push*back; }
        const hot=ring.hot??0;
        this.put(at,turn,scale,hot?hot+.5*heat:heat,sat(b.pale+ring.pale+(i%2?.06:-.06)),b.seed+r*2.7+i*.83,0);
      }
    }
  }

  /** 0–2: how hard strike `k` lands. */
  rank(k:number) { return this.shots[k]?.rank??0; }

  travel(k:number,t:number) {
    const s=this.shots[k]; if(!s) return;
    const {d}=s, age=t-d.hit, lead=t-d.start; this.wear(s);
    if(lead<-WAKEUP || age>.5) return;
    const {art,camera}=this, gain=this.reduced?.6:1;
    if(lead<0) {
      // A bud of light swells in the heart.
      const e=ease(1+lead/WAKEUP); this.stand(s,d.start);
      this.draw(s,this.at,this.turn,s.radius*.24*e,0,1.2+.8*e);
      art.glow.stamp(this.at.x,this.at.y,this.at.z,3.6*e,3.0*e,0,snow,.55*e*gain,camera); this.star(this.at,4.4*e,s.seed,1.4*e*gain,1,1);
      return;
    }
    if(age<0) {
      const {u,rush,open,scale}=this.stand(s,t), {at,wind}=this, birth=fade(lead,.05,.30), hush=1-.34*s.crowd;
      // The shine crosses it in the held beat and once more on the way down; it flares as it opens.
      const u1=(u-.17)/.17, u2=(u-.52)/.20, bloomed=Math.exp(-(((u-.28)/.07)**2));
      this.wear(s,u1>0&&u1<1?u1*2.6-1.3:u2>0&&u2<1?u2*2.6-1.3:FAR,at,scale);
      this.draw(s,at,this.turn,scale,open,.05+.16*rush+.50*birth+.20*bloomed,wind,rush); this.dye.w=FAR;
      // Halo and winding vapours behind the flower, streaming back in the fall.
      const p=this.pose; this.b.copy(wind).transformDirection(camera.matrixWorldInverse);
      p.position.copy(at).addScaledVector(this.look,scale*.9); p.quaternion.copy(camera.quaternion); p.rotateZ(Math.atan2(this.b.x,-this.b.y));
      const wide=(s.radius*.55+scale*.45)*4.3*(s.kind===0?.86:1), q=sat(lead/.42);
      p.scale.set(wide,wide*(1+.28*rush),1);
      this.aura.put(p,(.44+(this.clearer?-.16:.14)*rush+.40*birth+.22*bloomed)*(.4+.6*ease(lead/.1))*gain*hush,(1+s.seed*.37)*Math.sign(s.spin),rush,q);
      this.shine(s,t,lead,rush,open,scale,birth,gain);
      // Light on the ground gathers where it will land, long along the fall.
      const near=ease((u-.32)/.68), r=(3.0+4.2*near)*s.size, way=s.way+Math.PI/2;
      art.shade.stamp(d.to.x,.033,d.to.z,r*1.1,r*.9,way,0x081342,1,undefined,.40*near);
      for(let j=0;j<3;j++) { const w=r*(1.7-.45*j), back=.6*j*near; art.floor.stamp(d.to.x-s.fall.x*back,.073+j*.001,d.to.z-s.fall.z*back,w*1.35,w*.75,way,j<2?blue:mint,(.12+.04*j)*near); }
    }
    if(age<GONE) this.tail(s,t,age);
    this.crumbs(s,t,gain);
  }

  /** One sparkle: `cold` 0 indigo – 1 ice white; `long` 0 a grain – 1 a star. */
  private star(at:T.Vector3,size:number,angle:number,power:number,cold:number,long:number,prism=0) {
    if(power<.03||size<.05) return;
    const p=this.pose; p.position.copy(at); p.quaternion.copy(this.camera.quaternion); p.rotateZ(angle); p.scale.set(size,size,1);
    const c=PRISM[prism&3]!; this.sparks.put(p,power*(.34+.62*cold)*c[0],power*(.58+.42*cold)*c[1],power*1.08*c[2],long);
  }
  /** The beating heart, the glints that jump from tip to tip as the flower turns, and the diamond dust of its birth. */
  private shine(s:Shot,t:number,lead:number,rush:number,open:number,scale:number,birth:number,gain:number) {
    const {art,camera,at,a,v}=this, beat=.80+.20*Math.sin(t*13+s.seed*5), calm=this.clearer?1-.45*rush:1;
    const heart=a.set(0,s.kind===0?.95:s.kind===5?.50:s.kind===1?.10:.22,0).multiplyScalar(scale).applyQuaternion(this.turn).add(at), hw=scale*(s.kind===0?1.1:1.7);
    art.glow.stamp(heart.x,heart.y,heart.z,hw,hw,0,mint,(.16+.12*rush+.3*birth)*beat*(1-.45*s.crowd)*calm*calm,camera);
    this.star(heart,scale*(1.7+.4*rush+1.2*birth),s.seed+t*.5*Math.sign(s.spin),(.85+.4*rush+.6*birth)*beat*gain*(1-.3*s.crowd)*calm,1,.95);
    const ring=SHAPES[s.kind]![0]!, n=ring.n+s.extra;
    for(let i=0;i<n;i++) {
      seat(this.leaf,ring,n,i,open,s.seed,0,this.form);
      const tip=tipOf(this.leaf,this.form,v).applyQuaternion(this.turn);
      // The flash jumps from tip to tip, five in turn, a tenth of a second each, two alight at a time.
      const turn=((i*3)%5+(i%2)*.4)*.052, beat=(lead-.10-turn+2)%.26, wink=beat<.10&&lead>.08?Math.sin(Math.PI*beat/.10)**.7:0;
      if(wink<.06) continue;
      this.star(tip.multiplyScalar(scale).add(at).addScaledVector(this.look,-1.1),(2.6+3.5*wink)*(.62+.38*s.size),.30*Math.sin(i*2.4+s.seed),1.9*wink*gain*calm,1,1,i%4===1?1:i%4===2?2:0);
    }
    lead=this.own(s,t); if(lead>.62) return;
    for(let j=0;j<26*gain;j++) {
      const f=pick(s.seed,j+40), g=pick(s.seed,j+71), h=j*2.4+s.seed, r=s.radius*(.5+1.5*f)*out(lead/.24), into=ease((lead-.16-.12*g)/.34), end=.42+.2*g;
      v.set(Math.sin(h)*r,(.9*g-.2)*r,Math.cos(h)*r).multiplyScalar(1-.72*into).add(a.copy(s.heart).lerp(at,Math.max(into,.5*ease(lead/.2))));
      this.star(v,(.45+1.0*g*g)*(1+.4*Math.sin(t*23+j)),h,1.3*ease(lead/.05)*fade(lead,end-.2,end)*gain,.4+.6*f,g>.55?.9:.15,j%4);
    }
  }

  /** The trail follows the flower's own past, wide as the flower; its turning winds two vapours round it. */
  private tail(s:Shot,t:number,age:number) {
    if(this.used>=TRAILS) return;
    const {places,dirs,cells,moods,v,a,b,c,look}=this, first=this.used++*STRIPS*SAMPLES*2;
    const span=this.span(s), now=this.own(s,t)/span, rush=ease((now-.36)/.5), power=ease((now-.05)/.12)*(this.clearer?.40+.60*ease((now-.52)/.26):.42+.58*ease((now-.27)/.20))*fade(age,.02,GONE), last=this.wind, lag=LAG*(1-sat(age/GONE))**1.5, tint=.99*sat(DYES[s.kind]![3]+.16*(pick(s.seed,19)-.5));
    this.camera.getWorldDirection(look);
    let metres=0;
    for(let i=0;i<SAMPLES;i++) {
      const u=i/(SAMPLES-1), q=now-lag*u**1.15/span, part=sat(q);
      this.place(s,part,a); if(i) metres+=a.distanceTo(last); last.copy(a);
      this.heading(s,part,c); // spends b
      const land=age>0?ease(a.distanceTo(s.end)/4.5):1;
      const wound=s.seed+s.spin*2.2*(q*span)+u*6.6*Math.sign(s.spin);
      const side=b.crossVectors(c,look).normalize();
      for(let k=0;k<STRIPS;k++) {
        v.copy(a).addScaledVector(look,s.radius*(k?.15:.55)*(1-u));
        const wide=s.radius*(s.kind===0?.62:s.kind===4?.70:.80);
        if(k) { const h=wound+(k-1)*tau/(STRIPS-1); v.addScaledVector(side,Math.sin(h)*wide*(1.18-.55*u)).addScaledVector(look,Math.cos(h)*wide*.8); }
        const half=k?s.radius*(.24+.26*u)*(.3+.7*sat(u/.15)):wide*(.66+.34*sat(u/.16))*(1-u)**.66*1.06;
        const at=first+(k*SAMPLES+i)*2;
        for(let w=0;w<2;w++) {
          places.setXYZ(at+w,v.x,v.y,v.z); cells.setXYZW(at+w,u,w*2-1,half,land*power*(k?1.05:.80+.20*rush)*(1-.18*s.crowd));
          moods.setXYZW(at+w,s.seed*.31+k*.37,metres,tint+(k?2:0),rush);
        }
      }
    }
    for(let k=0;k<STRIPS;k++) for(let i=0;i<SAMPLES;i++) {
      const at=first+(k*SAMPLES+i)*2, f=first+(k*SAMPLES+Math.max(0,i-1))*2, g=first+(k*SAMPLES+Math.min(SAMPLES-1,i+1))*2;
      v.set(places.getX(f)-places.getX(g),places.getY(f)-places.getY(g),places.getZ(f)-places.getZ(g));
      if(v.lengthSq()<1e-6) v.copy(s.fall);
      for(let w=0;w<2;w++) dirs.setXYZ(at+w,v.x,v.y,v.z);
    }
  }

  /** Diamond dust left in the air along the way, large and small: it twinkles, sinks and goes out 0.4–0.9 s later. A few tiny
   * petals and cold puffs go with it. */
  private crumbs(s:Shot,t:number,gain:number) {
    const {art,camera,a,b,v}=this, {d}=s, span=this.span(s), slow=d.hit-d.start-span>1e-6, n=Math.round(72*gain);
    for(let j=0;j<n;j++) {
      // Shed thickest in the dive, where the flower is fast.
      const f=(j*.754877+s.seed)%1, g=(j*.569840+s.seed*3)%1, bit=j%13===5, born=.10+.89*((j+.7*f)/n)**.72, since=t-d.start-(slow?clocked(born*span,d.hit-d.start):born*span), life=.42+.48*g;
      if(since<0 || since>life) continue;
      const q=since/life; this.place(s,born,a); this.place(s,Math.max(0,born-.03),b); b.subVectors(a,b);
      // Half of it lies inside the body of the trail, the rest round it.
      const slip=.8*(1-(1-q)**2), h=j*2.4+s.seed, r=(j%2?.18+.40*f:.55+.75*f)*s.radius+.55*q;
      v.set(a.x+b.x*slip+r*Math.sin(h),Math.max(.15,a.y+b.y*slip+r*Math.cos(h*1.3)-1.5*since*since*(1+g)),a.z+b.z*slip+r*Math.cos(h));
      if(bit) {
        this.leaf.position.set(0,0,0); this.leaf.quaternion.identity(); this.leaf.scale.setScalar(1); this.form.set(1.1,1.1,.4,.6);
        this.q.setFromAxisAngle(this.look.set(Math.sin(h),.4,Math.cos(h)).normalize(),h+since*9);
        this.put(v,this.q,(.42+.38*g)*s.size*ease(q/.12),.7,s.pale,h,.8*ease((q-.4)/.6));
        continue;
      }
      const big=j%9===4, mid=j%3===0, wink=.30+.70*Math.abs(Math.sin(since*(9+7*f)+j*1.7))**3, w=big?2.5+1.4*f:mid?1.35+.9*f:.55+.42*f;
      this.star(v,w*(.75+.25*wink)*(big?1.12:1),h,(big?1.45:mid?1.35:1.45)*wink*ease(q/.06)*fade(q,.45,1)*gain,.45+.55*f,big||mid?1:.1,big?j%4%3:j%5===2?2:j%5===3?1:0);
      if(j%11===0) { const m=1.5+2.1*q; art.mist.stamp(v.x,v.y,v.z,m,m,h,0x74b4ff,.24*gain*ease(q/.15)*fade(q,.3,1),camera,5+q*34); }
    }
  }

  /** The flower breaks: its own petals, grown large, thrown on along its way; blades of ice stand up for a moment. */
  shatter(k:number,age:number,cool:number) {
    const s=this.shots[k]; if(!s) return;
    const {d}=s, gain=this.reduced?.6:1, {c,v}=this;
    this.wear(s); this.contact.draw(d.to.x,d.to.z,s.way,s.kind,s.seed,s.size,s.index,s.rank,age,cool,gain);
    if(age>1.35) return;
    this.glitter(s,age,gain);
    const dx=Math.sin(s.way), dz=Math.cos(s.way), small=s.foot/s.radius; // a full-size flower breaks no larger than v16's
    if(age<.045) {
      // Two frames: the flower itself, thrown wide and burning, is the flash.
      const {open,scale}=this.stand(s,d.hit);
      this.draw(s,this.at,this.turn,small<1?scale*Math.max(1,small*(1.10+7*age)):scale*(1.10+7*age),Math.max(open,1)+.12+5*age,2.3-14*age);
    }
    if(age<.36) {
      // Hard splinters shot on along the fall.
      const n=this.reduced?3:5+3*s.rank, burn=fade(age,.05,.22);
      for(let j=0;j<n;j++) {
        const f=pick(s.seed,j+50), g=pick(s.seed,j+60), h=s.way+(j-(n-1)/2)*(1.7/n)+.30*(f-.5), u=out(age/.30), go=(1.2+(3.4+3.4*g)*u)*s.size;
        const y=.35+(2.2+3.4*f)*u*(1-.72*u)*s.size;
        this.leaf.position.set(0,0,0); this.leaf.quaternion.identity(); this.leaf.scale.set(1,1,1); this.form.set(.34+.16*f,.8,.12,1);
        this.q.setFromAxisAngle(this.look.set(0,1,0),h).multiply(this.q2.setFromAxisAngle(this.look.set(1,0,0),-.62*(1-u)*(.4+f)));
        this.put(v.set(d.to.x+Math.sin(h)*go,y,d.to.z+Math.cos(h)*go),this.q,(1.6+1.5*f)*s.size*(.5+.5*ease(age/.05)),.2+1.2*burn,.62,s.seed+j*1.3,ease((age-.09-.06*f)/.15));
      }
    }
    if(age<.52) {
      // The ground answers with a lotus of ice: tall blades fanned out along the fall, up in four frames, then eaten.
      // A heavy blow raises a full crown, the others a low one, so the hits keep a rank and the field stays open.
      const crown=s.rank===2, n=this.reduced?5:crown?11:s.rank?7:5;
      for(let j=0;j<n;j++) {
        const f=pick(s.seed,j+20), g=pick(s.seed,j+30), h=s.way+(j-(n-1)/2)*.50+.42*(f-.5), front=.5+.5*Math.cos(h-s.way), up=out((age-.010*(j%4))/.085), size=s.foot*(.95+.55*f+.95*front)*(crown?1.12:s.rank?.74:.58)*up;
        if(size<.05) continue;
        this.leaf.position.set(0,0,0); this.leaf.rotation.set(0,h,0); this.leaf.rotateX(-(.36+.42*g+.30*(j%2))); this.leaf.rotateZ(.8*(f-.5)); this.leaf.scale.setScalar(1);
        this.form.set(.60+.25*g,1.2,.45,1);
        this.put(v.set(d.to.x+.9*Math.sin(h)+dx*.6,.02,d.to.z+.9*Math.cos(h)+dz*.6),this.q.identity(),size,-.25+1.75*fade(age,.03,.17),sat(s.pale+.25*(j%2)),s.seed+j,ease((age-(crown?.20:.13)-.08*f)/.24));
      }
    }
    if(age<.034) return;
    const {open,scale}=this.stand(s,d.hit), at=this.at, turn=this.turn, rings=SHAPES[s.kind]!; let made=0;
    for(let r=0;r<rings.length;r++) {
      const ring=rings[r]!; if(!ring.thrown) continue;
      const n=ring.n+(r<2?s.extra:0);
      for(let i=0;i<n;i++) {
        if(this.reduced && i%2) continue; if(++made>9) return;
        const f=pick(s.seed+r,i*1.3), g=pick(s.seed+i,r+5.1), life=.36+.30*f, air=Math.min(age,life), skip=sat((age-life)/.22), melt=ease((age-.26-.20*g)/.26);
        if(melt>=1) continue;
        seat(this.leaf,ring,n,i,open,s.seed,0,this.form);
        // From its place on the flower outwards, most of it onwards.
        const way=v.set(this.leaf.position.x,0,this.leaf.position.z).applyQuaternion(turn); way.y=0; way.normalize();
        const go=(4.2+8.0*g)*(air+.10*out(skip)), on=(7.0+9.5*f)*(air+.12*out(skip));
        const seatAt=c.copy(this.leaf.position).multiplyScalar(scale).applyQuaternion(turn).add(at);
        const x=seatAt.x+way.x*go+dx*on, z=seatAt.z+way.z*go+dz*on, y0=Math.max(.2,seatAt.y), y=y0*(1-air/life)+.14+(17+9*g)*air*(life-air)+.8*skip*(1-skip);
        const spin=(air+.06*out(skip))*(8+9*g)*(i%2?1:-1), start=this.q2.copy(turn).multiply(this.leaf.quaternion);
        this.q.setFromAxisAngle(c.set(way.z,.35*(f-.5),-way.x).normalize(),spin).multiply(start);
        this.leaf.position.set(0,0,0); this.leaf.quaternion.identity();
        const size=scale*(1-(1-small)*ease(age/.2))*(.66+.34*f)*(1-.25*ease(age/.5));
        this.put(v.set(x,y,z),this.q,size,.1+1.05*fade(age,.03,.16),sat(s.pale+ring.pale),s.seed+r*2.7+i*.83,melt);
      }
    }
  }

  /** Diamond dust thrown out of the hit; the slow half settles and keeps winking on the frost. */
  private glitter(s:Shot,age:number,gain:number) {
    const {d}=s, v=this.v, n=Math.round((30+9*s.rank)*gain), dx=Math.sin(s.way), dz=Math.cos(s.way);
    for(let j=0;j<n;j++) {
      const f=pick(s.seed,j+101), g=pick(s.seed+3,j+131), life=.45+.85*g; if(age>life) continue;
      const h=j*2.4+s.seed+1.2*(f-.5), u=out(age/(.32+.3*g)), r=(1.2+4.6*f*(.5+.5*g))*u*s.size, up=(1.4+4.2*g)*(1-f*.4), air=.5+.35*g, q=age/life;
      v.set(d.to.x+r*Math.sin(h)+dx*1.9*u,.22+Math.max(0,4*up*(age/air)*(1-age/air)),d.to.z+r*Math.cos(h)+dz*1.9*u);
      const wink=age<.12?1.35:.25+.75*Math.abs(Math.sin(age*(8+8*f)+j))**3, big=j%7===2;
      this.star(v,(big?3.1+1.5*f:.70+1.15*f*f)*(.8+.2*wink),h,1.5*wink*fade(q,.45,1)*gain,.45+.55*f,big||j%3===0?1:.15,big?j%4:j%3);
    }
  }

  flush(t:number) {
    this.time.value=t;
    this.sweep.value.set(.80,.60,0).applyQuaternion(this.camera.quaternion);
    const live=this.petals.mesh.count; if(live) { uploadLivePrefix(this.forms,live); uploadLivePrefix(this.dyes,live); }
    const m=this.trails, n=this.used*STRIPS*SAMPLES*2; this.used=0;
    if(!(m.visible=n>0)) return;
    m.geometry.setDrawRange(0,n/(SAMPLES*2)*(SAMPLES-1)*6);
    for(const at of [this.places,this.dirs,this.cells,this.moods]) { at.clearUpdateRanges(); at.addUpdateRange(0,n*at.itemSize); at.needsUpdate=true; }
  }
  clear() { this.used=0; this.count=0; this.trails.visible=false; }
  dispose() { this.trails.removeFromParent(); this.trails.geometry.dispose(); this.trails.material.dispose(); }
}
/** The switch: IceMeteorCast's seventh argument, with `lotusLight()` as its sixth. Always the approved slow rain's flowers (`clearer`). */
export const lotusLook:ProjectileLookFactory=(art,root,camera,gain,light)=>{
  if(!light) throw new Error("lotusLook needs lotusLight()");
  const rain=new LotusRain(art,root,camera,light.noise,gain<1,true);
  return {
    get gain() { return rain.reduced?.6:1; }, set gain(v:number) { rain.reduced=v<1; },
    linger:-Infinity, draw() {}, ownContact:true,
    prepare(k,d,flower) { rain.prepare(k,d,flower); },
    travel(k,t) { rain.travel(k,t); },
    shatter(k,age,cool) { rain.shatter(k,age,cool); },
    flush(t) { rain.flush(t); },
    rank(k) { return rain.rank(k); },
    clear() { rain.clear(); },
    dispose() { rain.dispose(); },
  };
};
