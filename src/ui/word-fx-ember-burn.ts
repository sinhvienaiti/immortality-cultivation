import type { LetterEffect } from "./word-fx-effect";
const p=(age:number)=>Math.max(0,Math.min(1,age/580));
export const EMBER_BURN: LetterEffect={
  id:"ember-burn",duration:580,count:7,
  glyph:(clock,_index,now)=>{const t=p(now-clock.startedAt);return{x:0,y:-t*12,turn:0,opacity:Math.max(0,1-t*2.7)};},
  mote:(clock,index,now)=>{const t=p(now-clock.startedAt),a=index*2.39996;return{x:Math.cos(a)*(6+30*t),y:-t*(25+index*6),turn:index*37+t*30,opacity:Math.sin(Math.PI*Math.min(1,t*1.5))*.88,scale:index<2?.7:.35+t*.35,sprite:index<2?"ember":"spark",frame:Math.min(47,Math.floor(t*48))};},
};
