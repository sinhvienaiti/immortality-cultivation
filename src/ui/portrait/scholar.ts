import { bone, type Skeleton } from "./body";
import type { Attach, PlayerBody, Strand } from "./players";

export const scholar:Skeleton={
  seed:36307, poised:true, scale:.676, transfer:8.34, sway:1.04,
  neck:[482,236], sternum:[508,376], pelvis:[539,646],
  arms:[[[382,309],[380,510],[553,504]],[[586,309],[675,386],[615,207]]],
  knees:[[498,995],[564,990]],ankles:[[443,1364],[527,1362]],
  depth:0,layers:[],cuts:[],mounts:{},
};
export const brocade:Record<string,Strand>={
  jade:["head",343,101,343,212,12,.76],pin:["head",379,97,276,65,4,.8],
  wisp:["head",551,156,548,255,13,.4],
  shawl:["lowerL",387,490,306,1002,34,.39],
  train:["hip",624,839,664,1322,19,.48],
};

export function readBook(actor:PlayerBody,attach:Attach,stroke:number,free:number){
  const {arms,neck}=scholar;
  const {ribs,head,upperL,lowerL,handL,upperR,lowerR,handR,finger}=bone;
  // Keep the original hand and book cues. Only the face and nod soften.
  const tilt=actor.rotation(ribs), gesture=actor.smile;
  actor.smile*=.5;
  attach(head,ribs,neck,actor.rotation(head)+.029-.058*actor.smile,0,1.1-2*actor.smile);
  // Maintain contact at the hinge. The wrist pivots below the index finger.
  const rest=actor.rotation(head);
  attach(finger,head,[561,129],rest-.08*gesture-.027*free,-2.1*gesture,-1.35*gesture);
  attach(handR,finger,[589,145],rest+.061*free-.031*gesture);
  attach(lowerR,handR,arms[1][2],tilt+.026*free);
  attach(upperR,ribs,arms[1][0],tilt-.026*free);
  // Cradle the two volumes together on the forearm.
  attach(upperL,ribs,arms[0][0],tilt+.019*stroke+.031*gesture);
  attach(lowerL,upperL,arms[0][1],tilt-.029*stroke-.035*gesture,0,-2.1*gesture);
  attach(handL,lowerL,arms[0][2],tilt-.019*stroke-.023*gesture);
}

export function bookWeights(name:string,x:number,y:number){
  const {foot,hip,waist,ribs,head,upperL,lowerL,handL,upperR,lowerR,handR,finger}=bone;
  const mix=(a:number,b:number,t:number)=>{
    const u=Math.min(1,Math.max(0,t));
    return [a,b,u*u*(3-2*u)];
  };
  if(name==="books")return mix(lowerL,handL,(x-425)/56);
  if(name==="glasses"){
    if(y>189)return mix(handR,lowerR,(y-197)/42);
    return mix(finger,handR,(x-573)/29);
  }

  if(x>573 && y<425){
    if(y<252)return mix(handR,lowerR,(y-197)/42);
    const along=x-607-.34*(y-292);
    const u=Math.min(1,Math.max(0,(along+6)/34));
    return mix(upperR,lowerR,u*(1-Math.max(0,(y-360)/67)));
  }
  if(y<277)return mix(head,ribs,(y-217)/60);
  if(x<422&&y<586){
    if(y<424)return mix(ribs,upperL,(y-290)/94);
    if(y<506)return mix(upperL,lowerL,(y-424)/82);
    return mix(lowerL,waist,(y-506)/80);
  }
  if(y<492)return mix(ribs,waist,(y-406)/86);
  if(y<644)return mix(waist,hip,(y-500)/144);
  return mix(hip,foot,(y-714)/223);
}
