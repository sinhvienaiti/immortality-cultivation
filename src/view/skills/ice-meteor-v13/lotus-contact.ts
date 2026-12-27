// Source: games/.wt-ic-meteor-v13/src/view/skills/ice-meteor-v13/lotus-contact.ts (owner-approved v16s1, sha256 2f2517b9251d). Picture unchanged; a pow guarded.
/** Ice Meteor Rain v16: what a small lotus does to the ground. Three draws for every strike: the torn frost front with
 * height, the frost print and cracks (one print per flower shape), the two-frame burst. */
import * as T from "three";
import { fade, out, sat, tau, type Batch, type WinterArt } from "./art";
import { RAMP } from "./lotus-light";

/** A disc of rings, unit radius, for the front. */
function disc(turns=96,rings=14) {
  const xyz:number[]=[], uv:number[]=[], faces:number[]=[];
  for(let i=0;i<=rings;i++) for(let j=0;j<=turns;j++) {
    const v=i/rings, a=j/turns*tau;
    xyz.push(Math.sin(a)*v,0,Math.cos(a)*v); uv.push(j/turns,v);
    if(i<rings&&j<turns) { const k=i*(turns+1)+j; faces.push(k,k+1,k+turns+1,k+1,k+turns+2,k+turns+1); }
  }
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(xyz,3)); g.setAttribute("uv",new T.Float32BufferAttribute(uv,2)); g.setIndex(faces);
  return g;
}

/** tone: age 0–1, seed, strength, height. Premultiplied, so the front hides the floor it runs over. */
const front=(noise:T.Texture)=>new T.ShaderMaterial({
  uniforms:{uGrain:{value:noise}}, transparent:true, depthWrite:false, toneMapped:false, side:T.DoubleSide, forceSinglePass:true,
  blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
  vertexShader:`
    attribute vec4 tone; uniform sampler2D uGrain; varying vec4 vT; varying vec2 vUv; varying float vUp;
    void main(){
      vT=tone; vUv=uv; float v=uv.y,u=tone.x;
      float n=texture2D(uGrain,vec2(uv.x+tone.y*.31,tone.y*.17+u*.06)).r, m=texture2D(uGrain,vec2(uv.x*6.+tone.y,.4+tone.y*.3)).r;
      float reach=.66+.44*n+.34*(m-.45);
      vUp=exp(-(v-.78)*(v-.78)*39.)*max(0.,.35+.8*(n-.3)+1.2*(m-.4))*sin(3.14*min(1.,u*1.15+.18));
      vec3 p=vec3(position.x*reach,vUp*tone.w,position.z*reach);
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
    }`,
  fragmentShader:RAMP+`
    uniform sampler2D uGrain; varying vec4 vT; varying vec2 vUv; varying float vUp;
    void main(){
      float v=vUv.y,u=vT.x,ph=vT.y;
      // Spray combed outwards: long streaks from the hit, a bright leading edge that feathers into them, gone in shreds.
      float w=texture2D(uGrain,vec2(vUv.x*2.+ph*.7,v*.4+ph)).r-.5;
      vec2 q=vec2(vUv.x*4.+w*.45+ph,v*.30-u*.30+ph*.3); float comb=texture2D(uGrain,q).g*.55+texture2D(uGrain,q*vec2(2.,1.3)+.37).r*.65-.08, lump=texture2D(uGrain,vec2(vUv.x*3.+w*.3+ph*.6,v*.4-u*.3)).r;
      float lip=smoothstep(.50,.84,v)*smoothstep(1.,.80,v+.24*(lump-.4)), wake=smoothstep(.04,.60,v)*smoothstep(1.,.70,v);
      float mass=lip*(.35+1.15*comb)+wake*(.10+.80*comb*comb);
      float eat=smoothstep(u*1.10-.40,u*1.10-.10,lump*.55+comb*.45);
      float a=clamp(mass*eat*1.35,0.,1.)*(1.-u*u)*(.55+.45*smoothstep(0.,.10,u))*vT.z, hot=max(0.,1.-u*3.6);
      // Hard and white at the lip for the first frames, then deep blue spray.
      vec3 c=mix(vec3(.015,.075,.52),vec3(.05,.44,.94),clamp(comb*.8+lip*.45+.2*vUp,0.,1.))+vec3(.42,.40,.16)*lip*comb*(1.-smoothstep(.1,.7,u));
      c+=vec3(.42,.72,.84)*(lip*1.1*comb+comb*comb*wake*.6)*hot;
      gl_FragColor=vec4(min(vec3(1.7),c)*a,a*.34);
    }`,
});

