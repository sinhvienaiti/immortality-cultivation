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

// A road of obstacles leads the runner. He reaches the next one when the next
// key is due, waits in front of it when the key is late, and never passes it.
const standoff=75;
const wall=(p,i)=>p.road.at(i)-p.shift;
function lead(p,gap) {
  const T=p.fallen ? 420 : Math.max(60,Math.min(600,p.eta,Number.isFinite(gap) ? gap*1.15 : 230));
  const end=wall(p,p.step)-p.distance;
  const room=Math.max(0,end-(p.fallen ? 60 : standoff));
  const D=p.fallen ? Math.min(room,p.speed*.21) : room;
  const v=p.fallen ? 0 : (wall(p,p.step+1)-wall(p,p.step))*1000/T;
  p.plan={start:p.clock,T,D,rest:p.fallen ? 0 : end-D,
    a:Math.min(3*D,p.speed*T/1000),b:Math.min(3*D,v*T/1000)};
  p.remaining=0;
}
// Distance and speed on the plan, in closed form for any frame step.
function along({T,D,a,b,rest},t) {
  if(t<T) {
    const u=t/T;
    return [u*(1-u)**2*a+u*u*(3-2*u)*D+u*u*(u-1)*b,
      ((1-u)*(1-3*u)*a+6*u*(1-u)*D+u*(3*u-2)*b)*1000/T];
  }
  const tau=b ? rest*T/b : 0, f=tau ? Math.exp((T-t)/tau) : 0;
  return f<.01 ? [D+rest*(b ? 1 : 0),0] : [D+rest*(1-f),b*1000/T*f];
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
    if(!down) {
      if(p.road) lead(p);
      else steer(p,0,420);
      p.target=0;
    }
  } else {
    p.fallen=false;
    if(p.road) {
      p.step++;
      p.target=speedAt(p.wpm);
      lead(p,gap);
    } else steer(p,speedAt(p.wpm));
  }
  return p;
}

// Integrate the ramp exactly, splitting at its end and at the reading grace
// boundary. Summing speed at frame ends would make the ground slip at 30 Hz.
export function advancePace(state,ms) {
  const p={...state};
  if(p.plan) {
    const from=along(p.plan,p.clock-p.plan.start)[0];
    p.clock+=ms;
    const [to,speed]=along(p.plan,p.clock-p.plan.start);
    p.distance+=to-from;
    p.speed=speed;
    if(!speed) p.target=0;
    return forget(p);
  }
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
  return forget(p);
}

function forget(p) {
  if(p.keys.length && p.keys[0].time<=p.clock-3000+1e-7) {
    p.keys=p.keys.filter(k=>k.time>p.clock-3000+1e-7);
    p.wpm=p.keys.reduce((n,k)=>n+Number(k.correct),0)*4;
  }
  return p;
}
