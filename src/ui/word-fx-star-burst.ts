import type { LetterEffect } from "./word-fx-effect";
const p=(age:number)=>Math.max(0,Math.min(1,age/540));
export const STAR_BURST: LetterEffect={
  id:"star-burst",duration:540,count:8,
  glyph:(clock,_index,now)=>{const t=p(now-clock.startedAt);return{x:0,y:-3*t,turn:0,opacity:Math.max(0,1-t*4)};},
  mote:(clock,index,now)=>{const t=p(now-clock.startedAt),a=index*Math.PI/4+.23,q=1-(1-t)**3;return{x:Math.cos(a)*(4+42*q),y:Math.sin(a)*(4+34*q)-10*q,turn:t*32+index*23,opacity:Math.sin(Math.PI*Math.min(1,t*1.2))*.88,scale:(index%2?.4:.65)*(1-t*.35),sprite:index%2?"sparkles":"star"};},
};
