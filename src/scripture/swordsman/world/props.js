import { defaultTarget } from "../vfx/target.js"
import { wind } from "./layers.js"

// Mọi vật vào từ mép phải và chỉ biến mất khi bị chém.
// Cây mọc yên trên đất, chim bướm và mộc tinh tự tìm tới người.
const ground=["grass","bush","fern","mushroom","branch","saplingProp","grass","bush"]
const air=["crow","moth","vine","crow"]
const propWidths={grass:138,bush:160,branch:172,fern:168,vine:132,mushroom:112,crow:128,moth:112,saplingProp:96,spirit:190,log:128}
// Chỗ buộc dây trên từng cành, tính từ góc trên bên trái của tranh.
const knots={vine:[.64,.13],vine2:[.3,.04]}
// Mắt quạ ở hai khung vỗ cánh, tính từ tâm tranh, để thân không nhảy.
const eyes=[[-.325,-.075],[-.331,.41]]
// Chỗ lưỡi kiếm chạm tới khi người đứng trước vật.
export const line=150
// Tốc độ tự bay hoặc bước tới, đơn vị mỗi giây. Tới trước mặt thì dừng ở `hold`.
const comes={crow:250,moth:120,spirit:105}
const hold=line+80
// Độ uốn theo gió, phần của chiều cao.
const sways={grass:.3,fern:.2,bush:.11,saplingProp:.13,branch:.07,mushroom:.02,vine:.16}
// Quãng chạy trống giữa hai cụm vật, và tỉ lệ cụm có hơn một vật.
const open=[520,700], pack=.28

