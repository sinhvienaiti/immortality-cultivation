// Mỗi nhóm tắt độc lập khi chưa có ảnh. Hướng là phần vận tốc theo kiếm.
export const materials={
  grass:    {images:"leaf:14-22 seed:6",        aim:.84,drag:3.1,g:670, spin:9, wind:.33},
  bush:     {images:"leaf:9 twig:5 berry:4",    aim:.65,drag:2.1,g:860, spin:6, wind:.25},
  branch:   {images:"chip:9 needle:4 sawdust:12",        aim:1.2,drag:1.4,g:1240,spin:12,wind:.12},
  fern:     {images:"leaf:11-16 twig:3",       aim:.78,drag:3.6,g:562, spin:7, wind:.37},
  vine:     {images:"fiber:8",                  aim:.12,drag:4,  g:415, spin:3, wind:.16},
  mushroom: {images:"spore:21",                 aim:.22,drag:3,  g:93,  spin:2, wind:.39},
  crow:     {images:"feather:11 smoke:4",       aim:.38,drag:2.7,g:405, spin:5, wind:.42},
  moth:     {images:"spore:18 smoke:2",        aim:.34,drag:2.9,g:190, spin:3, wind:.41},
  saplingProp:{images:"chip:10 needle:9 sawdust:10",aim:1.1,drag:1.5,g:1180,spin:11,wind:.14},
  bee:      {images:"fiber:5 smoke:3 spore:6",  aim:.4, drag:2.8,g:420, spin:6, wind:.4},
  spirit:   {images:"bark:12 smoke:6",          aim:1.1,drag:1,  g:1050,spin:10,wind:.18},
  // Mảnh vỡ của đồ vật trong phố, làng, cung điện.
  shard:    {images:"shard:9 sawdust:8 smoke:1",aim:1,  drag:1.2,g:1300,spin:11,wind:.1},
  rind:     {images:"rind:8 berry:7 spore:4",   aim:.9, drag:1.3,g:1180,spin:9, wind:.12},
  cloth:    {images:"scrap:7 fiber:3",          aim:.5, drag:3.2,g:430, spin:3, wind:.38},
  straw:    {images:"straw:11 fiber:3 seed:8",  aim:.7, drag:2.6,g:620, spin:8, wind:.3},
  paper:    {images:"paperBit:10 spore:5",      aim:.4, drag:3.6,g:330, spin:4, wind:.42},
  plank:    {images:"plank:8 chip:5 sawdust:8", aim:1.1,drag:1.2,g:1240,spin:12,wind:.1},
  crystal:  {images:"shard:5 spore:14 sawdust:6",aim:.9,drag:1.6,g:980, spin:9, wind:.2},
  petal:    {images:"leaf:12 spore:10",         aim:.4, drag:3.4,g:300, spin:4, wind:.42},
  leafy:    {images:"leaf:13 fiber:3",          aim:.7, drag:2.6,g:640, spin:7, wind:.3},
  mud:      {images:"sawdust:16 bark:3 smoke:3",aim:.5, drag:1.5,g:1250,spin:5, wind:.1}
}
const sizes={leaf:24,seed:6,twig:22,berry:10,chip:17,sawdust:5,grassBlade:31,needle:18,
  fiber:32,spore:9,feather:31,smoke:62,bark:28,dust:68,
  shard:34,rind:38,scrap:42,straw:36,paperBit:34,plank:38}
