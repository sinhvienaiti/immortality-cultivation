export const rows = 36;
type Quad = [number, number, number, number];
export interface Tail {
  name: string;
  crop: Quad;
  atlas: [number, number];
  spine: Quad;
  bounds: Quad;
  reach: number;
  onset: number;
  delay: number;
  phase: number;
  roll: number;
  guides?: number;
  lift?: number;
}
export function piece(name:string,crop:Quad,u:number,v:number,spine:Quad,reach:number,
               onset:number,delay:number,phase:number,roll:number): Tail {
  // Work in the local frame of the fibre, including the diagonal ties.
  const [x,y,tx,ty]=spine, length=Math.hypot(tx-x,ty-y);
  const ax=(tx-x)/length, ay=(ty-y)/length;
  const cx=crop[0]+crop[2]/2-x, cy=crop[1]+crop[3]/2-y;
  const w=Math.abs(ay)*crop[2]+Math.abs(ax)*crop[3];
  const h=Math.abs(ax)*crop[2]+Math.abs(ay)*crop[3];
  const bounds:Quad=[ay*cx-ax*cy-w/2,ax*cx+ay*cy-h/2,w,h];
  return {name,crop,atlas:[u,v],spine,bounds,reach,onset,delay,phase,roll};
}
// Preserve the lake's gust profile and the same 0.851 painted-to-screen
// calibration. Indoors only the clock and the strength change.
const period = 4*Math.PI/2.53;
// Look ahead to every other crest of the unchanged reed field just left
// of the portrait. Search +/- 0.50 s on a 60 Hz clock, once per crest.
export function reedCrest(n:number, offset:number) {
  const x=420, delay=.31;
  const centre=(Math.PI/2+.0046*x)/2.53+delay+n*period;
  let at=centre, peak=-Infinity;
  for (let i=-30;i<=30;i++) {
    const age=centre+i/60, t=age+offset;
    const wave=2.53*(age-delay)-.0046*x;
    const wind=.76*Math.sin(wave)+.36*Math.sin(1.62*wave+.4*Math.sin(t*.84))
      +.29*Math.sin(3.14*t-.011*x-2.1*delay)+.36;
    if (wind>peak) { peak=wind; at=age; }
  }
  return {at, power:.83+.17*Math.cos(2.48*n+.25)};
}

// Integrate in angular coordinates. A link has no radial degree of freedom.
// The two neighbour passes damp kinks, then arc-length sampling turns the
// 16 tangents into a smooth strip without shortening a curved lock.
const links=16;
class Chain {
  angle=new Float64Array(links+1);
  old=new Float64Array(links+1);
  velocity=new Float64Array(links+1);
  tick=-Infinity;
  rotation=0;
  swing=0;
  constructor(readonly part:Tail) {}
}
function noise(t:number,seed:number) {
  const n=Math.floor(t), f=t-n;
  const a=Math.imul(n+seed,0x6c8e9cf5);
  const b=Math.imul(n+1+seed,0x6c8e9cf5);
  const x=Math.imul(a^(a>>>16),0x45d9f3b);
  const y=Math.imul(b^(b>>>16),0x45d9f3b);
  return (x+(y-x)*f*f*(3-2*f))/2147483648;
}

export class LakeWind {
  private cycle=-Infinity;
  private offset=0;
  private crest={at:0,power:0};
  private previous=this.crest;
  readonly edges=new Float32Array(4*(rows+1));
  private splits=new Map<Tail,Tail[]>();
  private chains=new Map<Tail,Chain>();
  readonly joints=new Float32Array(4*(rows+1));

  advance(age:number,offset:number) {
    // Switch between crests in the lull. The compact envelopes are zero here.
    const cycle=Math.floor(age/period);
    if(cycle!==this.cycle || offset!==this.offset) {
      this.previous=cycle===this.cycle+1 && offset===this.offset ? this.crest : reedCrest(cycle-1,offset);
      this.cycle=cycle;
      this.offset=offset;
      this.crest=reedCrest(cycle,offset);
    }
  }

