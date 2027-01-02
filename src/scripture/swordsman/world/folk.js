// Người hai bên đường: làm việc, đi lại, giật mình khi kẻ cướp lướt qua, cười khi kiếm khách ngã.
// Họ đứng ở mép trong của đường, sau lưng hai người chạy, và tối hơn một bậc.
import { folkKit } from "./things.js"
const size=.72

export class Folk {
  constructor(cells,seed=1){
    this.cells=cells
    this.seed=(seed^0x3c6ef3)>>>0
    this.crowd=[]
    this.end=0
    this.bag=[]
    this.recent=[]
    this.reach=860
    this.left=800
  }
  rand(){
    this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0
    return this.seed/4294967296
  }
  settle(place,distance=0){
    this.kit=folkKit(place,this.cells)
    this.crowd=[]; this.bag=[]; this.recent=[]
    // Khung đầu tiên đã có người, trừ chỗ kiếm khách đứng.
    this.end=distance-this.left
  }
  // Rút từng người trong túi, hết túi mới lặp lại, và không ai gặp lại ngay.
  next(){
    if(!this.bag.length) this.bag=this.kit.who.map(p=>[this.rand(),p]).sort((a,b)=>a[0]-b[0]).map(a=>a[1])
    const i=Math.max(0,this.bag.findIndex(p=>!this.recent.includes(p.id))), who=this.bag.splice(i,1)[0]
    this.recent.push(who.id)
    if(this.recent.length>Math.min(4,this.kit.who.length-2)) this.recent.shift()
    return who
  }
  add(at){
    const who=this.next()
    this.crowd.push({who,at,from:at,k:(who.k??size)*(.97+.06*this.rand()),phase:this.rand()*4,
      flip:!who.v && this.rand()<.4,mood:0,until:0,since:0,hop:-1e6})
  }
  travel(distance){
    if(!this.kit) return
    const [near,far]=this.kit.every
    while(this.end-distance<this.reach+260){
      this.add(this.end)
      // Đôi khi hai người đứng gần nhau.
      if(this.rand()<.3) this.add(this.end+=125+45*this.rand())
      this.end+=near+(far-near)*this.rand()
    }
    this.crowd=this.crowd.filter(p=>p.at-distance>-this.left-500 && p.at-distance<this.reach+900)
  }
  // Kiếm khách ngã: ai thấy thì cười và chỉ.
  laugh(now,distance){
    for(const p of this.crowd){
      const x=p.at-distance
      if(x<-this.left || x>this.reach || this.rand()<.25) continue
      if(p.who.v || p.who.scared){ p.hop=now; continue }
      p.since=now+220*this.rand(); p.until=p.since+1500; p.mood=6; p.turn=x>0
    }
  }
  step(distance,ms,now,thief,hero=0){
    if(!this.kit) return
    this.travel(distance)
    for(const p of this.crowd){
      const x=p.at-distance
      if(p.who.v){
        // Người đi khựng lại một nhịp khi bị làm giật mình.
        if(now-p.hop>420) p.at+=p.who.v*ms/1000
      }
      if(!p.spooked && thief!==undefined && x-thief<210 && x-thief>-70){
        p.spooked=true; p.hop=now
        if(!p.who.v){ p.mood=5; p.since=now; p.until=now+(p.who.scared?1500:950); p.turn=false }
      }
      if(p.mood && now>=p.until){
        // Kiếm khách đuổi tới: nhiều người chỉ đường cho chàng.
        const show=p.mood===5 && !p.who.scared && x-hero<620 && x-hero>-160 && this.rand()<.6
        p.mood=show?6:0
        if(show){ p.since=now; p.until=now+900; p.turn=false }
      }
    }
  }
  draw(show,distance){
    if(!this.kit) return
    const now=show.now
    for(const p of this.crowd){
      const x=p.at-distance, {who,k}=p
      if(x<-this.left-260 || x>this.reach+260) continue
      const on=p.mood && now>=p.since, age=now-p.since
      const n=who.v?1+Math.floor(Math.abs(p.at-p.from)/who.step+p.phase)%6:
        on?(who.scared?5+Math.floor(age/110)%2:p.mood===5?who.fright??5:6):1+Math.floor(now/who.ms+p.phase)%4
      const r=this.cells[who.id+n]
      if(!r) continue
      const first=this.cells[who.id+1], flip=on && !who.scared?p.turn:p.flip, side=flip?-1:1
      const hop=(now-p.hop)/300, jump=hop<1?17*Math.sin(Math.PI*hop):0
      const jolly=on && p.mood===6?5*Math.abs(Math.sin(age*.013)):0
      const stride=who.v?2.5*Math.abs(Math.sin(Math.abs(p.at-p.from)/who.step*Math.PI/3)):0
      const h=r.h*k*(1+.011*Math.sin(now*.0026+p.phase*3)), y=5+(r.up??0)*k+h/2+jump+jolly+stride
      // Bếp, đe, bàn vẫn ở nguyên chỗ khi người quay đi.
      if(on && who.keep){
        const [u0,v0,u1,v1]=who.keep, W=first.w*k, H=first.h*k, dx=p.flip?-1:1
        const px=u=>dx*((u-.5)*W+(first.dx??0)*k), py=v=>(1-v)*H
        show.batch.polygon({r:first,x,y:5,rot:0,tone:9.03,poly:[[px(u0),py(v0),u0,v0,0],[px(u1),py(v0),u1,v0,0],[px(u1),py(v1),u1,v1,0],[px(u0),py(v1),u0,v1,0]]},0,1)
      }
      show.batch.quad(r,x+side*((who.v?r.top:r.dx)??0)*k,y,side*r.w*k,h,0,9.03)
    }
  }
}
