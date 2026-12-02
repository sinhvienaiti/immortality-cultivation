import type { LetterEffect } from "./word-fx-effect";
// Local helpers avoid an effect-registry initialization cycle.
const p=(age:number)=>Math.max(0,Math.min(1,age/300));
export const FADE: LetterEffect={
  id:"fade",duration:300,count:3,
  glyph:(clock,_index,now)=>({x:0,y:0,turn:0,opacity:1-p(now-clock.startedAt)}),
  mote:(clock,index,now)=>{const t=p(now-clock.startedAt);return{x:(index-1)*(3+t*8),y:-3-t*(6+index*2),turn:0,opacity:Math.sin(t*Math.PI)*.65,scale:.25+.18*Math.sin(t*Math.PI),sprite:"glint"};},
};
