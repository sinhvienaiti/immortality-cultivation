// All times are milliseconds on the active typing clock. No render clock,
// timers or globals. A key changes the target, never the distance so far.
export function speedAt(wpm) {
  if(wpm<=0) return 0;
  if(wpm<=20) return 120;
  if(wpm<=50) return 260+(wpm-20)*220/30;
  if(wpm<=90) return 480+(wpm-50)*8.5;
  return Math.min(1100,820+(wpm-90)*5.6);
}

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
    if(!p.fallen) steer(p,0,420);
    p.fallen=true;
  } else {
    p.fallen=false;
    steer(p,speedAt(p.wpm));
  }
  return p;
}

// Integrate the ramp exactly, splitting at its end and at the reading grace
// boundary. Summing speed at frame ends would make the ground slip at 30 Hz.
export function advancePace(state,ms) {
  const p={...state};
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
  if(p.keys.length && p.keys[0].time<=p.clock-3000+1e-7) {
    p.keys=p.keys.filter(k=>k.time>p.clock-3000+1e-7);
    p.wpm=p.keys.reduce((n,k)=>n+Number(k.correct),0)*4;
  }
  return p;
}
