import { defaultTarget } from "../vfx/target.js"
import { wind } from "./layers.js"
import { lead, reachGift } from "../pace.js"
import { stuff, foeKit, trapKit, peopled } from "./things.js"

// Mọi vật vào từ mép phải và chỉ biến mất khi bị chém.
// Cây mọc yên trên đất, chim bướm và mộc tinh tự tìm tới người.
const ground=["grass","bush","fern","mushroom","branch","saplingProp","grass","bush"]
const air=["crow","moth","vine","crow"]
// Màn khác rừng thì gặp vật khác: cung điện có chậu cây và đèn lồng, không có cành rêu.
const placeKits={
  palace:{ground:["bush","saplingProp","lantern","tallVase","mirror"],air:["lantern","crow","moth"]},
  wisteria:{ground:["grass","bush","fern","mushroom","flowerPot","flowerBall"],air:["lantern","moth","crow"]},
  town:{ground:["pillJar","lantern","crystalT","scrollRoll"],air:["lantern","moth"]},
  rice:{ground:["pumpkin","cabbage","basket","radish","hayRoll"],air:["moth","crow"]},
  city:{ground:["lantern","melon","steamer","jug","barrel","silkRoll"],air:["lantern","moth"]},
  ghost:{ground:["grass","bush","burialJar","fern","turnip","branch"],air:["crow","moth","vine"]}
}
const propWidths={grass:138,bush:160,branch:172,fern:168,vine:132,mushroom:112,crow:138,moth:116,bee:112,saplingProp:96,spirit:190,log:128}
// Chỗ buộc dây trên từng cành, tính từ góc trên bên trái của tranh.
const knots={vine:[.64,.13],vine2:[.3,.04]}
// Mắt quạ ở hai khung vỗ cánh, tính từ tâm tranh, để thân không nhảy.
const eyes=[[-.325,-.075],[-.331,.41]]
// Chỗ lưỡi kiếm chạm tới khi người đứng trước vật.
export const line=150
// Tốc độ tự bay hoặc bước tới, đơn vị mỗi giây. Tới trước mặt thì dừng ở `hold`.
const comes={crow:250,moth:120,spirit:105,bee:190}
const hold=line+80
// Hình cử động: thứ tự phát, ms mỗi hình, và một điểm trên đầu phải đứng yên
// (tính từ góc trên trái của từng hình). `w`: bề ngang hình đầu.
const moves={
  spirit:{w:142,ms:170,order:[1,2,3,4],head:[[57,0],[51,0],[74,0],[85,0]],feet:true},
  crow:{w:138,ms:80,order:[1,2,3,4],head:[[36,109],[55,82],[35,15],[36,79]]},
  moth:{w:116,ms:75,order:[1,2,3,4],head:[[45,101],[47,115],[48,115],[49,100]]},
  bee:{w:112,ms:42,order:[1,2,3,2],head:[[57,84],[59,72],[57,37]]}
}
// Ba loại bẫy vẽ riêng. Khi chưa có tranh thì dùng nấm độc và rễ cây có sẵn.
const snares=[
  {set:"snare",sprung:"snareUp",hidden:"snareHid",w:190,burst:["grass","vine"]},
  {set:"pit",sprung:"pitOpen",hidden:"pitHid",w:230,burst:["grass","bush"]},
  {set:"puff",sprung:"puffOpen",hidden:"puffHid",w:170,burst:["mushroom","moth"]}
]
const spare=[
  {set:"mushroom",sprung:"mushroom",cover:"grass",w:128,burst:["mushroom","moth"]},
  {set:"root",sprung:"root",cover:"fern",w:168,burst:["branch","grass"]}
]
// Quà ở từ vàng kim: bề ngang, và hình sau khi mở.
const gifts={chest:{w:128,open:"chestOpen",openW:136},bundle:{w:100,open:"bundleOpen",openW:142},peach:{w:80},wine:{w:64},slipper:{w:112}}
// Độ uốn theo gió, phần của chiều cao.
const sways={grass:.3,fern:.2,bush:.11,saplingProp:.13,branch:.07,mushroom:.02,vine:.16}
// Quãng chạy trống giữa hai cụm vật, và tỉ lệ cụm có hơn một vật.
const open=[520,700], pack=.28
const smooth=u=>{ u=Math.min(1,Math.max(0,u)); return u*u*(3-2*u) }

