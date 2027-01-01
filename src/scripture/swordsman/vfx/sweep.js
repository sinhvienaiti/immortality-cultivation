// Thời gian tuyệt đối. Giữ cả các nút gốc để không cắt góc ở đầu kiếm.
export const sat = x => Math.max(0, Math.min(1, x))
export const mix = (a,b,t) => a+(b-a)*t
export function ease(x) {
  const t=sat(x)
  return t*t*(3-2*t)
}
const segments=64
export class Sweep {
  constructor(starts=[]) {
    this.starts=starts
    this.samples=new Float64Array(5*1024)
    this.distance=new Float64Array(1024)
    this.curve=new Float64Array(4*(segments+1))
    this.start=-Infinity
    this.done=true
    this.n=0
  }
  load(blow, now, id, previous) {
    const p=blow.path, last=p.length-1, a=this.samples
    this.start=now
    this.id=id
    this.big=blow.big
    this.contact=now+blow.contact
    this.x=blow.hit[0]
    this.y=blow.hit[1]
    this.angle=blow.angle*Math.PI/180
    this.gap=blow.gap
    this.done=false
    this.n=0
    this.kind=blow.kind??"cut"
    this.beat=blow.beat??0
    this.last=!!blow.last
    this.seed=((Math.imul((blow.seed??id)^Math.imul(this.beat+1,7919),2654435761)>>>0)/4294967296)
    this.scale=1.08**this.beat
    this.size=this.scale*(.966+.068*this.seed)
    this.retired=Infinity
    this.delay=blow.contact
    // Điểm va chạm của kiếm khí nằm xa hơn mũi. Chọn mẫu rời tay
    // theo quãng bay tới đích, không dùng hình thu phía sau nó.
    if(this.kind==="wave" && blow.release!==undefined) this.delay=blow.release
    else if(this.kind==="wave"){
      let best=Infinity
      for(const node of p){
        if(node.t>blow.contact) break
        const reach=Math.hypot(this.x-node.tip[0],this.y-node.tip[1])
        const error=Math.abs(blow.contact-node.t-reach*220/420)
        if(error<best){best=error;this.delay=node.t}
      }
    }
    let lead
    this.pinned=false
    this.airPeak=0
    let match
    for(const node of p) if(Math.abs(node.t-this.delay)<.001){match=node;break}
    if(match) for(const pose of this.starts){
      if(!pose.guard) continue
      const ox=match.tip[0]-pose.end[0], oy=match.tip[1]-pose.end[1]
      if(Math.hypot(match.grip[0]-pose.guard[0]-ox,match.grip[1]-pose.guard[1]-oy)>.05) continue
      this.pinned=true
      if(pose.peak){
        this.airPeak=pose.peak
        this.airDuration=pose.carry?Math.max(255,this.gap*2+45):Math.max(35,this.gap*.43)
        const fraction=.5-.5*Math.sqrt(sat(1-(match.tip[1]-pose.base)/pose.peak))
        this.airU=fraction
        if(previous?.airPeak && this.beat){
          this.airDuration=previous.airDuration
          if(previous.airU+(now-previous.start)/this.airDuration>.5) this.airU=1-fraction
        }
      }
      if(!pose.next || Math.hypot(p[0].tip[0]-pose.next[0]-ox,p[0].tip[1]-pose.next[1]-oy)>2) continue
      lead=pose
      this.offsetX=ox
      this.offsetY=oy
      break
    }
    this.legacy=!!lead
    const pre=lead?18:0
    let heading=0
    for(let i=pre?-1:0;i<=last;i++) {
      if(i>0 && p[i-1].t>=this.delay) break
      const b=i<0?lead:p[i], c=i>0?p[i-1]:pre?lead:b
      const t0=c===lead?-pre:c.t, t1=b===lead?-pre:b.t, dt=t1-t0
      const count=this.n?Math.max(1,Math.ceil(dt*.48),Math.ceil(Math.hypot(b.tip[0]-c.tip[0],b.tip[1]-c.tip[1])/6)):1
      const h=Math.atan2(b.tip[1]-b.grip[1],b.tip[0]-b.grip[0])
      const delta=this.n?Math.atan2(Math.sin(h-heading),Math.cos(h-heading)):0

      heading=h
      for(let j=1;j<=count;j++) {
        const f=j/count, k=this.n*5
        if(k>=a.length) throw RangeError("Sword path too long")
        a[k]=mix(t0,t1,f)
        a[k+1]=mix(c.tip[0],b.tip[0],f)
        a[k+2]=mix(c.tip[1],b.tip[1],f)
        a[k+3]=mix(c.grip[0],b.grip[0],f)
        a[k+4]=mix(c.grip[1],b.grip[1],f)
        if((lead || (!blow.kind && c.grip[0]===b.grip[0] && c.grip[1]===b.grip[1])) && j<count && Math.abs(delta)>.08){
          const r=mix(Math.hypot(c.tip[0]-c.grip[0],c.tip[1]-c.grip[1]),Math.hypot(b.tip[0]-b.grip[0],b.tip[1]-b.grip[1]),f)
          a[k+1]=a[k+3]+r*Math.cos(h-delta*(1-f))
          a[k+2]=a[k+4]+r*Math.sin(h-delta*(1-f))
        }
        this.distance[this.n]=k?this.distance[this.n-1]+Math.hypot(a[k+1]-a[k-4],a[k+2]-a[k-3]):0
        this.n++
      }
    }
    if(this.n===1){
      a.copyWithin(5,0,5); a[5]=a[0]+1; this.n=2
    }
    if(lead && (this.offsetX || this.offsetY)){
      for(let i=0;i<this.n*5 && a[i]<0;i+=5){
        const f=a[i]/-pre
        a[i+1]+=this.offsetX*f; a[i+2]+=this.offsetY*f
        a[i+3]+=this.offsetX*f; a[i+4]+=this.offsetY*f
      }
    }
    this.locate(this.delay)
    const m=this.index(this.delay)
    this.impact=m
    const {tx,ty,gx,gy}=this
    this.thrust=this.kind==="thrust"
    this.low=!!lead && this.kind==="cut" && ty<55 && lead.tip[0]>-130
    this.heavy=!!lead && this.kind==="cut" && ty<60 && !this.low
    this.up=!!lead && this.kind==="cut" && ty>205
    this.measured=!!lead && this.kind==="cut" && !this.low && !this.heavy && !this.up
    this.direction=this.thrust?Math.atan2(ty-gy,tx-gx):Math.atan2(ty-a[m-3],tx-a[m-4])
    this.endX=tx; this.endY=ty
    // Hình cắm đất tới sau thế bổ trên không, ở đúng đầu mũi của hình thu.
    const landing=p[last]
    this.landX=this.kind==="plunge" && landing.t>this.delay && landing.tip[1]<18?
      landing.tip[0]:tx
    this.fromX=a[1]; this.fromY=a[2]
    // Cố định phía cong lúc nạp. Khi tay đảo chiều, dây cung
    // ngắn lại chứ không lật từ bên này sang bên kia qua từng khung.
    const vx=tx-a[1],vy=ty-a[2]
    let cross=0
    for(let i=5;i<m;i+=5) cross+=vx*(a[i+2]-a[2])-vy*(a[i+1]-a[1])
    const side=Math.sign(cross) || -Math.sign(vx*(gy-ty)-vy*(gx-tx)) || 1
    this.bow=side*Math.min(.48,Math.max(.17,Math.abs(cross)*10/(m*(vx*vx+vy*vy+1))))
    const dx=this.x-tx,dy=this.y-ty
    this.reach=Math.hypot(dx,dy)
    this.bearing=Math.atan2(dy,dx)
    // Đèn cùng cao độ vẫn phân biệt thế ngang, bổ và hất theo tay.
    const pitch=(ty-gy)/Math.max(1,Math.hypot(tx-gx,ty-gy))
    this.flat=Math.abs(dy)<15 && pitch>=-.025 && pitch<.48
    this.slant=Math.abs(dy)>15 || this.flat?0:pitch>=.48?.63:-.13
    this.fit=1
    if(this.kind==="wave"){
      // Khoảng trống ở hai đầu đường bay kể cả khi đã lớn gấp 1,35.
      // Thu đều quanh mũi cho cả chuyến để duy trì đúng tỉ số tăng.
      const theta=this.bearing+this.slant,s=Math.sin(theta)
      const reach=(this.flat?39:102)*Math.abs(Math.cos(theta)),trail=150*Math.abs(s)
      const bottom=reach+(s>0?trail:0)+.001,top=reach+(s<0?trail:0)+.001
      const finish=ty+420*Math.sin(this.bearing)
      this.fit=sat(Math.min((ty+15)/bottom,(639-ty)/top,
        (finish+15)/(bottom*1.35),(639-finish)/(top*1.35))/this.size)
    }
    this.spin=0
    if(this.kind==="ring" && this.beat && previous?.kind==="ring" && previous.beat+1===this.beat){
      this.spin=previous.spin+1
      this.linkX=previous.endX; this.linkY=previous.endY
    }
  }
  index(t) {
    let j=1
    while(j<this.n-1 && this.samples[j*5]<t) j++
    return j*5
  }
  // Frames hiển thị ngay thế chạm. Đường ngoài atlas vẫn bám
  // mẫu thời gian thực của người gọi tới khi mũi rời tay.
  locate(t){
    const a=this.samples, at=this.pinned?this.delay:Math.min(this.delay,t)
    const i=this.index(at)
    const f=a[i]===a[i-5]?1:sat((at-a[i-5])/(a[i]-a[i-5]))
    this.tx=mix(a[i-4],a[i+1],f)
    this.ty=mix(a[i-3],a[i+2],f)
    this.gx=mix(a[i-2],a[i+3],f)
    this.gy=mix(a[i-1],a[i+4],f)
    if(this.airPeak && t<this.delay){
      const u=sat(this.airU+(t-this.delay)/this.airDuration)
      const lift=4*this.airPeak*(u*(1-u)-this.airU*(1-this.airU))
      this.ty+=lift; this.gy+=lift
    }
  }
  // Một đường Bézier duy nhất. Pháp tuyến theo đạo hàm nên cả hai
  // mép nét cọ đều xoay liên tục khi lưỡi đổi hướng.
  arc(x0,y0,x1,y1,x2,y2,x3,y3,width){
    const a=this.curve
    for(let j=0;j<=segments;j++){
      const u=j/segments,v=1-u,k=j*4
      const dx=v*v*(x1-x0)+2*v*u*(x2-x1)+u*u*(x3-x2)
      const dy=v*v*(y1-y0)+2*v*u*(y2-y1)+u*u*(y3-y2)
      const scale=width/Math.max(.001,Math.hypot(dx,dy))
      a[k]=v*v*v*x0+3*v*u*(v*x1+u*x2)+u*u*u*x3
      a[k+1]=v*v*v*y0+3*v*u*(v*y1+u*y2)+u*u*u*y3
      a[k+2]=-dy*scale
      a[k+3]=dx*scale
    }
  }
  shape(t,back){
    const {tx:x,ty:y,gx,gy}=this, hit=t>=this.delay
    if(this.thrust){
      const k=hit && this.legacy?2:1,dx=x-gx,dy=y-gy
      this.arc(gx,gy,gx+dx*k/3,gy+dy*k/3,gx+dx*k*2/3,gy+dy*k*2/3,
        gx+dx*k,gy+dy*k,hit?62:38)
    }else if(this.kind==="wave" && this.pinned){
      const dir=x<gx?-1:1
      if(this.flat) this.arc(x-dir*257,y-12,x-dir*202,y-58,x-dir*55,y-38,x,y,dir*31)
      else if(this.slant>0) this.arc(x-dir*33,y-190,x+dir*83,y-146,x+dir*72,y-45,x,y,dir*48)
      else this.arc(x-dir*190,y+171,x-dir*80,y+201,x-dir*6,y+106,x,y,-dir*48)
    }else if(this.kind==="dash"){
      const dir=x<gx?-1:1
      const span=(hit?435:305)*dir*this.scale
      this.arc(x-span,y-12,x-.68*span,y+14,x-.24*span,y-8,x,y,dir*39)
    }else if(this.kind==="kick"){
      const dir=x<gx?-1:1
      this.arc(x-dir*107,y-21,x-dir*56,y+13,x-dir*22,y+9,x,y,-dir*24)
    }else if(this.kind==="plunge"){
      const dx=gx-x,dy=gy-y,scale=168/Math.max(1,Math.hypot(dx,dy))
      this.arc(x+dx*scale,y+dy*scale,x+dx*scale*.66,y+dy*scale*.66,
        x+dx*scale*.33,y+dy*scale*.33,x,y,64)
    }else if(this.up){
      this.arc(80,24,155,68,x+95,y-38,x,y,hit?51:38)
    }else if(this.kind==="ring"){
      const dir=x<gx?-1:1
      const h=back?35:-18, plane=this.legacy && !this.spin?(hit?gy:gy-19):y
      let left=this.legacy && !this.spin?-223:x-dir*322*this.scale
      let seam=plane,right=x,top=y
      if(this.spin){
        // Hai nhát cùng phía nối ở đầu xa của nửa sau. Nếu kiếm
        // đảo phía, nối ngay ở nửa trước để vòng không tự gập.
        const lift=(28+16*this.spin)*ease(t/91)
        if((x-this.linkX)*dir>151){
          left=this.linkX
          seam=back?Math.max(y,this.linkY)+lift:this.linkY
        }else{
          if(back){right=this.linkX;top=this.linkY}
          left=Math.min(x*dir,this.linkX*dir)*dir-dir*316*this.scale
          seam=(y+this.linkY)*.5+lift
        }
      }
      const reach=(right-left)*.22
      this.arc(left,seam,left+(this.spin?reach:dir*48),seam+h,
        right-(this.spin?reach:dir*64),top+h,right,top,dir*(back?-21:-34))
    }else if(this.low){
      if(hit) this.arc(gx+14,15,x-25,4,x+49,1,x+117,17,43)
      else this.arc(gx-5,gy-23,gx+26,gy-21,x-14,y-39,x,y,32)
    }else if(this.kind==="slam"){
      if(hit && this.legacy) this.arc(-207,396,103,460,x+65,227,x,y,-60)
      else if(!this.legacy){
        const k=Math.min(1,(634-y)/450)*(hit?1:.45+.55*ease(t/this.delay))
        this.arc(x-309*k,y+386*k,x+k,y+450*k,x+65*k,y+217*k,x,y,-60*k)
      }
      else if(x<0) this.arc(x+179,y-28,x+158,y+55,x+54,y+69,x,y,39)
      else this.arc(x-169,y-36,x-133,y+61,x-53,y+68,x,y,-38)
    }else if(this.heavy){
      if(hit) this.arc(-234,231,-30,397,199,338,x,y,-90)
      else this.arc(-187,164,-153,262,x-78,y+56,x,y,-58)
    }else{
      this.freeArc(x,y)
    }
  }
  // Cung bậc hai có tiếp tuyến tiến đều theo dây cung. Dùng độ
  // võng có dấu của các mẫu giữa, kể cả khi đường gốc tự cắt.
  freeArc(x,y){
    let ax=this.fromX,ay=this.fromY
    const short=1-ease(Math.hypot(x-ax,y-ay)/42)
    ax=mix(ax,x-(y-this.gy)*.85,short)
    ay=mix(ay,y+(x-this.gx)*.85,short)
    const dx=x-ax,dy=y-ay,len=Math.hypot(dx,dy)||1
    const bow=this.bow,sign=Math.sign(bow)
    this.arc(ax,ay,ax+dx/3-dy*bow,ay+dy/3+dx*bow,
      x-dx/3-dy*bow,y-dy/3+dx*bow,x,y,-sign*Math.min(57,len*.37))
  }
  // Hai vòng vân cọ bung về phía chắn tay. Đặt nửa xa dưới lõi,
  // nửa gần lên trên để đọc được chiều xoắn quanh lưỡi.
  gust(batch,t,front){
    const dx=this.tx-this.gx,dy=this.ty-this.gy
    const len=Math.hypot(dx,dy) || 1
    const p=sat((t-this.delay)/144)
    for(let i=0;i<2;i++){
      const cell=i?batch.cells.silk:batch.cells.wind
      if(!cell) continue
      const r=(i?28:38)+Math.sqrt(p)*30, lead=(i?1.68:1.02)-.91*Math.sqrt(p)
      for(let j=0;j<=32;j++){
        const u=j/32, angle=(u+Number(front))*Math.PI+p*1.3+.18
        const c=Math.cos(angle),s=Math.sin(angle)
        const along=lead*len+r*(.42*s+.15*c), across=r*c
        const x=this.gx+(dx*along-dy*across)/len
        const y=this.gy+(dy*along+dx*across)/len
        const w=(i?7:10)*Math.sin(u*Math.PI)
        batch.pair(x,y,x+w*(s*.7+c*.15),y+w*c,u,2,t,i+1,cell,j!==0,front?1:.8)
      }
    }
  }
  waveAt(dt){
    const f=sat(dt/220), arrival=(this.contact-this.start-this.delay)/220
    // Giữ đúng mốc đèn ngay cả khi đường của làn A làm tròn thời gian.
    const distance=arrival<=0 || arrival>=1 ? f*420 :
      f<=arrival ? this.reach*f/arrival : mix(this.reach,420,(f-arrival)/(1-arrival))
    this.wx=this.endX+Math.cos(this.bearing)*distance
    this.wy=this.endY+Math.sin(this.bearing)*distance
    this.growth=(1+.35*f)*this.size
  }
  wave(show,now){
    const dt=now-this.start-this.delay
    if(dt<0 || dt>=220) return
    this.waveAt(dt)
    const b=show.batch, cells=show.cells, mask=show.mask
    const x=this.wx,y=this.wy,theta=this.bearing+this.slant
    const c=Math.cos(theta),s=Math.sin(theta)
    const k=this.growth*this.fit
    const r=(this.flat?39:102)*k,bow=(this.flat?120:65)*k
    const alpha=ease(dt/19)*(1-ease((dt-177)/43))
    show.glow(x,3,205*k,34,.55*alpha)
    show.glow(x-c*17,y-s*17,140*k,205*k,.38*alpha)
    if(dt<44 && mask&4) b.quad(cells.flare||cells.wind,this.endX,this.endY,195,8,this.bearing,7,1-ease(dt/44),1)
    if(mask&7) for(let j=0;j<=segments;j++){
      const u=j/segments,z=2*u-1,depth=1-z*z
      const a=bow*z*z, v=r*z
      const px=x-c*a-s*v,py=y-s*a+c*v
      const width=k*depth*(87+63*ease(dt/85))
      b.pair(px,py,px-c*width,py-s*width,u,10+this.seed,dt,0,cells.ink,j>0,alpha)
    }
    // Sợi bị kéo ngược theo quán tính, mọc từ lòng lưỡi.
    if(mask&8) for(let i=0;i<5;i++){
      const z=(i-2)*.34, length=(106+67*Math.cos(i*4+this.seed))*k*ease(dt/69)
      for(let j=0;j<=24;j++){
        const u=j/24, a=bow*z*z+length*u
        const v=r*z+Math.sin(8*u-dt*.046+i)*13*u
        const w=(1-u)*k*(12+i)
        const px=x-c*a-s*v,py=y-s*a+c*v
        b.pair(px,py,px-s*w,py+c*w,1-u,2,dt*.6,i,cells.wind,j>0,.89*alpha)
      }
    }
    if(mask&8) for(let sign=-1;sign<=1;sign+=2){
      for(let j=0;j<=36;j++){
        const u=j/36,angle=u*8-dt*.037+this.seed*6
        const a=bow+k*141*u,v=sign*(r+k*(16*Math.sin(angle)-17)*u)
        const w=k*9*Math.sin(Math.PI*u)
        const px=x-c*a-s*v,py=y-s*a+c*v
        b.pair(px,py,px-s*w,py+c*w,u,2,dt*.64,sign,cells.silk||cells.wind,j>0,alpha)
      }
    }
    if(mask&16) for(let j=0;j<13;j++){
      const p=(dt-j*11)/100
      if(p<0 || p>1) continue
      const v=Math.sin(j*67+this.seed*8)*r*.86
      const a=38+131*p
      show.particle(cells.ember||cells.spark,x-c*a-s*v,y-s*a+c*v-60*p*p,
        5+9*(1-p),3,theta+p,Math.sin(p*Math.PI)*alpha,.94-.5*p)
    }
  }
  ground(show,now){
    const dt=now-this.contact, jump=this.kind==="slam", plunge=this.kind==="plunge"
    if(dt<0 || dt>=205 || (!jump && !this.low && !plunge)) return
    const x=this.endX, p=dt/205, r=Math.sqrt(p)
    if(plunge){
      const b=show.batch,c=show.cells
      const foot=this.landX
      if(show.mask&1) b.quad(c.ink,foot,5,247*r+35,22,.02,7,1-p,.08)
      if(show.mask&2){
        for(let side=-1;side<=1;side+=2){
          const len=(side>0?171:116)*r
          b.quad(c.silk||c.wind,foot+side*len*.5,5,len,12,side*.06,7,1-p,.91)
          b.quad(c.wind,foot+side*len*.71,4,len*.58,8,-side*.145,7,1-p,.68)
        }
        // Dòng lửa nối từ mũi xuống khe. Cột co về mặt đất ngay khi tiếp đất.
        const height=Math.max(72,this.endY+34)*(1-.74*ease(p/.46))
        const frame=(now*.014+this.id)%8
        b.quad(show.fireCells[frame|0],(x+foot)*.5,height*.46,74,height*1.28,
          Math.atan2(foot-x,height),5,1-p,frame,.06)
        if(this.endY>18 && dt<86){
          const alpha=1-ease(dt/86)
          for(let j=0;j<=24;j++){
            const u=j/24, w=22*this.size*(.3+Math.sin(u*Math.PI))
            const xx=mix(x,foot,u),yy=this.endY*(1-u)+4
            b.pair(xx-w,yy,xx+w,yy,u,1,dt,1,c.ink,j>0,alpha)
          }
        }
      }
      for(let i=0;i<22;i++){
        const u=(i*13%23)/23, w=(i*7%23)/23
        const vx=(u-.5)*154,vy=270+w*431
        show.particle(c.spark,foot+vx*p,5+vy*p*(1-p),10+25*w,2.5,
          Math.atan2(vy*(1-2*p),vx),1-p,.96-.45*p)
      }
      show.glow(foot,3,276,58,.78*(1-p))
      return
    }
    if(jump && (show.mask&8)){
      for(let j=0;j<=64;j++){
        const u=j/64, a=u*2*Math.PI, dx=Math.cos(a),dy=Math.sin(a)*.115
        const span=25+r*151
        show.batch.pair(x+span*dx,11+span*dy,x+(span-14)*dx,11+(span-14)*dy,
          u,2,dt,1,show.cells.wind,j>0,1-p)
      }
    }
    show.glow(x+(jump?0:39),4,jump?235:293,42,.73*(1-p))
    const radius=28+132*r
    for(let i=0;i<(jump?16:6);i++){
      const a=i*Math.PI/8, u=(i*7%16)/16
      const px=jump?x+Math.cos(a)*radius:x-35+23*i+55*p
      const py=jump?14+radius*.135*Math.sin(a):6
      show.particle(show.cells.dust,px,py+5*r,28+24*u,9+13*u,.12*Math.cos(a),
        .48*(1-p),.1+.32*u)
    }
    for(let i=0;i<17;i++){
      const u=(i*7%17)/17, dir=i%2?1:-1
      const seed=((i*13+this.id*5)%17)/17
      const age=(p-seed*.23)/(1-seed*.23)
      if(age<0) continue
      const px=jump?x+dir*(12+radius*u):x-19+42*(i%3)+12*seed+(35+73*u)*age
      const py=6+(94+163*seed)*age*(1-age)
      show.particle(show.cells.spark,px,py,10+24*u,2.4+seed,
        jump?Math.atan2(1-2*age,dir*u):.19+seed*.89,1-age,.98-.56*age)
    }
  }
  embers(show,now){
    const age=now-this.start
    if(age<74 || age>=220 || this.n<3) return
    const diagonal=this.measured
    const a=diagonal?this.samples:this.curve
    const stride=diagonal?5:4
    for(let j=0;j<(this.last?14:9);j++){
      const birth=74+(j*31+this.id*11)%55, p=(age-birth)/(220-birth)
      if(p<=0) continue
      const u=.18+.74*((j*.618+this.id*.43)%1)
      const k=diagonal?Math.max(1,Math.floor(u*this.impact/5))*5+1:Math.floor(u*segments)*4
      const x=a[k],y=a[k+1],theta=Math.atan2(y-a[k+1-stride],x-a[k-stride])
      const v=16+(j*17)%29
      show.particle(show.cells.ember||show.cells.spark,x+p*v*Math.cos(theta),
        y+p*(v*Math.sin(theta)+24)-32*p*p,3+j%4,2+j%2,theta,
        Math.sin(p*Math.PI)*.92,.94-.43*p)
    }
  }
  paint(batch,now,mask,back=false){
    const t=now-this.start
    if(t<0 || t>=220 || this.n<2) return
    this.opacity=1-.91*ease((now-this.retired)/(this.kind==="ring"?125:65))
    this.locate(t)
    if(this.kind==="plunge") this.opacity*=1-ease((t-this.delay-18)/63)
    if(this.kind==="wave") this.opacity*=1-ease((t-this.delay-21)/61)
    if(this.measured){
      this.diagonal(batch,t,mask)
      return
    }
    this.shape(t,back)
    const a=this.curve, stab=this.thrust || this.kind==="plunge", kick=this.kind==="kick"
    const gust=this.thrust && t>=this.delay && (mask&8)
    if(gust) this.gust(batch,t,false)
    const size=this.size*(this.big && !this.heavy?1.3:1)*(1-.84*ease((t-90)/130))
    for(let layer=this.kind==="dash"?3:4;layer>=0;layer--){
      if(layer ? !(mask&8) : !(mask&7)) continue
      const cell=layer?(layer%2?batch.cells.wind:batch.cells.silk):batch.cells.ink
      if(!cell) continue
      const phase=this.seed*13.7+layer*5.4+t*.022
      for(let j=0;j<=segments;j++){
        const k=j*4,u=j/segments
        const wave=Math.sin(phase+u*(4+layer))
        const tail=ease(u/(stab?.24:.53))
        const taper=sat((1-u)*(stab?1.46:4.4))
        const width=size*(.16+.84*tail)*taper*(1.6-.6*taper)
        const dx=a[k+2]*width,dy=a[k+3]*width
        const offset=this.kind==="dash" && layer ?
          (layer-2)*.98+.19*wave : layer?(stab?.48*Math.sin(u*5.2+t*.018+layer*2):.23*layer-.16+.13*wave):stab?-.5:0
        const span=layer?.18+.04*wave:1
        const x=a[k]+dx*offset,y=a[k+1]+dy*offset
        batch.pair(x,y,x+dx*span,y+dy*span,u,kick?9.5:layer?2:1+.17*this.seed,t,layer||+stab,cell,j!==0,this.opacity*(back?.78:1))
      }
    }
    if(gust) this.gust(batch,t,true)
  }
  // Con số và dáng nét chéo giữ theo mẫu đã duyệt.
  diagonal(batch,t,mask){
    const a=this.samples, until=this.pinned?this.delay:Math.min(t,this.delay)
    if(until<=a[0]) return
    const end=this.index(until), size=this.size*(this.big?1.5:1)
    const dist=this.distance, e=end/5
    const frac=(until-a[end-5])/(a[end]-a[end-5])
    const head=mix(dist[e-1],dist[e],frac)
    if(head<.001) return
    const sx=this.tx-mix(a[end-4],a[end+1],frac)
    const sy=this.ty-mix(a[end-3],a[end+2],frac)
    const decay=ease((t-90)/130)
    for(let layer=4;layer>=0;layer--){
      if(layer ? !(mask&8) : !(mask&7)) continue
      const phase=this.seed*13.7+layer*5.4+t*.022
      const cell=layer?(layer%2?batch.cells.wind:batch.cells.silk):batch.cells.ink
      if(!cell) continue
      for(let i=0;i<=end;i+=5){
        const last=i===end, u=last?1:dist[i/5]/head
        const x=last?this.tx:a[i+1]+sx*u, y=last?this.ty:a[i+2]+sy*u
        const wave=layer?Math.sin(phase+u*(4+layer)):0
        const taper=sat((1-u)*5.5)
        const width=size*(.16+.84*ease(u/(layer?.28:.52)))*taper*(1.6-.6*taper)*(1-.84*decay)*Math.min(1,head/65)
        const dx=(a[i+3]-x)*width,dy=(a[i+4]-y)*width
        const offset=layer?.14*layer-.135+.085*wave:0,span=layer?.105+.023*wave:.53
        const x0=x+dx*offset,y0=y+dy*offset
        batch.pair(x0,y0,x0+dx*span,y0+dy*span,u,layer?2:1+.17*this.seed,t,layer,cell,i!==0,this.opacity)
      }
    }
  }
}
