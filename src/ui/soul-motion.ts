// Source: .agents/skills/game-living-text/scripts/living-text.mjs (TypeScript,
// caller-owned poses, strike sampled on the reference's 60 Hz frame boundaries).
const TAU = Math.PI * 2;
const clamp = (v:number) => Math.min(1,Math.max(0,v));
const out3 = (t:number) => 1 - (1-clamp(t))**3;
function rnd(seed:number,k:number) {
  let n=Math.imul(seed^0x9e3779b9,0x85ebca6b)^Math.imul(k+1,0xc2b2ae35);
  n=Math.imul(n^(n>>>13),0x27d4eb2f);
  return ((n^(n>>>15))>>>0)/4294967296;
}

export function breath(ms:number,i:number,seed:number,next=false,calm=1,out={y:0,rot:0,scale:1}) {
  const p=(ms/(1900+300*rnd(seed,6))-i*.13)*TAU;
  out.y=Math.sin(p)*(next?.03:.08)*calm;
  out.rot=Math.cos(p)*(next?.5:2)*calm;
  out.scale=next?1:1+Math.sin(p+.8)*.02*calm;
  return out;
}

export function strike(ms:number,power=1,reduced=false,
    out={on:false,scale:1,flash:0,flip:0,spikes:0,spikeCut:0,ring:0,ringWidth:0,ringCut:0}) {
  const f=Math.floor(ms*.06+1e-6);
  out.on=ms>=0 && (reduced ? ms<120 : f<12);
  const bump=f>3 && f<9 ? Math.sin((f-3)/6*Math.PI)*.12 : 0;
  out.scale=reduced?1:1+power*(2*(1-out3(f/3))+bump);
  out.flash=clamp(1-(reduced?ms/120:f/4));
  out.flip=!reduced && f>=1 && f<5 ? f%2 : 0;
  out.spikes=!reduced && f<6 ? (.8+.2*out3(f/3))*power : 0;
  out.spikeCut=clamp((f-3)/3);
  out.ring=!reduced && f>=1 ? (.9+1.1*out3((f-1)/6))*power : 0;
  out.ringWidth=.22*(1-clamp((f-2)/7))+.03;
  out.ringCut=clamp((f-6)/6);
  return out;
}
export function strikeShape(serial:number,count:number,last=-1) {
  const shape=last<0 || count<2 ? Math.floor(rnd(serial,9)*count)
    : (last+1+Math.floor(rnd(serial,9)*(count-1)))%count;
  return {shape,rot:rnd(serial,8)*360,mirror:rnd(serial,7)>.5};
}
export function refuse(ms:number) {
  const k=clamp(ms/120);
  return Math.sin(k*3*TAU)*.12*(1-k);
}

const active={rim:.80,letters:1}, waiting={rim:.65,letters:1}, secondary={rim:.40,letters:.75};
export const soulOpacity=(typed:number,locked:boolean)=>typed?active:locked?secondary:waiting;
export const letterRole=(i:number,typed:number)=>i<typed?"is-done":i===typed?"is-next":"";