export class Props {
  constructor(cells,target=defaultTarget,seed=1){
    // Một bảng hình chung cho cả khung vẽ: đổi màn là thêm bớt ngay trong bảng này.
    if(cells.beeGo1) cells.bee??=cells.beeGo1
    this.cells=cells
    this.chase=undefined
    this.faced=[]  // ba vật cản gần nhất, để không gặp lại ngay
    this.puffs=[]  // chỗ kẻ cướp vừa đá hoặc giậm, chờ tung bụi
    this.traps=[] // bẫy trên đường, cả cái đã sập
    this.gifts=[] // quà trên đường, cả món đã nhặt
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
  // Đổi màn: vật của màn cũ chưa gặp thì bỏ đi.
  settle(place){
    if(place===this.site) return
    this.site=place
    this.items=this.items.filter(p=>!p.r.sheet && (p.taken || comes[p.kind]))
    if(this.foe?.r.sheet) this.foe=undefined
    this.traps=this.traps.filter(p=>!p.sort.kit)
    this.faced=[]
    this.snared=undefined
    this.recent=[]
    this.last=undefined
    this.start=this.distance
  }
  choose(){
    const {ground:low,air:high}=placeKits[this.site]??{ground,air}
    const has=k=>k==="lantern"?!!this.target && !!this.cells[this.target.small.cell]:this.cells[k] && !(this.guided && (comes[k] || spare.some(s=>s.set===k))) && k!=="bee"
    if(this.material && (has(this.material) || this.material==="lantern")) return this.material
    if(!has("grass")) return this.target?"lantern":Object.keys(propWidths).find(has)
    if(this.count>=this.boss && has("spirit")){
      this.boss=this.count+5+Math.floor(this.rand()*4)
      return "spirit"
    }
    // Hai vật liền nhau ít khi cùng ở dưới đất, và không lặp lại vật vừa gặp.
    const wasAir=high.includes(this.recent.at(-1))
    const list=(this.rand()<(wasAir?.15:.56)?high:low).filter(k=>has(k) && !this.recent.includes(k))
    const rest=low.filter(k=>has(k) && k!==this.recent.at(-1))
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
    const go=moves[kind], gait=go && go.order.map(i=>this.cells[kind+"Go"+i])
    const act=gait?.every(Boolean)?gait:undefined
    if(act) r=act[0]
    // Hai mộc tinh cao thấp khác nhau, lấy chiều cao làm chuẩn.
    const shape=kind==="spirit"?Math.min(1,1.06*r.w/r.h):1, thing=stuff[kind]
    const w=act?go.w*(.94+.12*this.rand()):spec?spec.width:shape*(thing?.w??propWidths[kind]??90)*(.9+.24*this.rand())
    const h=w*r.h/r.w, knot=this.cells.rope && knots[r===this.cells[kind+"2"]?kind+"2":kind]
    // Cành vẽ rủ xuống được lật lại, mọc từ đất như cây con.
    if(kind==="branch") r={...r,y:r.y+r.h-1,h:2-r.h}
    const wings=!act && kind==="crow" && this.cells.crow2
    const high=kind==="bee" || air.includes(kind) || (lamp && index%2===1)
    // Nơi có người đứng ven đường, đèn treo cao hơn đầu họ.
    const y=high?(lamp && peopled(this.site)?222:178)+44*this.rand():lamp?h/2+2:h/2
    const body={act,m:thing?.m,index,kind,big,high,r,w,h,spec,knot,y,phase:index*2.4,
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
    if(this.guided) return Math.min(this.fight?this.foe.at-line:Infinity,(this.ahead?.at??Infinity)-30)
    return (this.items.find(p=>!p.taken)?.at??Infinity)-line
  }
  get fight(){ return !!this.foe && !this.foe.left && !this.foe.fallen && (this.foe.sure || this.foe.at-this.distance<line+330) }
  // foe: {id, roll, left}, left là số phím còn lại trước từ đỏ của nó.
  guide(on,foe){
    if(on!==this.guided){
      this.guided=on
      this.items=this.items.filter(p=>!comes[p.kind] || p.taken)
      if(!on){ this.foe=undefined; this.traps=[]; this.gifts=[] }
    }
    if(!on) return
    if(!foe){
      // Nhát kết liễu đã lấy nó đi. Nếu không có nhát nào thì nó bỏ chạy.
      if(this.foe && !this.foe.taken) this.foe.gone??=0
      return
    }
    if(this.foe?.id!==foe.id){
      const kit=foeKit(this.site??"pine",this.cells), fresh=kit.filter(s=>!this.faced.includes(s.id)), list=fresh.length?fresh:kit
      const kinds=Object.keys(comes).filter(k=>this.cells[k])
      const sort=list[Math.floor(foe.roll*list.length)]??{id:kinds[Math.floor(foe.roll*kinds.length)]}
      if(!sort.id){ this.foe=undefined; return }
      this.faced.push(sort.id)
      if(this.faced.length>Math.min(3,kit.length-2)) this.faced.shift()
      this.foe={...(sort.w?this.shape(sort,foe.id):this.make(sort.id,foe.id+1000,true)[0]),id:foe.id,sort,
        // Thấy kẻ cướp trong khung thì nó do chính tay hắn tạo ra.
        wait:!!sort.by && this.sees(),at:this.distance+this.reach+400}
    }
    if(this.foe.left!==foe.left) this.foe.idle=0
    this.foe.left=foe.left
  }
  sees(room=40){
    const c=this.chase
    return !!c?.ready && !c.flee && !c.end && c.gap<this.reach-room
  }
  // Vật cản riêng của màn: lăn, nảy, bay, hoặc có hình cử động.
  shape(sort,index){
    const go=sort.go?.map(id=>this.cells[id]), r=go?.[0]??this.cells[sort.id], w=sort.w*(.95+.1*this.rand()), h=w*r.h/r.w
    return {kit:sort,go,kind:sort.id,m:sort.m,index,r,w,h,k:w/r.w,y:h/2,big:!!sort.big,high:sort.move==="hover",phase:index*2.4}
  }
  get trap(){ return this.traps.find(p=>p.state==="set") }
  // Cái bẫy người đang tiến tới, cho nhịp chạy tính bước.
  get ahead(){
    const a=this.trap, b=this.gift
    return a && b?(a.at<b.at?a:b):a??b
  }
  get gift(){ return this.gifts.find(p=>p.state==="set") }
  // gift: {id, kind, keys, size}, đếm phím như bẫy.
  offer(gift){
    this.wish=gift
    const p=this.gift
    if(!p) return
    if(gift?.id===p.id){ p.keys=gift.keys; p.size=gift.size }
    else p.state="passed"
  }
  // Rương nằm sẵn trên đường. Các món khác mỹ nhân ném lại, nếu nàng đang ở trong khung.
  present(distance,chase,speed,now){
    this.gifts=this.gifts.filter(p=>p.at-distance>-this.left-p.w && !(now-p.took>1400))
    const g=this.wish
    if(!g || this.given===g.id || this.gift) return
    const spec=gifts[g.kind], r=this.cells[g.kind]
    if(!spec || !r){ this.given=g.id; return }
    const need=reachGift(g.keys), edge=this.reach+150
    const seen=g.kind!=="chest" && !!chase?.ready && !chase.flee && chase.gap<this.reach-80
    if(seen){
      // Đợi đúng nhịp chân, vung tay, rồi món quà bay: gần hai giây mới tới đất.
      if(need>chase.gap+speed*2.2) return
      if(!chase.released && need>240 && chase.throw()) return
    }else if(need>edge+40) return
    this.given=g.id
    const at=distance+(seen?Math.max(230,Math.min(need,chase.gap-90)):Math.max(edge,need)), w=spec.w, h=w*r.h/r.w
    this.gifts.push({even:true,id:g.id,kind:g.kind,keys:g.keys,size:g.size,spec,at,w,h,state:"set",born:now,from:seen?distance+chase.gap-150:undefined})
    this.items=this.items.filter(p=>p.taken || p.high || Math.abs(p.at-at)>130 || p.at-distance<this.reach && !seen)
    return seen
  }
  // Nhặt được: rương và gói quà mở ra, rượu rót vào hồ lô, hài bay vào kẻ cướp.
  pick(won,now,distance=0,speed=0){
    const p=this.gift
    if(!p) return
    p.state=won?"won":"passed"
    // Đợi chân chạy tới nơi rồi mới nhặt.
    if(won) p.took=now+Math.max(60,Math.min(420,(p.at-distance-115)*1000/Math.max(200,speed)))
    return p
  }
  drawGifts(show,distance){
    const t=show.now, {flare,spark}=this.cells
    for(const p of this.gifts){
      let x=p.at-distance, y=p.h/2+3, rot=0, grow=1, alpha=1, w=p.w, r=this.cells[p.kind]
      if(x>this.reach+p.w || x<-this.left-p.w) continue
      const fly=p.from===undefined?1:Math.min(1,(t-p.born)/520), won=t-p.took
      if(fly<1){
        // Bay vòng cung từ tay nàng, lộn một vòng.
        x=p.from-distance+(p.at-p.from)*fly; y=198+(y-198)*fly+4*120*fly*(1-fly); rot=-2*Math.PI*fly
      }else if(p.from!==undefined){
        const b=(t-p.born-520)/1000
        if(b<.5) y+=34*Math.abs(Math.sin(b*9))*Math.exp(-b*7)
      }
      const lit=p.state==="passed"?0:1, beat=.5+.5*Math.sin(t*.0052+p.id)
      if(won>=0){
        if(p.spec.open){
          const u=Math.min(1,won/160)
          r=this.cells[p.spec.open]; w=p.spec.openW; grow=1+.22*Math.sin(Math.PI*u)*(1-u*.4)
          y=w*r.h/r.w*grow/2+3
          alpha=Math.max(0,Math.min(1,(1400-won)/300))
        }else{
          const u=Math.min(1,won/460), e=u*u*(3-2*u)
          const [gx,gy]=p.goal?.()??[30,150]
          x+=(gx-x)*e; y+=(gy-y)*e+4*60*u*(1-u); rot=p.kind==="slipper"?-14*u:2.4*e
          grow=p.kind==="slipper"?1:1-.62*e
          if(u>=1) continue
        }
      }
      const h=w*r.h/r.w*grow
      if(lit){
        show.glow(x,y,w*2.9,h*2.9,.6+.22*beat,.92)
        if(fly>=1 && won<0){ show.glow(x,y+h,w*.95,h*3.8,.3+.1*beat,.94); show.glow(x,3,w*2.2,36,.55,.92) }
      }
      show.batch.quad(r,x,y,w*grow,h,rot,9,alpha*(lit?1:.62))
      if(!lit) continue
      // Ánh lấp lánh: hai nét sáng bắt chéo, nở rồi tắt, mỗi lần một chỗ.
      if(flare) for(let i=0;i<4;i++){
        const q=(t/920+i*.25+p.id*.37)%1, n=Math.floor(t/920+i*.25+p.id*.37)*7+i*13, a=Math.sin(Math.PI*q)**2
        const px=x+w*.56*Math.sin(n*2.3), py=y+h*.52*Math.sin(n*1.7+1), s=(18+12*Math.sin(n))*a
        show.batch.quad(flare,px,py,s*2.1,2.6,0,7,a,.95)
        show.batch.quad(flare,px,py,s*2.1,2.6,Math.PI/2,7,a,.95)
      }
      if(spark && (fly<1 || (won>=0 && won<620))) for(let i=0;i<16;i++){
        const u=fly<1?((t/240+i/16)%1):won/620, a=i*2.4, v=fly<1?34*u:(60+((i*37)%70))*u
        show.batch.quad(spark,x+Math.cos(a)*v+(fly<1?(p.from-p.at)*.12*u:0),y+Math.sin(a)*v*.9+(fly<1?0:110*u-120*u*u),16*(1-u)+4,3,a,7,1-u,.9)
      }
    }
  }
  // trap: {id, roll, hidden, keys, size}, keys là số phím còn lại tới hết từ có bẫy.
  lurk(trap){
    this.due=trap
    const p=this.trap
    if(!p) return
    if(trap?.id===p.id){ p.keys=trap.keys; p.size=trap.size }
    else p.state="passed"
  }
  // Kẻ cướp đang thấy trong khung thì tự tay thả bẫy, không thì bẫy nằm sẵn ngoài mép phải.
  place(distance,chase,now=0,speed=0){
    this.traps=this.traps.filter(p=>p.at-distance>-this.left-p.w)
    const t=this.due
    if(!t || this.placed===t.id || this.trap) return
    const need=lead(t.keys,t.size), edge=this.reach+150, seen=!t.hidden && chase?.ready && chase.gap<this.reach-60
    if(need>(seen?chase.gap+speed*.4:edge+40)) return
    if(this.snared?.id!==t.id){
      const own=trapKit(this.site,t.hidden,this.cells), base=snares.filter(s=>this.cells[s.set] && this.cells[s.sprung] && this.cells[s.hidden])
      const all=own.length?own.map(s=>({...s,kit:true})):base.length?base:spare.filter(s=>this.cells[s.set] && this.cells[s.cover])
      const key=s=>s.sprung, fresh=all.filter(s=>key(s)!==this.last3), list=fresh.length?fresh:all
      this.snared={id:t.id,sort:list[Math.floor(t.roll*list.length)]}
    }
    const sort=this.snared.sort
    // Hắn vung tay hoặc nhấc chân trước, bẫy rời tay đúng lúc.
    if(seen && sort) chase.play(sort.by??"hurl",now)
    if(seen && need>chase.gap) return
    this.placed=t.id
    if(!sort) return
    this.last3=sort.sprung
    const r=this.cells[sort.set??sort.hidden], h=sort.w*r.h/r.w
    if(seen && sort.by && sort.by!=="hurl") this.puffs.push({m:sort.burst[0],x:chase.gap-50,stamp:sort.by==="stamp"})
    const at=distance+(seen?chase.gap:Math.max(edge,need))
    this.traps.push({id:t.id,hidden:t.hidden,keys:t.keys,size:t.size,sort,at,w:sort.w,h,state:"set",snap:Infinity,thrown:seen})
    // Chừa chỗ quanh bẫy cho dễ thấy.
    this.items=this.items.filter(p=>p.taken || p.high || Math.abs(p.at-at)>150 || p.at-distance<this.reach)
    return seen
  }
  drawTraps(show,distance){
    const t=show.now
    for(const p of this.traps){
      const x=p.at-distance, age=t-p.snap, on=age>=0, s=p.sort
      if(x>this.reach+p.w || x<-this.left-p.w) continue
      p.born??=t
      const fall=p.thrown?Math.min(1,(t-p.born)/380):1
      const at=(id,w,grow=1,lift=0,rot=0,alpha=1)=>{
        const r=this.cells[id], base=s.kit && this.cells[s.set??s.hidden]
        if(base) w*=r.w/base.w
        const h=w*r.h/r.w*grow
        show.batch.quad(r,x,h*((r.foot??1)-.5)+lift,w*(grow>1?1/Math.sqrt(grow):1),h,rot,9,alpha)
      }
      const pop=on?1+.55*Math.exp(-age/110)*Math.cos(age*.028):1
      if(p.hidden && !on){
        // Bẫy ẩn chỉ lộ một tia sáng nhỏ, thỉnh thoảng lóe lên.
        const wink=Math.max(0,Math.sin(t*.0042+p.id))**6
        at(s.cover??s.hidden,s.cover?150:p.w)
        show.glow(x+14,34,70,54,.1+.5*wink,.87)
        continue
      }
      if(!on) show.glow(x,p.h*.42,p.w*1.5,p.h*1.5,.3+.12*Math.sin(t*.006),.87)
      at(!on?s.set??s.hidden:age<110 && this.cells[s.set+"Go"]?s.set+"Go":s.sprung,p.w,on?pop:1,(s.by==="stamp"?-p.h:118)*(1-fall*fall),on || s.by==="stamp"?0:-2.4*(1-fall))
      if(p.hidden && s.cover) at(s.cover,150,1,0,.5*Math.min(1,age/160),Math.max(0,1-age/500))
    }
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
    f.age=(f.age??0)+ms
    const edge=this.reach+f.w, goal=hold+f.left*(70+110*Math.exp(-f.idle/1200)), x=f.at-distance
    if(f.wait){
      // Hắn đã chạy khuất thì vật tới từ mép phải như thường.
      if(!this.sees(-30)) f.wait=false
      else{
        const c=this.chase, {by}=f.sort
        if((goal<c.gap+60 || f.left<2) && !c.play(by,this.now??0) && !c.trick) f.wait=false
        if(f.wait && !(c.loosed && c.trick?.kind===by) && f.left>0){ f.at=distance+edge+120; return }
        f.wait=false
        f.at=distance+Math.max(hold,c.gap-(by==="hurl"?120:70))
        f.born=f.age; f.hand=by==="hurl"?190:0
        if(by!=="hurl") this.puffs.push({m:f.sort.puff??"grass",x:c.gap-60,stamp:by==="stamp"})
        return
      }
    }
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
  clear(from,to){
    const inside=p=>!p.taken && p.at>from && p.at<to
    const out=[...this.items,...(this.foe?[this.foe]:[])].filter(inside)
    this.items=this.items.filter(p=>!inside(p))
    this.traps=this.traps.filter(p=>!(p.at>from && p.at<to))
    this.gifts=this.gifts.filter(p=>!(p.at>from && p.at<to))
    if(this.foe && inside(this.foe)) this.foe=undefined
    return out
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
    if(p.kit) return this.poseKit(p,time)
    p.rot=p.spec?this.target.tilt*Math.sin(time*.004+p.phase):0
    // Mộc tinh bước lắc lư tới, tới nơi thì nhún tại chỗ chờ đánh.
    const walk=p.kind==="spirit"?.35+.65*Math.min(1,Math.max(0,(p.x-hold)/70)):0
    if(walk) p.rot=(p.act?.02:.075)*walk*Math.sin(time*.0078+p.phase)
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
    if(walk) p.cy+=(p.act?3:11)*walk*Math.abs(Math.sin(time*.0078+p.phase))
    if(p.act){
      const g=moves[p.kind], k=(p.k??=p.w/p.act[0].w)
      // Đứng trước mặt thì mộc tinh chỉ giơ vuốt ra rồi thu về.
      const i=walk && walk<.5?(time%900<520?3:0):Math.floor(time/g.ms+p.phase)%4, n=g.order[i]-1
      const r=p.act[i], a=p.act[0], [u,v]=g.head[n], [u0,v0]=g.head[0]
      p.r=r; p.w=r.w*k; p.h=r.h*k
      p.cx-=((u-r.w/2)-(u0-a.w/2))*k
      if(!g.feet) p.cy+=((v-r.h/2)-(v0-a.h/2))*k
    }
    if(p.wings){
      const n=Math.floor(time/115+p.phase)&1, [a,b]=p.wings, side=n?1:-1
      Object.assign(p,p.wings[n])
      p.cx+=side*(eyes[0][0]*a.w-eyes[1][0]*b.w)/2
      p.cy+=side*(eyes[0][1]*a.h-eyes[1][1]*b.h)/2
    }
    if(p.wings || p.kind==="moth" || (p.act && p.high)){
      // Sà dần xuống khi tới gần.
      const far=Math.min(1,Math.max(0,(p.x-320)/800))
      p.cy+=58*far*far*(3-2*far)+7*Math.sin(time*.006+p.phase)
      if(p.kind==="bee") p.cy+=9*Math.sin(time*.011+p.phase)
      else if(p.wings || p.kind==="crow") p.rot=.07*Math.sin(time*.0024+p.phase)
      else{
        // Bướm chao lượn, cánh khép mở.
        p.cy+=17*Math.sin(time*.0041+p.phase)
        p.rot=.13*Math.sin(time*.0053+p.phase)
        if(!p.act) p.flap=.84+.16*Math.sin(time*.031+p.phase)
      }
    }
    return p
  }
  // Mới rời tay thì bay vòng cung xuống đất; bị gọi lên thì mọc dần từ đất.
  poseKit(p,time){
    const s=p.kit, still=smooth((p.x-hold)/160), beat=time*.0085+p.phase, fresh=p.born===undefined?1:Math.min(1,(p.age-p.born)/380)
    p.cx=p.x; p.rot=0
    if(p.go){
      const i=Math.floor(time/s.ms+p.phase)%p.go.length, r=p.go[i]
      p.r=r; p.w=r.w*p.k; p.h=r.h*p.k
      p.cy=p.h/2+s.up[i]*p.k*1.3
      if(p.go.length===2) p.rot=.02*Math.sin(time*.021)
    }else if(s.move==="roll"){
      p.rot=(-p.at/(p.w*.5)+.1*Math.sin(beat)*(1-still))%(2*Math.PI)
      p.cy=p.h/2+Math.abs(Math.sin(beat*.8))*9
    }else if(s.move==="hover"){
      p.cy=168+14*Math.sin(beat*.6)
      p.rot=.09*Math.sin(beat*.43)
      if(s.flap) p.flap=.8+.2*Math.sin(beat*1.7)
    }else{
      const up=Math.abs(Math.sin(beat)), high=s.move==="flop"?58:s.move==="jump"?74:42
      p.cy=p.h/2+up*(high*(.45+.55*still))
      p.rot=s.move==="jump"?.1*Math.sin(beat):(s.move==="flop"?.55:.24)*Math.sin(beat*2)
    }
    if(fresh<1){
      if(p.hand){
        const u=fresh
        p.cy=p.hand+(p.cy-p.hand)*u+4*62*u*(1-u); p.rot+=(1-u)*3.2
      }else if(p.sort.by==="stamp"){ p.h*=.15+.85*smooth(fresh); p.cy=p.cy-p.r.h*p.k/2+p.h/2 }
      else{ p.cy+=70*Math.sin(Math.PI*fresh) }
    }
    const hurt=time-(p.hurt??-1e6), leap=(time-(p.lunge??-1e6))/300
    if(hurt<260){ const k=Math.exp(-hurt/80); p.cx+=26*k; p.rot-=.16*k*Math.cos(hurt*.03) }
    if(leap<1){ const k=Math.sin(Math.PI*leap); p.cx-=(p.x-25)*.8*k; p.cy+=(p.high?-70:34)*k; p.rot+=.3*k }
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
    // Cảnh thắng cần đường trống.
    if(this.bare) this.end=Math.max(this.end,distance+this.reach+240)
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
    this.drawTraps(show,distance)
    this.drawGifts(show,distance)
    // Con quái đứng trước cây cỏ.
    for(const p of [...this.items].reverse().concat(this.foe??[])){
      if(p.wait || p.at-distance>this.reach+p.w) continue
      this.pose(p,distance,show.now)
      if(p.knot) this.hang(show,p,distance)
      // Từ đỏ và vật của nó cùng một màu.
      if(p===this.foe && p.gone===undefined) show.glow(p.cx,p.cy,p.w*1.75+30,p.h*1.75+30,.42+.12*Math.sin(show.now*.007),.3)
      if(p.spec) show.drawTarget(p.cx,p.cy,p.big,show.now*.004+p.phase,1,p.w,p.rot)
      else if(sways[p.kind]) show.batch.bend(p.r,p.cx,p.cy,p.w,p.h,sways[p.kind]*p.h*(wind(show.now,p.at)+this.brush(p,show.now)),p.kind==="vine")
      else show.batch.quad(p.r,p.cx,p.cy,p.w*(p.flap??1),p.h,p.rot,9,1)
    }
  }
}
