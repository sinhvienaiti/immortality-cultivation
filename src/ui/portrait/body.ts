// Bind space is the uncropped painting, before the optional horizontal flip.
// Each vertex has one owner. Only the triangles crossing a cut interpolate.
export const bone = {
  finger:15, foot:0, hip:1, waist:2, ribs:3, head:4, upperL:5, lowerL:6, handL:7,
  upperR:8, lowerR:9, handR:10, thighL:11, thighR:12, shinL:13, shinR:14,
} as const;
type Joint=keyof typeof bone;
type Bounds=[number,number,number,number];
type Point=[number,number];
export interface Skeleton {
  seed:number;
  poised?:boolean;
  sway?:number;
  // Seconds per standing weight transfer. Knees and heels stay in bind space.
  transfer?:number;
  scale:number;
  neck:Point;
  sternum:Point;
  pelvis:Point;
  ankles:[Point,Point];
  // Bounds of the left and right ink in each packed plane, top to bottom.
  layers:[Bounds,Bounds][];
  depth:number;
  knees:[Point,Point];
  arms:[[Point,Point,Point],[Point,Point,Point]];
  // Ordered front to back, including anything held in a hand.
  cuts:[Joint,number[]][];
  // Conservative horizontal ink bounds per twelfth of the atlas body.
  spans?:Point[];
  mounts:Record<string,Joint>;
}

function inside(x:number,y:number,p:number[]) {
  let hit=false;
  for(let i=0,j=p.length-2;i<p.length;j=i,i+=2) {
    const a=p[i+1]!, b=p[j+1]!;
    if((a>y)!==(b>y) && x<p[i]!+(y-a)*(p[j]!-p[i]!)/(b-a)) hit=!hit;
  }
  return hit;
}
function owner(r:Skeleton,x:number,y:number) {
  for(const [joint,polygon] of r.cuts) if(inside(x,y,polygon)) return bone[joint];
  const left=x<(r.knees[0][0]+r.knees[1][0])/2;
  if(y>=r.ankles[left?0:1][1]) return bone.foot;
  if(y>=r.knees[left?0:1][1]) return left?bone.shinL:bone.shinR;
  return left?bone.thighL:bone.thighR;
}

function distance([l,t,right,b]:Bounds,x:number,y:number) {
  return Math.max(l-x,x-right,t-y,y-b);
}

// The packed foreground has the same bind coordinates. In particular the
// robe behind the book is not pulled across the body by the crossing arm.
export function bodyMesh(gl:WebGL2RenderingContext,r:Skeleton,width:number,height:number,
                         cols:number,rows:number, bind?:(segments:Float32Array)=>void) {
  const vao=gl.createVertexArray();
  gl.bindVertexArray(vao);
  const stride=(cols+1)*(rows+1);
  const planes=1+r.layers.length;
  const ids=new Float32Array(4*stride*planes), indices=new Uint16Array(cols*rows*6*planes);
  let n=0;
  const votes=new Uint8Array(16);
  const dx=width/cols, dy=height/rows;
  for(let plane=0;plane<planes;plane++){
    const pair=r.layers[plane-1];
    for(let y=0;y<=rows;y++) for(let x=0;x<=cols;x++){
      const i=plane*stride+y*(cols+1)+x, px=x*dx,py=y*dy;
      if(pair) {
        // The atlas has an eight-pixel underlap at each joint. Sample each
        // rigid limb independently, even where it crosses another limb.
        const left=distance(pair[0],px,py), right=distance(pair[1],px,py);
        let id:number=(left<right?bone.upperL:bone.upperR)+plane-1;
        if(id===bone.handR && ((r.seed===34507 && py<154) ||
           (r.seed===338 && py>560) || (r.seed===34510 && py>557) || (r.seed===34503 && py>448 && px<351) ||
           (r.seed===34509 && px<371))) id=bone.finger;
        ids[4*i]=ids[4*i+1]=id;
        ids[4*i+3]=plane;
        if(Math.min(left,right)>Math.max(dx,dy)+1)continue;
      } else if(bind) {
        ids[4*i]=owner(r,px,py);
      } else {
        const a=owner(r,px,py);
        let b=a;
        votes.fill(0);
        for(let u=-2;u<=2;u++)for(let v=-2;v<=2;v++){
          const k=owner(r,px+u*5,py+v*5);
          votes[k]=votes[k]!+1;
          if(k!==a && (b===a||votes[k]!>votes[b]!)) b=k;
        }
        ids[4*i]=a; ids[4*i+1]=b;
        ids[4*i+2]=b===a?0:Math.min(.5,votes[b]!/25);
      }
      if(y===rows || x===cols) continue;
      const span=r.spans?.[Math.floor(y*12/rows)];
      if(!pair && span && (px+dx<span[0]-18 || px>span[1]+18)) continue;
      indices[n++]=i; indices[n++]=i+1; indices[n++]=i+cols+1;
      indices[n++]=i+1; indices[n++]=i+cols+2; indices[n++]=i+cols+1;
    }
  }
  bind?.(ids);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,ids,gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices.subarray(0,n),gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return {vao,count:n};
}
export const skin = `
layout(location=0) in vec4 segment;
uniform vec4 pose[16];
uniform int mount, guides;
uniform float inhale, sternumX;
vec2 deform(vec2 p,vec2 travel,bool loose){
  int id=loose ? mount : int(segment.x);
  vec4 m=pose[id];
  if(!loose) m=mix(m,pose[int(segment.y)],segment.z);
  vec2 q=p+travel;
  if(id==3) q.x+=inhale*clamp((p.x-sternumX)/55.,-1.,1.);
  return q + m.zw+mat2(m.x,m.y,-m.y,m.x)*q - p;
}
`;

