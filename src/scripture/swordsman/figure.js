import { Motion } from "./motion.js";

const rad = Math.PI / 180;
const clamp = (x, a=0, b=1) => Math.max(a, Math.min(b,x));
const mix = (a,b,t) => a+(b-a)*t;
const lerp = (a,b,t) => [mix(a[0],b[0],t),mix(a[1],b[1],t)];
const move = ([x,y],a,r) => [x+r*Math.cos(a*rad), y+r*Math.sin(a*rad)];
const dist = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const angle = (a,b) => Math.atan2(b[1]-a[1],b[0]-a[0])/rad;
const delta = (a,b) => ((b-a)%360+540)%360-180;
const ease = t => (t=clamp(t),t*t*(3-2*t));
const ground = ([x,y]) => [x, Math.max(y,0)];

function rig(p,b,seat) {
  const turn = 1-clamp(Math.abs(p.f));
  const hip = [p.hx,mix(p.hy,81,seat)], spine = 90-p.ln*(1-turn);
  const neck = move(hip,spine,b.spine*.91), chest = move(hip,spine+p.cv*.22,82);
  const shoulder = move(chest,180-p.ln*.5,37), far = move(chest,-p.ln*.5,37);
  const sh = clamp(p.sh), sheath = move(hip,7,34);
  const tilt = 24*(1-seat)*clamp((p.hy-35)/80)+4*seat;
  const reach = b.upper+b.fore;
  let hand = move(shoulder,p.ra,clamp(p.rr,.25,1)*reach);
  hand = lerp(hand,move(sheath,tilt,13),sh);
  // The sword travels in depth, while the hat and body keep their volume.
  hand=lerp(hand,move(chest,90,32),turn);
  const a = p.sw+delta(p.sw,tilt+180)*sh;
  // Keep both ends of the grip above the floor on interrupted swings.
  hand[1]=Math.max(hand[1],12-Math.min(13*Math.sin(a*rad),(13-b.hilt)*Math.sin(a*rad)));
  const guard = move(hand,a,13), pommel = move(guard,a,-b.hilt);
  let other = lerp(move(far,p.la,clamp(p.lr,.24,1)*reach),move(pommel,a,8),clamp(p.lg));
  const salute = sh*(1-seat);
  other = lerp(other,move(neck,38+p.hd,103),salute);
  other = lerp(other,move(hip,-19,59),seat);
  other=lerp(other,move(chest,-80,56),turn);
  const full = (1-sh)*b.blade;
  // Foreshorten towards the camera as a low cut passes the floor.
  const tip = move(guard,a,full);
  const minY = 17;
  tip[1] = minY + (tip[1]-minY+Math.hypot(tip[1]-minY,27))*.5;
  tip[0]=mix(tip[0],guard[0],turn);
  const flip = p.f < 0 ? -1 : 1;
  const world = ([x,y]) => [p.hx+(x-p.hx)*flip*(1-.08*turn),y];
  return {hip,neck,chest,shoulder,far,hand,other,sheath,tilt,guard,pommel,tip,a,sh,world};
}

// Follow a two-link chain. Round the hinge with a quadratic fillet.
function limb(start,end,l1,l2,side) {
  const length = Math.max(.01,dist(start,end));
  const bend = Math.acos(clamp((length*length+l1*l1-l2*l2)/(2*length*l1),-.78,1))/rad;
  const joint = move(start,angle(start,end)+side*bend,Math.max(l1,length*l1/(l1+l2)));
  const point = t => t<.5 ? lerp(start,joint,2*t) : lerp(joint,end,2*t-1);
  return t => {
    if (t<=.26 || t>=.74) return point(t);
    const u = (t-.26)/.48;
    return lerp(lerp(point(.26),joint,u),lerp(joint,point(.74),u),u);
  };
}

export class Figure {
  constructor(atlas, motion = new Motion()) {
    this.atlas = atlas; this.m = motion; this.trail = []; this.seat = 0;
    this.tick = 0; this.springs = {}; this.paperHit = null;
  }

