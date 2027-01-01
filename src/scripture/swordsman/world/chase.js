// Kẻ bắt cóc vác mỹ nhân chạy phía trước. Gõ nhanh hơn nhịp thường thì áp sát,
// chậm lại hoặc dừng thì hắn chạy khuất. Bị áp sát hắn ngoái lại, toát mồ hôi rồi vọt đi.
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const stride=84 // một hình chạy ứng với bấy nhiêu đất
export const nearest=430, farthest=1700, tall=238

export class Chase {
  constructor(cells,seed=1){
    this.seed=(seed^0x51f15e)>>>0
    // Hình thứ sáu trùng dáng hình thứ ba.
    this.run=[1,2,3,4,5,3].map(i=>cells["thief"+i])
    this.look=[1,2,3,4,5,3].map(i=>cells["thiefLook"+i])
    this.ready=this.run.every(Boolean)
    this.gap=1000
    this.reach=860
    this.usual=0   // tốc độ thường ngày của người gõ
    this.time=0
    this.close=true // đang để người chơi đuổi sát
    this.left=6000
    this.seen=0
    this.looking=false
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
  draw(show,distance){
    if(!this.ready || this.gap-tall>this.reach) return
    const d=distance+this.gap, i=((Math.floor(d/stride)%6)+6)%6
    const r=this.looking && this.look[i] || this.run[i]
    const k=tall/(r===this.look[i]?this.look:this.run)[0].h, h=r.h*k, air=i%3===2
    const foot=r.foot??1, y=(air?17:0)+h*(foot-.5)
    show.glow(this.gap,2,r.w*k*.8,26,air?.1:.16)
    show.batch.quad(r,this.gap,y,r.w*k,h,0,9,1)
  }
}
