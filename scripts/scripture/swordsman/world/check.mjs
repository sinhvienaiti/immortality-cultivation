import assert from "node:assert/strict"
import {pathToFileURL} from "node:url"
import {Show} from "../../../../src/scripture/swordsman/vfx/show.js"
import {Scroll} from "../../../../src/scripture/swordsman/world/scroll.js"
import {forestLayers} from "../../../../src/scripture/swordsman/world/layers.js"
import {Props} from "../../../../src/scripture/swordsman/world/props.js"
import {Cut} from "../../../../src/scripture/swordsman/world/cut.js"
import {Burst,materials} from "../../../../src/scripture/swordsman/world/burst.js"

const r={x:0,y:0,w:80,h:100}
const cells=Object.fromEntries(["ink","wind","silk","spark","ember","dust","flare","big","lamp","crack",
  ...Array.from({length:8},(_,i)=>"fire"+i),...Object.keys(materials),
  ...Object.values(materials).flatMap(m=>m.images.split(" ").map(v=>v.split(":")[0]))].map((id,x)=>[id,{...r,x}]))
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+" != "+b)
export function layers(){
  const s=new Scroll(null,cells)
  s.travel(100)
  assert.deepEqual(forestLayers.map(l=>l.rate),[0,.1,.28,.45,.75,1,1.5])
  for(const l of forestLayers) close(s.phase(l),100*l.rate/1550)
  s.travel(1550*1000-100)
  for(const l of forestLayers) close(s.phase(l),0)
}
export function timing(){
  const props=new Props(cells), plan={kind:"cut",lane:"high",eta:200}
  const p=props.aim([120,186],false,4,plan,700,0)
  assert.equal(p.lane,"high")
  close(props.pose(p,140,200).x,120)
  const x=props.pose(p,70,100).x
  props.aim([120,186],false,4,{...plan,eta:90},700,70)
  close(props.pose(p,70,100).x,x)
  close(props.pose(p,133,190).x,120)
  for(const eta of [1,2000]){
    props.aim([120,186],false,4,{...plan,eta},700,80)
    for(let i=80;i<160;i++){
      const d=props.pose(p,i,100).x-props.pose(p,i+1,100).x
      assert.ok(d>=.75-1e-7 && d<=1.25+1e-7)
    }
  }
  props.reserve({start:100,contact:110,x:120},700,80)
  assert.equal(props.aim([84,43],false,1,{...plan,lane:"low"},700,80).big,true)
  props.travel(200)
  const grass=props.make("grass","low",false,0,0,200)
  assert.ok(props.pose(grass,240,10).rot>1)
  close(props.pose(grass,240,10).cy,Math.cos(grass.rot)*grass.h/2)
}
export function cuts(){
  const c=new Cut(), body={x:100,y:170,rot:.32,r,w:88,h:123}
  const hit=c.split(body,106,154,.73,.7,0,0)
  close(hit[0],106);close(hit[1],154)
  const area=p=>Math.abs(p.poly.reduce((sum,v,i)=>{
    const prev=p.poly.at(i-1)
    return sum+prev[0]*v[1]-prev[1]*v[0]
  },0)/2)
  const total=()=>c.pieces.reduce((n,p)=>n+area(p),0)
  close(total(),88*123)
  assert.ok(!c.split(body,100,900,0,1,0,0))
  const view={now:117,batch:{quad(){},polygon(){}},cells}
  c.draw(view,53)
  const p=c.pieces[1]
  assert.ok(c.recut(p.x,p.y,-.7,117,53))
  close(total(),88*123)
  assert.equal(c.pieces.length,3)
  const q=c.pieces[0]
  view.now=1000*(q.land+q.bounce/2); c.draw(view,100)
  assert.ok(!q.rest)
  view.now+=1000;c.draw(view,100)
  assert.ok(q.rest)
  const xx=q.x, yy=q.y
  view.now+=500;c.draw(view,240)
  close(xx-q.x,140);close(q.y,yy)
  for(let i=0;i<20;i++) c.split(body,100,170,i,i,1000,500)
  assert.equal(c.pieces.length,24)
}
export function recipes(){
  for(const kind of Object.keys(materials)){
    const empty=new Burst({},0)
    empty.hit(kind,0,0,0,100,0,0)
    assert.equal(empty.write,0)
    const b=new Burst(cells,14)
    b.hit(kind,0,0,.4,820,0,0)
    assert.ok(b.write>0)
    if(kind==="grass"){
      const leaves=b.pool.filter(p=>p.name==="leaf")
      assert.ok(leaves.length>=14 && leaves.length<=22 && leaves.every(p=>p.vy>0))
    }
  }
}
function replay(hz,bench){
  const show=new Show(null,null,{cells,world:{seed:392}})
  const gap=12000/130, samples=[],times=[]
  show.run(1044,"sprint")
  const frame=time=>{
    const dt=time-show.now
    show.travel(dt*1.044)
    show.step(dt)
    show.back(false)
    show.front(false)
  }
  for(let i=0;i<(bench?320:30);i++){
    const start=performance.now()
    const big=i%5===4
    const kind=Object.keys(materials)[i%8], lane=i%2?"high":"low", y=i%2?185:54
    show.aim([125,y],big,5-i%5,{kind,lane,eta:gap})
    const end=gap*(i+1)
    while(show.now+1000/hz<end-1e-7) frame(show.now+1000/hz)
    frame(end)
    const blow={big,gap,angle:-34,contact:12,hit:[125,y],
      path:[{t:0,tip:[84,220],grip:[24,100]},{t:12,tip:[125,y],grip:[25,108]}]}
    if(i===8) show.fall()
    if(i===9) show.leap(blow)
    else show.strike(blow)
    if(i>60) times.push((performance.now()-start)/Math.ceil(gap*hz/1000))
    if(!bench) samples.push([show.cut.pieces.map(p=>[p.x,p.y,p.rot]),show.burst.seed,show.received,show.sent,show.burst.write])
    assert.ok(show.cut.pieces.length<=24)
  }
  frame(show.now+3000)
  assert.equal(show.sent,show.received)
  assert.equal(show.burst.marks.length,2)
  if(bench) return times.sort((a,b)=>a-b)[Math.floor(times.length*.95)]
  return JSON.stringify(samples,(_,v)=>typeof v==="number"?+v.toFixed(5):v)
}
export function deterministic(){
  const ref=replay(30)
  for(const hz of [60,240]) assert.equal(replay(hz),ref)
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  layers();timing();cuts();recipes();deterministic()
  console.log("130 WPM CPU ms/frame, p95 per key interval without GL",replay(120,true))
}