  // Damped angular Verlet with travel and velocity bounds.
  spring(id, goal, force, limit, kick) {
    const pair = this.springs[id] ??= [goal,goal];
    const [x,old] = pair;
    const next = x+clamp((x-old)*.86+(goal-x)*force+kick,-7,7);
    pair[1] = x; pair[0] = clamp(next,goal-limit,goal+limit);
  }

  physics(r) {
    const m = this.m, p = m.pose;
    const dx = clamp(r.neck[0]-(this.prevX ?? r.neck[0]),-16,16);
    this.prevX = r.neck[0];
    const wind = Math.sin(m.now/221);
    this.spring("cape",-110-p.ln*.56+wind*4,.048,37,-dx*.23);
    this.spring("hair",-132-p.ln*.43+wind*7,.074,42,-dx*.32);
    this.spring("belt",-96+wind*9,.06,52,-dx*.29);
    this.spring("hat",p.hd-3,.145,11,dx*.07);
    this.seat = clamp(this.seat+(m.mode==="sit" && p.hy<82 ? 1 : -1)*(1000/120)/120);
  }

  sample() {
    const m = this.m, r = rig(m.pose,this.atlas.bones,this.seat);
    if (++this.tick%3===0) this.physics(r);
    const age = m.now-m.ball;
    if (age>=90 && age<740 && this.impact !== m.ball) {
      this.impact=m.ball; this.paperHit=r.world(move(r.neck,122,100));
    }
    const tip = r.world(r.tip), guard = r.world(r.guard);
    const last = this.trail.at(-1);
    const speed = last ? dist(tip,last.tip)/Math.max(.1,m.now-last.time) : 0;
    const phase=m.head-Math.min(m.beats,Math.round(m.head));
    const active=m.mode==="fight" && phase<.23 && phase>-.395 && r.sh<.45 && speed>1.25;
    this.trail.push({tip,guard,time:m.now,active,speed,facing:Math.sign(m.pose.f)});
    while (this.trail.length && m.now-this.trail[0].time>130) this.trail.shift();
  }

  // Six blade samples per 60 Hz frame, three per cloth tick.
  advance(ms) {
    const end = this.m.now+ms;
    if (ms>350) {
      this.m.step(ms-300);
      this.trail.length=0; this.tick=Math.floor(this.m.now*.36);
    }
    while ((this.tick+1)*1000/360<=end) {
      this.m.step((this.tick+1)*1000/360-this.m.now);
      this.sample();
    }
    this.m.step(end-this.m.now);
  }

  step(ms,night=false) {
    this.advance(ms);
    return this.draw(night);
  }

