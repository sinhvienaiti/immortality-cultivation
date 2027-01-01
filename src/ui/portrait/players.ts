import { bookWeights, brocade, readBook, scholar } from "./scholar";
import { Body, bone, type Skeleton } from "./body";
import { piece } from "./motion";

export type Player = "real-f7" | "f5" | "f8";
type Point = [number,number];
type Joint = keyof typeof bone;
export type Attach=(id:number,parent:number,p:Point,angle:number,x?:number,y?:number)=>void;
export type Strand = [Joint,number,number,number,number,number,number];
export const players:Record<Player,Skeleton> = {
  "real-f7":scholar,
  f5:{
    seed:35105,poised:true,scale:1,neck:[641,539],sternum:[643,615],pelvis:[614,756],
    arms:[[[574,585],[512,683],[609,702]],[[707,595],[802,659],[806,565]]],
    knees:[[569,865],[757,791]],ankles:[[565,1021],[679,974]],
    depth:0,layers:[],cuts:[],mounts:{},
  },
  f8:{
    seed:35108,poised:true,scale:.75,neck:[561,195],sternum:[623,295],pelvis:[616,479],
    arms:[[[546,267],[502,483],[492,555]],[[667,275],[722,369],[755,270]]],
    knees:[[533,724],[672,688]],ankles:[[505,994],[722,964]],
    depth:0,layers:[],cuts:[],mounts:{},
  },
};

const strands:Record<Player,Record<string,Strand>>={
  "real-f7":brocade,
  f5:{
    silk:["ribs",519,635,354,953,16,.4], fringe:["head",535,483,535,555,7,.6],
    curl:["head",581,542,510,619,7,.3],ribbon:["head",680,527,699,580,-5,.4],
    belt:["hip",615,724,598,822,6,.55],ear:["head",609,528,609,554,-3,.7],
  },
  f8:{
    curl:["head",470,220,312,315,-27,.32],mane:["head",453,281,312,420,-32,.4],
    locks:["head",449,328,344,509,-23,.44],fringe:["head",443,111,437,191,11,.68],
    ear:["head",525,182,524,214,4,.75],thread:["handR",839,267,831,446,28,.58],
    train:["foot",432,754,201,1011,11,.86],veil:["hip",743,493,747,826,12,.8],
  },
};
export type Box=[number,number,number,number];
export function strand(id:Player,name:string,rect:Box,n:number) {
  const entry=strands[id][name];
  if(!entry)return;
  const [parent,x,y,u,v,reach,mass]=entry;
  return {mount:bone[parent],tail:piece(name,rect,0,0,[x,y,u,v],reach,.06+.29*mass,.22+.24*mass,1.67*n,.32)};
}

function smooth(t:number) {
  const u=Math.max(0,Math.min(1,t));
  return u*u*(3-2*u);
}

// Two close-up takes registered in bind space, sampled at 12 Hz. Give each
// phrase its own duration and rest. Seekable for inspection and tab resumes.
export function expression(time:number,offset:number) {
  // Vary both entry points without restarting the clock every two takes.
  const n=Math.floor(time/13.8), phase=time-13.8*n;
  const a=Math.sin(n*1.79+offset), b=Math.sin(n*4.32+offset*.43);
  const second=phase>6.6;
  const start=second?7.35+.63*b:.74+.46*a;
  const length=second?4.23+.58*a:4.86+.38*b;
  const t=(phase-start)/length;
  const take=(second!==(Math.cos(offset+2.12*n)<-.62))?60:0;
  return [take+Math.min(58.999,Math.max(0,t*59)),smooth(t*12)*smooth((1-t)*11)] as const;
}