  private pressure(clock:number,crest:{at:number,power:number}) {
    const d=clock-crest.at;
    const z=d/(d<0?.665:.87);
    const fade=Math.max(0,Math.min(1,(d+1.16)*3,(3.54-d)*2));
    const envelope=fade*fade*(3-2*fade);
    return envelope*(1.155*Math.exp(-z*z)*crest.power-.28*Math.exp(-(((d-1.32)/.55)**2)));
  }

  private step(c:Chain,t:number,rotation:number) {
    const {onset,phase,delay,spine}=c.part;
    const clock=t-onset-(spine[0]-230)*.00036-phase*.028;
    const gust=this.pressure(clock,this.crest)+this.pressure(clock,this.previous);
    const air=noise(clock*.87,Math.floor(this.offset*143));
    const eddy=noise(clock*1.08,Math.floor(phase*107));
    // The weaker intervening reed crest keeps the response near .4 Hz.
    const half=period*.5;
    const local=clock-1.69;
    const beat=local-half*Math.round(local/half);
    const sweep=(.26+.08*air)*(2*Math.exp(-3.1*beat*beat)-1);
    const entry=Math.min(1,t*2);
    const wind=(gust+Math.max(0,1-gust)*(sweep+.14*air+.08*eddy))*entry*entry*(3-2*entry);
    // One updraft on entry. Drive the existing chain, never the body.
    // Short impulse leaves the tips time to settle in the first 1.2 s.
    let lift=0;
    if(c.part.lift && t<1.2) {
      const phase=(t-.27*onset)/.57;
      if(phase>0 && phase<1) lift=c.part.lift*Math.sin(Math.PI*phase)**2;
    }
    // A turning pin leaves the free length trailing in the previous frame.
    c.swing=c.swing*.86+(rotation-c.rotation);
    c.rotation=rotation;
    const a=c.angle, v=c.velocity;
    c.old.set(a);
    for(let j=1;j<=links;j++){
      const u=j/links;
      const rate=1/(3.2+delay*18*u+onset*3);
      const target=(wind+lift)*Math.min(1,u*5)*(.88+.24*u);
      v[j]=v[j]!+(target-a[j]!)*rate*rate-1.55*rate*v[j]!;
      a[j]=a[j]!+v[j]!;
    }
    for(let pass=0;pass<2;pass++){
      for(let j=1;j<links;j++){
        const k=pass===0?j:links-j;
        a[k]=a[k]!+.08*(a[k-1]!+a[k+1]!-2*a[k]!);
      }
    }
  }

  // The original matte already contains fine wisps. Run adjacent guides
  // through that same ink, fading their relative displacement across it.
  bend(part:Tail,age:number,strength=1,rotation=0) {
    this.integrate(part,age,strength,rotation,this.joints);
    const count=part.guides??1;
    if(count>1){
      let split=this.splits.get(part);
      if(!split){
        split=Array.from({length:count-1},(_,i)=>({
          ...part, phase:part.phase+(i%2?-.61:.74)*(1+i*.18),
          delay:part.delay*(i%2?.91:1.09), reach:part.reach*(i%2?.97:1.03)
        }));
        this.splits.set(part,split);
      }
      for(let i=0;i<split.length;i++){
        this.integrate(split[i]!,age,strength,rotation,this.scratch);
        for(let j=0;j<=rows;j++){
          const at=j*4, k=at+(i%2)*2;
          this.edges[k]=this.scratch[at]!-this.joints[at]!;
          this.edges[k+1]=this.scratch[at+1]!-this.joints[at+1]!;
        }
      }
    }
    return this.joints;
  }
  private scratch=new Float32Array(4*(rows+1));
  private integrate(part:Tail,age:number,strength:number,rotation:number,out:Float32Array) {
    if(!strength) return out.fill(0);
    let c=this.chains.get(part);
    if(!c) { c=new Chain(part); this.chains.set(part,c); }
    const frame=age*60, tick=Math.floor(frame);
    if(tick<c.tick || tick-c.tick>8) {
      c.tick=tick-1;
      c.angle.fill(0); c.velocity.fill(0);
      c.rotation=rotation; c.swing=0;
    }
    while(c.tick<tick) this.step(c,++c.tick/60,rotation);
    const {spine:[x,y,tx,ty],bounds,reach,roll}=part;
    const length=Math.hypot(tx-x,ty-y), ax=(tx-x)/length, ay=(ty-y)/length;
    const angle=2*Math.asin(Math.min(.94,Math.max(-.94,reach*strength/(2*.851*length))));
    const step=bounds[3]/rows, alpha=frame-tick;
    let dx=0,dy=0;
    for(let i=0;i<=rows;i++){
      const u=Math.min(1,Math.max(0,(bounds[1]+step*(i-.5))/length));
      const j=Math.min(links-1,Math.floor(u*links)), f=u*links-j;
      const a=c.old[j]!+alpha*(c.angle[j]!-c.old[j]!);
      const b=c.old[j+1]!+alpha*(c.angle[j+1]!-c.old[j+1]!);
      const bend=angle*(a+f*(b-a))+c.swing*u;
      const s=Math.sin(bend), cosine=Math.cos(bend)-1;
      dx+=step*(cosine*ax+s*ay);
      dy+=step*(cosine*ay-s*ax);
      out[4*i]=dx;
      out[4*i+1]=dy;
      out[4*i+2]=bend*roll*Math.min(1,u*2.4);
      out[4*i+3]=.065*s+.038*u*a;
    }
    return out;
  }
}

