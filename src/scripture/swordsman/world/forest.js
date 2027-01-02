import { forestLayers, stretches } from "./layers.js"
import { sceneOf, sceneParts } from "./scenes.js"

// Tọa độ cảnh 1600 × 1000. Nhịp địa hình quy về 100 WPM, 100 đơn vị/m.
export const horizon=7
const screenWidth=1600, referenceSpeed=876, behind=700
export const soilWidth=1760, overlap=96
const stepSoil=soilWidth-overlap
function roll(seed,index){
  let n=Math.imul(seed^index,0x45d9f3b)
  n=Math.imul(n^(n>>>16),0x45d9f3b)
  return ((n^(n>>>16))>>>0)/4294967296
}
function boundary(seed,i,length,jitter){
  return i*length+(roll(seed,i)-.5)*jitter
}
function interval(seed,d,length,jitter){
  const i=Math.floor(d/length)
  return d<boundary(seed,i,length,jitter)?i-1:d>=boundary(seed,i+1,length,jitter)?i+1:i
}
export function stretchAt(seed,d,weights=stretches){
  const s=seed^23171, i=interval(s,d,30000,10000), n=weights.length
  const start=boundary(s,i,30000,10000), duration=(10+roll(s^1897,i)*4)*referenceSpeed
  const u=Math.min(1,(d-start)/duration)
  const k=((i+seed)%n+n)%n
  return {from:weights[(k+n-1)%n],to:weights[k],blend:u*u*(3-2*u)}
}
export function weatherAt(seed,seconds,streak=0){
  const s=seed^92837, i=interval(s,seconds,30,10)
  const age=seconds-boundary(s,i,30,10)
  const light=Math.min(1,streak/40), phase=seconds*.086+roll(seed,47)*6.28
  return {moon:.48+.23*Math.sin(phase)+.26*light, mist:.7+.19*Math.cos(phase)-.21*light,
    rain:Math.max(0,Math.sin(phase*.83)-.22),flies:.35+.23*Math.sin(phase)+.4*light,
    event:["flock","gust","beast","flash"][Math.floor(roll(s^87,i)*4)],age}
}

// Các hàng chỉ chia sẻ lịch dùng lại tranh. Mỗi hàng có bộ rút riêng.
const tracks=[
  // mã, lớp, nhóm, bước trong lớp, chân, cỡ
  // Hàng chân trời chỉ là bóng mờ lấp khoảng hở, được dùng lại tranh tự do.
  [10,horizon,"tree",104,790,.7],
  [11,1,"tree",169,803,.78],
  [22,2,"tree",333,855,1],
  [33,2,"crown",397,0,1],
  [44,4,"landmark",0,846,1],
  [55,4,"plant",775,851,1],
  [66,5,"soil",stepSoil,840,1],
  [77,5,"plant",stepSoil,851,.77],
  [88,6,"plant",2050,1030,1.12]
]
function stream(seed,[key,layer,group,gap,y,size],parts,scene){
  const rate=forestLayers[layer].rate
  let choices=parts.filter(p=>p.group===group)
  const sparse=scene.id!=="pine"
  if(group==="plant" && sparse){
    // Chia lượt riêng cho mối nối, hàng thấp và tiền cảnh, kể cả khi chỉ có 5 mảnh.
    const seam=choices.filter(p=>scene.seam.includes(p.species))
    const sorted=seam.concat(choices.filter(p=>!seam.includes(p)))
    const n=Math.min(5,Math.floor(choices.length/2))
    const end=choices.length-Math.floor((choices.length-n)/3)
    choices=key===77?sorted.slice(0,n):key===55?sorted.slice(n,end):sorted.slice(end)
  }else if(group==="plant"){
    // Mối nối luôn có lượt riêng, kể cả khi lớp gần đang rậm.
    const seam=choices.filter(p=>scene.seam.includes(p.species)).slice(0,7)
    if(seam.length>=6) choices=choices.filter(p=>seam.includes(p)===(key===77))
    else if(choices.length>=6){
      // Với tờ tán-bụi đầu tiên, đủ sáu mảnh để che mọi mối nối.
      if(key!==77) choices=[]
    }
  }
  let count=0
  const rand=()=>roll(seed^Math.imul(key,7919),++count)
  const x=key===66? -stepSoil : key===77? -stepSoil+overlap/2 :
    group==="landmark"?-(4+rand()*14)*referenceSpeed*rate:-1100+rand()*gap
  const minGap=key===77?stepSoil:key===55?720:1350
  const hold=sparse?Math.min(8800,(choices.length-1)*minGap/rate):8800
  return {key,layer,group,gap,y,size,rate,choices,rand,x,last:[],queue:choices.slice(),cluster:0,
    sparse,minGap,hold,weights:scene.stretches}
}
function advanceTrack(track,seed){
  const {rate,rand,group,gap}=track
  if(group==="landmark") track.x+=(15+rand()*15)*referenceSpeed*rate
  else if(track.layer===5) track.x+=gap
  else{
    const i=interval(seed^867,track.x/rate,8760,3504)
    const rhythm=[.84,1.22,.78,1.49][Math.floor(roll(seed^27413,i)*4)]
    const start=track.x
    if(track.cluster<=0){
      track.cluster=1+Math.floor(rand()*4)
      track.x+=gap*(1.24+rand()*.66)*rhythm
    }else{
      track.cluster--
      track.x+=gap*(.55+rand()*.39)*rhythm
    }
    if(track.sparse && group==="plant"){
      const maxGap=track.key===55?1500:Infinity
      track.x=start+Math.min(maxGap,Math.max(track.minGap,track.x-start))
    }
    // Chừa vài cây ngoài khung để bộ rút không lặp nguyên hàng khi hết tranh.
    if(track.sparse && group==="tree" && track.layer!==horizon){
      track.x=start+gap*1.35+(track.x-start)*.55
    }
  }
}
function selectPart(track,seed,d,seen){
  const {queue,group,rand,last,rate}=track
  const {from,to,blend}=stretchAt(seed,d,track.weights), free=track.layer===horizon
  const hold=group==="landmark"?180*referenceSpeed:group==="plant"?track.hold:
    group==="soil" && queue.length>=3?stepSoil*2-.01:0
  const start=d-(group==="soil"?0:460)/rate
  const end=d+(screenWidth+(group==="soil"?soilWidth:460))/rate
  let best,score=Infinity,mirror
  for(let j=0;j<queue.length;j++){
    const p=queue[j], k=p.species
    if(group==="tree" && (track.sparse?last[0]===k && last[1]===k:last.indexOf(k)!==last.lastIndexOf(k))) continue
    const recent=free?undefined:seen.get(p.id)
    // Cây ở xa được đặt trước, nhưng mảnh gần có thể lướt qua sớm hơn.
    let locked=0
    if(recent) for(const prev of recent){
      if(Math.abs(d-prev.d)<hold){locked=3;break}
      if(prev.start<end && start<prev.end) locked|=prev.flip?2:1
    }
    if(locked===3) continue
    const weight=(from[k]??1)*(1-blend)+(to[k]??1)*blend
    const rank=-Math.log(1-rand())*(1+3*j/queue.length)/weight
    if(rank<score){score=rank;best=j;mirror=locked}
  }
  if(best===undefined) return
  const p=queue.splice(best,1)[0]
  queue.push(p)
  last.unshift(p.species)
  if(last.length>4) last.pop()
  const flip=mirror?mirror===1:rand()<.5
  if(free) return {p,flip}
  const records=seen.get(p.id)??[]
  // Chỉ giữ các lượt còn có thể chồng nhau khi đặt trước một màn.
  const limit=d-2*(screenWidth+460)/forestLayers[1].rate-hold
  const recent=records.filter(r=>r.d>=limit)
  recent.push({d,start,end,flip})
  seen.set(p.id,recent)
  return {p,flip}
}

