import { Motion, swordArm } from "./motion.js";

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

function bladeAxis(v) {
  // Fit the shaft and the steeper bevel separately, matching tangents.
  return 21.1+.000835*(v-229)**2+.0036*Math.max(0,48-v)**2;
}

export function rig(p,b,seat=0,stunned=0) {
  const turn = 1-clamp(Math.abs(p.f));
  const hip = [p.hx,mix(p.hy,81,seat)], spine = 90-p.ln;
  const neck = move(hip,spine-p.cv*.22,b.spine*.91);
  const arm=swordArm(seat?{...p,hy:hip[1]}:p,b.upper+b.fore,b.hilt);
  const {chest,shoulder,far}=arm;
  const sh = clamp(p.sh), sheath = move(hip,7,34);
  const tilt = 24*(1-seat)*clamp((p.hy-35)/80)+4*seat;
  const hand=lerp(arm.hand,move(sheath,tilt,13),sh);
  const a = p.sw+delta(p.sw,tilt+180)*sh;
  // Keep both ends of the grip above the floor on interrupted swings.
  hand[1]=Math.max(hand[1],12-Math.min(13*Math.sin(a*rad),(13-b.hilt)*Math.sin(a*rad)));
  const guard = move(hand,a,13), pommel = move(guard,a,-b.hilt);
  let other = sh ? lerp(arm.free,move(pommel,a,8),clamp(p.lg)) : arm.other;
  const salute = sh*(1-seat)*(1-stunned);
  other = lerp(other,move(neck,38+p.hd,103),salute);
  other = lerp(other,move(hip,-19,59),seat);
  if(sh) other=lerp(other,move(chest,-80,56),turn*.5);
  const full = (1-sh)*b.blade;
  // Foreshorten towards the camera as a low cut passes the floor.
  const tip = move(guard,a,full);
  const minY = 17;
  tip[1] = minY + (tip[1]-minY+Math.hypot(tip[1]-minY,27))*.5;
  tip[0]=mix(tip[0],guard[0],turn);
  // The feet and blade stay in stage coordinates through a turn.
  return {hip,neck,chest,shoulder,far,hand,other,sheath,tilt,guard,pommel,tip,a,sh};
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
    this.seat = clamp(this.seat+(m.mode==="sit" && p.hy<82 ? 1 : -1)*(1000/120)/50);
  }

  sample() {
    const m = this.m, r = rig(m.pose,this.atlas.bones,this.seat,0);
    if (++this.tick%3===0) this.physics(r);
    const age = m.now-m.ball;
    if (age>=90 && age<740 && this.impact !== m.ball) {
      this.impact=m.ball; this.paperHit=move(r.neck,122,100);
    }
    const stroke=this.bladeSample(r);
    const prev=this.trail.at(-1);
    if(stroke && (!prev || stroke.beat!==prev.beat)) this.trail.length=0;
    if(stroke && prev?.time!==stroke.time) this.trail.push(stroke);
    while(this.trail.length && m.now-this.trail[0].time>110) this.trail.shift();
  }

  bladeSample(r) {
    const m=this.m;
    if(m.mode!=="fight" || m.now>m.last+m.attack || r.sh>.36 || m.names[m.beats]==="kick") return null;
    return {tip:r.tip,guard:r.guard,time:Math.min(m.now,m.last+m.attack),beat:m.last};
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
    const sit = ease(this.seat), r = rig(p,b,sit,m.mode==="dizzy"?ease((m.now-m.ball-90)/115):0), out = [];
    const {hip,neck,shoulder,far,hand,other,sheath,tilt,guard,tip,a,sh} = r;
    const value = (name,fallback) => this.springs[name]?.[0] ?? fallback;
    // Vertex layout: world xy, atlas pixels uv, opacity, rim flag.
    const quad = (c,l,h,nextL,nextH,opacity) => {
      const push = v => {
        const [x,y] = v;
        out.push(x,Math.max(0,y),c.x+v[2],c.y+v[3],opacity*(v[5]??1),v[4]===undefined?0:-v[4]);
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
        return [0,c.w].map(u=>{
          const edge=move(point,dir+90+wave*f,(u-x)*width/c.w);
          if(name==="cape") {
            // Redirect the remaining drop along the floor. A soft bend
            // keeps the ragged hem distinct even halfway through a turn.
            const dy=edge[1]-9, lift=(Math.hypot(dy,32)-dy)*.5;
            edge[0]+=lift*(2*sweep-1);
            edge[1]+=lift;
          }
          return [...edge,u,v];
        });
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
    // The outer edge follows the sampled tip. Fold the painted inner
    // edge towards it along each historical blade, never across the tip.
    const history=this.trail, latest=history.at(-1);
    const ageSinceHit=Math.max(0,m.now-m.last-m.attack);
    if(latest && m.mode==="fight" && latest.beat===m.last && ageSinceHit<46) {
      // Trace only the outward cut. A wrist that immediately recoils
      // would otherwise trip the corner limit and erase the whole mark.
      const hit=ageSinceHit>0 ? rig(m.keys[1].p,b) : r;
      const points=[{guard:hit.guard,tip:hit.tip,s:0}];
      let arc=0;
      for(let i=history.length-1;i>=0;i--) {
        const prev=points.at(-1), next=history[i];
        const length=dist(prev.tip,next.tip);
        if(length<.25) continue;
        const da=Math.abs(delta(angle(prev.guard,prev.tip),angle(next.guard,next.tip)));
        if(points.length>1 && Math.abs(delta(angle(points.at(-2).tip,prev.tip),angle(prev.tip,next.tip)))>58) break;
        if(arc+da>145 || prev.s+length>625) break;
        arc+=da;
        points.push({...next,s:prev.s+length});
      }
      const travel=points.at(-1).s;
      if(travel>15) {
        const c=cells.ink;
        const fade=(1-ease(ageSinceHit/46))*ease((travel-15)/90);
        let i=1;
        const edge=t=>{
          while(i<points.length-1 && points[i].s<travel*t) i++;
          const a=points[i-1], b=points[i], u=(travel*t-a.s)/(b.s-a.s);
          const before=points[i-2]??a, after=points[i+1]??b;
          // Round the joins using distance along the cut, keeping the
          // exact samples even on the fastest, sparsely sampled swing.
          const left=u*(1-u)**2*(b.s-a.s)/(b.s-before.s);
          const right=u*u*(1-u)*(b.s-a.s)/(after.s-a.s);
          const follow=1-ease(t/.44);
          const position=(key,live)=>a[key].map((v,j)=>
            mix(v,b[key][j],ease(u))+left*(b[key][j]-before[key][j])
              -right*(after[key][j]-v)+follow*(live[j]-hit[key][j]));
          const outer=position("tip",tip), base=position("guard",guard);
          // Let the bristles spread just behind the tip. Preserve the
          // painted gaps in the tail and feather towards the swordsman.
          const spread=(.22+.048*ease(t/.12))*(1-t)**.76;
          const x=(.068+.90*t)*c.w;
          return [0,.22,.48,.76,1].map((v,j)=>[
            ...lerp(outer,base,spread*v),x,(.10+.8*v)*c.h,0,
            [0,1,.78,.32,0][j]*(1-t)**.64]);
        };
        let previous=edge(0);
        for(let j=1;j<=48;j++) {
          const next=edge(j/48);
          for(let k=1;k<next.length;k++)
            quad(c,previous[k-1],previous[k],next[k-1],next[k],.88*fade);
          previous=next;
        }
      }
    }
    const start=out.length;
    const turn=1-clamp(Math.abs(p.f));
    const sweep=1-ease((p.f+1)/2);
    // Switch draw order edge-on, with the face tucked under the brim.
    const back=p.f<=0;
    const profile=1-ease((p.f-.04)/.54);
    const collar=lerp(move(neck,202,23),move(neck,193,11),sweep);
    const low=ease((225-collar[1])/123);
    const free=value("cape",-110);
    const cape=mix(mix(free,-174+(free+130)*.24,low),-41+.26*(free+110),sweep);
    const cloak=()=>hanging("cape",collar,cape,209+27*sweep,151+44*sweep,
      mix(Math.sin(m.now/270)*6-.14*(free+110)-5*low,13,sweep));
    const hair=()=>hanging("hair",move(neck,145-55*sweep,46),value("hair",-134)+85*sweep,
      64+45*sweep,55+44*sweep,Math.sin(m.now/164)*10);
    if(!back) { cloak(); hair(); }
    const leg = (front,x,y) => {
      const extend = front ? 0 : ease((y-50)/110)*ease((x-41)/105);
      const kick = 86*extend;
      chain(front?"shin":"leg",[hip[0]+(front?22:mix(-22,22,extend)),hip[1]+21],[x,Math.max(0,y)+25-21*extend],true,front?1:-1,1-ease((sit-.28)/.22),kick);
    };
    leg(false,p.bx,p.by); leg(true,p.ax,p.ay);

    const age=m.now-m.ball, after=Math.max(0,age-90);
    const strength=1+.12*clamp(m.misses-1,0,3);
    const stunned=m.mode==="dizzy" ? 1-ease((after-710)/230) : 0;
    const flight=clamp(after/335);
    const bounce=4*flight*(1-flight)*76*strength*stunned;
    const crooked=ease((after-180)/150)*stunned;
    const hat=move(neck,90+p.hd,b.head*.64+bounce-18*turn);
    const roll=value("hat",-3)+bounce*.41-24*crooked;

    const grip = ease((p.lg-.26)/.52);
    const farArm = () => {
      const fix=m.mode==="dizzy" ? ease((after-380)/210)*(1-ease((after-873)/175)) : 0;
      const target=fix ? lerp(other,move(hat,roll-8,83),fix) : other;
      chain("palm",far,target,false,-1,1-grip);
      chain("fist",far,other,false,-1,grip);
    };
    const inFront = m.mode==="dizzy" || grip>=.5 || sh>.52 || sit>.1 || other[0]<hip[0]-38;

    if (!inFront) farArm();
    hanging("body",hip,-90-p.ln,b.spine*.41,137,p.cv*.09);
    // The folded legs occlude the standing legs through the midpoint.
    sprite("seat",[hip[0],84],0,.72,.48,ease((sit-.26)/.22));
    const tuck=ease((91-hip[1])/40);
    hanging("tie",hip,value("belt",-100)-9-46*tuck,62,20,-8,1-sit);
    hanging("sash",hip,value("belt",-100)+8-57*tuck,71,21,6-14*tuck,1-sit);
    sprite("case",sheath,tilt-90,.43,.43);
    const weapon=()=>{
      const sword=cells.sword, [[gx,gy],[,ty],[px,py]]=sword.joints;
      const ratio=Math.sqrt(clamp(dist(guard,tip)/Math.max(.001,(1-sh)*b.blade)));
      const rot=angle(guard,tip);
      // Keep the guard rigid. Sample the existing painted steel along a
      // quadratic fit, projecting it onto a shallow, single-sided sori.
      const collar=gy-10;
      if(sh<1) {
        const row=t=>{
          const f=t*(1-sh), v=mix(collar,ty,f);
          const axis=bladeAxis(v);
          const taper=1-clamp((f-.90)/.10)**1.6;
          const center=move(lerp(guard,tip,t),rot+90,18*ratio*t*(1-t));
          const half=6.1*ratio*taper;
          return [-1,-.68,.22,.67,1].map((x,j)=>[
            ...move(center,rot-90,x*half),axis+9.9*x*taper,v,[0,1.36,1.21,.64,0][j]]);
        };
        let prev=row(0);
        for(let j=1;j<=32;j++) {
          const next=row(j/32);
          for(let k=1;k<prev.length;k++) quad(sword,prev[k-1],prev[k],next[k-1],next[k],1);
          prev=next;
        }
      }
      strip("sword",6,t=>{
        const v=mix(collar,sword.h,t), f=(v-gy)/(py-gy);
        const center=move(guard,a,-b.hilt*f);
        return [0,sword.w].map(u=>[...move(center,a-90,(u-mix(gx,px,f))*.48),u,v]);
      });
      chain("fist",shoulder,hand,false,-1);
    };
    // Keep both sleeves behind the head through the whole overhead arc.
    if(inFront && grip>=.5) farArm();
    weapon();
    if(back) cloak();
    sprite("hat",hat,roll,.68,.61);
    if(back) hair();
    else sprite("face"+m.face,move(neck,90,10*profile),p.hd,-.6+.27*profile,.56-.102*turn);
    const hc=cells.hat, [[cx,cy]]=hc.joints;
    strip("hat",28,t=>{
      const u=t*hc.w, top=move(hat,roll,(u-cx)*.68);
      return [0,cy+6+24*(2*t-1)**2].map(v=>[...move(top,roll-90,(v-cy)*.61),u,v]);
    });
    if(inFront && grip<.5) farArm();
    if (age>=0 && age<740) {
      const hit = age<90 || !this.paperHit ? move(neck,122,100) : this.paperHit;
      const t=after/650;
      const pos=age<90 ? move(hit,164,245*(1-age/90)) :
        [hit[0]-165*t,Math.max(20,hit[1]+267*t-(hit[1]+247)*t*t)];

      sprite("paper",pos,age*.63,.25,.25,1-ease((t-.82)/.18));
      if (after>0 && after<410) {
        const u=after/410;
        const fall=[hit[0]-93*u,hit[1]+145*u-348*u*u];
        sprite("drops",fall,15+81*u,.38+.35*u,.38+.28*u,1-ease((u-.18)/.82));
      }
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
