// Kẻ bắt cóc vác mỹ nhân chạy phía trước. Gõ nhanh hơn nhịp thường thì áp sát,
// chậm lại hoặc dừng thì hắn chạy khuất. Bị áp sát hắn ngoái lại, toát mồ hôi rồi vọt đi.
import { stepAt } from "../pace.js"
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
// Lệch giữa người hắn và giữa tranh, để thân không lắc ngang khi đổi hình.
const sway=[8,-2,-7,3,-2,-7]
export const nearest=430, farthest=1700, tall=238

export class Chase {
  constructor(cells,seed=1){
    this.seed=(seed^0x51f15e)>>>0
    // Hình thứ sáu trùng dáng hình thứ ba.
    this.run=[1,2,3,4,5,3].map(i=>cells["thief"+i])
    this.look=[1,2,3,4,5,3].map(i=>cells["thiefLook"+i])
    this.cells=cells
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
  // Chân bước theo đất đã qua; chạy nhanh thì guồng chân nhanh.
  stride(at){
    const moved=at-(this.at??at)
    this.at=at
    if(moved>0 && moved<400) this.steps+=moved/stepAt(this.speed??0)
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
  step(ms,speed,now=0){
    if(ms<=0) return
    const s=ms/1000
    this.speed=speed
    if(this.flee || this.end){
      this.looking=this.lag<380 || now<(this.panic??-1)
      return
    }
    if(this.metres!==undefined){
      // Trang gõ giữ số mét thật, ở đây chỉ đặt hắn đúng chỗ. Người dừng thì hắn chạy khuất.
      this.away=Math.max(0,Math.min(1300,(this.away??0)+(speed>0?-900:420)*s))
      const goal=nearest+(this.metres-5)*23+this.away
      this.gap+=(goal-this.gap)*(1-Math.exp(-3*s))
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
    const r=still || this.looking && this.look[i] || this.run[i]
    const k=still?tall*1.04/(this.cells.thiefPant1??still).h:tall/(r===this.look[i]?this.look:this.run)[0].h, air=!still && i%3===2, foot=r.foot??1
    // Đỉnh đầu lên xuống một đường liền: chân trụ nhún, chân bay thì rời đất.
    const top=236+4*Math.cos(2*Math.PI*(this.steps%1-5/6)), stand=r.h*k*foot
    const h=still || air?r.h*k:r.h*k*Math.min(1.06,Math.max(.94,top/stand)), y=(air?Math.max(3,top-stand):0)+h*(foot-.5)
    show.glow(this.gap,2,r.w*k*.8,26,air?.13:.16)
    show.batch.quad(r,this.gap+(r===this.look[i]?sway[i]*k:0),y,r.w*k,h,0,9,1)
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