/** Frost print. tone: growth 0–1, heat, flower kind + crack picture·8, seed (whole) + strength (fraction). */
const print=(noise:T.Texture,cracks:readonly T.Texture[])=>new T.ShaderMaterial({
  uniforms:{uGrain:{value:noise},c0:{value:cracks[0]},c1:{value:cracks[1]},c2:{value:cracks[2]},c3:{value:cracks[3]}},
  transparent:true, depthWrite:false, toneMapped:false, blending:T.AdditiveBlending,
  vertexShader:`attribute vec4 tone; varying vec4 vT; varying vec2 vUv; void main(){ vT=tone; vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }`,
  fragmentShader:`
    uniform sampler2D uGrain,c0,c1,c2,c3; varying vec4 vT; varying vec2 vUv;
    float hash(float n){ return fract(sin(n*91.3458)*47453.5453); }
    // One ring of pressed petals: n petals, reach, half width, how round, gone missing.
    vec2 ring(vec2 p,float n,float reach,float wide,float blunt,float ph,float lost,float grain){
      float a=atan(p.x,p.y+1e-6), k=floor((a+ph)*n/6.28318+.5), r1=hash(k+ph*7.), r2=hash(k*3.1+ph*13.);
      if(r2<lost) return vec2(0.);
      float c=k*6.28318/n-ph+(r1-.5)*1.5/n; vec2 d=vec2(sin(c),cos(c));
      float len=reach*(.72+.5*r2), u=(dot(p,d)-.012)/len, x=dot(p,vec2(d.y,-d.x))/len;
      if(u<=0.||u>=1.) return vec2(0.);
      float s=abs(x)/max(.001,wide*pow(max(0.,sin(3.14159*pow(max(0.,u),.8))),blunt));
      float body=1.-smoothstep(.86,1.06,s+.42*(grain-.42));
      return vec2(body*(.30+.7*smoothstep(.45,.95,s)+.55*exp(-s*s*40.)),body);
    }
    void main(){
      vec2 p=vUv-.5; float d=length(p), kind=mod(vT.z,8.), pic=floor(vT.z/8.), ph=floor(vT.w)*.731, power=fract(vT.w);
      float grain=texture2D(uGrain,p*1.7+ph*.13).r, fine=texture2D(uGrain,p*4.3+ph*.3).g;
      vec2 q=pic>1.5?vec2(-vUv.x+1.,vUv.y):vUv;
      float crack=pic<.5?texture2D(c0,q).r:pic<1.5?texture2D(c1,q).r:pic<2.5?texture2D(c2,q).r:texture2D(c3,q).r;
      vec2 leaf;
      if(kind<.5) leaf=ring(p,4.,.31,.20,.9,ph,.0,grain);                      // bud: four blades
      else if(kind<1.5) leaf=ring(p,5.,.24,.38,.55,ph,.0,grain);               // cup: a tight clover
      else if(kind<2.5) leaf=ring(p,7.,.31,.33,.5,ph,.12,grain);               // open: broad petals, some lost
      else if(kind<3.5) leaf=max(ring(p,10.,.34,.17,.8,ph,.1,grain),ring(p,7.,.20,.26,.7,ph+.4,.0,grain)*.9); // full: two rows
      else if(kind<4.5) leaf=ring(p,11.,.42,.085,1.1,ph,.15,grain);            // star: long needles
      else leaf=ring(p+vec2(0.,-.06),8.,.38,.13,.9,ph,.38,grain);              // swept: a broken fan
      float grow=1.-smoothstep(vT.x*.56,vT.x*.56+.05,d+.05*(grain-.5));
      // The light of the hit runs out through the cracks, then sinks.
      float run=(d-vT.x*.50)/.075; run=exp(-run*run)*vT.y;
      vec3 c=mix(vec3(.012,.085,.34),vec3(.24,.66,1.),clamp(vT.y*vT.y*.8+run*.6,0.,1.));
      float line=crack*(1.05+1.2*run)+leaf.x*(.55+.35*fine)*(.75+.7*vT.y)+run*fine*.30*smoothstep(.46,.30,d);
      gl_FragColor=vec4(min(vec3(1.05),c*line*grow*power*1.02),1.);
    }`,
});

