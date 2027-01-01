// Thời gian tuyệt đối. Giữ cả các nút gốc để không cắt góc ở đầu kiếm.
export const sat = x => Math.max(0, Math.min(1, x))
export const mix = (a,b,t) => a+(b-a)*t
export function ease(x) {
  const t=sat(x)
  return t*t*(3-2*t)
}
export class Sweep {
  constructor() {
    this.samples=new Float64Array(5*1024)
    this.distance=new Float64Array(1024)
    this.start=-Infinity
    this.done=true
    this.end=-Infinity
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
    this.end=now+p[last].t
    this.done=false
    this.n=0
    let turn=0, heading=0
    for(let i=0;i<=last;i++) {
      const b=p[i], c=p[i?i-1:0], dt=b.t-c.t
      const count=i?Math.max(Math.ceil(dt*.48),Math.ceil(Math.hypot(b.tip[0]-c.tip[0],b.tip[1]-c.tip[1])/6)):1
      const h=Math.atan2(b.tip[1]-b.grip[1],b.tip[0]-b.grip[0])
      const delta=i?Math.atan2(Math.sin(h-heading),Math.cos(h-heading)):0
      turn+=Math.abs(delta)
      heading=h
      for(let j=1;j<=count;j++) {
        const f=j/count, k=this.n*5
        if(k>=a.length) throw RangeError("Sword path too long")
        a[k]=mix(c.t,b.t,f)
        a[k+1]=mix(c.tip[0],b.tip[0],f)
        a[k+2]=mix(c.tip[1],b.tip[1],f)
        a[k+3]=mix(c.grip[0],b.grip[0],f)
        a[k+4]=mix(c.grip[1],b.grip[1],f)
        if(j<count && Math.abs(delta)>.08){
          const r=mix(Math.hypot(c.tip[0]-c.grip[0],c.tip[1]-c.grip[1]),Math.hypot(b.tip[0]-b.grip[0],b.tip[1]-b.grip[1]),f)
          a[k+1]=a[k+3]+r*Math.cos(h-delta*(1-f))
          a[k+2]=a[k+4]+r*Math.sin(h-delta*(1-f))
        }
        this.distance[this.n]=k?this.distance[this.n-1]+Math.hypot(a[k+1]-a[k-4],a[k+2]-a[k-3]):0
        this.n++
      }
    }
    const k=5*(this.n-1)
    this.thrust=turn<.38
    this.length=Math.hypot(a[k+1]-a[k+3],a[k+2]-a[k+4])
    const m=this.index(blow.contact)
    this.direction=Math.atan2(a[m+2]-a[m-3],a[m+1]-a[m-4])
  }
  index(t) {
    let j=1
    while(j<this.n-1 && this.samples[j*5]<t) j++
    return j*5
  }
  paint(batch,now,mask) {
    if(now>=this.end+260 || this.n<2) return
    const a=this.samples, t=now-this.start, until=Math.min(t,this.end-this.start)
    if(until<=a[0]) return
    const end=this.index(until), size=this.big?1.5:1
    const dist=this.distance, e=end/5
    const head=mix(dist[e-1],dist[e],(until-a[end-5])/(a[end]-a[end-5]))
    const total=Math.max(1,dist[this.n-1])
    // Các sợi có thời gian sống, độ trễ, độ dạt và nhịp riêng.
    for(let layer=0;layer<=4;layer++) {
      if(layer ? !(mask&8) : !(mask&7)) continue
      const trim=layer?0:Math.max(0,head-.86*total)
      const phase=this.id*3.7+layer*5.4+now*.022
      const cell=layer?(layer%2?batch.cells.wind:batch.cells.silk):batch.cells.ink
      let join=false
      for(let k=5;k<=end+5;k+=5) {
        const i=k-5, last=i===end, r=last?(until-a[i-5])/(a[i]-a[i-5]):1
        const time=last?until:a[i], age=t-time, u=((last?head:dist[i/5])-trim)/(total-trim)
        if(age>265 || u<-.1) continue
        const x=last?mix(a[i-4],a[i+1],r):a[i+1], y=last?mix(a[i-3],a[i+2],r):a[i+2]
        const gx=last?mix(a[i-2],a[i+3],r):a[i+3], gy=last?mix(a[i-1],a[i+4],r):a[i+4]
        const scale=.40*size
        const wave=layer?Math.sin(phase+u*(4+layer)) : 0
        let x0=x,y0=y,x1,y1
        if(this.thrust) {
          const cone=scale*(1.08-u), shift=layer?wave*cone*.6:0
          const w=cone*(layer?.11:.5)
          x0+=(gy-y)*(shift-w); y0-=(gx-x)*(shift-w)
          x1=x+(gy-y)*(shift+w); y1=y-(gx-x)*(shift+w)
        } else {
          const offset=layer?scale*(.24*layer-.19+.11*wave):0
          const width=layer?scale*(.13+.02*wave):scale
          x0+=(gx-x)*offset; y0+=(gy-y)*offset
          x1=x0+(gx-x)*width; y1=y0+(gy-y)*width
        }
        batch.pair(x0,y0,x1,y1,u,layer?2:1,age,layer||+this.thrust,cell,join)
        join=true
      }
    }
  }
}
