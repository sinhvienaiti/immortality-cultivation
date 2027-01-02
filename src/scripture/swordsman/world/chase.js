// Kẻ bắt cóc vác mỹ nhân chạy phía trước. Gõ nhanh hơn nhịp thường thì áp sát,
// chậm lại hoặc dừng thì hắn chạy khuất. Bị áp sát hắn ngoái lại, toát mồ hôi rồi vọt đi.
import { stepAt } from "../pace.js"
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
// Lệch giữa người hắn và giữa tranh, để thân không lắc ngang khi đổi hình.
const sway=[8,-2,-7,3,-2,-7]
const swayLaugh=[10,7,9,10,8,9], swayToss=[0,-4,-14,9,15,-14]
export const nearest=430, farthest=1700, tall=238

export class Chase {
  constructor(cells,seed=1){
    this.seed=(seed^0x51f15e)>>>0
    // Hình thứ sáu trùng dáng hình thứ ba.
    this.run=[1,2,3,4,5,3].map(i=>cells["thief"+i])
    this.look=[1,2,3,4,5,3].map(i=>cells["thiefLook"+i])
    this.laugh=[1,2,3,4,5,3].map(i=>cells["thiefLaugh"+i])
    this.toss=[1,2,3,4,5,3].map(i=>cells["thiefToss"+i])
    this.cells=cells
    this.learn()
    this.own=0           // tốc độ của chính hắn trên đường
    this.jeer=-Infinity  // cười tới lúc nào
    this.hit=-Infinity   // lúc bị chiếc hài ném trúng
    this.peek=-Infinity  // ló mặt ra tới lúc nào
    this.peeked=false
    this.throwing=0      // 0 không, 1 chờ đúng nhịp chân, 2 đang ném
    this.flee=false      // người chơi là kẻ cướp: hắn đứng ở gốc toạ độ
    this.trip=-Infinity  // lúc vấp gần nhất
    this.ready=this.run.every(Boolean)
    this.gap=1000
    this.reach=860
    this.usual=0   // tốc độ thường ngày của người gõ
    this.time=0
    this.close=true // đang để người chơi đuổi sát
    this.left=6000
    this.seen=0
    this.looking=false
    this.steps=0
  }
  // Ném, đá, giậm: các hình này nằm ở trang riêng của từng màn, tải sau.
  learn(){
    const c=this.cells, all=(id,n)=>{ const a=Array.from({length:n},(_,i)=>c[id+(i+1)]); return a.every(Boolean)?a:undefined }
    this.tricks={hurl:all("thiefHurl",5),kick:all("thiefKick",3),stamp:all("thiefStamp",2)}
    this.trick=undefined
  }
  // Hắn ra tay cản đường. Trả lời có làm được không; `loosed` là lúc vật rời tay hoặc chân.
  play(kind,now){
    if(this.trick) return this.trick.kind===kind
    if(!this.tricks[kind] || this.throwing===2 || this.flee || this.end || now-this.hit<700) return false
    this.trick={kind,at:now,from:kind==="hurl"?undefined:now}
    this.throwing=0
    return true
  }
  get loosed(){ return !!this.trick?.loosed }
  // Ném theo nhịp chân chạy. Đá và giậm thì nhảy lên rồi mới ra đòn.
  trickFrame(i,now){
    const a=this.trick, set=this.tricks[a.kind]
    if(a.kind==="hurl"){
      const beat=Math.floor(this.steps*3)
      // Đứng yên thì không chờ nhịp chân.
      if(a.cast===undefined && (i%3===0 || now-a.at>260)){ a.cast=beat; a.from=now }
      if(a.cast===undefined) return
      const n=Math.max(beat-a.cast,Math.floor((now-a.from)/170))
      a.loosed=n>=2
      if(n>4){ this.trick=undefined; return }
      return {r:set[n],lift:n===2||n===3?5:0,lean:0}
    }
    const t=now-a.from
    if(a.kind==="kick"){
      a.loosed=t>=150
      if(t>=480){ this.trick=undefined; return }
      return {r:set[t<150?0:t<330?1:2],lift:t<330?30*Math.sin(Math.PI*t/330):0,lean:t>=150 && t<330?-16:0}
    }
    a.loosed=t>=210
    if(t>=520){ this.trick=undefined; return }
    return {r:set[t<210?0:1],lift:t<210?52*Math.sin(Math.PI*t/210):0,lean:0}
  }
  // Chân bước theo đất đã qua; chạy nhanh thì guồng chân nhanh.
  stride(at){
    const moved=at-(this.at??at)
    this.at=at
    if(moved>0 && moved<400) this.steps+=moved/stepAt(this.metres===undefined || this.flee || this.end?this.speed??0:this.own)
    return Math.floor(this.steps*3)%6
  }
  rand(){
    this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0
    return this.seed/4294967296
  }
  turn(close){
    this.close=close
    this.seen=0
    this.left=close?5000+3000*this.rand():5000+6000*this.rand()
  }
  // Cười người vừa ngã.
  mock(now,ms=1500){ this.jeer=now+ms }
  // Mỹ nhân ném quà: trả lời có đang ném không, `released` là lúc món quà rời tay.
  throw(){ if(!this.throwing && !this.trick && this.toss.every(Boolean)) this.throwing=1; return this.throwing>0 }
  struck(now){ this.hit=now; this.throwing=0; this.trick=undefined; this.jeer=-Infinity }
  step(ms,speed,now=0,moved=speed*ms/1000){
    if(ms<=0) return
    const s=ms/1000
    this.speed=speed
    if(this.flee || this.end){
      this.looking=this.lag<380 || now<(this.panic??-1)
      return
    }
    if(this.metres!==undefined){
      // Trang gõ giữ số mét thật, ở đây hắn tự chạy tới đúng chỗ. Người ngã hay dừng thì hắn cứ chạy tiếp.
      let goal=nearest+(this.metres-5)*23
      const seen=this.gap<this.reach+tall
      if(speed>200) this.usual+=(speed-this.usual)*(1-Math.exp(-ms/4000))
      // Đang bỏ xa thì thỉnh thoảng hắn chạy chậm lại cho thấy mặt, cười một trận rồi vọt đi.
      if(goal>this.reach-60 && speed>200){
        this.left-=ms
        if(this.left<=0){ this.peek=now+4200; this.left=11000+7000*this.rand() }
        if(now<this.peek){
          goal=this.reach-250
          if(this.gap<this.reach-120 && !this.peeked){ this.peeked=true; this.mock(now,1900) }
        }else this.peeked=false
      }
      const cruise=clamp(this.usual,380,720), pull=2.2*(goal-this.gap)
      const want=now-this.hit<520?speed*.35:speed<60?cruise:speed+clamp(pull,seen?-.75*speed:-1500,700)
      this.own+=(want-this.own)*(1-Math.exp(-ms/(speed<60?260:180)))
      if(!seen && pull<0 && speed>=60) this.own=Math.min(this.own,want)
      if(seen) this.own=Math.max(0,this.own)
      // Người bị hất lùi thì hắn vẫn ở nguyên chỗ trên đường.
      this.gap=clamp(this.gap+this.own*s-moved,nearest-40,farthest)
      if(this.gap===farthest) this.own=Math.min(this.own,speed)
      if(this.gap<this.reach*.72 || now<(this.panic??-1)) this.looking=true
      else if(this.gap>this.reach*.72+90) this.looking=false
      return
    }
    if(speed>0){
      this.time+=ms
      if(!this.fast) this.usual+=(speed-this.usual)*(1-Math.exp(-ms/Math.min(12000,1500+this.time)))
      this.left-=ms
      if(this.left<=0) this.turn(!this.close)
    }
    const near=clamp(this.reach*.62,nearest,560), goal=this.close || this.fast?near:this.reach+560
    const pull=(goal-this.gap)*(1-Math.exp(-.7*s))
    // Người dừng lại thì hắn không chờ.
    const drift=speed>0?(this.usual-speed)*.35:Math.max(260,this.usual*.6)
    this.gap=clamp(this.gap+(speed>0?pull:0)+drift*s,nearest,farthest)
    if(this.gap<near+110) this.looking=true
    else if(this.gap>near+230) this.looking=false
    if(this.looking && speed>0){
      this.seen+=ms
      if(this.close && !this.fast && this.seen>2600) this.turn(false)
    }
  }
  // Vấp, ghì lại, rồi đứng thở cho tới khi gõ đúng trở lại.
  stand(now){
    const c=this.cells, t=now-this.trip, pant=c["thiefPant"+(1+Math.floor(now/420)%2)]
    return t<240?c.thiefTrip:t<560?c.thiefSkid:this.speed<25?pant:undefined
  }
  draw(show,distance){
    if(this.end) return this.finale(show)
    if(this.flee) this.gap=0
    const i=this.stride(distance+this.gap)
    if(!this.ready || this.gap-tall>this.reach) return
    const still=this.flee && this.stand(show.now)
    const now=show.now, hurt=!this.flee && now-this.hit<520 && this.cells[now-this.hit<300?"thiefTrip":"thiefSkid"]
    // Cú ném bắt đầu ở đầu một bước chân, kéo dài hai bước.
    const beat=Math.floor(this.steps*3)
    if(this.throwing===1 && i%3===0){ this.throwing=2; this.cast=beat }
    else if(this.throwing===2 && beat-this.cast>5) this.throwing=0
    const arm=beat-this.cast
    const act=this.trick && !hurt && !still?this.trickFrame(i,now):undefined
    if(act){
      const {r,lift,lean}=act, k=tall*1.01/(this.tricks.hurl??this.tricks.kick??[r])[0].h, h=r.h*k
      show.glow(this.gap,2,r.w*k*.8,26,.16)
      show.batch.quad(r,this.gap+lean,lift+h*((r.foot??1)-.5),r.w*k,h,0,9,1)
      return
    }
    const set=this.throwing===2?this.toss:!this.flee && now<this.jeer && this.laugh[i]?this.laugh:this.looking && this.look[i]?this.look:this.run
    this.released=this.throwing===2 && arm>=2
    const at=set===this.toss?arm:i, pose=still || hurt, r=pose || set[at]
    const k=pose?tall*1.04/(this.cells.thiefPant1??pose).h:tall/set[0].h, air=!pose && i%3===2, foot=r.foot??1
    // Đỉnh đầu lên xuống một đường liền: chân trụ nhún, chân bay thì rời đất.
    const top=236+4*Math.cos(2*Math.PI*(this.steps%1-5/6)), stand=r.h*k*foot
    const h=pose || air?r.h*k:r.h*k*Math.min(1.06,Math.max(.94,top/stand)), y=(air?Math.max(3,top-stand):0)+h*(foot-.5)
    show.glow(this.gap,2,r.w*k*.8,26,air?.13:.16)
    const aside=set===this.look?sway[i]*k:set===this.laugh?swayLaugh[i]:set===this.toss?swayToss[at]:0
    show.batch.quad(r,this.gap+(pose?0:aside),y,r.w*k,h,0,9,1)
  }
  // Cảnh kết: kiếm khách giành lại mỹ nhân, bế bổng và cười vang, kẻ cướp văng ra ngồi xoay mắt.
  finale(show){
    const {hero,tall:height,at}=this.end, c=this.cells, t=show.now-at, put=(r,x,lift,k,rot=0)=>{
      if(!r) return
      const h=r.h*k
      show.glow(x,2,r.w*k*.8,26,.16)
      show.batch.quad(r,x,lift+h*((r.foot??1)-.5),r.w*k,h,rot,9,1)
    }
    if(t<0){
      const i=this.stride(show.distance+this.gap), r=this.look[i]||this.run[i], k=tall/(this.look[0]??this.run[0]).h
      put(this.flee && c.thiefSkid || r,this.gap,0,k)
      return
    }
    const u=Math.min(1,t/430), x=this.gap+(hero+345-this.gap)*(1-(1-u)*(1-u))
    put(c.thiefDown??this.run[2],x,4*95*u*(1-u)+6*Math.abs(Math.sin(t*.006))*(u<1?0:1),tall*.8/(c.thiefDown??this.run[2]).h,u<1?-.5*Math.sin(Math.PI*u):.04*Math.sin(t*.006))
    const i=t<330?1:t<800?2:t<2700?3+Math.floor((t-800)/190)%2:5, r=c["win"+i]
    const laugh=i===3 || i===4?7*Math.abs(Math.sin((t-800)*.0165)):0, pop=1+.07*Math.exp(-t/130)
    if(r) put(r,hero,laugh,height/c.win2.h*pop)
    if(t<260) show.glow(hero+90,height*.5,height*2.1*(1+t/260),height*1.7,.9*(1-t/260),.85)
  }
}