  draw(night=false) {
    const {cells,bones:b} = this.atlas, m = this.m, p = m.pose;
    const sit = ease(this.seat), r = rig(p,b,sit), out = [];
    const {hip,neck,shoulder,far,hand,other,sheath,tilt,guard,tip,a,sh,world} = r;
    const value = (name,fallback) => this.springs[name]?.[0] ?? fallback;
    // Vertex layout: world xy, atlas pixels uv, opacity, rim flag.
    const quad = (c,l,h,nextL,nextH,opacity,absolute=false) => {
      const push = v => {
        const [x,y] = absolute ? v : world(v);
        out.push(x,Math.max(0,y),c.x+v[2],c.y+v[3],opacity,0);
      };
      push(l); push(h); push(nextH); push(nextH); push(nextL); push(l);
    };
    const strip = (name,steps,at,opacity=1) => {
      if (opacity<=0) return;
      let [l,h] = at(0);
      for (let i=1;i<=steps;i++) {
        const [u,v] = at(i/steps);
        quad(cells[name],l,h,u,v,opacity); l=u; h=v;
      }
    };
    const sprite = (name,pin,rot,sx,sy=sx,opacity=1,top=0,bottom=1) => {
      const c = cells[name], [[x,y]] = c.joints;
      strip(name,1,t=>{
        const v = mix(top,bottom,t)*c.h;
        const center = move(pin,rot-90,(v-y)*sy);
        return [0,c.w].map(u=>[...move(center,rot,(u-x)*sx),u,v]);
      },opacity);
    };
    const hanging = (name,pin,rot,length,width,wave,opacity=1) => {
      const c=cells[name],[[x,y]]=c.joints;
      strip(name,16,t=>{
        const v=t*c.h, f=(v-y)/(c.h-y), dir=rot+wave*f;
        const point=move(pin,dir,length*f);
        return [0,c.w].map(u=>[...ground(move(point,dir+90+wave*f,(u-x)*width/c.w)),u,v]);
      },opacity);
    };
    const chain = (name,start,end,leg,side,opacity=1,kick=0) => {
      const c=cells[name], [[x,y],[mx,my],[ex,ey]]=c.joints;
      const path = limb(start,end,leg?b.thigh:b.upper,leg?b.shin:b.fore,side);
      const scale = leg ? .56 : .455;
      strip(name,32,t=>{
        const u=t*c.w;
        const f = u<mx ? .5*(u-x)/(mx-x) : .5+.5*(u-mx)/(ex-mx);
        const centerY = f<.5 ? mix(y,my,clamp(f*2)) : mix(my,ey,clamp(f*2-1));
        let dir=angle(path(f-.045),path(f+.045));
        if (leg) dir+=delta(dir,-90+kick)*ease((f-.73)/.27);
        const center = f<0 ? move(start,dir,(u-x)*scale) : f>1 ? move(end,dir,(u-ex)*(leg ? .42 : scale)) : path(f);
        return [0,c.h].map(v=>[...ground(move(center,dir-90,(v-centerY)*scale)),u,v]);
      },opacity);
    };
    const history=this.trail;
    for (let i=history.length-1;i>0;i--) {
      const current=history[i], prev=history[i-1];
      if (!current.active || current.facing!==prev.facing) continue;
      const age=(m.now-current.time)/130;
      const fade=clamp((current.speed-1.25)/3)*clamp((current.tip[1]-12)/56);
      if (fade<.01) continue;
      const count=Math.max(1,Math.ceil(dist(current.tip,prev.tip)/22));
      // Subdivide fast arcs in polar coordinates about the moving guard.
      const begin=angle(prev.guard,prev.tip), sweep=delta(begin,angle(current.guard,current.tip));
      const sample=t=>{
        const guard=lerp(prev.guard,current.guard,t);
        const length=mix(dist(prev.guard,prev.tip),dist(current.guard,current.tip),t);
        return {tip:move(guard,begin+sweep*t,length),guard,time:mix(prev.time,current.time,t)};
      };
      for (const [name,lo,hi] of [["ink",.72,1.03],["fine",.63,.68]]) {
        const c=cells[name];
        const edge=s=>[lo,hi].map((f,j)=>[...lerp(s.guard,s.tip,f),clamp((m.now-s.time)/130)*c.w,j*c.h]);
        let previous=edge(prev);
        for (let j=1;j<=count;j++) {
          const next=edge(sample(j/count));
          quad(c,...next,...previous,.74*(1-age)*fade,true);
          previous=next;
        }
      }
    }
    const start=out.length;
    const turn=1-clamp(Math.abs(p.f));
    const cape=value("cape",-110);
    hanging("cape",move(neck,202,23),cape,209,151,Math.sin(m.now/270)*6-.14*(cape+110));
    hanging("hair",move(neck,145,46),value("hair",-134),64,55,Math.sin(m.now/164)*10);
    const leg = (front,x,y) => {
      x=mix(x,front?45:-45,turn);
      const kick = !front ? 72*ease((x-26)/100) : 0;
      chain(front?"shin":"leg",move(move(hip,90,21),front?0:180,22),[x,Math.max(0,y)+25],true,front?1:-1,1-ease((sit-.45)/.55),kick);
    };
    leg(false,p.bx,p.by); leg(true,p.ax,p.ay);

    const grip = ease((p.lg-.26)/.52);
    const farArm = () => {
      chain("palm",far,other,false,-1,1-grip);
      chain("fist",far,other,false,-1,grip);
    };
    const inFront = grip>=.5 || sh>.52 || sit>.1;
    if (!inFront) farArm();
    hanging("body",hip,-90-p.ln,b.spine*.41,137,p.cv*.09);
    sprite("seat",[hip[0],84],0,.72,.48,ease(sit/.82));
    hanging("tie",hip,value("belt",-100)-9,62,20,-8,1-sit);
    hanging("sash",hip,value("belt",-100)+8,71,21,6,1-sit);
    sprite("case",sheath,tilt-90,.43,.43);
    const age=m.now-m.ball, after=Math.max(0,age-90);
    const strength=1+.12*clamp(m.misses-1,0,3);
    const bounce=after<380 ? Math.sin(Math.PI*after/380)*48*strength : 0;
    const hat=move(neck,90+p.hd,b.head*.64+bounce-18*turn);
    const roll=value("hat",-3)+bounce*.48;
    sprite("hat",hat,roll,.68,.61);
    sprite("face"+m.face,neck,p.hd,-.6,.56-.102*turn);
    const hc=cells.hat, [[cx,cy]]=hc.joints;
    strip("hat",28,t=>{
      const u=t*hc.w, top=move(hat,roll,(u-cx)*.68);
      return [0,cy+6+24*(2*t-1)**2].map(v=>[...move(top,roll-90,(v-cy)*.61),u,v]);
    });
    if (inFront) farArm();
    const sword=cells.sword, [[gx,gy],[tx,ty],[px,py]]=sword.joints;
    strip("sword",24,t=>{
      const v=mix(mix(ty,gy,sh),sword.h,t), blade=v<gy;
      const f=blade?(gy-v)/(gy-ty):(v-gy)/(py-gy);
      const projected = dist(guard,tip)/Math.max(.001,1-sh);
      const center=blade ? lerp(guard,tip,f/Math.max(.0001,1-sh)) : move(guard,a,-b.hilt*f);
      const axis=mix(gx,blade?tx:px,f);
      const rot=blade?angle(guard,tip):a;
      const bend = blade ? clamp(projected/b.blade) : 1;
      return [0,sword.w].map(u=>[...move(center,rot-90,(u-axis)*.48*bend),u,v]);
    });
    chain("fist",shoulder,hand,false,-1);
    // The back of the cloak sweeps across the shoulders at mid-turn.
    if (turn>.1) hanging("cape",move(neck,93,16),-90+(p.f<0?1:-1)*22*(1-turn),196,163,9,ease((turn-.1)*2));
    if (age>=0 && age<740) {
      const hit = age<90 || !this.paperHit ? world(move(neck,122,100)) : this.paperHit;
      const t=after/650;
      const pos=age<90 ? move(hit,164,245*(1-age/90)) :
        [hit[0]-165*t,Math.max(20,hit[1]+267*t-(hit[1]+247)*t*t)];
      const local=[hip[0]+(pos[0]-hip[0])/(world([hip[0]+1,0])[0]-hip[0]),pos[1]];
      sprite("paper",local,age*.63,.25,.25,1-ease((t-.82)/.18));
      if (after>0 && after<135) sprite("drops",local,15,.53,.49,1-after/135);
    }
    if (!night) return out;
    const all=out.slice(0,start);
    for (let i=0;i<8;i++) {
      const [dx,dy]=move([0,0],45*i,2.1);
      for (let j=start;j<out.length;j+=6) all.push(out[j]+dx,out[j+1]+dy,out[j+2],out[j+3],out[j+4],1);
    }
    for (let j=start;j<out.length;j++) all.push(out[j]);
    return all;
  }
}
