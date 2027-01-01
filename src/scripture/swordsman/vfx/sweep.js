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
  load(blow, now, id) {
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
    let lead
    for(const pose of this.starts){
      if((!blow.move || blow.move===pose.move) &&
          Math.hypot(p[0].tip[0]-pose.next[0],p[0].tip[1]-pose.next[1])<2){
        lead=pose
        break
      }
    }
    this.move=blow.move ?? lead?.move
    this.track=lead?.track
    this.delay=blow.contact
    // Thế lấy đà đã đi qua trước khung phím đầu. Không đổi đồng hồ va chạm.
    const pre=lead?18:0
    let turn=0, heading=0
    for(let i=pre?-1:0;i<=last;i++) {
      if(i>0 && p[i-1].t>=blow.contact) break
      const b=i<0?lead:p[i], c=i>0?p[i-1]:pre?lead:b
      const t0=c===lead?-pre:c.t, t1=b===lead?-pre:b.t, dt=t1-t0
      const count=this.n?Math.max(Math.ceil(dt*.48),Math.ceil(Math.hypot(b.tip[0]-c.tip[0],b.tip[1]-c.tip[1])/6)):1
      const h=Math.atan2(b.tip[1]-b.grip[1],b.tip[0]-b.grip[0])
      const delta=this.n?Math.atan2(Math.sin(h-heading),Math.cos(h-heading)):0
      turn+=Math.abs(delta)
      heading=h
      for(let j=1;j<=count;j++) {
        const f=j/count, k=this.n*5
        if(k>=a.length) throw RangeError("Sword path too long")
        a[k]=mix(t0,t1,f)
        a[k+1]=mix(c.tip[0],b.tip[0],f)
        a[k+2]=mix(c.tip[1],b.tip[1],f)
        a[k+3]=mix(c.grip[0],b.grip[0],f)
        a[k+4]=mix(c.grip[1],b.grip[1],f)
        if(this.move!=="dam" && j<count && Math.abs(delta)>.08){
          const r=mix(Math.hypot(c.tip[0]-c.grip[0],c.tip[1]-c.grip[1]),Math.hypot(b.tip[0]-b.grip[0],b.tip[1]-b.grip[1]),f)
          a[k+1]=a[k+3]+r*Math.cos(h-delta*(1-f))
          a[k+2]=a[k+4]+r*Math.sin(h-delta*(1-f))
        }
        this.distance[this.n]=k?this.distance[this.n-1]+Math.hypot(a[k+1]-a[k-4],a[k+2]-a[k-3]):0
        this.n++
      }
    }
    this.thrust=this.move==="dam" || (!this.move && turn<.38)
    const m=this.index(blow.contact)
    this.direction=Math.atan2(a[m+2]-a[m-3],a[m+1]-a[m-4])
    if(this.thrust) this.direction=Math.atan2(a[m+2]-a[m+4],a[m+1]-a[m+3])
    this.impact=m
  }
  index(t) {
    let j=1
    while(j<this.n-1 && this.samples[j*5]<t) j++
    return j*5
  }
  // Mỗi nút chứa thời gian, mũi và chắn tay. Hai nút trùng giờ
  // thuộc hai hình khác nhau. Chọn hình mới ngay tại ranh giới.
  locate(t){
    const drawn=this.track && t<this.delay
    const a=drawn?this.track:this.samples
    const at=drawn?t/this.delay:Math.min(this.delay,t)
    let i=5
    if(drawn){
      while(i<a.length-5 && a[i]<=at+1e-10) i+=5
    }else i=this.index(at)
    const f=sat((at-a[i-5])/(a[i]-a[i-5]))
    this.tx=mix(a[i-4],a[i+1],f)
    this.ty=mix(a[i-3],a[i+2],f)
    this.gx=mix(a[i-2],a[i+3],f)
    this.gy=mix(a[i-1],a[i+4],f)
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
      const k=hit?2:1,dx=x-gx,dy=y-gy
      this.arc(gx,gy,gx+dx*k/3,gy+dy*k/3,gx+dx*k*2/3,gy+dy*k*2/3,
        gx+dx*k,gy+dy*k,hit?62:38)
    }else if(this.move==="hat"){
      this.arc(80,24,155,68,x+95,y-38,x,y,hit?51:38)
    }else if(this.move==="xoay"){
      const h=back?35:-18, plane=hit?gy:gy-19
      this.arc(-223,plane,-175,plane+h,x-64,plane+h,x,y,back?-21:-34)
    }else if(this.move==="thap"){
      if(hit) this.arc(gx+14,15,x-25,4,x+49,1,x+117,17,43)
      else this.arc(gx-5,gy-23,gx+26,gy-21,x-14,y-39,x,y,32)
    }else if(this.move==="nhay"){
      if(hit) this.arc(-207,396,103,460,x+65,227,x,y,-60)
      else if(x<0) this.arc(x+179,y-28,x+158,y+55,x+54,y+69,x,y,39)
      else this.arc(x-169,y-36,x-133,y+61,x-53,y+68,x,y,-38)
    }else if(this.move==="ket"){
      if(hit) this.arc(-234,231,-30,397,199,338,x,y,-90)
      else this.arc(-187,164,-153,262,x-78,y+56,x,y,-58)
    }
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
  ground(show,now){
    const dt=now-this.contact, jump=this.move==="nhay"
    if(dt<0 || dt>=205 || (!jump && this.move!=="thap")) return
    const x=this.samples[this.impact+1], p=dt/205, r=Math.sqrt(p)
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
    const diagonal=this.move==="chem-cheo" || (!this.move && !this.thrust)
    const a=diagonal?this.samples:this.curve
    const stride=diagonal?5:4
    for(let j=0;j<9;j++){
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
    const t=now===this.contact?this.delay:now-this.start
    if(t<0 || t>=220 || this.n<2) return
    this.locate(t)
    if(this.move==="chem-cheo" || (!this.move && !this.thrust)){
      this.diagonal(batch,t,mask)
      return
    }
    this.shape(t,back)
    const a=this.curve, stab=this.thrust
    const gust=stab && t>=this.delay && (mask&8)
    if(gust) this.gust(batch,t,false)
    const size=(this.big && this.move!=="ket"?1.3:1)*(1-.84*ease((t-90)/130))
    for(let layer=4;layer>=0;layer--){
      if(layer ? !(mask&8) : !(mask&7)) continue
      const cell=layer?(layer%2?batch.cells.wind:batch.cells.silk):batch.cells.ink
      if(!cell) continue
      const phase=this.id*3.7+layer*5.4+t*.022
      for(let j=0;j<=segments;j++){
        const k=j*4,u=j/segments
        const wave=Math.sin(phase+u*(4+layer))
        const tail=ease(u/(stab?.24:.53))
        const taper=sat((1-u)*(stab?1.46:4.4))
        const width=size*(.16+.84*tail)*taper*(1.6-.6*taper)
        const dx=a[k+2]*width,dy=a[k+3]*width
        const offset=layer?(stab?.48*Math.sin(u*5.2+t*.018+layer*2):.23*layer-.16+.13*wave):stab?-.5:0
        const span=layer?.18+.04*wave:1
        const x=a[k]+dx*offset,y=a[k+1]+dy*offset
        batch.pair(x,y,x+dx*span,y+dy*span,u,layer?2:1,t,layer||+stab,cell,j!==0,back?.78:1)
      }
    }
    if(gust) this.gust(batch,t,true)
  }
  // Con số và dáng nét chéo giữ theo mẫu đã duyệt.
  diagonal(batch,t,mask){
    const a=this.samples, until=this.track && t<this.delay?0:Math.min(t,this.delay)
    if(until<=a[0]) return
    const end=this.index(until), size=this.big?1.5:1
    const dist=this.distance, e=end/5
    const frac=(until-a[end-5])/(a[end]-a[end-5])
    const head=mix(dist[e-1],dist[e],frac)
    if(head<.001) return
    const sx=this.tx-mix(a[end-4],a[end+1],frac)
    const sy=this.ty-mix(a[end-3],a[end+2],frac)
    const decay=ease((t-90)/130)
    for(let layer=4;layer>=0;layer--){
      if(layer ? !(mask&8) : !(mask&7)) continue
      const phase=this.id*3.7+layer*5.4+t*.022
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
        batch.pair(x0,y0,x0+dx*span,y0+dy*span,u,layer?2:1,t,layer,cell,i!==0)
      }
    }
  }
}
