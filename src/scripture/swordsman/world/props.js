import { defaultTarget } from "../vfx/target.js"

// Mọi vật cản nằm sẵn trên đường, đứng yên trên đất và chỉ biến mất khi bị chém.
const ground=["grass","bush","fern","mushroom","branch","saplingProp","grass","bush"]
const air=["crow","moth","vine","crow"]
const propWidths={grass:138,bush:160,branch:172,fern:168,vine:132,mushroom:112,crow:128,moth:112,saplingProp:96,spirit:190,log:128}
// Chỗ buộc dây trên từng cành, tính từ góc trên bên trái của tranh.
const knots={vine:[.64,.13],vine2:[.3,.04]}
// Mắt quạ ở hai khung vỗ cánh, tính từ tâm tranh, để thân không nhảy.
const eyes=[[-.325,-.075],[-.331,.41]]
// Chỗ lưỡi kiếm chạm tới khi người đứng trước vật.
export const line=150

export class Props {
  constructor(cells,target=defaultTarget,seed=1){
    this.cells=cells
    this.target=target
    this.seed=seed>>>0
    this.items=[]
    this.ropes=[] // dây còn lại sau khi cành bị chém
    this.step=0   // vật kế tiếp sẽ bị chém
    this.count=0
    this.end=0
    this.recent=[]
    this.boss=7
    // Mép trang tính theo đơn vị của người, để vật hiện ra từ ngoài khung.
    this.reach=860
    this.left=800
  }
  rand(){
    this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0
    return this.seed/4294967296
  }
  choose(){
    const has=k=>this.cells[k]
    if(this.material && (has(this.material) || this.material==="lantern")) return this.material
    if(!has("grass")) return this.target?"lantern":Object.keys(propWidths).find(has)
    if(this.count>=this.boss && has("spirit")){
      this.boss=this.count+9+Math.floor(this.rand()*7)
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
    const kind=this.choose(), index=this.count++
    if(!kind){ this.end+=130; return }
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
    const last=this.last
    const gap=!last?260:big || last.big?185:high!==last.high?112:Math.max(124,(last.w+w)*.45)
    const at=this.end=(last?this.end:this.start??0)+gap+(last?26*this.rand():0)
    this.last={w,high,big}
    this.recent.push(kind)
    if(this.recent.length>2) this.recent.shift()
    this.items.push({index,kind,big,r,w,h,spec,knot,at,y,phase:index*2.4,
      wings:wings && [{r,w,h},{r:wings,w:w*wings.w/r.w,h:w*wings.h/r.w}]})
  }
  // Quãng đường mà tại đó người đứng ngay trước vật thứ i.
  at(i){
    while(this.count<=i) this.lay()
    return (this.items.find(p=>p.index===i)?.at??this.end)-line
  }
  strike(){
    const i=this.step++
    while(this.count<=i) this.lay()
    return this.items.find(p=>p.index===i)
  }
  pose(p,distance,time){
    p.x=p.at-distance
    p.rot=p.spec?this.target.tilt*Math.sin(time*.004+p.phase):0
    if(p.kind==="grass" || p.kind==="fern") p.rot=.035*Math.sin(time*.0022+p.phase)
    // Xoay quanh gốc để cỏ vẫn bám đất.
    p.cx=p.spec?p.x:p.x-Math.sin(p.rot)*p.h/2
    p.cy=p.spec?p.y:p.y+(Math.cos(p.rot)-1)*p.h/2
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
      if(!p.wings) p.rot=.11*Math.sin(time*.017+p.phase)
    }
    return p
  }
  take(p,distance,time){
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
    while(this.end-distance<this.reach+240) this.lay()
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
    for(let i=this.items.length-1;i>=0;i--){
      const p=this.items[i]
      if(p.at-distance>this.reach+p.w) continue
      this.pose(p,distance,show.now)
      if(p.knot) this.hang(show,p,distance)
      if(p.spec) show.drawTarget(p.cx,p.cy,p.big,show.now*.004+p.phase,1,p.w,p.rot)
      else show.batch.quad(p.r,p.cx,p.cy,p.w,p.h,p.rot,9,1)
    }
  }
}
