import { gait, near, boosted } from "./pace.js";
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

export class Frames {
  constructor(atlas,seed) {
    this.m=new Motion(atlas,seed);
    this.energyState=[0,1];
    this.chaseState=[false,null];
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
    this.chase(false,null);
    this.haste(false);
    this.link();
  }
  aim() {
    if(!this.show) return;
    const m=this.m, s=m.peek(), c=m.atlas.cells[s.hit];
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
  chase(on,foe) {
    this.chaseState=[on,foe];
    this.send("chasing",on,foe);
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
    m.step(ms,held,freeze);
    this.send("run",m.pace.speed,gait(m.pace.speed));
    this.send("travel",m.pace.distance-start);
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
    const m=this.m, id=still ? m.guard : m.pose();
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
    if(night) for(const [x,y] of [[-1,0],[1,0],[0,1],[0,-1]]) quad(pose,.62,1,x,y);
    quad(pose,1,night?-1.13:0);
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