function variant(cells,name,id){
  return cells[name+(2+id%3)]||cells[name]
}
export class Burst {
  constructor(cells,seed){
    this.cells=cells
    this.seed=seed
    this.pool=Array.from({length:192},()=>({end:-Infinity}))
    this.write=0
    this.next=42
    this.marks=[]
  }
  rand(){
    this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0
    return this.seed/4294967296
  }
  emit(name,time,x,y,vx,vy,spin,drag,g,wind,life){
    // Màn nâu đỏ không có lá xanh lam của rừng.
    if(this.dry && name==="leaf" && this.cells.straw) name="straw"
    const r=variant(this.cells,name,this.write)
    if(!r) return
    const p=this.pool[this.write++%this.pool.length]
    p.name=name; p.r=r; p.size=(.66+.67*this.rand())*sizes[name]
    p.time=time; p.end=time+life; p.x=x; p.y=y
    p.vx=vx; p.vy=vy; p.spin=spin; p.drag=drag; p.g=g; p.wind=wind
    p.phase=this.rand()*6.28
    p.float=name==="grassBlade" || name==="leaf" || name==="feather" || name==="paperBit" || name==="scrap"
    // Bụi mực bốc lên. Lá và mảnh nặng ngừng lăn khi đã chạm đất.
    if(name==="smoke") {p.vy*=.33;p.g=0}
    p.land=life*.001
    if(p.g>0 && y+(p.vy+g/drag)*(-Math.expm1(-drag*p.land)/drag)-g*p.land/drag<2){
      let lo=0
      for(let i=0;i<10;i++){
        const t=(lo+p.land)/2
        if(y+(p.vy+g/drag)*(-Math.expm1(-drag*t)/drag)-g*t/drag>2) lo=t
        else p.land=t
      }
    }
  }
  hit(kind,x,y,angle,speed,time,distance){
    const m=materials[kind]
    if(!m) return
    for(const group of m.images.split(" ")){
      const [base,range]=group.split(":")
      const name=kind==="grass" && base==="leaf" && this.cells.grassBlade?"grassBlade":base
      if(!this.cells[name]) continue
      const [min,max=min]=range.split("-").map(Number)
      const n=min+Math.floor((max-min+1)*this.rand())
      for(let i=0;i<n;i++){
        const a=angle+(this.rand()-.5)*1.68, v=175+this.rand()*278
        const vx=name==="fiber"?(i%2?1:-1)*460:Math.cos(a)*m.aim*v+235*(this.rand()-.5)
        const vy=Math.max(135,225+this.rand()*193+Math.sin(a)*v*m.aim*.48)
        this.emit(name,time,x+distance,y,vx,vy,(this.rand()*2-1)*m.spin,
          m.drag,m.g,speed*m.wind,name==="smoke"?450:1800)
      }
    }
  }
  // Chạy quệt qua bụi: vài chiếc lá bay theo, không phải nhát chém.
  brush(kind,x,y,speed,time,distance){
    const name=kind==="grass" && this.cells.grassBlade?"grassBlade":kind==="saplingProp"?"needle":kind==="mushroom"?"spore":kind==="branch"?"twig":"leaf"
    for(let i=0;i<4;i++) this.emit(name,time,x+distance+40*(this.rand()-.5),y*(.5+this.rand()*.6),
      speed*(.1+.3*this.rand()),110+130*this.rand(),(this.rand()*2-1)*6,2.6,520,speed*.2,1300)
  }
  ground(type,time,x,distance){
    if(type!=="jump"){
      if(this.marks.length===8) this.marks.shift()
      this.marks.push({type,time,x:x+distance})
    }
    for(let i=0;i<12;i++){
      const angle=2*Math.PI*i/12, v=190+this.rand()*143
      this.emit("dust",time,x+distance,9+4*Math.sin(angle),
        type==="slide"?-v:v*Math.cos(angle),60+this.rand()*64,0,2,410,0,370)
    }
  }
  run(from,to,d0,d1){
    if(d1<=d0) return
    this.next=Math.max(this.next,Math.floor((d1-1600)/42)*42)
    while(this.next<=d1+1e-8){
      const t=from+(to-from)*(this.next-d0)/(d1-d0)
      const leaf=this.next%126===0
      this.emit(leaf?"leaf":"dust",t,this.next-76,7,-80-this.rand()*99,leaf?234:89,
        leaf?8:0,2.6,509,55,leaf?760:335)
      this.next+=42
    }
  }
  draw(show,distance,speed){
    const b=show.batch,time=show.now
    for(const mark of this.marks){
      const age=time-mark.time, x=mark.x-distance
      if(age<0 || age>=1500) continue
      const slide=mark.type==="slide", w=slide?Math.min(190,age*.86):210
      b.quad(slide?this.cells.ink:this.cells.crack,x+(slide?w*.5:0),4,w,slide?12:41,0,9,.63*(1-age/1500))
    }
    if(speed>=820){
      for(let i=0;i<3;i++){
        const f=(time/345+i/3)%1
        b.quad(this.cells.wind,-129-161*f,46+57*i,-162-92*f,14,.035,9,.53*Math.sin(Math.PI*f))
      }
    }
    for(const p of this.pool){
      if(p.end<=time || p.time>time) continue
      const t=Math.min(p.land,(time-p.time)*.001), f=(time-p.time)/(p.end-p.time)
      const drag=-Math.expm1(-p.drag*t)/p.drag
      const height=p.y+(p.vy+p.g/p.drag)*drag-p.g*t/p.drag
      const y=Math.max(height,2)
      const flutter=p.float?Math.sin(t*13+p.phase):0
      const x=p.x-distance+p.vx*drag-p.wind*(t-drag)+flutter*drag*44
      const w=p.size*(p.float?1-.55*Math.abs(flutter):1)
      const a=(p.name==="dust" ? .47 : 1)*Math.min(1,(1-f)*3)
      b.quad(p.r,x,y,w,w*p.r.h/p.r.w,p.spin?t*p.spin+flutter:0,9,a)
    }
  }
}
