/** xa195 · v13 in the lab: the approved rain grid and its random stream around the view's cast (src/view/skills/ice-meteor-v13). */
import type * as T from "three";
import { Rand } from "../view/skills/fxkit";
import type { IceMeteorHost } from "../view/skills/ice-meteor-rain-fx";
import { tau } from "../view/skills/ice-meteor-v13/art";
import { FINISH, IceMeteorCast, type MeteorStrike } from "../view/skills/ice-meteor-v13/meteor";

// World frames at 60 Hz: [launch, flower, target column, target row].
// One shot per flower in each line. Tighten the middle, then give the
// last pair space. Any four consecutive hits span at least
// 15 frames, leaving room for three 220 ms impact bodies.
export const rain=[
  [69,0,4,0],  [79,1,1,2],  [87,2,2,0],  [95,3,5,2],
  [109,1,0,1], [118,0,3,0], [126,3,4,2], [133,2,1,1],
  [146,2,0,0], [154,3,3,2], [161,1,2,2], [169,0,5,1],
  [180,3,4,1], [187,2,1,0], [194,0,3,1], [201,1,0,2],
  [211,0,5,0], [218,1,2,1], [226,3,5,1], [232,2,0,1],
  [240,3,3,2], [247,0,4,0], [253,2,2,0], [259,1,1,2],
  [266,1,0,0], [271,3,5,2], [277,2,1,1], [282,0,4,1],
  [289,2,0,2], [295,1,2,2], [300,0,3,0], [305,3,5,0],
  [311,0,5,1], [316,2,1,0], [322,3,4,2], [328,1,0,1],
  [340,2,2,0], [348,3,4,1], [358,1,1,2], [371,0,3,1],
] as const;
const dive=420/60, hit=dive+74/60;

/** The 41 strikes of one cast. One stream feeds seeds, sizes and places in turn: never reorder these draws (B5). */
export function labPlan(rng:Rand):MeteorStrike[] {
  const plan:MeteorStrike[]=[{k:FINISH,start:dive,hit,seed:rng.range(0,tau),size:1,flower:-1,
    x:rng.range(-.52,.52),z:-9.3+rng.range(-.36,.36)}];
  let extra=FINISH+1;
  for(let i=0;i<rain.length;i++) {
    const [start,flower,col,row]=rain[i]!;
    const volley=Math.floor(i/4);
    const k=i%4===0 && volley<FINISH?volley:extra++;
    plan.push({k,start:start/60,hit:(start+48)/60,flower,
      seed:rng.range(0,tau),size:rng.range(.71,1.19)*(k<FINISH?1.34:1),
      x:(col-2.5)*3.8+rng.range(-.86,.86),z:-3-row*6+rng.range(-.8,.8)});
  }
  return plan;
}

export class IceMeteorV13 extends IceMeteorCast {
  private readonly rng=new Rand(191);
  constructor(host:IceMeteorHost, reduced:boolean, renderer:T.WebGLRenderer, onLaunch?:()=>void) {
    super(host,reduced,renderer,onLaunch);
  }
  override cast() { return super.cast(labPlan(this.rng)); }
}
