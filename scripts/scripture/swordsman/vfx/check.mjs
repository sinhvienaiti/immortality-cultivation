import assert from "node:assert/strict"
import { readFileSync, existsSync } from "node:fs"
import { pathToFileURL } from "node:url"
import { Show } from "../../../../src/scripture/swordsman/vfx/show.js"
import { Frames } from "../../../../src/scripture/swordsman/frames.js"
import { defaultTarget } from "../../../../src/scripture/swordsman/vfx/target.js"
import { dest } from "./pack.mjs"

const atlas=name=>JSON.parse(readFileSync(new URL(name+".json",dest),"utf8"))
export const hasArt=name=>existsSync(new URL(name+".json",dest))
// Dữ liệu đo hình học dùng được cả khi chưa gói tranh.
const names=["ink","wind","silk","spark","ember","dust","flare","jar",
  ...defaultTarget.chips,defaultTarget.small.cell,defaultTarget.large.cell,
  ...Array.from({length:8},(_,i)=>"fire"+i)]
const fixture={cells:Object.fromEntries(names.map((name,x)=>[name,{x,y:0,w:2,h:2,lip:.04,center:.4}]))}
const create=(target=defaultTarget,map=fixture)=>new Show(null,null,{...map,target})
const blow=(big=false,gap=100)=>({
  path:[{t:0,grip:[0,100],tip:[0,200]},{t:16,grip:[0,100],tip:[100,100]},
    {t:48,grip:[0,100],tip:[80,40]}],
  contact:16,hit:[100,100],angle:-90,big,gap
})
function motion(){
  const s=create(),b=s.batch
  s.aim([100,100],false,4)
  s.strike(blow())
  s.aim([125,130],true,1)
  const sweep=s.slashes[0],p=sweep.samples
  for(let i=5;i<sweep.n*5;i+=5) assert.ok(p[i]-p[i-5]<=1000/240)
  let x=0,y=200,item=s.targets[1].x
  for(let i=0;i<240;i++){
    s.step(.25)
    b.reset()
    sweep.paint(b,s.now,1)
    const k=(b.count-2)*12,tx=b.data[k],ty=b.data[k+1]
    const theta=Math.PI/2*Math.max(0,1-s.now/16)
    assert.equal(tx,b.data[k+12])
    assert.equal(ty,b.data[k+13])
    assert.ok(Math.abs(Math.atan2(ty-100,tx)-theta)<.0001,"head precedes sword")
    assert.ok(Math.hypot(tx-x,ty-y)<3,"tip jump")
    assert.ok(Math.abs(item-s.targets[0].x)<2,"item jump")
    x=tx;y=ty;item=s.targets[0].x
  }
  assert.equal(item,125)
  assert.equal(s.targets[0].y,130)
  s.step(159);b.reset();sweep.paint(b,s.now,15);assert.ok(b.used>0)
  s.step(1);b.reset();sweep.paint(b,s.now,15);assert.equal(b.used,0)
  s.miss();s.rest(true);s.step(750);assert.equal(s.received,1)
  s.rest(false);s.strike(blow(true));s.step(16);assert.equal(s.hold,35)
  s.step(0);assert.equal(s.hold,0)
  s.step(1050);assert.equal(s.received,5)
  const stab=blow()
  stab.path=[{t:0,tip:[60,100],grip:[-40,100]},{t:16,tip:[100,100],grip:[0,100]}]
  s.strike(stab);s.step(12)
  assert.ok(s.slashes[2].thrust)
  b.reset();s.slashes[2].paint(b,s.now,15)
  assert.ok(b.used>0)
}
function draw(s){
  s.back(true)
  const b=s.batch
  finite(b,s.now)
  s.front(true)
  finite(b,s.now)
  assert.ok(s.lights<=8 && s.particles<=160 && s.halves.length===3)
  assert.ok(b.used<=b.indices.length)
}
function finite(b,t){
  for(let i=0;i<b.count*12;i++) if(!Number.isFinite(b.data[i]))
    throw Error([t,i,...b.data.slice(i-i%12,i-i%12+12)].join(" "))
}
function run(wpm,hz,target){
  const s=create(target),gap=12000/wpm,dt=1000/hz
  let expected=0,peak=0,lights=0,wait=0
  const snapshots=[]
  for(let i=0;i<32;i++){
    const big=i%5===4
    s.energy(i/32,1+i%3)
    s.strike(blow(big,gap))
    expected+=big && target?4:1
    s.aim([100,100],i%5===3,5-i%5)
    for(let frame=1;;frame++){
      const stop=i*gap+Math.min(frame*dt,gap)
      s.step(stop-s.now)
      draw(s)
      lights=Math.max(lights,s.lights);peak=Math.max(peak,s.particles);wait=Math.max(wait,s.write-s.read)
      if(frame*dt>=gap) break
    }
    const b=s.batch
    snapshots.push(Buffer.from(b.data.buffer.slice(0,b.count*48)))
  }
  s.step(3000)
  assert.equal(s.sent,expected)
  assert.equal(s.received,expected)
  assert.equal(s.lights,0)
  assert.equal(s.write,s.read)
  return {snapshots,peak,lights,wait}
}
export function host(){
  const actor=new Frames(atlas("frames")),s=create(defaultTarget,hasArt("vfx")?atlas("vfx"):fixture)
  actor.attach(s)
  for(let j=0;j<12;j++){
    actor.word(4-j%4)
    actor.key(j%4===3)
    for(let i=0;i<7;i++){
      actor.advance(1000/60)
      draw(s)
      assert.equal(actor.show,s)
    }
  }
  s.step(2000)
  assert.equal(s.received,21)
}
// Đọc mũi từ chính tứ giác cuối của Frames.draw, kể cả khi hình trước
// còn lưu bóng. Không lấy đường nội suy của VFX làm đáp án.
function drawnTip(actor){
  const v=actor.draw().at(-1).vertices, i=v.length-36
  const {tip,w,h}=actor.m.atlas.cells[actor.m.pose()]
  return [0,1].map(j=>v[i+j]+(v[i+j+6]-v[i+j])*tip[0]/w+(v[i+j+12]-v[i+j])*tip[1]/h)
}
function edge(batch){
  const points=[]
  for(let i=0;i<batch.count*12;i+=24){
    const a=batch.data
    if(a[i+8]!==1) continue
    const middle=a[i+11]*.5
    points.push([a[i]+(a[i+12]-a[i])*middle,a[i+1]+(a[i+13]-a[i+1])*middle])
  }
  assert.ok(points.length>2)
  return points
}
function bend(points){
  let worst=0
  for(let i=2;i<points.length;i++){
    const [a,b]=points[i-2],[x,y]=points[i-1],[c,d]=points[i]
    const cross=(x-a)*(d-y)-(y-b)*(c-x), dot=(x-a)*(c-x)+(y-b)*(d-y)
    worst=Math.max(worst,Math.abs(Math.atan2(cross,dot))*180/Math.PI)
  }
  return worst
}
export function geometry(){
  const frames=atlas("frames"),map=atlas("vfx"), result=[]
  for(const name of new Frames(frames).m.moves){
    let distance=0,angle=0,length=0,width=0
    for(const gap of [60,150,300]){
      const actor=new Frames(frames), s=create(null,map), b=s.batch
      actor.attach(s)
      actor.m.previous=-gap
      actor.m.next=name
      actor.key(name==="ket")
      actor.advance(0)
      const sweep=s.slashes[0], contact=actor.m.contact
      assert.equal(sweep.move,name)
      const times=[contact*.48-1e-6,contact*.48,contact*.48+1e-6,contact-1e-6]
      for(let t=0;t<contact;t+=.125) times.push(t)
      for(const t of times.sort((a,b)=>a-b)){
        actor.advance(t-actor.m.age)
        b.reset()
        sweep.paint(b,s.now,7)
        const points=edge(b),[x,y]=points.at(-1),[px,py]=drawnTip(actor)
        const delta=Math.hypot(x-px,y-py)
        assert.ok(delta<=6,name+" "+t+" ms: "+delta)
        distance=Math.max(distance,delta)
        angle=Math.max(angle,bend(points))
      }
      let locked
      for(const t of [contact,32,78,110,137,180,219]){
        b.reset()
        sweep.paint(b,t,7)
        const points=edge(b)
        angle=Math.max(angle,bend(points))
        if(!locked){
          locked=points
          length=0
          for(let i=1;i<points.length;i++)
            length+=Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1])
          for(let k=0;k<b.count*12;k+=24)
            width=Math.max(width,Math.hypot(b.data[k]-b.data[k+12],b.data[k+1]-b.data[k+13]))
        }
        else for(const [i,[x,y]] of points.entries())
          assert.ok(Math.hypot(x-locked[i][0],y-locked[i][1])<.001,name+" drift")
      }
      if(name==="dam"){
        const {tx,ty,gx,gy}=sweep,[x,y]=locked.at(-1)
        assert.ok(Math.abs(Math.hypot(x-gx,y-gy)-2*Math.hypot(tx-gx,ty-gy))<.01)
      }
      if(name==="thap") assert.ok(locked.at(-1)[0]>sweep.tx && locked.every(p=>p[1]<20))
      if(name==="xoay"){
        assert.ok(locked.every(p=>Math.abs(p[1]-sweep.gy)<25))
        s.step(contact)
        s.back(false)
        assert.ok(edge(b)[32][1]>locked[32][1])
      }
    }
    assert.ok(angle<12,name+" bend "+angle)
    result.push({name,distance:+distance.toFixed(3),angle:+angle.toFixed(2),
      length:Math.round(length),width:Math.round(width)})
  }
  return result
}
export function checkArt(){
  const map=atlas("vfx")
  if(hasArt("frames")){
    const frames=atlas("frames")
    for(const pose of map.starts??[]){
      if(!frames.moves.includes(pose.move)) continue
      const actor=new Frames(frames),s=create(null,map)
      actor.m.next=pose.move
      actor.attach(s)
      actor.key(false)
      const sweep=s.slashes[0]
      assert.equal(sweep.move,pose.move)
      assert.deepEqual([sweep.samples[1],sweep.samples[2]],pose.tip)
      assert.equal(sweep.thrust,pose.move==="dam")
      s.step(sweep.contact);draw(s)
      assert.ok(s.batch.used>0)
    }
  }
  for(const target of [defaultTarget,null]){
    const s=create(target,map)
    s.strike(blow(true));s.step(18);draw(s)
    if(target && !map.missing.includes(target.sheet)){
      for(const spec of [target.small,target.large]) assert.ok(map.cells[spec.cell])
    }
  }
}
function noTarget(){
  const s=create(null)
  s.aim([100,100],true,1)
  s.strike(blow(true));s.step(16)
  assert.equal(s.hold,35)
  assert.equal(s.sent,1)
  assert.equal(s.pending,0)
  assert.deepEqual([s.flights[0].x0,s.flights[0].y0],[100,100])
  const kinds=()=>Array.from({length:s.batch.count},(_,i)=>s.batch.data[i*12+8])
  s.back(false)
  assert.ok(!kinds().some(k=>k>=4 && k<4.5))
  s.front(false)
  assert.ok(!kinds().some(k=>k>=4 && k<4.5) && kinds().includes(1) && kinds().includes(5))
  s.step(1000)
  assert.equal(s.received,1)
}
export function pressure(held=0){
  const s=create(),gap=12000/130
  let peak=0
  for(let i=0;i<650;i++){
    s.strike(blow(true,gap))
    s.step(16)
    peak=Math.max(s.pending,peak)
    s.step(gap-16-held)
  }
  assert.ok(peak<s.queue.length,"queue peak "+peak)
  s.step(3000)
  assert.equal(s.received,2600)
  return peak
}
export function check(target=defaultTarget){
  if(target) motion()
  else noTarget()
  const results=[]
  for(const speed of [45,80,130,200]){
    let reference
    for(const hz of [30,60,240]){
      const {snapshots,peak,lights,wait}=run(speed,hz,target)
      if(reference) assert.ok(reference.every((v,i)=>v.equals(snapshots[i])),speed+" WPM "+hz+" Hz")
      else reference=snapshots
      results.push({speed,hz,peak,lights,wait})
    }
  }
  return results
}
function bench(){
  const s=create(),ticks=[]
  for(let i=0;i<3000;i++){
    const start=performance.now()
    if(i%6===0)s.strike(blow(i%30===0,12000/130))
    s.step(2000/130);s.back(false);s.front(false)
    if(i>500)ticks.push(performance.now()-start)
  }
  console.log("Node CPU p95, no GL (ms)",ticks.sort((a,b)=>a-b)[Math.floor(ticks.length*.95)])
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  if(hasArt("frames")) host()
  if(hasArt("vfx")) checkArt()
  if(hasArt("frames") && hasArt("vfx")) console.table(geometry())
  console.table(check())
  check(null)
  console.log("130 WPM, all finishers, max pending",pressure(),pressure(35+1000/60),pressure(35+1000/30))
  bench()
}
