import { Body, bone, type Skeleton } from "./body";
import { attempt } from "./m10";

type Point = [number,number];
export interface Seat {
  id:"m9"|"m10";
  width:number;
  height:number;
  mirror:boolean;
  lips:[number,number,number,number];
  eyes:[number,number,number,number,number][];
  gain:number;
  speed:number;
  body:Skeleton;
  fibres:[keyof typeof bone,number,number,number,number,number,number,number][];
}

const rad=Math.PI/180;

// Keep the standing rig's breath and gesture clocks. Resolve the lower
// chain about a fixed cushion and the hands about their respective tasks.
export class SeatedBody extends Body {
  private readonly work=new Float32Array(3);
  constructor(readonly seat:Seat, private readonly offset:number) {
    super(seat.body,offset);
  }

  protected override articulate(t:number) {
    const {pelvis,sternum,neck,arms,knees,ankles,scale}=this.rig;
    const reading=this.seat.id==="m9";
    if(!reading) attempt(t,this.offset,this.work);
    const twist=this.work[0]!, pressure=this.work[1]!, listen=this.work[2]!;
    const tempo=reading?.91:1.08;
    const weight=(delay:number)=>this.gesture((t-delay)*tempo+1.3,1);
    const shift=1.97*weight(0)/scale;
    const lean=rad*(.41*weight(.12)-.34*pressure);
    this.set(bone.hip,pelvis,rad*.42*weight(0),shift,.56*weight(.08));
    this.set(bone.waist,pelvis,lean,shift,.56*weight(.08));
    const attach=(id:number,parent:number,p:Point,angle:number,dy=0)=>{
      this.set(id,p,angle,this.dx(parent,...p),this.dy(parent,...p)+dy);
    };
    const counter=-.49*rad*weight(.21);
    this.inhale=.36*this.breath(t)/scale;
    attach(bone.ribs,bone.waist,sternum,counter,-.98*this.breath(t-.16)/scale);
    const tilt=reading ? .014*weight(.39)
      : .034*listen+.007*weight(.38);
    attach(bone.head,bone.ribs,neck,tilt);

    // Unload one knee at a time. The shins hinge on the crossed boots or
    // behind the bench, so neither the cushion nor the table follows them.
    for(let side=0;side<2;side++){
      const ankle=ankles[side]!, knee=knees[side]!;
      const bend=rad*(side?1:-1)*(reading?.84:1.33)*weight(.17+side*.16);
      this.set(bone.shinL+side,ankle,bend,0,0);
      attach(bone.thighL+side,bone.shinL+side,knee,-.38*bend);
    }
    if(reading){
      for(let side=0;side<2;side++){
        const [shoulder,elbow,wrist]=arms[side]!, id=bone.upperL+3*side;
        const reach=(lag:number)=>this.gesture((t-lag)*.92,side);
        const a=counter*.48+rad*(side?-.9:.93)*reach(.27);
        const b=a+rad*(side?3.14:1.58)*reach(.39);
        const turn=b+rad*(side?3.7:3.15)*reach(.52);
        attach(id,bone.ribs,shoulder,a);
        attach(id+1,id,elbow,b);
        attach(id+2,id+1,wrist,turn);
        if(!side) attach(bone.finger,id+2,[164,399],turn+rad*2.6*reach(.65));
      }
      return;
    }

    // Shared contact in paint space. Seat the rounded tip against the brass
    // before applying torque. A small recoil between clicks keeps both grips
    // alive without changing the distance between fingertips and tool.
    const contact:Point=[547,336];
    const x=1.63*weight(.51)-3.6*pressure-.75*twist;
    const y=2.18*this.gesture(t-.37,0)-4.4*pressure-1.4*twist;
    const steady=.011*this.gesture(t-.46,1);
    for(let side=0;side<2;side++){
      const id=bone.upperL+3*side;
      const turn=steady+(side?-.039:.048)*twist+(side?.018:-.011)*pressure;
      this.set(id+2,contact,turn,x+(side?0:3.2),y);
      const [s,e,w]=arms[side]!;
      // Two-link IK preserves the original elbow branch even on a reversal.
      const dx=w[0]+this.dx(id+2,...w)-s[0]-this.dx(bone.ribs,...s);
      const dy=w[1]+this.dy(id+2,...w)-s[1]-this.dy(bone.ribs,...s);
      const ax=e[0]-s[0],ay=e[1]-s[1],bx=w[0]-e[0],by=w[1]-e[1];
      const l=Math.hypot(ax,ay),r=Math.hypot(bx,by),d=Math.hypot(dx,dy);
      const angle=Math.acos(Math.max(-1,Math.min(1,(d*d+l*l-r*r)/(2*d*l))));
      const a=Math.atan2(dy,dx)-Math.sign(ax*by-ay*bx)*angle;
      attach(id,bone.ribs,s,a-Math.atan2(ay,ax));
      attach(id+1,id,e,Math.atan2(dy-l*Math.sin(a),dx-l*Math.cos(a))-Math.atan2(by,bx));
    }
  }
}
