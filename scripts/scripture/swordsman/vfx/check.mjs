import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"
import { Show } from "../../../../src/scripture/swordsman/vfx/show.js"
import { Frames } from "../../../../src/scripture/swordsman/frames.js"
import { dest } from "./pack.mjs"

const atlas=name=>JSON.parse(readFileSync(new URL(name+".json",dest),"utf8"))
const map=atlas("vfx")
const create=()=>new Show(null,null,map)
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
  let x=0,y=200,lamp=s.lamps[1].x
  for(let i=0;i<240;i++){
    s.step(.25)
    b.reset()
    sweep.paint(b,s.now,1)
    const k=(b.count-2)*12,tx=b.data[k],ty=b.data[k+1]
    const theta=s.now<=16?Math.PI/2*(1-s.now/16):-Math.atan2(60,80)*Math.min(1,(s.now-16)/32)
    assert.ok(Math.abs(Math.atan2(ty-100,tx)-theta)<.0001,"head precedes sword")
    assert.ok(Math.hypot(tx-x,ty-y)<3,"tip jump")
    assert.ok(Math.abs(lamp-s.lamps[0].x)<2,"lamp jump")
    x=tx;y=ty;lamp=s.lamps[0].x
  }
  assert.equal(lamp,125)
  assert.equal(s.lamps[0].y,130)
  s.step(250);b.reset();sweep.paint(b,s.now,15);assert.equal(b.used,0)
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
function run(wpm,hz){
  const s=create(),gap=12000/wpm,dt=1000/hz
  let expected=0,peak=0,lights=0,wait=0
  const snapshots=[]
  for(let i=0;i<32;i++){
    const big=i%5===4
    s.energy(i/32,1+i%3)
    s.strike(blow(big,gap))
    expected+=big?4:1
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
function host(){
  const actor=new Frames(atlas("frames")),s=create()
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
export function check(){
  motion()
  host()
  const results=[]
  for(const speed of [45,80,130,200]){
    let reference
    for(const hz of [30,60,240]){
      const {snapshots,peak,lights,wait}=run(speed,hz)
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
  console.table(check())
  bench()
}