export class Forest {
  constructor(seed=1,cells,scene){
    this.seed=seed
    this.cells=cells
    this.scene=sceneOf(typeof scene==="string"?scene:scene?.id)
    const available=()=>sceneParts(this.scene).filter(p=>!cells || cells[p.id])
    this.parts=available()
    const count=file=>this.parts.filter(p=>p.file.endsWith("/"+file)).length
    if(this.scene.id!=="pine" && (count("cao-1")<4 || count("dat")<3 || count("thap")<5)){
      this.scene=sceneOf("pine")
      this.parts=available()
    }
    this.reset()
  }
  reset(){
    this.tracks=tracks.map(row=>stream(this.seed,row,this.parts,this.scene)).filter(t=>t.choices.length)
    this.seen=new Map()
    this.live=[]
    this.distance=-Infinity
  }
  place(t){
    const {group,rate,rand,layer}=t
    const soil=group==="soil", top=group==="crown"
    const d=(t.x-screenWidth)/rate
    const pick=selectPart(t,this.seed,d,this.seen)
    if(!pick) return
    const {p,flip}=pick, cell=this.cells?.[p.id]
    const scale=soil?1:.85+.35*rand()
    const angle=soil || this.scene.level?.includes(p.species)?0:(rand()-.5)*Math.PI/30
    const aspect=cell?cell.w/cell.h:group==="tree"?.36:1.58
    // Dải đất có cỏ nhô lên: đo từ mặt đường, không từ ngọn cỏ.
    const rise=soil?cell?.top??0:0
    const natural=p.height*t.size*scale/(1-rise)
    const h=group==="tree" && p.height>900?Math.max(860,natural):natural
    const w=soil?soilWidth:Math.max(t.key===77?116:0,Math.min(group==="tree"?760:group==="landmark"?860:520,h*aspect))
    const anchor=soil || top?0:cell?.foot??1
    const y=t.y+(top?-h*.32:soil?-rise*h:rand()*(group==="tree"?26:10))-anchor*h
    const x=t.x-(soil?0:w/2)
    const tint=soil?1:.93+.14*rand()
    if(x+w+Math.abs(angle)*h<=this.distance*rate) return
    const pad=Math.abs(angle)*h
    this.live.push({id:p.id,species:p.species,group,layer,rate,x,y,w,h,scale,angle,flip,
      tint,pad,order:t.key})
  }
  at(distance){
    // Người có thể bị hất lùi một đoạn: mảnh vừa qua vẫn được giữ lại.
    if(distance<this.distance-behind) this.reset()
    this.distance=Math.max(this.distance,distance)
    // Luôn xét chân mảnh theo cùng thứ tự, kể cả khi nhảy xa.
    for(;;){
      let next, min=distance
      for(const t of this.tracks){
        const d=(t.x-screenWidth*2-(t.group==="soil"?0:460))/t.rate
        if(d<min){min=d;next=t}
      }
      if(!next) break
      this.place(next)
      advanceTrack(next,this.seed)
    }
    const visible=[]
    let write=0
    for(const piece of this.live){
      const x=piece.x-distance*piece.rate
      if(x+piece.w+piece.pad<=-behind*piece.rate) continue
      this.live[write++]=piece
      if(x-piece.pad<screenWidth && x+piece.w+piece.pad>0) visible.push({...piece,x})
    }
    this.live.length=write
    return visible.sort((a,b)=>a.order-b.order || a.x-b.x)
  }
}
export function forest(seed,distance,cells,scene){return new Forest(seed,cells,scene).at(distance)}
