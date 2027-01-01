import { defaultTarget } from "../vfx/target.js"

// Tên đòn bên Frames độc lập với tên tranh.
const lowKinds=["grass","bush","fern","mushroom"]
const highKinds=["branch","vine","crow"]
const propWidths={grass:138,bush:160,branch:172,fern:168,vine:132,mushroom:112,crow:118,spirit:150,root:150}
const limitRate=v=>Math.max(.75,Math.min(1.25,v))

// Tích phân smoothstep theo quãng đường, không tăng vận tốc theo từng khung.
function offset(p,distance){
  const d=distance-p.origin, u=Math.min(1,Math.max(0,d/p.ramp))
  const area=d>=p.ramp?d-p.ramp*.5:p.ramp*u*u*u*(1-u*.5)
  return p.start-p.rate*d-(p.goal-p.rate)*area
}
function tune(p,distance,remaining,hit){
  const u=Math.min(1,Math.max(0,(distance-p.origin)/p.ramp))
  p.start=offset(p,distance)
  p.rate+=(p.goal-p.rate)*u*u*(3-2*u)
  p.origin=distance
  p.ramp=Math.max(.001,Math.min(28,remaining*.4))
  p.goal=limitRate((p.start-hit-p.rate*p.ramp*.5)/Math.max(.001,remaining-p.ramp*.5))
}

export class Props {
  constructor(cells,target=defaultTarget,seed=1){
    this.cells=cells
    this.target=target
    this.seed=seed
    this.items=[]
    this.serial=0
    this.next=0
    this.preview=415
    // Mép trang tính theo đơn vị của người, để vật hiện ra từ ngoài khung.
    this.reach=860
    this.left=800
    this.length=1
  }
  make(kind,lane,big,x,y,distance){
    const lamp=kind==="lantern", spec=lamp && (big?this.target?.large:this.target?.small)
    const id=spec?spec.cell:kind
    const r=(!spec && this.serial%2 && this.cells[id+"2"]) || this.cells[id]
    if(!r) return
    const w=(spec?spec.width:(propWidths[kind]||90)*(big?1.52:1))*
      (big?1+.032*Math.min(9,this.length-1):1)
    const h=w*r.h/r.w
    const p={kind,lane,big,r,w,h,spec,start:x,origin:distance,rate:1,goal:1,ramp:1,
      y:lamp?Math.max(y,h/2+2):lane==="high"?Math.max(y,162):h/2,phase:this.serial++*2.4+this.seed}
    this.items.push(p)
    return p
  }
  aim(hit,big,left,plan,speed,distance){
    const lane=plan.lane??(hit[1]>145?"high":"low")
    const remaining=Math.max(0,plan.eta||0)*speed/1000
    const x=hit[0], y=hit[1]
    this.length=Math.max(this.length,left)
    big=big || left===1
    let p=this.current
    if(p && (p.lane!==lane || p.big!==big || (plan.material && p.kind!==plan.material))){
      this.current=p=undefined // Vật cũ đi tiếp, không đổi hình tại chỗ.
    }
    if(!p){
      const choices=big?["spirit","branch"]:lane==="high"?highKinds:lowKinds
      const start=(Math.imul(this.seed+this.serial,2654435761)>>>0)%choices.length
      let kind=plan.material || (propWidths[plan.kind] || plan.kind==="lantern"?plan.kind:null)
      if(!kind){
        for(let i=0;i<choices.length;i++){
          const k=choices[(start+i)%choices.length]
          if(this.cells[k]){ kind=k; break }
        }
      }
      if(!kind && this.target) kind="lantern"
      if(!kind) return
      const initial=x+remaining
      // Khi hàng đi qua vì bỏ phím, chỉ nhận lại vật cùng loại còn trong tầm.
      p=this.items.find(q=>!q.locked && q.kind===kind && q.lane===lane && q.big===big &&
        (!q.spec || Math.abs(q.y-y)<q.h*.36) &&
        Math.abs(offset(q,distance)-initial)<Math.min(50,remaining*.18))
      this.current=p=p||this.make(kind,lane,big,initial,y,distance)
    }
    if(!p) return
    p.preview=false
    tune(p,distance,remaining,x)
    return p
  }
  reserve(s,speed,distance){
    const p=this.current
    if(!p) return
    tune(p,distance,speed*(s.contact-s.start)/1000,s.x)
    p.locked=true
    this.current=undefined
    if(p.big) this.length=1
    return p
  }
  pose(p,distance,time){
    p.x=offset(p,distance)
    const near=Math.max(0,1-Math.abs(p.x+40)/101)
    p.rot=p.spec?this.target.tilt*Math.sin(time*.004+p.phase):0
    if(!p.locked && (p!==this.current || p.x<20)){
      if(p.kind==="grass" || p.kind==="fern") p.rot=near*1.16
      if(p.kind==="bush") p.rot=near*.19*Math.sin((p.x+40)*.17)
    }
    // Xoay quanh gốc để cỏ rạp vẫn bám đất.
    p.cx=p.spec?p.x:p.x-Math.sin(p.rot)*p.h/2
    p.cy=p.spec?p.y:p.y+(Math.cos(p.rot)-1)*p.h/2
    if(p.kind==="crow" && !p.locked) p.cy+=Math.max(0,(p===this.current?0:170)-p.x)*.57
    return p
  }
  take(p,distance,time){
    const index=this.items.indexOf(p)
    if(index<0) return
    this.items.splice(index,1)
    return this.pose(p,distance,time)
  }
  travel(distance){
    // Dòng đèn thử. Các đèn ở xa có thể được nhận làm đích, còn đèn
    // lỡ nhịp tiếp tục đi ra khỏi màn cùng đường chạy.
    if(this.target && this.current?.spec && !this.cells.grass){
      this.preview=Math.max(this.preview,Math.ceil((distance-this.reach-415)/208)*208+415)
      while(this.preview<=distance+this.reach){
        const high=(this.preview+this.seed)%416>=208
        const p=this.make("lantern",high?"high":"low",false,this.preview,high?207:102,0)
        if(p) p.preview=true
        this.preview+=208
      }
    }
    // Xen cây bên đường theo quãng đường, kể cả khi nhảy qua nhiều bước.
    this.next=Math.max(this.next,Math.ceil((distance-1800)/321)*321)
    while(this.next<=distance){
      const k=(Math.floor(this.next/321)+this.seed)&1?"grass":"bush"
      if(this.next>distance-1800 && this.cells[k]) this.make(k,"low",false,this.reach,0,this.next)
      this.next+=321
    }
    for(let i=this.items.length-1;i>=0;i--){
      const p=this.items[i]
      if(!p.locked && offset(p,distance)<-this.left-p.w){
        if(p===this.current) this.current=undefined
        this.items.splice(i,1)
      }
    }
  }
  draw(show,distance){
    for(const p of this.items){
      this.pose(p,distance,show.now)
      const alpha=p.preview ? .48*Math.min(1,Math.max(0,(p.x-70)/255)) : 1
      if(!alpha) continue
      if(p.spec) show.drawTarget(p.cx,p.cy,p.big,show.now*.004+p.phase,alpha,p.w,p.rot)
      else show.batch.quad(p.r,p.cx,p.cy,p.w,p.h,p.rot,9,1)
    }
  }
}