export class Props {
  constructor(cells,target=defaultTarget,seed=1){
    this.cells=cells
    this.target=target
    this.seed=seed>>>0
    this.items=[]
    this.ropes=[] // dây còn lại sau khi cành bị chém
    this.count=0
    this.distance=0
    this.end=0
    this.recent=[]
    this.boss=4
    this.guided=false // quái do luật trang gõ gọi ra, không tự sinh
    this.foe=undefined
    this.more=0
    // Mép trang tính theo đơn vị của người, để vật hiện ra từ ngoài khung.
    this.reach=860
    this.left=800
  }
  rand(){
    this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0
    return this.seed/4294967296
  }
  choose(){
    const has=k=>this.cells[k] && !(this.guided && comes[k])
    if(this.material && (has(this.material) || this.material==="lantern")) return this.material
    if(!has("grass")) return this.target?"lantern":Object.keys(propWidths).find(has)
    if(this.count>=this.boss && has("spirit")){
      this.boss=this.count+5+Math.floor(this.rand()*4)
      return "spirit"
    }
    // Hai vật liền nhau ít khi cùng ở dưới đất, và không lặp lại vật vừa gặp.
    const wasAir=air.includes(this.recent.at(-1))
    const list=(this.rand()<(wasAir?.15:.56)?air:ground).filter(k=>has(k) && !this.recent.includes(k))
    const rest=ground.filter(k=>has(k) && k!==this.recent.at(-1))
    const from=list.length?list:rest.length?rest:["grass"]
    return from[Math.floor(this.rand()*from.length)]
  }
  lay(){
    this.items.push(...this.make(this.choose(),this.count++))
  }
  make(kind,index,foe=false){
    if(!kind){ this.end+=130; return [] }
    const lamp=kind==="lantern", big=kind==="spirit" || (lamp && index%6===5)
    const spec=lamp && (big?this.target?.large:this.target?.small), id=spec?spec.cell:kind
    let r=(!spec && kind!=="crow" && this.rand()<.5 && this.cells[id+"2"]) || this.cells[id]
    // Hai mộc tinh cao thấp khác nhau, lấy chiều cao làm chuẩn.
    const shape=kind==="spirit"?Math.min(1,1.06*r.w/r.h):1
    const w=spec?spec.width:shape*(propWidths[kind]||90)*(.9+.24*this.rand())
    const h=w*r.h/r.w, knot=this.cells.rope && knots[r===this.cells[kind+"2"]?kind+"2":kind]
    // Cành vẽ rủ xuống được lật lại, mọc từ đất như cây con.
    if(kind==="branch") r={...r,y:r.y+r.h-1,h:2-r.h}
    const wings=kind==="crow" && this.cells.crow2
    const high=air.includes(kind) || (lamp && index%2===1)
    const y=high?178+44*this.rand():lamp?h/2+2:h/2
    const body={index,kind,big,high,r,w,h,spec,knot,y,phase:index*2.4,
      wings:wings && [{r,w,h},{r:wings,w:w*wings.w/r.w,h:w*wings.h/r.w}]}
    if(foe) return [body]
    const last=this.last
    const close=this.more>0
    this.more=close?this.more-1:this.rand()<pack?1+Math.floor(this.rand()*1.4):0
    const gap=!last?650:!close?open[0]+open[1]*this.rand():
      big || last.big?190:high!==last.high?120:Math.max(135,(last.w+w)*.5)
    const at=this.end=(last?this.end:this.start??0)+gap+(last?26*this.rand():0)
    this.last={w,high,big}
    this.recent.push(kind)
    if(this.recent.length>2) this.recent.shift()
    return [{...body,at}]
  }
  // Quãng đường mà tại đó người đứng ngay trước vật gần nhất.
  // Trong cuộc đuổi cây cỏ không chặn đường, chỉ con quái đang giao đấu mới chặn.
  get wall(){
    return (this.guided?this.fight?this.foe.at:Infinity:this.items.find(p=>!p.taken)?.at??Infinity)-line
  }
  get fight(){ return !!this.foe && !this.foe.left && !this.foe.fallen && (this.foe.sure || this.foe.at-this.distance<line+330) }
  // foe: {id, roll, left}, left là số phím còn lại trước từ vàng của nó.
  guide(on,foe){
    if(on!==this.guided){
      this.guided=on
      this.items=this.items.filter(p=>!comes[p.kind] || p.taken)
      if(!on) this.foe=undefined
    }
    if(!on) return
    if(!foe){
      // Nhát kết liễu đã lấy nó đi. Nếu không có nhát nào thì nó bỏ chạy.
      if(this.foe && !this.foe.taken) this.foe.gone??=0
      return
    }
    if(this.foe?.id!==foe.id){
      const kinds=Object.keys(comes).filter(k=>this.cells[k]), kind=kinds[Math.floor(foe.roll*kinds.length)]
      if(!kind){ this.foe=undefined; return }
      this.foe={...this.make(kind,foe.id+1000,true)[0],id:foe.id,at:this.distance+this.reach+400}
    }
    if(this.foe.left!==foe.left) this.foe.idle=0
    this.foe.left=foe.left
  }
  // Quái lao tới theo nhịp gõ: còn ít phím thì nó càng gần, tới đúng lúc gõ từ của nó.
  approach(distance,ms){
    const f=this.foe
    if(!f || f.taken) return
    if(f.gone!==undefined){
      f.gone+=ms; f.at+=1.1*ms
      if(f.at-distance>this.reach+f.w) this.foe=undefined
      return
    }
    f.idle+=ms
    const edge=this.reach+f.w, goal=hold+f.left*(70+110*Math.exp(-f.idle/1200)), x=f.at-distance
    f.at=distance+(x>=edge-1?Math.max(Math.min(goal,edge),edge-.8*ms):
      f.left?Math.max(hold,Math.min(x,Math.max(goal,x-.8*ms))):Math.min(x,Math.max(hold,x-.8*ms)))
  }
  // Vật gần nhất, cùng những vật nằm sát nó.
  strike(lethal=false){
    if(this.guided){
      // Nhát đánh quái tiện tay phát luôn bụi cỏ quanh nó.
      const f=this.foe, hit=this.items.filter(p=>!p.taken && p.at-this.distance>0 && p.at<(f?.at??0)+40 && p.at-this.distance<line+110)
      for(const p of hit) p.taken=true
      if(lethal && f) f.fallen=true
      return f && lethal?[f,...hit]:hit
    }
    if(!this.items.some(p=>!p.taken)) this.lay()
    const first=this.items.find(p=>!p.taken)
    const hit=this.items.filter(p=>!p.taken && first && p.at-first.at<58)
    for(const p of hit) p.taken=true
    return hit
  }
  // Giữ nguyên thứ tự trên đường: con sau chờ sau vật phía trước.
  move(distance,ms){
    this.distance=distance
    if(this.guided) return this.approach(distance,ms)
    let last
    for(const p of this.items){
      if(p.taken) continue
      if(comes[p.kind] && p.at-distance<this.reach+p.w/2){
        const stop=Math.max(distance+hold,last?last.at+(last.high!==p.high?56:135):-Infinity)
        p.at=Math.max(Math.min(p.at,stop),p.at-comes[p.kind]*ms/1000)
      }
      last=p
    }
  }
  pose(p,distance,time){
    p.x=p.at-distance
    p.rot=p.spec?this.target.tilt*Math.sin(time*.004+p.phase):0
    // Mộc tinh bước lắc lư tới, tới nơi thì nhún tại chỗ chờ đánh.
    const walk=p.kind==="spirit"?.35+.65*Math.min(1,Math.max(0,(p.x-hold)/70)):0
    if(walk) p.rot=.075*walk*Math.sin(time*.0078+p.phase)
    // Xoay quanh gốc để chân vẫn bám đất.
    p.cx=p.spec?p.x:p.x-Math.sin(p.rot)*p.h/2
    p.cy=p.spec?p.y:p.y+(Math.cos(p.rot)-1)*p.h/2
    const hurt=time-(p.hurt??-1e6), leap=(time-(p.lunge??-1e6))/300
    if(hurt<260){ // trúng đòn thì giật lùi
      const k=Math.exp(-hurt/80)
      p.cx+=26*k; p.rot-=.16*k*Math.cos(hurt*.03)
    }
    if(leap<1){ // chồm tới đánh trả
      const k=Math.sin(Math.PI*leap)
      p.cx-=(p.x-25)*.8*k; p.cy+=(p.high?-70:34)*k; p.rot+=.3*k
    }
    if(walk) p.cy+=11*walk*Math.abs(Math.sin(time*.0078+p.phase))
    if(p.wings){
      const n=Math.floor(time/115+p.phase)&1, [a,b]=p.wings, side=n?1:-1
      Object.assign(p,p.wings[n])
      p.cx+=side*(eyes[0][0]*a.w-eyes[1][0]*b.w)/2
      p.cy+=side*(eyes[0][1]*a.h-eyes[1][1]*b.h)/2
    }
    if(p.wings || p.kind==="moth"){
      // Sà dần xuống khi tới gần.
      const far=Math.min(1,Math.max(0,(p.x-320)/800))
      p.cy+=58*far*far*(3-2*far)+7*Math.sin(time*.006+p.phase)
      if(p.wings) p.rot=.07*Math.sin(time*.0024+p.phase)
      else{
        // Bướm chao lượn, cánh khép mở.
        p.cy+=17*Math.sin(time*.0041+p.phase)
        p.rot=.13*Math.sin(time*.0053+p.phase)
        p.flap=.84+.16*Math.sin(time*.031+p.phase)
      }
    }
    return p
  }
  // Người chạy lướt qua thì cành lá rạp theo rồi bật lại.
  brush(p,time){
    const t=(time-(p.touched??-1e6))/1000
    return t<1.6?2.3*Math.exp(-t*3.2)*Math.cos(t*13):0
  }
  take(p,distance,time){
    if(p && p===this.foe){
      this.foe=undefined
      p.taken=true
      return this.pose(p,distance,time)
    }
    const index=this.items.indexOf(p)
    if(index<0) return
    this.items.splice(index,1)
    if(p.knot){
      this.ropes.push({...p,cut:time})
      if(this.ropes.length>8) this.ropes.shift()
    }
    return this.pose(p,distance,time)
  }
  // Rải tiếp ở ngoài mép phải, không bao giờ trong khung.
  travel(distance,material){
    this.material=material
    this.distance=distance
    while(this.end-distance<this.reach+240) this.lay()
    while(this.items[0]?.at-distance<-this.left-200) this.items.shift()
  }
  hang(show,p,distance){
    const r=this.cells.rope, w=p.big?17:12, h=w*r.h/r.w
    const age=(show.now-p.cut)*.001
    const swing=p.cut===undefined?0:.16*Math.sin(age*11)*Math.exp(-age*2.2)
    const x=p.at-distance+(p.knot[0]-.5)*p.w, from=p.y+(.5-p.knot[1])*p.h
    // Vòm lá che phần trên; gần vùng chữ dây tự mờ hết.
    const top=400, n=Math.ceil((top-from)/h)
    for(let i=0;i<n;i++){
      const y=from+(i+.5)*h, fade=Math.min(1,Math.max(0,(top-20-y)/130))*(p.cut===undefined?1:Math.max(0,1-age/.45))
      if(fade) show.batch.quad(r,x+Math.sin(swing)*(top-y),y,w,i%2?-h:h,-swing,9,fade)
    }
  }
  draw(show,distance){
    this.travel(distance,show.material)
    for(const p of this.ropes) this.hang(show,p,distance)
    // Con quái đứng trước cây cỏ.
    for(const p of [...this.items].reverse().concat(this.foe??[])){
      if(p.at-distance>this.reach+p.w) continue
      this.pose(p,distance,show.now)
      if(p.knot) this.hang(show,p,distance)
      if(p.spec) show.drawTarget(p.cx,p.cy,p.big,show.now*.004+p.phase,1,p.w,p.rot)
      else if(sways[p.kind]) show.batch.bend(p.r,p.cx,p.cy,p.w,p.h,sways[p.kind]*p.h*(wind(show.now,p.at)+this.brush(p,show.now)),p.kind==="vine")
      else show.batch.quad(p.r,p.cx,p.cy,p.w*(p.flap??1),p.h,p.rot,9,1)
    }
  }
}
