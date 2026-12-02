import type { LetterEffect } from "./word-fx-effect";
/** The xa54 rise, now applied to each letter. Every skill channel rises. */
export const FLY_UP: LetterEffect = {
  id:"fly-up",duration:640,count:8,
  glyph:(clock,index,now,maxDrop)=>clock.travel(index,now,false,maxDrop),
  mote:(clock,index,now,maxDrop)=>({...clock.moteTravel(index,now,false,maxDrop),sprite:"glint"}),
};
