import { defaultTarget } from "./target.js"
import { Sweep, sat, mix, ease } from "./sweep.js"
import { Batch } from "./batch.js"
import { Scroll, bindForestClock } from "../world/scroll.js"
import { Props } from "../world/props.js"
import { Cut } from "../world/cut.js"
import { Burst } from "../world/burst.js"

const mouthX=-560, mouthY=250
const random = i => {
  let x=Math.imul(i^0x2a94b,0x45d9f3b)
  x=Math.imul(x^(x>>>16),0x45d9f3b)
  return ((x^(x>>>16))>>>0)/4294967296
}
const slots=(n,make)=>Array.from({length:n},make)
function flight(f,t) {
  const u=sat((t-f.start-f.lift)/f.duration)
  const lift=ease((t-f.start)/f.lift)
  const v=u*(.46+.54*u)
  f.x=mix(f.x0+f.side*lift,mouthX,v)+f.side*Math.sin(2*Math.PI*v)*.54
  f.y=mix(f.y0+lift*22,mouthY,v)+4*v*(1-v)*f.alt
  return u
}

export class Show {
  constructor(gl,picture,map) {
    this.target=map.target===undefined?defaultTarget:map.target
    this.batch=new Batch(gl,picture,map,this.target)
    this.cells=map.cells
    this.streak=0
    bindForestClock(gl,this)
    this.scroll=new Scroll(gl,map.world?.images,map.world?.layers)
    this.props=new Props(this.cells,this.target,map.world?.seed)
    this.cut=new Cut()
    this.burst=new Burst(this.cells,map.world?.seed??1)
    this.material=map.world?.material
    this.running=false
    this.speed=this.distance=0
    this.fireCells=slots(8,(_,i)=>map.cells["fire"+i])
    this.mask=1023
    this.now=0
    this.id=0
    this.x=150; this.y=141; this.big=false; this.left=4
    this.aimed=false
    this.resting=false
    this.move=this.missed=this.arrival=this.impact=-1e6
    this.stop=0
    this.level=this.fill=this.base=0
    this.flow=this.tone=this.fromTone=1
    this.rise=this.shift=0
    this.slashes=slots(8,()=>new Sweep(map.starts))
    this.halves=slots(3,()=>({start:-Infinity,life:0}))
    this.flights=slots(8,()=>({end:-Infinity}))
    // Các lần phóng chờ đến lượt, kể cả khi gõ liên tục nhiều từ một chữ.
    this.queue=slots(32,()=>({time:0,x:0,y:0,id:0,gap:0,extra:0}))
    this.pending=0
    this.read=this.write=0
    this.sent=this.received=0
    this.lastFan=-Infinity
    this.lights=this.particles=0
    this.targets=slots(6,()=>({x:0,y:0,sx:0,sy:0}))
    this.place()
  }
  get hold(){ return this.stop }
  run(speed,pace){
    this.speed=speed
    this.pace=pace
  }
  travel(px){ this.scroll.travel(px) }
  // Khung vẽ rộng bao nhiêu lần 1600, và hai mép trang cách người bao xa.
  span(wide,left,right,page=false){
    this.batch.wide=wide
    this.batch.hush=page?.9:0
    this.arc=page?.2:1
    this.props.left=Math.max(800,left)
    this.props.reach=Math.max(860,right+90)
  }
  fall(){
    this.streak=0
    this.burst.ground("slide",this.now,-40,this.distance)
    this.props.current=undefined
    this.fallen=true
  }
  leap(blow){
    this.burst.ground("jump",this.now,-40,this.distance)
    this.strike(blow,true)
  }
  aim(hit,big,left,plan) {
    if(plan){
      this.running=true
      this.x=hit[0]; this.y=hit[1]; this.big=big; this.left=left
      const material=this.fallen && this.cells.root?"root":this.material??plan.material
      this.props.aim(hit,big,left,{...plan,material},this.speed,this.distance)
      return
    }
    if(hit[0]!==this.x || hit[1]!==this.y || big!==this.big || left!==this.left){
      if(this.move!==this.now) this.advance(false)
      this.x=hit[0]; this.y=hit[1]; this.big=big; this.left=left
      if(!this.aimed && !this.id) { this.move=-1e6; this.place() }
      this.aimed=true
    }
  }
  rest(seated) {
    if(this.resting===seated) return
    this.advance(false)
    this.resting=seated
  }
  miss(){ this.streak=0; this.missed=this.now }
  energy(fill,flow) {
    fill=sat(fill)
    if(fill!==this.fill){
      this.base=this.level; this.fill=fill; this.rise=this.now
    }
    const tone=flow>=2.4?3:flow>=1.5?2:1
    if(this.tone!==tone){
      this.fromTone=this.flow; this.tone=tone; this.shift=this.now
    }
  }
  place(){
    if(!this.target) return
    const t=this.now, move=ease((t-this.move)/60), m=t-this.missed
    const shock=t-this.impact
    const sway=16*Math.sin(m*.035)*Math.exp(-m*.009)
    for(let i=0;i<6;i++){
      const l=this.targets[i], phase=t*.0034+i*2.3+this.id*2.3
      const x=i?mix(this.x,860,i/5)+9*Math.sin(phase)+28*Math.sin(.024*shock)*Math.exp(-shock*.015):this.x
      const y=i?this.y+this.target.bob*(Math.sin(phase*.74)+.46*Math.cos(phase)):this.y
      l.x=mix(l.sx,x+(this.resting?230:0),move)+(i?0:sway)
      l.y=mix(l.sy,y,move)
    }
  }
  advance(shift) {
    if(!this.target) return
    this.place()
    for(let i=0;i<6;i++) {
      const l=this.targets[i], prev=this.targets[i+Number(shift)]
      l.sx=prev?prev.x:990
      l.sy=prev?prev.y:this.y
    }
    this.move=this.now
  }
  strike(blow,leap=false){
    this.streak++
    this.fallen=false
    if(!this.running) this.advance(true)
    const s=this.slashes[this.id%this.slashes.length]
    const previous=this.id?this.slashes[(this.id-1)%8]:null
    if(previous) previous.retired=this.now
    s.load(blow,this.now,++this.id,previous)
    s.leap=leap
    s.prop=this.running?this.props.reserve(s,this.speed,this.distance):undefined
    this.missed=-1e6
    if(blow.contact===0) this.impactAt(s)
  }
  impactAt(s,distance=this.distance) {
    s.done=true
    this.impact=s.contact
    if(s.big || s.prop?.big) this.stop=35
    let h=this.halves[0]
    for(let i=1;i<3;i++) if(this.halves[i].start<h.start) h=this.halves[i]
    h.last=s.last
    h.start=s.contact; h.big=s.big || !!s.prop?.big; h.x=s.x; h.y=s.y
    h.angle=s.angle; h.direction=s.direction; h.id=s.id
    h.life=Math.min(480,Math.max(155,s.gap*2.65))
    h.world=this.running
    h.kind=s.prop?.kind
    if(this.running){
      const p=this.props.take(s.prop,distance,s.contact)
      this.cut.recut(s.x,s.y,s.angle,s.contact,distance)
      if(p){
        const hit=this.cut.split({r:p.r,w:p.w,h:p.h,x:p.cx,y:p.cy,rot:p.rot},
          s.x,s.y,s.angle,s.direction,s.contact,distance,true)
        h.x=hit[0]; h.y=hit[1]
        h.reachX=s.x; h.reachY=s.y
        this.burst.hit(p.kind,h.x,h.y,s.angle,this.speed,s.contact,distance)
      }else{ h.reachX=h.x; h.reachY=h.y }
    }
    if(s.leap) this.burst.ground("crack",s.contact,h.x,distance)
    const fan=h.big && (this.target!==null || !!s.prop)
    const interval=s.contact-this.lastFan
    this.lastFan=fan?s.contact:-Infinity
    // Hai loạt bốn ngọn chiếm hết tám chỗ. Khi liên tiếp kết từ,
    // co thời gian quanh điểm hiện tại để đường bay không bị nhảy.
    const limit=fan?Math.max(32,interval*1.92):Infinity
    if(limit<550){
      for(let i=0;i<this.flights.length;i++){
        const f=this.flights[i],life=f.lift+f.duration
        if(f.end<=s.contact || !(life>limit)) continue
        const ratio=limit/life
        f.start=s.contact-(s.contact-f.start)*ratio
        f.duration*=ratio
        f.lift*=ratio
        f.end=f.start+limit
      }
    }
    for(let i=0;i<(fan?4:1);i++){
      this.pending++
      // Khi tốc độ gõ vượt sức chứa bền vững, gộp số lượt phóng
      // theo điểm chạm gần nhất. Mỗi lượt vẫn có đường bay và nhịp nuốt riêng.
      if(this.write-this.read>=this.queue.length){
        this.queue[(this.write-1)%this.queue.length].extra++
        continue
      }
      const q=this.queue[this.write++%this.queue.length]
      q.time=s.contact+i*Math.min(42,s.gap*.23,limit*.115)
      q.limit=limit
      q.fan=fan?i-1.5:0
      q.x=h.x; q.y=h.y; q.id=s.id*13+i; q.gap=s.gap
    }
  }
  step(ms){
    this.stop=0
    const from=this.now, end=this.scroll.distance
    this.now+=Math.max(0,ms)
    const t=this.now
    this.flow=mix(this.fromTone,this.tone,ease((t-this.shift)/400))
    this.level=mix(this.base,this.fill,ease((t-this.rise)/320))
    // Một nhát cận chiến có thể tới trước kiếm khí đã phóng trước nó.
    // Xử lý theo giờ chạm, kể cả khi con trỏ kho vừa quay về ô đầu.
    let cursor=from,road=this.distance
    for(;;){
      let next
      for(const s of this.slashes){
        if(s.done || s.contact>t+1e-7) continue
        if(!next || s.contact<next.contact || (s.contact===next.contact && s.id<next.id)) next=s
      }
      if(!next) break
      this.launchThrough(next.contact)
      const f=t>from?sat((next.contact-from)/(t-from)):1
      const at=mix(this.distance,end,f)
      if(this.running) this.burst.run(cursor,next.contact,road,at)
      this.impactAt(next,at)
      cursor=next.contact; road=at
    }
    this.launchThrough(t)
    this.lights=0
    for(let i=0;i<8;i++) {
      const f=this.flights[i]
      if(f.end>t+1e-7) this.lights++
      else if(!f.received && f.end!==-Infinity) this.catch(f)
    }
    if(this.running){
      this.burst.run(cursor,t,road,end)
      this.props.travel(end)
    }else this.place()
    this.distance=end
  }
  launchThrough(t){
    while(this.read<this.write) {
      let f=this.flights[0], j=this.read
      const n=this.queue.length
      for(let i=1;i<8;i++) if(this.flights[i].end<f.end) f=this.flights[i]
      for(let i=this.read+1;i<this.write;i++)
        if(this.queue[i%n].time<this.queue[j%n].time) j=i
      const q=this.queue[j%n], start=Math.max(f.end,q.time)
      if(start>t+1e-7) break
      this.pending--
      if(!q.extra){
        this.queue[j%n]=this.queue[this.read%n]
        this.queue[this.read++%n]=q
      }else{
        q.extra--
        q.id+=7919
        q.time=start+52
      }
      if(!f.received && f.end!==-Infinity) this.catch(f)
      f.start=start; f.x0=q.x; f.y0=q.y; f.id=q.id
      // Tám chỗ không đủ cho 130 WPM nếu mỗi lượt đều bay đủ 550 ms.
      // Rút ngắn riêng lượt mới khi dồn hàng, giữ nguyên các đường đang bay.
      const desired=550+Math.min(200,Math.max(0,q.gap-95)*1.1)*random(q.id)
      const pressure=Math.max(0,start-q.time)/Math.max(60,q.gap)
      const life=Math.min(q.limit,Math.max(48,desired/(1+.68*pressure)))
      f.lift=Math.min(70,life*.24)
      f.duration=life-f.lift
      f.end=start+life
      f.alt=(this.arc??1)*(q.fan?221-q.fan*69:186+105*random(q.id*47))
      f.side=q.fan?60*q.fan:94*(random(q.id*29)-.5)
      f.received=false
      this.sent++
    }
  }
  catch(f) {
    f.received=true
    this.arrival=Math.max(this.arrival,f.end)
    this.received++
  }
  glow(x,y,w,h,a,heat=.61) {
    if(this.mask&256) this.batch.quad(this.cells.ink,x,y,w,h,0,3,a,heat)
  }
  fire(x,y,h,angle,offset,a,heat=0) {
    const frame=(this.now*.014+offset)%8
    this.batch.quad(this.fireCells[frame|0],x,y,h*.86,h,angle,5,a,frame,heat)
  }
  drawTarget(x,y,big,phase,alpha,width,rotation) {
    const target=this.target
    if(!target || !(this.mask&32)) return
    const spec=big?target.large:target.small,r=this.cells[spec.cell]
    if(!r) return
    const w=width??spec.width, h=w*r.h/r.w
    const rot=rotation??(target.tilt*Math.sin(phase)+.35*Math.sin((this.now-this.missed)*.036)*Math.exp((this.missed-this.now)/130))
    this.glow(x,2,w*2.7,31,.38*alpha)
    this.batch.quad(r,x,y,w,h,rot,big?4.25:4,alpha,0,h/w)
    const fx=x+w*spec.fireX*Math.cos(rot)-h*spec.fireY*Math.sin(rot)
    const fy=y+w*spec.fireX*Math.sin(rot)+h*spec.fireY*Math.cos(rot)
    this.glow(fx,fy,w*1.5,w*1.7,.59*alpha)
    this.fire(fx,fy,w*spec.fireSize,rot,phase,alpha*.86,.09)
  }
  back(night) {
    const b=this.batch,t=this.now
    this.scroll.paint(false)
    b.reset()
    this.particles=0
    if(this.running){
      if(this.mask&32){
        this.props.draw(this,this.distance)
        this.cut.draw(this,this.distance)
      }
      if(this.mask&16) this.burst.draw(this,this.distance,this.speed)
    }else if(this.target) for(let i=5;i>=0;i--){
      const l=this.targets[i]
      let reveal=1
      for(let j=0;j<this.halves.length;j++){
        const h=this.halves[j],age=t-h.start
        if(age>=h.life) continue
        const spec=h.big?this.target.large:this.target.small
        const distance=Math.hypot(h.x+spec.width*.8*ease(age/95)-l.x,h.y-l.y)
        const clear=ease((distance-spec.width)/70)
        reveal=Math.min(reveal,Math.max(clear,ease((age/h.life-.34)/.37)))
      }
      this.drawTarget(l.x,l.y,i?this.left===i+1:this.big,t*.004+(i+this.id)*2.3,
        reveal*(1-.075*i)*(1-.55*Math.exp((this.missed-t)/165)))
    }
    for(let i=0;i<8;i++){
      const s=this.slashes[i]
      if(!this.running && s.start<=t && !s.done) this.drawTarget(s.x,s.y,s.big,t*.004+s.id*2.3,1)
      if(this.flights[i].end>t && (this.mask&64)){
        const f=this.flights[i]
        flight(f,t)
        this.glow(f.x,1,187,35,.28)
      }
    }
    if(this.mask&128) this.bottle()
    for(let id=Math.max(0,this.id-3);id<this.id;id++){
      const sweep=this.slashes[id%8]
      if(sweep.kind==="ring") sweep.paint(b,t,this.mask,true)
      if(sweep.kind==="dash" || t-sweep.start>=60) sweep.paint(b,t,this.mask)
      if(sweep.kind==="wave") sweep.wave(this,t)
    }
    b.flush(t,this.flow,night,this.mask)
  }
  bottle() {
    const r=this.cells.jar,t=this.now, dt=t-this.arrival
    if(!r) return
    const beat=Math.sin(dt*.024)*Math.exp(-dt*.011)
    const pulse=Math.exp(-dt*.012)
    const h=250/(1-r.lip), w=h*r.w/r.h*(1+.072*beat+.009*Math.sin(t*.004))
    this.glow(mouthX,3,w*1.9,45,.13+.49*this.level)
    this.glow(mouthX,h*.4,w*2,h*1.52,.48*this.level)
    this.batch.quad(r,mouthX+w*(.5-r.center),h*.5,w,h,0,6,1,this.level,.85*beat)
    this.glow(mouthX,mouthY,112,88,.89*pulse,.87)
    if(this.fill>=.999) this.fire(mouthX,mouthY+24,58+7*Math.sin(t*.007),.1,0,.82)
  }
  particle(r,x,y,w,h,angle,a,heat) {
    if(!(this.mask&16) || this.particles>=160 || a<=0 || !r) return
    this.particles++
    this.batch.quad(r,x,y,w,h,angle,7,a,heat)
  }
  debris(h,dt){
    const p=dt/h.life, target=!h.world || h.kind==="lantern"?this.target:null
    const spec=target && (h.big?target.large:target.small)
    const r=spec && this.cells[spec.cell]
    const b=this.batch, size=h.big?1.5:1
    if(h.world && dt<84 && (this.mask&4)){
      const dx=h.x-h.reachX,dy=h.y-h.reachY,span=Math.hypot(dx,dy)
      if(span>6) b.quad(this.cells.ink,h.x-dx/2,h.y-dy/2,span+22,21,Math.atan2(dy,dx),7,1-ease(dt/84),.93)
    }
    if(!h.world && r && (this.mask&32)){
      const w=spec.width, z=w*r.h/r.w
      for(let sign=-1;sign<=1;sign+=2) {
        const sep=(1-Math.exp(-p*4))*51*sign*size
        const x=h.x+(1.37-Math.sin(h.angle)*sign)*Math.abs(sep)+p*51
        const y=h.y+(.22+.77*Math.cos(h.angle))*sep+76*p-143*p*p
        b.quad(r,x,y,w,z,sign*p*1.75,h.big?4.25:4,sign*(2+p),h.angle,z/w)
      }
    }
    this.glow(h.x,h.y,230*size,190*size,.92*Math.exp(-dt*.023),.78)
    this.glow(h.x,1,260*size,49,.52*(1-p))
    if((h.big || h.last) && dt<50 && (this.mask&4)) b.quad(this.cells.flare||this.cells.wind,h.x,h.y,347,9,0,7,1-ease(dt/50),1)
    for(let i=0;i<(h.last?32:24);i++) {
      if(dt<8 && i%7===0) continue
      const seed=h.id*89+i, s=random(seed), q=random(seed*37)
      const v=(64+s*149)*size, a=h.direction+(q-.5)*(i%3?1.62:5.6)
      const x=h.x+Math.cos(a)*v*p, y=h.y+(Math.sin(a)*v+103)*p-135*p*p
      const chip=target && (this.mask&32) && i%7===0 && this.cells[target.chips[i%target.chips.length]]
      this.particle(chip||this.cells.spark,chip?Math.max(x,h.x):x,y,chip?10:5+22*(1-p)*q,chip?10:2.7,
        chip?a+p*7:Math.atan2(Math.sin(a)*v+103-270*p,Math.cos(a)*v),1-ease(p),chip ? .08 : .96-.71*p)
      if(h.big && i<3) this.particle(this.cells.dust,(i-1)*(62+p*119)-55,17+p*11,78,35,0,.44*(1-p),.05)
    }
  }
  flying(f) {
    const t=this.now,dt=t-f.start, tail=1-.091*(this.lights-1)
    const u=flight(f,t),x=f.x,y=f.y
    const size=(.73+.27*tail)*(46+20*Math.sin(Math.PI*sat(dt/110)))*(1-.56*ease((u-.84)/.16))
    const alpha=1-ease((u-.928)/.072)
    const b=this.batch
    if(dt>f.lift){
      for(let layer=0;layer<3;layer++){
        if(layer && !(this.mask&8)) continue
        const span=Math.min(dt-f.lift,Math.min(115+layer*14,f.duration*.27))
        for(let j=0;j<=18;j++){
          const v=j/18, time=t-span*(1-v)
          flight(f,time-1)
          const px=f.x,py=f.y
          flight(f,time)
          const dx=f.x-px,dy=f.y-py,speed=Math.sqrt(dx*dx+dy*dy)+.0001
          const w=tail*(layer?3:18)*Math.sqrt(v)*Math.min(1,speed*2)
          const offset=layer?Math.sin(9*v+t*.018+layer*3)*tail*16*v:0
          b.pair(f.x-dy*(offset+w)/speed,f.y+dx*(offset+w)/speed,
            f.x-dy*(offset-w)/speed,f.y+dx*(offset-w)/speed,v,8,0,0,
            layer?this.cells.silk:this.cells.ink,j!==0,alpha*(layer?.82:.93))
        }
      }
      for(let j=0;j<5;j++){
        const q=((dt-f.lift)/155+j*.2)%1
        flight(f,t-q*155)
        this.particle(this.cells.ember||this.cells.spark,f.x+11*Math.sin(j+f.id),f.y-50*q*q,6,3,-q*2,1-q,.84-.5*q)
      }
    }
    this.glow(x,y,113,109,.61*alpha)
    this.fire(x,y,size*1.28,-1.95*u,f.id,alpha*.48,-.21)
    this.fire(x,y,size,-1.95*u,f.id,alpha,.07)
  }
  front(night) {
    const b=this.batch,t=this.now
    b.reset()
    const oldest=Math.max(0,this.id-3)
    for(let id=oldest;id<this.id;id++) this.slashes[id%8].ground(this,t)
    for(let i=0;i<3;i++) {
      const h=this.halves[i],dt=t-h.start
      if(dt>=0 && dt<h.life) this.debris(h,dt)
    }
    for(let i=0;i<8;i++) {
      const f=this.flights[i]
      if(f.end>t && (this.mask&64)) this.flying(f)
    }
    // Sau 60 ms chuyển nét vào sau người, kể cả khi vẫn đang bay.
    for(let id=oldest;id<this.id;id++){
      const sweep=this.slashes[id%8]
      if(sweep.kind!=="dash" && t-sweep.start<60) sweep.paint(b,t,this.mask)
      if(this.mask&16) sweep.embers(this,t)
    }
    if(!this.resting && (this.mask&512) && t-this.impact>78){
      for(let j=0;j<6;j++) {
        const q=(t/570+j/6)%1
        this.particle(this.cells.spark,this.x-85*q,this.y+40*Math.sin(j*13)*(1-q),7,3,.55,Math.sin(Math.PI*q)*.79,.71)
      }
    }
    b.flush(t,this.flow,night,this.mask)
    this.scroll.paint(true)
  }
  dispose(){ this.scroll.dispose(); this.batch.dispose() }
}