/** The hit's light. tone: age 0–1, seed, strength, petals of the flower that broke. Its own petals, torn; never a ball. */
const burst=(noise:T.Texture)=>new T.ShaderMaterial({
  uniforms:{uGrain:{value:noise}}, transparent:true, depthWrite:false, depthTest:false, toneMapped:false, blending:T.AdditiveBlending,
  vertexShader:`attribute vec4 tone; varying vec4 vT; varying vec2 vUv; void main(){ vT=tone; vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }`,
  fragmentShader:`
    uniform sampler2D uGrain; varying vec4 vT; varying vec2 vUv;
    void main(){
      vec2 p=(vUv-.5)*2.; float d=length(p), a=atan(p.y,p.x+1e-6)/6.28318, u=vT.x;
      float ray=texture2D(uGrain,vec2(a*2.+vT.y,vT.y*.37+u*.08)).r, fine=texture2D(uGrain,vec2(a*5.+vT.y*1.7,d*.18-u*.4)).g;
      // Petals of light, each its own length, one long spray along the fall (+y).
      float n=floor(vT.w), at=a*n+fract(vT.y), id=floor(at+.5), wild=fract(sin(id*12.7+vT.y*9.)*437.5);
      float on=max(0.,cos(a*6.28318-1.5708)); on*=on;
      float reach=(.42+.42*wild+.24*on)*(.85+.4*ray), run=min(1.,d/reach), x=abs(at-id)*6.28318/n*d;
      // A blade: widest at a third of its length, drawn out to a point.
      float blade=smoothstep(1.,.1,x/max(.004,.105*sqrt(run)*(1.-run)*2.6+.008*(1.-run)))*(1.-run);
      float body=max(blade*(.75+.5*fine),pow(max(0.,1.-d/(.30+.16*ray)),2.)), core=exp(-d*d*110.)*(1.-smoothstep(.1,.4,u));
      float eat=smoothstep(u*1.2-.35,u*1.2,fine*.6+.6*(1.-d));
      vec3 c=mix(vec3(.04,.30,.98),vec3(.95,1.25,1.40),smoothstep(.30,.9,body))*body*(1.-u*u)*eat*1.7+vec3(1.4,1.8,2.0)*core;
      gl_FragColor=vec4(c*vT.z*smoothstep(1.,.8,d),1.);
    }`,
});

export class LotusContact {
  private readonly front:Batch; private readonly prints:Batch; private readonly bursts:Batch;
  private readonly pose=new T.Object3D(); private readonly along=new T.Vector3();
  constructor(private readonly art:WinterArt,private readonly camera:T.Camera,noise:T.Texture) {
    const m=art.maps;
    this.prints=art.batch("lotus-print",40,new T.PlaneGeometry(),print(noise,[m.cracks,m.fault,m.cracks,m.fault]),4.2);
    this.front=art.batch("lotus-front",12,disc(),front(noise),9.1);
    this.bursts=art.batch("lotus-burst",10,new T.PlaneGeometry(),burst(noise),14.2);
  }
  /** `way`: heading of the fall over the ground (rad, 0 = +z); `size` 0.75–1.35; `rank` 0–2: how hard; `cool` 1→0 as the ground forgets. */
  draw(x:number,z:number,way:number,kind:number,seed:number,size:number,index:number,rank:number,age:number,cool:number,gain:number) {
    const p=this.pose, fx=Math.sin(way), fz=Math.cos(way), r1=Math.abs(Math.sin(seed*37.7)), big=size*(.92+.22*r1), hard=[.62,.80,1][rank]!, broad=[.92,1.02,1.22][rank]!;
    // Print: the flower's own shape, turned and stretched its own way.
    const w=11.2*big*(.92+.2*Math.abs(Math.cos(seed*5)));
    p.position.set(x+fx*.5,.078+.0012*(index%7),z+fz*.5); p.rotation.set(-Math.PI/2,0,way+Math.PI+(kind===5?0:seed*3.1)); p.scale.set(w*(.86+.2*r1),w,1);
    const heat=fade(age,.05,.95);
    this.prints.put(p,.16+.84*out(age/.20),heat,kind+8*(index*3%4),1+index%23+Math.min(.98,.90*cool*(.34+.66*fade(age,.10,.80))));
    // Front: longer along the fall, a second slower one only behind the heaviest.
    // Full width in seven frames; from there on a third of its light, so the next blow and the foes stay clear.
    const u=sat(age/.40);
    if(u<1) {
      const r=(5.1+.7*r1)*big*broad*(.22+.70*out(age/.12)+.10*u);
      p.position.set(x+fx*r*.16,.10,z+fz*r*.16); p.rotation.set(0,way,0); p.scale.set(r*.94,1,r*1.24);
      this.front.put(p,u,seed*1.7+index*.37,gain*hard*(.34+.66*fade(age,.08,.25)),(1.3+.8*r1)*big*broad);
    }
    if(age<.12) {
      const q=age/.12, s=(10.2+3.2*r1)*big*broad*(.74+.5*out(q));
      this.along.set(fx,0,fz).transformDirection(this.camera.matrixWorldInverse);
      p.position.set(x+fx*.6,.9,z+fz*.6); p.quaternion.copy(this.camera.quaternion); p.rotateZ(Math.atan2(-this.along.x,this.along.y)); p.scale.set(s*.92,s*1.04,1);
      this.bursts.put(p,q,seed*2.3+index*.61,gain*(.62+.38*hard),[5,6,7,10,8,9][kind]!);
    }
    this.art.floor.stamp(x,.086,z,10*big*(.5+.5*out(age/.2)),8.4*big*(.5+.5*out(age/.2)),way,0x2f7dff,.62*hard*fade(age,.02,.26)*gain);
  }
}
