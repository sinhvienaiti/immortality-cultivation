import { defaultTarget } from "./target.js"
import { Sweep, sat, mix, ease } from "./sweep.js"
import { Batch } from "./batch.js"
import { Scroll, bindForestClock } from "../world/scroll.js"
import { Props } from "../world/props.js"
import { Chase } from "../world/chase.js"
import { Folk } from "../world/folk.js"
import { Cut } from "../world/cut.js"
import { Burst } from "../world/burst.js"

// Miệng hồ lô. Trong cuộc chạy nó bay quanh người nên đổi theo từng khung.
let mouthX=-560, mouthY=250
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
    this.chase=new Chase(this.cells,map.world?.seed)
    this.props.chase=this.chase
    this.folk=new Folk(this.cells,map.world?.seed)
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
  // Vật chưa chém gần nhất chặn người ở quãng đường nào.
  get road(){
    const show=this
    return {get trap(){return show.props.ahead},get chase(){return show.props.guided},get fight(){return show.props.fight},get wall(){return show.props.wall},get distance(){return show.scroll.distance}}
  }
  // Khung vẽ rộng bao nhiêu lần 1600, và hai mép trang cách người bao xa.
  span(wide,left,right,page=false){
    this.batch.wide=wide
    this.batch.hush=page?.9:0
    this.arc=page?.2:1
    this.edge=left
    this.tight=page && left+right<800
    this.props.left=Math.max(800,left)
    this.props.reach=Math.max(860,right+90)
    this.chase.reach=right
    this.folk.left=Math.max(800,left)
    this.folk.reach=this.props.reach
  }
  // cast: {cells, picture, width, height}, người và vật cản riêng của màn.
  at(place,cast){
    if(cast){
      for(const id of this.guests??[]) delete this.cells[id]
      this.guests=Object.keys(cast.cells)
      for(const id of this.guests) this.cells[id]={...cast.cells[id],sheet:1}
      this.batch.sheet(cast.picture,cast.width,cast.height)
      // Mảnh đang bay còn dùng trang ảnh cũ.
      this.cut.pieces=[]
      for(const p of this.burst.pool) if(p.r?.sheet) p.end=-Infinity
      this.chase.learn()
    }
    this.burst.dry=place==="rice" || place==="city"
    this.props.settle(place)
    if(cast || this.site!==place) this.folk.settle(place,this.distance)
    this.site=place
  }
  chasing(on,foe,trap=null,metres,flee=false,gift=null){
    if(flee!==this.chase.flee){
      this.chase.flee=flee
      this.chase.trip=-Infinity
      // Hồ lô là của kiếm khách.
      this.mask=flee?this.mask&~128:this.mask|128
    }
    if(flee) this.running=true
    if(!foe) this.lethal=false
    this.props.guide(on,foe)
    this.chase.metres=on?metres:undefined
    this.props.lurk(on?trap:null)
    this.props.offer(on?gift:null)
  }
  gift(won){
    const p=this.props.pick(won,this.now,this.distance,this.speed), c=this.chase
    if(!p || !won) return
    if(p.kind==="wine") p.goal=()=>[mouthX,mouthY]
    if(p.kind==="slipper" && !c.flee){ p.goal=()=>[c.gap-30,170]; this.slap=p.took+430 }
  }
  // Kẻ cướp do người chơi điều khiển bị vấp.
  stumble(){
    this.chase.trip=this.now
    this.burst.ground("slide",this.now,20,this.distance)
  }
  /** Kiếm khách đuổi sau còn cách bao xa. */
  behind(lag){ this.chase.lag=lag }
  // Cảnh kết bắt đầu sau `ms`, khi kiếm khách đã lao tới nơi.
  finale(ms,hero,tall){
    this.chase.end=ms===undefined?undefined:{at:this.now+ms,hero,tall}
    this.cheered=this.now+(ms??0)
    // Cú lao cuối xé tung mọi thứ giữa hai người, không gì che cảnh thắng.
    this.props.bare=ms!==undefined
    if(ms!==undefined) for(const p of this.props.clear(this.distance+hero-190,Infinity)){
      const x=p.at-this.distance
      if(x<this.props.reach) this.burst.hit(p.m??p.kind,x,p.h*.5,1.1,120,this.now,this.distance)
    }
    if(ms!==undefined) this.mask&=~128
    else if(!this.chase.flee) this.mask|=128
  }
  // Lúc giành được: bụi và lá tung lên, rồi lá bay suốt trận cười.
  cheer(){
    const e=this.chase.end
    if(!e || this.now<this.cheered) return
    if(this.cheered===e.at){
      this.burst.ground("crack",this.now,e.hero+40,this.distance)
      for(const side of [-190,210]) this.burst.hit("grass",e.hero+side,18,1.1,0,this.now,this.distance)
    // Lá rơi hai bên, không che mặt ai.
    }else this.burst.brush("bush",e.hero+(Math.round((this.cheered-e.at)/260)%2?-250:200),e.tall*.9,0,this.now,this.distance)
    this.cheered+=260
  }
  // Bẫy sập sau 150 ms, đúng lúc người lao vào nó.
  trap(phase,hidden){
    const p=this.props.trap
    if(!p) return
    p.state=phase
    if(phase==="sprung"){ p.snap=this.now+150; this.streak=0; this.chase.mock(this.now,2200); this.folk.laugh(this.now+300,this.distance) }
  }
  // Từ đỏ đã gõ đúng: nhát kế tiếp hạ con quái, dù nó còn đang lao tới.
  slay(){
    this.lethal=true
    const f=this.props.foe
    if(!f) return
    f.sure=true
    // Còn trong tay hắn thì cho rơi ra ngay.
    if(f.wait){ f.wait=false; f.at=this.distance+this.chase.gap-90 }
  }
  // Quái đánh trả: nó chồm tới, người lãnh ba vết cào, kẻ cướp chạy xa thêm.
  bite(){
    const f=this.props.foe
    if(f) f.lunge=this.now
    this.bitten=this.now+130
    this.chase.mock(this.now)
  }
  haste(on){
    if(on) this.drunk=this.now
    this.fast=on
    this.chase.fast=on
  }
  fall(){
    this.streak=0
    this.burst.ground("slide",this.now,-40,this.distance)
    this.chase.mock(this.now)
    this.folk.laugh(this.now,this.distance)
  }
  leap(blow){
    this.burst.ground("jump",this.now,-40,this.distance)
    this.strike(blow,true)
  }
  aim(hit,big,left,plan) {
    if(plan){
      this.running=true
      this.x=hit[0]; this.y=hit[1]; this.big=big; this.left=left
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
    if(!this.running) this.advance(true)
    const s=this.slashes[this.id%this.slashes.length]
    const previous=this.id?this.slashes[(this.id-1)%8]:null
    if(previous) previous.retired=this.now
    s.load(blow,this.now,++this.id,previous)
    s.leap=leap
    const foe=this.props.foe
    s.props=this.running && !blow.empty?this.props.strike(this.lethal):[]
    s.foe=!blow.empty && !this.lethal && this.props.fight?foe:undefined
    this.lethal=false
    s.prop=s.props.find(p=>p.big)??s.props[0]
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
      const all=s.props.map(p=>this.props.take(p,distance,s.contact)).filter(Boolean), p=all[0]
      this.cut.recut(s.x,s.y,s.angle,s.contact,distance)
      if(s.foe){
        // Chém trúng mà chưa chết: giật lùi, toé mảnh.
        const f=this.props.pose(s.foe,distance,s.contact)
        h.x=mix(s.x,f.cx,.62); h.y=mix(s.y,f.cy,.45)
        h.reachX=s.x; h.reachY=s.y
        h.kind=f.kind
        f.hurt=s.contact
        this.burst.hit(f.m??f.kind,h.x,h.y,s.angle,this.speed,s.contact,distance)
      }else if(p){
        const hit=this.cut.split({r:p.r,w:p.w,h:p.h,x:p.cx,y:p.cy,rot:p.rot},
          s.x,s.y,s.angle,s.direction,s.contact,distance,true,this.speed*.42)
        h.x=hit[0]; h.y=hit[1]
        h.reachX=s.x; h.reachY=s.y
        this.burst.hit(p.m??p.kind,h.x,h.y,s.angle,this.speed,s.contact,distance)
        // Một nhát quét đứt luôn những vật nằm sát nhau.
        for(const q of all.slice(1)){
          this.cut.split({r:q.r,w:q.w,h:q.h,x:q.cx,y:q.cy,rot:q.rot},
            q.cx,q.cy,s.angle,s.direction,s.contact,distance,true,this.speed*.42)
          this.burst.hit(q.m??q.kind,q.cx,q.cy,s.angle,this.speed,s.contact,distance)
        }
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
      this.props.now=this.now
      this.props.move(end,ms)
      this.props.present(end,this.chase,this.speed,this.now)
      if(this.now>=(this.slap??Infinity)){
        this.slap=Infinity
        this.chase.struck(this.now)
        if(this.chase.gap<this.props.reach) this.burst.hit("grass",this.chase.gap-20,150,.6,0,this.now,end)
      }
      const drop=this.props.place(end,this.chase,this.now,this.speed)
      // Bụi, lá, mảnh tung lên ở chỗ hắn vừa đá hoặc giậm chân.
      for(const {m,x,stamp} of this.props.puffs.splice(0)){
        this.burst.hit(m,x,stamp?14:46,stamp?1.57:2.3,0,this.now,end)
        if(stamp) this.burst.ground("crack",this.now,x+40,end)
        else this.burst.ground("jump",this.now,x+30,end)
      }
      if(drop) this.chase.panic=this.now+900
      for(const p of this.props.traps) if(p.snap<=this.now && !p.burst){
        p.burst=true
        const x=p.at-end
        for(const kind of p.sort.burst) this.burst.hit(kind,x,p.h*.6,1.3,0,this.now,end)
        this.burst.ground("crack",this.now,x,end)
        this.trapped=this.now
      }
      this.rustle(end)
      const calm=this.props.fight || this.speed<20 || t-(this.bitten??-1e6)<700
      this.aside=mix(this.aside??0,+calm,1-Math.exp(-ms/150))
      this.props.travel(end,this.material)
      this.chase.step(ms,this.speed,this.now,end-this.distance)
      const flee=this.chase.flee, lead=flee?0:this.props.guided && this.chase.ready?this.chase.gap:undefined
      this.folk.step(end,ms,this.now,lead,flee?-(this.chase.lag??0):0)
      this.cheer()
    }else this.place()
    this.distance=end
  }
  // Chạy lướt qua bụi nào thì bụi ấy xào xạc, rụng vài lá.
  rustle(distance){
    if(!this.props.guided) return
    for(const p of this.props.items){
      const x=p.at-distance
      if(p.touched || p.taken || p.high || x>-40) continue
      p.touched=this.now
      if(this.speed>150 && x>-400 && !p.m) this.burst.brush(p.kind,x,p.h*.7,this.speed,this.now,distance)
    }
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
  // Sức rượu: vệt lửa và gió kéo dài sau lưng.
  wake(){
    const t=this.now, b=this.batch, on=ease((t-this.drunk-500)/300)
    if(on<=0) return
    this.glow(-95,110,330,270,.5*on,.7)
    for(let i=0;i<9;i++){
      const q=(t/(300+26*(i%4))+i*.37)%1, y=28+((i*61)%200)
      b.quad(this.cells.silk,-150-330*q,y+5*Math.sin(t*.01+i),190*(1-.4*q),9+6*(i%3),0,7,on*.85*Math.sin(Math.PI*q),.5+.05*(i%5))
    }
    for(let i=0;i<4;i++) this.fire(-142-34*i,70+33*i+7*Math.sin(t*.013+i*2),74-9*i,1.45,i*2,.62*on,0)
  }
  // Ba vết cào đỏ khi bị quái đánh.
  claws(){
    const u=(this.now-(this.bitten??-1e6))/230
    if(u<0 || u>=1) return
    this.glow(-70,125,260,220,.8*(1-u),.28)
    for(let i=-1;i<=1;i++) this.batch.quad(this.cells.flare||this.cells.wind,-66+i*33+30*ease(u*2),126-i*6,190,11*(1-u),-1.02,7,1-ease(u),.42)
  }
  back(night) {
    const b=this.batch,t=this.now
    this.orbit()
    this.scroll.paint(false)
    b.reset()
    this.particles=0
    if(this.running){
      if(this.mask&32){
        this.folk.draw(this,this.distance)
        this.chase.draw(this,this.distance)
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
    if(this.fast) this.wake()
    if((this.mask&128) && !this.ahead) this.bottle()
    for(let id=Math.max(0,this.id-3);id<this.id;id++){
      const sweep=this.slashes[id%8]
      if(sweep.kind==="ring") sweep.paint(b,t,this.mask,true)
      if(sweep.kind==="dash" || t-sweep.start>=60) sweep.paint(b,t,this.mask)
      if(sweep.kind==="wave") sweep.wave(this,t)
    }
    b.flush(t,this.flow,night,this.mask)
  }
  // Hồ lô bay vòng quanh người: vòng ra trước ngang gối, vòng ra sau qua đầu.
  // Trang hẹp có chữ ngay trên nón: nó chỉ bay ngang lưng.
  orbit(){
    const r=this.cells.jar, t=this.now
    if(!r || !this.running){ mouthX=-560; mouthY=250; this.ahead=false; return }
    const a=t*.00085+2.4, sin=Math.sin(a), u=(t-(this.drunk??-1e6))/1000
    // Uống: bay tới miệng, dốc ngược, rồi trở lại quỹ đạo.
    const sip=u<1?ease(u/.22)*(1-ease((u-.72)/.28)):0
    const size=mix(74*(1-.14*sin),72,sip)
    // Lúc đánh hoặc ngã nó lùi về sau vai, không che người và quái.
    const back=this.aside??0, bob=7*Math.sin(t*.0031)
    const x=mix(mix(-88+172*Math.cos(a),Math.max(-262,55-(this.edge??800))+14*Math.cos(a),back),64,sip), y=mix(this.tight?104+46*sin+bob*.5:mix(166+98*sin,176+12*sin,back)+bob,158,sip)
    this.jar={x,y,h:size/(1-r.lip),rot:mix(.13*Math.sin(t*.0017),2.1,sip)}
    this.ahead=sip>.02 || (sin<0 && back<.3)
    mouthX=x-Math.sin(this.jar.rot)*size*.5
    mouthY=y+Math.cos(this.jar.rot)*size*.5
  }
  bottle() {
    const r=this.cells.jar,t=this.now, dt=t-this.arrival
    if(!r) return
    if(this.running){
      const {x,y,h,rot}=this.jar, w=h*r.w/r.h, beat=Math.sin(dt*.024)*Math.exp(-dt*.011), k=1+.09*beat
      const full=this.fill>=.999 && !this.fast
      this.glow(x,y,w*(full?3.1:2.2),h*(full?2.3:1.7),(.2+.5*this.level)*(full?1+.25*Math.sin(t*.008):1))
      this.batch.quad(r,x,y,w*k,h*k,rot,6,1,this.level,.85*beat)
      this.glow(mouthX,mouthY,40,32,.89*Math.exp(-dt*.012),.87)
      if(full) this.fire(mouthX,mouthY+10,28+4*Math.sin(t*.007),rot,0,.9)
      return
    }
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
    if(!this.resting && (this.mask&512) && t-this.impact>78 && (!this.running || t-this.impact<520)){
      for(let j=0;j<6;j++) {
        const q=(t/570+j/6)%1
        this.particle(this.cells.spark,this.x-85*q,this.y+40*Math.sin(j*13)*(1-q),7,3,.55,Math.sin(Math.PI*q)*.79,.71)
      }
    }
    this.claws()
    const snap=this.now-(this.trapped??-1e6)
    if(snap<420) this.glow(-50,90,380,260,.75*(1-snap/420),.3)
    if((this.mask&128) && this.ahead) this.bottle()
    b.flush(t,this.flow,night,this.mask)
    this.scroll.paint(true)
  }
  dispose(){ this.scroll.dispose(); this.batch.dispose() }
}