export class PlayerBody extends Body {
  constructor(readonly id:Player,readonly offset:number) {
    super(players[id],offset);
  }
  override advance(time:number) {
    super.advance(time);
    const rad=Math.PI/180, f5=this.id==="f5";
    const {arms}=this.rig;
    const attach=(id:number,parent:number,p:Point,angle:number,x=0,y=0)=>{
      this.set(id,p,angle,this.dx(parent,...p)+x,this.dy(parent,...p)+y);
    };
    const stroke=this.gesture(time-.19,0), change=this.gesture(time-.41,1);
    if(this.id==="real-f7")return readBook(this,attach,stroke,change);
    const ribs=this.rotation(bone.ribs);
    if(f5) {
      // L and R refer to the unreflected painting. The soundboard pivots
      // on the lap. The fretting hand slides parallel to the neck.
      const tilt=ribs*.55+rad*.68*stroke;
      attach(bone.finger,bone.hip,[663,759],tilt);
      const cycle=(time+.15)*1.65+.085*Math.sin(time*2.3)+.048*Math.sin(time*4.7);
      const u=cycle-Math.floor(cycle);
      const pluck=(smooth(u/.27)-smooth((u-.27)/.68))*(Math.floor(cycle)%5===4?.38:1);
      const sweep=pluck-.4;
      attach(bone.upperL,bone.ribs,arms[0][0],ribs+.019*stroke);
      attach(bone.lowerL,bone.upperL,arms[0][1],.036*sweep+.019*stroke);
      attach(bone.handL,bone.lowerL,arms[0][2],rad*(6.5*sweep+2.4*stroke));
      // The far upper arm is completely behind the instrument. Its free
      // transform carries the knuckles as one rigid group past the strings.
      attach(bone.upperR,bone.handL,[650,707],rad*(11*sweep+2.4*stroke));
      attach(bone.handR,bone.finger,arms[1][2],tilt-.055*change,3.6*change,-7.8*change);
      attach(bone.lowerR,bone.handR,arms[1][2],tilt-.026*change);
    } else {
      // The hand and umbrella share a rotation about the shoulder rest.
      attach(bone.handR,bone.ribs,[609,203],ribs*.5+rad*2.05*change);
      attach(bone.lowerR,bone.handR,arms[1][2],ribs+rad*2.2*change);
      attach(bone.upperL,bone.hip,arms[0][1],ribs*.48+rad*1.78*stroke);
      attach(bone.lowerL,bone.upperL,arms[0][1],rad*2.44*stroke,0,4.5*stroke);
      attach(bone.handL,bone.lowerL,arms[0][2],rad*5.6*stroke);
    }
  }
}

// Weights vary only over the joints. Shoes, the stone bench and the last
// folds resting on the floor are fixed even at the widest stance.
export function weights(id:Player,name:string,x:number,y:number) {
  const {head,ribs,waist,hip,foot,thighR,shinR,thighL,shinL,upperL,lowerL,handL,handR,lowerR,finger}=bone;
  if(id==="real-f7")return bookWeights(name,x,y);
  const rigid=(joint:number)=>[joint,joint,0];
  const mix=(a:number,b:number,k:number)=>[a,b,smooth(k)];
  if(name==="prop")return rigid(id==="f8"?handR:finger);
  if(name==="arm")return rigid(lowerL);
  if(name==="reach")return mix(handR,lowerR,id==="f8"?(y-274)/30:(y-574)/27);
  if(name==="pluck")return mix(handL,bone.upperR,(x-642)/15);
  if(name==="palm")return rigid(handL);
  if(name==="keys")return rigid(handR);
  if(name!=="body")return rigid(foot);
  if(id==="f5"){
    if(y<565)return mix(head,ribs,(y-531)/32);
    if(x>746&&y<719){
      const cuff=smooth((x-746)/34)*(1-smooth((y-676)/43));
      return mix(ribs,lowerR,cuff);
    }
    if(x<578&&y<690)return mix(ribs,upperL,(y-583)/32);
    if(y<680)return mix(ribs,waist,(y-633)/47);
    if(y<740)return mix(waist,hip,(y-680)/55);
    if(x<497||x>816)return mix(hip,foot,(y-750)/74);
    if(x<664){
      if(y<858)return mix(hip,shinL,(y-763)/90);
      return mix(shinL,foot,(y-913)/89);
    }
    if(y<827)return mix(hip,shinR,(y-745)/82);
    return mix(shinR,foot,(y-906)/71);
  }
  if(y<235)return mix(head,ribs,(y-175)/54);
  if(x>685&&y<416)return mix(ribs,lowerR,smooth((x-685)/26)*(1-smooth((y-363)/53)));
  if(x<530&&y<503)return mix(ribs,hip,(y-340)/124);
  if(y<397)return mix(ribs,waist,(y-340)/57);
  if(y<505)return mix(waist,hip,(y-397)/65);
  const left=x<597;
  if(y<631)return mix(hip,left?thighL:thighR,(y-505)/112);
  if(y<820)return mix(left?thighL:thighR,left?shinL:shinR,(y-658)/89);
  return mix(left?shinL:shinR,foot,(y-861)/111);
}