export const fibreVertex = (row="cell/8+int(corner.y)") => `
    vec2 fibre=normalize(axis.zw-axis.xy);
    vec2 transverse=vec2(fibre.y,-fibre.x);
    vec2 section=bounds.xy+uv*bounds.zw;
    vec2 lateral=section.x*transverse;
    vec2 local=axis.xy+section.y*fibre+lateral;
    vec4 joint=joints[${row}];
    float c=cos(joint.z)-1., s=sin(joint.z);
    travel=joint.xy+mat2(c,-s,s,c)*lateral;
    weave=joint.w;
    if(guides>1){
      vec4 edge=edges[${row}];
      float side=section.x/max(5.,bounds.z*.21);
      float w=smoothstep(0.,1.,abs(side));
      travel+=w*(side<0. && guides>2 ? edge.zw : edge.xy);
      weave-=.022*w*min(1.,abs(joint.z)*5.);
    }
`;

// The same lid coverage, sunlight and smile apply to the two sockets.
// Modulate existing bright pigment only. No resampling of the iris.
export const blinkFunction = `
uniform vec3 face;
vec3 catchlight(vec3 rgb,vec2 local){
  float spot=1.-smoothstep(.28,.68,length(local));
  float light=smoothstep(.29,.63,dot(rgb,vec3(.2126,.7152,.0722)));
  return rgb*(1.+face.y*spot*light*(1.-face.x));
}
// Move skin up from below the lower lash. Inside the opening this is
// an occluder sampled from outside the iris, never translated iris ink.
vec3 smileLid(sampler2D paint,vec3 rgb,vec2 uv,vec2 pixel,vec2 local,float h){
  if(face.z<=0. || abs(local.x)>=1. || local.y<=.3)return rgb;
  float y=local.y*h;
  float lift=1.35*face.z*(1.-smoothstep(.34,1.,abs(local.x)));
  float edge=h-lift;
  float mask=smoothstep(edge-.4,edge+.5,y)*(1.-smoothstep(11.,25.,y));
  if(mask<=0.)return rgb;
  return mix(rgb,texture(paint,(uv+vec2(0.,max(lift,h-y)))*pixel).rgb,mask);
}
float lipLift(vec2 p,vec4 lips){
  vec2 q=p-(p.x<(lips.x+lips.z)*.5?lips.xy:lips.zw);
  return face.z*.95*(1.-smoothstep(1.,10.,length(q)));
}
vec3 exposeLid(vec3 rgb,vec3 closing,vec3 closed,float mask) {
  return mix(rgb,mix(closing,closed,max(0.,face.x*2.-1.)),mask*min(1.,face.x*2.));
}
`;
