// Source: games/.wt-ic-meteor-v13/src/view/skills/ice-meteor-v13/tempo.ts (owner-approved v16s1, sha256 c607c52f00f6). Unchanged; the game's table (data/frost-lance.ts LOTUS_RAIN) is `paced` run once, so the game only reads `flown` and `clocked`.
/** Ice Meteor Rain v16, slower rain (owner, 22/12/2026: "chỉnh tốc độ nó chậm hơn 1 chút"). One number sets it: `pace`, how many
 * times longer the rain takes. `paced` stretches the strikes' plan; the small lotuses read their own slowness back from
 * the length of their flight, so nothing else has to know. Charge and finisher keep their speed and only come later. */
import type { MeteorStrike } from "./meteor";

/** Seconds of flight the lotuses' motion is written in; a strike of this length flies exactly as before. */
export const FLIGHT=48/60;
/** The last seconds before the ground keep full speed; the slowness fades in over the ones before them. */
const SNAP=.12, BLEND=.16;

/** The plan with its rain `pace` times longer, on whole frames, so a contact lands on the frame that shows it. The hits come in
 * beats of four: three quick ones, then the heavy one (every fourth strike, `bloom`), then a rest in which its ice is seen.
 * Rests shorten towards the finisher. Places, flowers and strike count are the plan's. */
export function paced(plan:readonly MeteorStrike[],pace:number,finish:number):MeteorStrike[] {
  if(pace===1) return [...plan];
  const tick=(t:number)=>Math.round(t*60)/60, rain=plan.filter(s=>s.k!==finish), first=Math.min(...rain.map(s=>s.start)), last=Math.max(...rain.map(s=>s.hit));
  const flight=(s:MeteorStrike)=>tick((s.hit-s.start)*pace), hits=beats(rain.length,Math.round((first+flight(rain[0]!))*60),Math.round((first+(last-first)*pace)*60),Math.round(6*pace));
  const slow=apart(rain,hits).map((s,i)=>({...s,start:tick(hits[i]!/60-flight(s)),hit:hits[i]!/60}));
  const later=hits.at(-1)!/60-last, by=slow[Symbol.iterator]();
  return plan.map(s=>s.k===finish?{...s,start:tick(s.start+later),hit:tick(s.hit+later)}:by.next().value!);
}
/** Frames of `n` hits from `from` to `to`; `quick` frames inside a beat, a little more in the first two. */
function beats(n:number,from:number,to:number,quick:number) {
  const step=(i:number)=>i%4?quick+Math.max(0,2-Math.floor(i/4)):0, rests=Math.ceil((n-1)/4);
  let pool=to-from; for(let i=0;i<n-1;i++) pool-=step(i);
  const share=(r:number)=>Math.round(pool*(1.28*r-.28*r*r)); // of the pool, spent once `r` (0–1) of the rests have passed
  const at=[from];
  for(let i=0;i<n-1;i++) at.push(at[i]!+(step(i)||share((i/4+1)/rests)-share(i/4/rests)));
  return at;
}
/** The strikes in an order that keeps two hits of one moment off the same ground: near neighbours trade turns, the heavy ones keep theirs. */
function apart(rain:readonly MeteorStrike[],hits:readonly number[]) {
  const order=[...rain];
  const cost=()=>{ let sum=0;
    for(let i=0;i<order.length;i++) for(let j=i+1;j<order.length&&hits[j]!-hits[i]!<18;j++) {
      const a=order[i]!, b=order[j]!; sum+=Math.max(0,9-Math.hypot(a.x-b.x,a.z-b.z))**3+(a.flower===b.flower&&hits[j]!-hits[i]!<12?100:0);
    } return sum; };
  const swap=(i:number,j:number)=>{ const s=order[i]!; order[i]=order[j]!; order[j]=s; };
  for(let turn=0,now=cost();turn<12;turn++) {
    let best=now-4, pair:[number,number]|undefined;
    for(let i=0;i<order.length;i++) for(let j=i+1;j<Math.min(order.length,i+9);j++) if(i%4&&j%4) {
      swap(i,j); const c=cost(); swap(i,j); if(c<best) { best=c; pair=[i,j]; }
    }
    if(!pair) break; swap(...pair); now=best;
  }
  return order;
}

/** Speed of the slow part, 0–1: what is left of the flight once the blend and the snap have taken their share. */
const rate=(flight:number)=>(FLIGHT-SNAP-BLEND/2)/(flight-SNAP-BLEND/2);
/** Seconds into a flight of length `flight` → seconds into the written one. One to one after the hit. */
export function flown(age:number,flight:number) {
  const left=flight-age; if(left<=SNAP) return FLIGHT-left;
  const r=rate(flight), x=left-SNAP;
  return FLIGHT-SNAP-(x<BLEND?x-(1-r)*x*x/(2*BLEND):BLEND*(1+r)/2+(x-BLEND)*r);
}
/** The other way round. */
export function clocked(own:number,flight:number) {
  const left=FLIGHT-own; if(left<=SNAP) return flight-left;
  const r=rate(flight), y=left-SNAP, knee=BLEND*(1+r)/2, c=(1-r)/(2*BLEND);
  return flight-SNAP-(y<knee?(1-Math.sqrt(Math.max(0,1-4*c*y)))/(2*c):BLEND+(y-knee)/r);
}