function easeSmile(t:number) {
  const u=Math.max(0,Math.min(1,t));
  return u*u*(3-2*u);
}

function smooth(t:number) {
  const u=Math.min(1,Math.max(0,t));
  return u*u*u*(10+u*(6*u-15));
}

// Independent seeded renewal clocks. Each transfer ends in a held stance.
export class Body {
  readonly pose=new Float32Array(64);
  private seed:number;
  private start=0;
  private period=0;
  private smileAt=0;
  private smileRest=0;
  private last=-1;
  smile=0;
  blink=0;
  sunlight=0;
  inhale=0;
  moving=false;
  constructor(readonly rig:Skeleton,private readonly variant:number) {
    this.seed=rig.seed;
    this.reset();
  }
  private random() {
    this.seed=(Math.imul(1664525,this.seed)+1013904223)>>>0;
    return this.seed/4294967296;
  }
  private reset() {
    this.seed=this.rig.seed^Math.floor(this.variant*65536);
    this.period=4+this.random()*1.5;
    this.start=-this.random()*this.period;
    this.scheduleSmile(1.3+this.random()*2);
  }
  private scheduleSmile(at:number) {
    this.smileAt=at;
    this.smileRest=at+5.88+.7*this.random();
    // Preserve the study's seeded breath and hand sequence. Skip the
    // two draws formerly used to choose a head turn.
    this.random();
    this.random();
  }
  protected breath(t:number) {
    const u=(t-this.start)/this.period;
    return smooth(u/.35)-smooth((u-.35)/.50);
  }
  protected set(id:number,p:Point,angle:number,dx:number,dy:number) {
    const i=id*4,a=Math.cos(angle)-1,b=Math.sin(angle);
    this.pose[i]=a; this.pose[i+1]=b;
    this.pose[i+2]=dx-a*p[0]+b*p[1];
    this.pose[i+3]=dy-b*p[0]-a*p[1];
  }
  rotation(id:number) { return this.pose[id*4+1]!; }
  dx(id:number,x:number,y:number) {
    const i=id*4;
    return this.pose[i]!*x-this.pose[i+1]!*y+this.pose[i+2]!;
  }
  dy(id:number,x:number,y:number) {
    const i=id*4;
    return this.pose[i+1]!*x+this.pose[i]!*y+this.pose[i+3]!;
  }
  advance(t:number) {
    if(t<this.last) this.reset();
    this.last=t;
    // Resolve in timestamp order even when a hidden sheet skips a frame.
    while(true) {
      const at=Math.min(this.start+this.period,this.smileRest);
      if(t<at) break;
      if(at===this.start+this.period) {
        this.start=at;
        this.period=4+1.5*this.random();
      } else {
        this.scheduleSmile(at+this.random()*2.1);
      }
    }
    const elapsed=t-this.smileAt;
    this.smile=easeSmile((elapsed-.24)/.82)*(1-easeSmile((elapsed-1.32)/.86));
    // One value for both lids. Jitter stays inside each 9.5 s window,
    // leaving 7.3–11.7 s between starts, including across a seek.
    const cycle=Math.floor(t/9.5);
    const dt=t-9.5*cycle-3.1-1.1*Math.sin(cycle*2.63+this.variant);
    this.blink=smooth(dt/.105)*(1-smooth((dt-.14)/.16));
    this.sunlight=.055*Math.sin(2*Math.PI*t/6.6+this.variant);
    this.moving=true;
    this.articulate(t);
  }
  protected articulate(t:number) {
    const k=1/this.rig.scale, rad=Math.PI/180;
    const {neck,sternum,pelvis,arms,knees,seed}=this.rig;
    const scholar=seed===34507||this.rig.poised, princess=seed===34510, healer=seed===34503, hunter=seed===34509;
    const poised=scholar||princess||healer;
    // The second axis crosses the midpoint twice. Ease through changes of
    // support rather than bending the texture in opposite directions.
    const period=this.rig.transfer??(princess?4.72:scholar?3.95:healer?4.31:hunter?3.74:4.47);
    const phase=(t+.12)/period;
    const beat=(lag:number)=>{
      const u=phase-lag/period;
      return Math.sin(2*Math.PI*u+.13*Math.sin(4.7*u)+.07*Math.sin(2.2*u));
    };
    const sway=this.rig.sway??1;
    const stride=sway*(scholar?6.45:princess?5.9:healer?5.3:2.95)*k;
    const shift=stride*beat(0), settle=this.rig.transfer?0:(poised?1.38:.78)*k*Math.sin(4*Math.PI*phase);
    const roll=sway*(poised?1.12:.57)*rad*beat(.08);
    const counter=-sway*(scholar?1.4:poised?1.08:.56)*rad*beat(.24);
    const lean=-.54*stride*beat(.12)/(pelvis[1]-sternum[1]);
    this.inhale=.21*k*this.breath(t);
    const rise=-.89*k*this.breath(t-.16);
    this.set(bone.hip,pelvis,roll,shift,settle);
    this.set(bone.waist,pelvis,lean,shift,settle);
    const attach=(id:number,parent:number,p:Point,angle:number,y=0)=>{
      this.set(id,p,angle,this.dx(parent,...p),this.dy(parent,...p)+y);
    };
    attach(bone.ribs,bone.waist,sternum,counter,rise);
    attach(bone.head,bone.ribs,neck,rad*(poised?1.82:1.24)*beat(.4));
    const gesture=this.gesture(t-.31,0), free=this.gesture(t-.43,1);
    for(let side=0;side<2;side++){
      const [shoulder,elbow,wrist]=arms[side]!;
      const upper=bone.upperL+3*side;
      let lift=0,flex=0,turn=0;
      if(scholar){
        // Draw the volume inward and bring the other fingertips to the rim.
        lift=side? -2.35*free:1.65*gesture;
        flex=side? 1.7*free:-2.3*gesture;
        turn=side? -3.35*free:3.1*gesture;
      } else if(princess){
        // Roll the pearl towards the face, then let the trailing palm float out.
        lift=side?1.7*free:-.65*gesture;
        flex=side?-2.6*free:1.85*gesture;
        turn=side?-3.6*free:3.3*gesture;
      } else if(healer){
        // Offer the blossom on an inward arc and cradle the sachet.
        lift=side?1.61*free:-.68*gesture;
        flex=side?2.15*free:1.85*gesture;
        turn=side?-3.6*free:3.35*gesture;
      } else if(hunter){
        // Keep the longbow almost vertical as the elbow opens.
        lift=side?-2.1*free:1.45*gesture;
        flex=side?3.44*free:2.34*gesture;
        turn=side?3.15*free:-3.3*gesture;
      } else {
        // Ease the sword up at the guard. Let the open hand trail the elbow.
        lift=side?-.35*free:2.1*gesture;
        flex=side?1.77*free:-3.45*gesture;
        turn=side?3.12*free:3.1*gesture;
      }
      const a=counter*.45+lift*rad, b=a+flex*rad;
      attach(upper,bone.ribs,shoulder,a);
      attach(upper+1,upper,elbow,b);
      attach(upper+2,upper+1,wrist,b+turn*rad);
      if(side===1 && scholar) attach(bone.finger,bone.handR,[371,151],b+(turn+3*free)*rad);
      if(side===1 && seed===338) attach(bone.finger,bone.handR,[358,558],b+(turn+3*free)*rad);
      if(side===1 && princess) attach(bone.finger,bone.handR,[519,558],b+(turn+2.9*free)*rad);
      if(side===1 && healer) attach(bone.finger,bone.handR,[347,451],b+(turn+1.75*free)*rad);
      if(side===1 && hunter) attach(bone.finger,bone.handR,[374,420],b+(turn+2.5*free)*rad);
      if(this.rig.transfer)continue;
      const knee=knees[side]!;
      const ankle=this.rig.ankles[side]!;
      // Rotate about the locked boot. A shallow bend absorbs the shift
      // between the supporting leg and the unloaded one.
      const shin=(.54*shift+(side?1:-1)*2.45*k*beat(.82))/(ankle[1]-knee[1]);
      this.set(bone.shinL+side,ankle,shin,0,0);
      const thigh=bone.thighL+side;
      const x=this.dx(bone.shinL+side,...knee);
      const y=this.dy(bone.shinL+side,...knee);
      this.set(thigh,knee,(shift-x)/(knee[1]-pelvis[1]),x,y);
    }
  }

  // Overlapping, individually timed gestures, sampled by absolute time.
  protected gesture(t:number,hand:number) {
    const base=hand?2.43:2.17;
    const n=Math.floor(t/base);
    let value=0;
    for(let i=n-1;i<=n+1;i++){
      const hash=Math.sin((i+17)*37.15+hand*14+(this.variant+this.rig.seed)*.137)*197.31;
      const u=hash-Math.floor(hash);
      const at=i*base+.04+.26*u;
      const v=(t-at)/(1.86+.48*u);
      value+=(i%2===0?1:-1)*(.68+.32*u)*(smooth(v/.47)-smooth((v-.42)/.58));
    }
    return value;
  }
}
