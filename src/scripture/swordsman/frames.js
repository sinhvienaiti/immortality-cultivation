import { gait, near, boosted, press, speedAt, stepAt } from "./pace.js";
import { Motion } from "./motion.js";

const between = (a,b,t) => [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
function blade(m, id, time, impact=false, pose=null) {
  const {point}=pose ?? m.transform(id,time,impact), cell=m.atlas.cells[id];
  return {t:time,tip:point(cell.tip),grip:point(cell.grip)};
}

// Aim and impact share one point on the cutting edge. Keep the measured
// tip for the sweep, but meet the rising cut before it clears the hat.
function target({kind,sheet:move},{grip,tip}) {
  if(kind==="kick") return tip;
  if(kind==="wave") return [tip[0]+185,tip[1]];
  return between(grip,tip,move==="hat" ? .62 : move==="nhay" ? .58 : .84);
}

function strike(m,big) {
  const {move,contact,gap}=m;
  const {stroke,beat,last}=m;
  const hit=blade(m,stroke.hit,contact,true);
  const keys=m.leaping ? [0,30,65].map((t,i)=>blade(m,move+(i+1),t)) :
    [blade(m,m.start,0,false,m.lead)];
  if(move==="nhay") keys.push(blade(m,"nhay4",m.leaping ? 88 : contact*.48));
  keys.push(hit);
  // The wave leaves the blade, then reaches its target on a separate clock.
  const arrival=contact+(stroke.kind==="wave" ? 185/420*220 : 0);
  keys.push(blade(m,stroke.back[0],m.follow));
  // Rotate the measured blade around its moving guard. Never cut across the
  // arc with a chord, except on a thrust. Include the exact contact sample.
  const path=[keys[0]];
  for(let i=1;i<keys.length;i++) {
    const a=keys[i-1], b=keys[i];
    const angle=p=>Math.atan2(p.tip[1]-p.grip[1],p.tip[0]-p.grip[0]);
    const length=p=>Math.hypot(p.tip[0]-p.grip[0],p.tip[1]-p.grip[1]);
    const theta=angle(a), diff=angle(b)-theta, turn=Math.atan2(Math.sin(diff),Math.cos(diff));
    const n=Math.ceil((b.t-a.t)/4);
    for(let j=1;j<n;j++) {
      const f=j/n, grip=between(a.grip,b.grip,f), r=length(a)*(1-f)+length(b)*f;
      const tip=stroke.kind==="thrust" ? between(a.tip,b.tip,f) :
        [grip[0]+r*Math.cos(theta+turn*f),grip[1]+r*Math.sin(theta+turn*f)];
      path.push({t:a.t+(b.t-a.t)*f,tip,grip});
    }
    path.push(b);
  }
  const prev=path[path.indexOf(hit)-1].tip;
  return {move,lane:stroke.lane,kind:stroke.kind,beat,last,release:contact,contact:arrival,path,hit:target(stroke,hit),angle:Math.atan2(hit.tip[1]-prev[1],hit.tip[0]-prev[0])*180/Math.PI,big,gap};
}

// Metres between the two, as ground on the screen: wide near him, so the last steps look close.
const ground=m=>150+45*Math.min(8,m)+18*Math.max(0,m-8);
/** The camera: where the player's figure stands, as a share of the width. */
const front=.36, ahead=.62;

export class Frames {
  constructor(atlas,seed) {
    this.m=new Motion(atlas,seed);
    this.energyState=[0,1];
    this.chaseState=[false,null,null];
    this.slip=0;       // ground covered besides his own steps
    this.shove=null;   // {from,to,start,ms}: thrown along the road
    this.trail=[];
    this.anchor=front;
    this.hunter=undefined; // WPM of the swordsman behind, when the player is the bandit
    this.seated=false;
    this.hold=0;
    this.always=false; // labs: strike on every key, whatever stands on the road
  }

  // Optional art may fail to decode or lose a GL resource mid-run.
  send(method,...args) {
    try { return this.show?.[method]?.(...args); }
    catch { this.show=undefined; this.hold=0; }
  }
  attach(show) {
    this.show=show;
    this.link();
    this.send("energy",...this.energyState);
    this.send("chasing",...this.chaseState);
    this.send("haste",!!this.fast);
    this.send("rest",this.seated);
    this.aim();
  }
  // The show lays the obstacles; the pace stops in front of them.
  link() {
    const road=this.show?.road, p=this.m.pace;
    if(road) Object.assign(p,{road,shift:road.distance-p.distance});
  }
  reset(seed) {
    this.wake();
    this.last=null;
    this.fresh=false;
    this.m.reset(seed);
    this.slip=0;
    this.shove=this.next=this.hop=null;
    this.trail=[];
    this.hurt=-Infinity;
    this.ending=this.lag=undefined;
    this.send("finale");
    this.chase(false,null,null);
    this.haste(false);
    this.link();
  }
  aim() {
    if(!this.show) return;
    const m=this.m, s=m.peek(), c=m.atlas.cells[s.hit];
    if(this.hunter!==undefined) return;
    const {point}=m.predict(s);
    this.send("aim",target(s,{grip:point(c.grip),tip:point(c.tip)}),m.left===1,m.left,
      {kind:s.kind,lane:s.lane,eta:m.pace.eta});
  }
  word(left) {
    this.m.left=left;
    this.aim();
  }
  energy(fill,flow) {
    this.energyState=[fill,flow];
    const boosted=this.m.deck.high;
    this.m.deck.energy(flow);
    if(!!boosted!==this.m.deck.high) this.aim();
    this.send("energy",fill,flow);
  }
  // The page's rules decide when a foe comes and falls. The show only plays it.
  chase(on,foe,trap=null,metres,hunter,gift=null) {
    const flee=hunter!==undefined;
    this.chaseState=[on,foe,trap,metres,flee,gift];
    if(flee!==(this.hunter!==undefined)) { this.anchor=flee ? ahead : front; this.lag=undefined; this.stepped=0; }
    this.hunter=hunter;
    this.send("chasing",on,foe,trap,metres,flee,gift);
  }
  gift(won) { this.send("gift",won); }
  // Top of each head on the page, for what they say. `view` is set by the stage.
  heads() {
    const v=this.view;
    if(!v) return null;
    const chase=this.show?.chase, flee=this.hunter!==undefined, at=(x,y)=>[v.middle+x*v.scale,v.ground-y*v.scale];
    // Cảnh kết: nàng trong tay kiếm khách, kẻ cướp ngồi bệt phía trước.
    if(this.ending) { const x=chase?.end?.hero ?? 0; return {scale:v.scale,hero:at(x+20,250),lady:at(x-45,226),thief:at(x+345,190),seen:true,speed:0}; }
    const far=flee ? 0 : chase?.gap ?? 1e4, hero=flee ? -(this.lag ?? 0) : 0;
    return {scale:v.scale,hero:at(hero+12,(this.m.pace.fallen && !flee ? 120 : 232)+this.lift),thief:at(far+10,230),lady:at(far-52,250),
      seen:flee ? hero*v.scale+v.middle>20 : far<(chase?.reach ?? 0)-20,speed:this.m.pace.speed,tossing:chase?.throwing===2};
  }
  // The page is won or lost: a last dash, then the lady is in his arms.
  finale(won) {
    const m=this.m, c=m.atlas.cells[m.guard], tall=(c.foot[1]-4)*.54*(c.scale ?? 1), dash=430;
    const from=this.hunter===undefined ? this.show?.chase?.gap ?? 430 : this.lag ?? 150;
    this.ending={won,start:m.clock,dash,from};
    this.trail=[];
    this.hop=this.next=null;
    m.pace={...m.pace,fallen:false,target:0,remaining:260,free:undefined,keys:[]};
    if(this.hunter===undefined) this.shove={by:Math.max(0,from-120),start:m.clock,ms:dash,done:0};
    this.send("finale",dash,this.hunter===undefined ? 0 : -120,tall);
  }
  /** The swordsman behind the player, drawn by his own steps. */
  follow(ms,moved) {
    const goal=ground(this.chaseState[3] ?? 0), before=this.lag ?? goal, s=ms/1000;
    const end=this.ending && Math.min(1,(this.m.clock-this.ending.start)/this.ending.dash);
    this.lag=end===undefined ? goal+(before-goal)*Math.exp(-5*s) : this.ending.from+(120-this.ending.from)*end;
    const real=ms>0 ? (moved+before-this.lag)/s : 0;
    this.running=real>30;
    const speed=Math.max(real,Math.min(330,speedAt(this.hunter)));
    this.stepped=(this.stepped ?? 0)+(this.running ? speed*s/stepAt(speed) : 0);
    this.send("behind",this.lag);
  }
  // Jumped: he hops when it is under his feet. Sprung: he stumbles into it and
  // is flung back down the road, blinking until he can be hit again.
  trap(phase,hidden) {
    const p=this.m.pace, at=this.show?.props?.trap?.at, room=at===undefined ? 0 : at-p.shift-p.distance;
    this.send("trap",phase,hidden);
    if(phase==="passed") {
      if(!hidden && at!==undefined) this.hop={at};
      return;
    }
    this.m.pace={...p,speed:0,target:0,remaining:0,free:undefined};
    this.hop=null;
    const t=this.m.clock, dive=Math.max(0,Math.min(420,room+35));
    this.shove={by:dive,start:t,ms:150,done:0};
    this.next={by:-dive-290,start:t+260,ms:430,done:0};
    this.hurt=t+150;
  }
  slide(ms) {
    const t=this.m.clock;
    let d=0;
    for(const s of [this.shove,this.next]) if(s) {
      const u=Math.min(1,Math.max(0,(t-s.start)/s.ms)), now=s.by*(1-(1-u)*(1-u));
      d+=now-s.done;
      s.done=now;
    }
    const hop=this.hop;
    if(hop) {
      const p=this.m.pace, room=hop.at-p.shift-p.distance;
      if(hop.start===undefined && room<75+p.speed*.08) {
        hop.start=t;
        hop.ms=Math.min(560,Math.max(380,250000/Math.max(1,p.speed)));
        hop.push=Math.max(0,250-p.speed*hop.ms/1000)/hop.ms;
      } else if(hop.start!==undefined) {
        d+=hop.push*Math.min(ms,hop.start+hop.ms-t+ms);
        if(t>=hop.start+hop.ms || p.fallen) this.hop=null;
      }
    }
    this.slip+=d;
    return d;
  }
  get lift() {
    const h=this.hop;
    if(h?.start===undefined) return 0;
    const u=Math.min(1,(this.m.clock-h.start)/h.ms);
    return 4*104*u*(1-u);
  }
  // Every 80 steps of a fast run leaves a faint copy standing where he was.
  ghosts() {
    const m=this.m, t=m.clock, here=m.pace.distance+this.slip;
    this.trail=this.trail.filter(g=>t-g.time<330 && g.at<=here+1);
    if(m.pace.fallen) this.trail=[];
    if(m.pace.speed<400 || here-(this.trail.at(-1)?.at ?? -Infinity)<80) return;
    this.trail.push({...m.transform(this.figure()),time:t,at:here,lift:this.lift,strong:Math.min(1,.35+(m.pace.speed-400)/500)});
  }
  figure() {
    const m=this.m;
    const run=steps=>{
      if(!m.complete.has("chay")) return m.guard;
      m.swing=steps;
      return "chay"+(1+Math.floor(steps*3)%6);
    };
    m.swing=undefined;
    if(this.hunter!==undefined) return this.running ? run(this.stepped) : m.guard;
    if(this.ending) return run(Math.max(0,m.pace.distance+this.slip)/stepAt(650));
    return this.lift && m.complete.has("chay") && !m.leaping && m.mode!=="dizzy" ? "chay"+(m.supportRight ? 3 : 6) : m.pose();
  }
  foe(phase) { this.send(phase==="bite" ? "bite" : "slay"); }
  haste(on) {
    this.fast=on;
    this.m.pace=boosted(this.m.pace,on ? 1.6 : 1);
    this.send("haste",on);
  }
  wake() {
    this.hold=0;
    if(this.seated) this.send("rest",false);
    this.seated=false;
  }
  key(big) {
    this.wake();
    if(this.ending) return;
    if(this.hunter!==undefined) { this.m.pace=press(this.m.pace); return; }
    const p=this.m.pace, met=this.always || near(p,p.fallen ? 90 : 0);
    if(!met && !p.fallen) {
      this.m.run();
      this.aim();
      return;
    }
    this.m.key(big);
    this.fresh=true;
    this.stopped=false;
    const blow=strike(this.m,big);
    blow.empty=!met;
    this.arrival=blow.contact;
    if(this.m.leaping && this.show?.leap) this.send("leap",blow);
    else this.send("strike",blow);
    this.aim();
  }
  miss() {
    this.wake();
    if(this.ending) return;
    if(this.hunter!==undefined) {
      if(!this.m.pace.fallen) this.send("stumble");
      this.m.pace=press(this.m.pace,false);
      return;
    }
    this.fresh=false;
    const down=this.m.pace.fallen;
    this.m.miss();
    if(down) return;
    this.send("fall");
    if(!this.m.complete.has("nga")) this.send("miss");
    this.aim();
  }
  advance(ms) {
    const m=this.m;
    // The first paint belongs to the key, even after a long previous frame.
    const held=m.leaping ? 0 : this.fresh ? ms : Math.min(ms,this.hold);
    const freeze=this.fresh ? 0 : held;
    this.fresh=false;
    this.hold=Math.max(0,this.hold-held);
    const start=m.pace.distance;
    if(this.hunter!==undefined || this.ending) m.previous=m.clock;
    m.step(ms,held,freeze);
    this.send("run",m.pace.speed,gait(m.pace.speed));
    const shift=this.slide(ms);
    if(shift) m.pace={...m.pace,shift:(m.pace.shift ?? 0)+shift};
    if(this.hunter!==undefined) this.follow(ms,m.pace.distance-start+shift);
    else this.ghosts();
    if(this.ending) this.anchor+=((this.hunter===undefined ? .44 : .56)-this.anchor)*(1-Math.exp(-ms/400));
    this.send("travel",m.pace.distance-start+shift);
    this.send("step",ms-held);
    if(this.show && m.mode==="fight" && m.age>=this.arrival && !this.stopped) {
      this.hold=this.show.hold || 0;
      this.stopped=this.hold>0;
    }

    if(!this.seated && m.mode==="sit") {
      this.seated=true;
      this.send("rest",true);
    }
  }

  draw(night=false,still=false) {
    // He has the lady in his arms: the show draws them together.
    if(!still && this.ending && this.m.clock>=this.ending.start+this.ending.dash) return [];
    const away=!still && this.hunter!==undefined ? -(this.lag ?? 0) : 0;
    const m=this.m, id=still ? m.guard : this.figure(), high=still ? 0 : this.lift;
    const pose=still ? new Motion(m.atlas).transform(id) : m.transform(id);
    const batches=[];
    const quad=({id,point},opacity=1,rim=0,dx=0,dy=0)=>{
      const {page,x,y,w,h}=m.atlas.cells[id];
      let batch=batches.at(-1);
      if(batch?.page!==page) {
        batch={page,vertices:[]};
        batches.push(batch);
      }
      for(const [u,v] of [[0,0],[w,0],[0,h],[0,h],[w,0],[w,h]]) {
        const [px,py]=point([u,v]);
        batch.vertices.push(px+dx,py+dy,x+u,y+v,opacity,rim);
      }
    };
    // One faint exposure behind a moving guard, never a stationary double
    // during hit-stop, wind-up, recovery or a return from meditation.
    if(!still && this.last && this.last.id!==id && m.mode==="fight" && m.age<m.recover) {
      const [x,y]=pose.point(m.atlas.cells[id].grip);
      const [u,v]=this.last.point(m.atlas.cells[this.last.id].grip);
      const speed=Math.hypot(x-u,y-v);
      if(speed>12) quad(this.last,.05,0,3*(u-x)/speed,3*(v-y)/speed);
    }
    this.last=!still && m.mode==="fight" && m.age<m.follow ? pose : null;
    // Afterimages of a fast run, oldest first, each left behind on the road.
    if(!still) for(const g of this.trail) {
      const age=(m.clock-g.time)/330, back=g.at-m.pace.distance-this.slip;
      if(back<-6) quad(g,.62*g.strong*(1-age),.5,back,g.lift);
    }
    // Hurt by a trap: three soft blinks a second.
    const since=m.clock-(this.hurt ?? -Infinity), seen=!still && since>=0 && since<1000 ? .62+.38*Math.cos(since*Math.PI/166) : 1;
    if(night) for(const [x,y] of [[-1,0],[1,0],[0,1],[0,-1]]) quad(pose,.62*seen,1,x+away,y+high);
    quad(pose,seen,night?-1.13:0,away,high);
    if(!still && m.mode==="dizzy" && !m.complete.has("nga") && m.atlas.cells.paper && m.age<320) {
      const paper=m.atlas.cells.paper;
      const u=m.age/115, d=Math.max(0,u-1);
      const cx=-48+360*Math.max(0,1-u)+d*55;
      const cy=207+75*Math.max(0,1-u)+50*d-88*d*d;
      const cos=Math.cos(u*4)*.21,sin=Math.sin(u*4)*.21;
      quad({id:"paper",point:([x,y])=>{
        x-=paper.w/2; y-=paper.h/2;
        return [cx+x*cos-y*sin,cy-x*sin-y*cos];
      }},Math.min(1,(320-m.age)/80));
    }
    return batches;
  }
}
