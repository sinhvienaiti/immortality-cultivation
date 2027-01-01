import type { Seat } from "./seat-body";

// In paint coordinates the pick approaches from the left. Reflect the whole
// assembly once, after posing, including the pivot and the two lid exposures.
export const m10: Seat = {
  id:"m10", width:768, height:780, mirror:true,
  lips:[495,267,535,271],
  eyes:[[538,233,10,5,-.53],[571,229,6,2.7,.17]],
  gain:.27, speed:.72,
  body:{
    seed:34610, scale:.886, neck:[453,205], sternum:[389,333], pelvis:[369,511],
    arms:[[[284,252],[222,450],[378,391]],[[570,303],[675,453],[579,440]]],
    knees:[[101,554],[673,583]], ankles:[[138,666],[650,676]],
    // Only the working hand crosses the beard. Its own plane keeps the
    // fingertips rigid while the head listens and the pick stays in the lock.
    layers:[[[346,272,556,433],[900,0,901,1]]], depth:444, mounts:{},
    spans:[[411,570],[361,645],[217,664],[184,662],[130,660],[120,672],[110,690],[45,721],[34,747],[25,750],[0,768],[0,768]],
    cuts:[
      ["foot",[0,637,104,645,109,578,472,581,477,531,548,530,554,580,633,567,652,593,695,620,702,666,768,648,768,780,0,780]],
      ["head",[336,0,698,0,680,271,564,264,528,314,480,304,436,269,400,189,338,191]],
      ["handR",[522,349,575,267,685,263,695,399,607,445,549,449]],
      ["lowerL",[147,448,324,403,380,361,433,411,312,493,244,566,137,598]],
      ["upperL",[0,171,321,154,360,392,333,465,139,517,0,459]],
      ["lowerR",[537,406,768,421,757,537,550,564]],
      ["upperR",[485,182,698,237,714,444,508,456]],
      ["ribs",[236,160,578,155,545,428,236,477]],
      ["waist",[280,420,567,382,527,507,249,510]],
      ["hip",[202,484,522,488,557,591,174,604]],
      ["thighL",[0,454,343,491,136,589,0,549]],
      ["thighR",[491,482,768,471,768,612,569,569]],
      ["shinL",[0,500,286,536,278,711,0,711]],
      ["shinR",[512,535,768,517,768,687,546,699]],
    ],
  },
  fibres:[
    ["head",436,106,369,164,42,12,.4],
    ["head",527,85,601,116,34,9,.34],
    ["head",592,129,637,162,37,9,.53],
    ["head",599,157,610,241,32,14,.42],
    ["head",477,189,450,272,23,9,.61],
    ["head",511,278,515,303,19,6,.71],
    ["hip",376,521,371,579,22,10,.84],
  ],
};

function ease(x:number) {
  const u=Math.max(0,Math.min(1,x));
  return u*u*(3-2*u);
}

// Continue on the worker's visible clock. Each attempt has a different
// resistance, duration, number of notches and listening pause.
export function attempt(age:number, seed:number, out:Float32Array) {
  const n=Math.floor(age/6.7);
  const phase=seed+n*2.397;
  const time=age-n*6.7-.14-.57*(1+Math.sin(phase));
  const speed=1+.11*Math.cos(1.7*phase);
  const u=time*speed;
  const tension=.83+.17*Math.sin(2.31*phase);
  const set=ease(u/.55);
  const rest=2.62+.46*Math.sin(1.31*phase);
  const lift=ease((u-rest)/.52);
  const first=ease((u-.28)/.47)-.76*ease((u-.87)/.33);
  const second=ease((u-1.26)/.29)-.62*ease((u-1.65)/.32);
  const click=Math.cos(phase);
  const test=click<-.52 ? -.88*first : first+(click>.24 ? .48 : -.68)*second;
  out[0]=tension*test*(1-ease((u-rest+.14)/.52));
  out[1]=set-ease((u-rest-.15)/.94);
  out[2]=tension*(ease((u-.61)/1.19)-lift)
    +.32*(ease((u-rest-.18)/.26)-ease((u-rest-.51)/.39));
}

