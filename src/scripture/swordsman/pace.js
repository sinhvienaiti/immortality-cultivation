// All times are milliseconds on the active typing clock. No render clock,
// timers or globals. A key changes the target, never the distance so far.
export function speedAt(wpm) {
  if(wpm<=0) return 0;
  if(wpm<=20) return 120;
  if(wpm<=50) return 260+(wpm-20)*220/30;
  if(wpm<=90) return 480+(wpm-50)*8.5;
  return Math.min(1100,820+(wpm-90)*5.6);
}

/** Ground covered by one step: faster means quicker legs as well as longer ones. */
export const stepAt = speed => 55+.13*speed;

export const gait = speed => speed<=0 ? "idle" : speed<=120 ? "walk" : speed<=820 ? "run" : "sprint";

export function pace() {
  return {clock:0,keys:[],gaps:[],eta:230,wpm:0,speed:0,distance:0,
    target:0,remaining:0,last:-Infinity,fallen:false};
}

function steer(p,target,duration) {
  if(target!==p.target) {
    p.target=target;
    p.remaining=duration ?? (target>p.speed ? 400 : 900);
  }
}

// Typing sets the speed. An uncut obstacle stops him softly: the last `soft`
// units are eaten exponentially, so he waits in front of it, never inside it.
const soft=50, rest=.03;
const room=p=>p.road.wall-p.shift-p.distance;
/** Does he reach the next obstacle before the next key is due? */
export const near=(p,extra=0)=>!p.road || p.road.fight ||
  !p.road.chase && room(p)<=Math.max(p.speed,p.target)*p.eta/1000+soft+extra;

// He reaches a trap with the last key of its word: run up to it, then tread
// carefully. `lead` is the ground left to it with so many keys to go.
export const lead=(keys,size)=>keys<=size ? 70+190*keys/size : 260+(keys-size)*110;
// A present is run to at an even pace: nothing has to be faced while its word is typed.
export const reachGift=keys=>70+110*keys;
function timed(p,{at,keys,size,even}) {
  const free=speedAt(p.wpm)*(p.boost ?? 1);
  const want=(at-p.shift-p.distance-(even ? reachGift(Math.max(0,keys-1)) : lead(Math.max(0,keys-2),size)))*1000/p.eta;
  return Math.min(1.5*free,Math.max(.3*free,want));
}

export function press(state,correct=true) {
  const p={...state}, gap=p.clock-p.last;
  if(Number.isFinite(gap)) {
    p.gaps=[...p.gaps.slice(-4),gap];
    const sorted=[...p.gaps].sort((a,b)=>a-b), mid=sorted.length>>1;
    p.eta=(sorted[mid]+sorted[(sorted.length-1)>>1])/2;
  }
  p.last=p.clock;
  p.keys=p.keys.filter(k=>k.time>p.clock-3000+1e-7);
  p.keys.push({time:p.clock,correct});
  // Gross characters minus errors, five characters per word, over 3 s.
  p.wpm=p.keys.reduce((n,k)=>n+Number(k.correct),0)*4;
  if(!correct) {
    const down=p.fallen;
    p.fallen=true;
    if(!down) steer(p,0,420);
  } else {
    p.fallen=false;
    // Slowed down by an obstacle: speed up again from what he really runs.
    if(p.free>p.speed*1.02) p.target=-1;
    // Face to face with a foe he stands and fights.
    const trap=p.road?.trap;
    if(trap) steer(p,timed(p,trap),Math.min(160,p.eta));
    else steer(p,p.road?.fight && room(p)<soft ? 0 : speedAt(p.wpm)*(p.boost ?? 1),p.road?.fight ? 140 : undefined);
  }
  p.free=undefined;
  return p;
}

export function boosted(state,boost) {
  const p={...state,boost};
  if(p.target>0) steer(p,p.target/(state.boost ?? 1)*boost);
  return p;
}

// Integrate the ramp exactly, splitting at its end and at the reading grace
// boundary. Summing speed at frame ends would make the ground slip at 30 Hz.
export function advancePace(state,ms) {
  const p={...state};
  const from=p.distance, end=p.road ? from+room(p) : Infinity;
  // Undo the braking, move freely, then brake again: same result at any step.
  if(p.free!==undefined) p.speed=p.free;
  p.free=undefined;
  if(end-from<soft) p.distance=end-soft-soft*Math.log(Math.max(rest,(end-from)/soft));
  function integrate(dt) {
    const t=Math.min(dt,p.remaining);
    if(t>0) {
      const next=t===p.remaining ? p.target : p.speed+(p.target-p.speed)*t/p.remaining;
      p.distance+=(p.speed+next)*t/2000;
      p.speed=next;
      p.remaining-=t;
    }
    p.distance+=p.speed*(dt-t)/1000;
    p.clock+=dt;
  }
  const coast=Math.max(0,Math.min(ms,p.last+1200-p.clock));
  integrate(coast);
  if(ms>coast) {
    steer(p,0);
    integrate(ms-coast);
  }
  const over=p.distance-end+soft;
  if(over>0) {
    const f=Math.max(rest,Math.exp(-over/soft));
    p.distance=Math.max(from,end-soft*f);
    p.free=p.speed;
    p.speed*=f;
    if(f===rest) p.speed=p.free=p.target=p.remaining=0;
  }
  return forget(p);
}

function forget(p) {
  if(p.keys.length && p.keys[0].time<=p.clock-3000+1e-7) {
    p.keys=p.keys.filter(k=>k.time>p.clock-3000+1e-7);
    p.wpm=p.keys.reduce((n,k)=>n+Number(k.correct),0)*4;
  }
  return p;
}
