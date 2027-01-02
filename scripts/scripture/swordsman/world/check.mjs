import assert from "node:assert/strict"
import {pathToFileURL} from "node:url"
import {readFileSync} from "node:fs"
import {Frames} from "../../../../src/scripture/swordsman/frames.js"
import {splitSheet} from "./pack.mjs"
import {Show} from "../../../../src/scripture/swordsman/vfx/show.js"
import {Scroll} from "../../../../src/scripture/swordsman/world/scroll.js"
import {Forest,forest,horizon,soilWidth,overlap,weatherAt} from "../../../../src/scripture/swordsman/world/forest.js"
import {speedAt,pace,press,near,advancePace} from "../../../../src/scripture/swordsman/pace.js"
import {forestLayers} from "../../../../src/scripture/swordsman/world/layers.js"
import {line} from "../../../../src/scripture/swordsman/world/props.js"
import {Chase} from "../../../../src/scripture/swordsman/world/chase.js"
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
  assert.deepEqual(forestLayers.map(l=>l.rate),[0,.16,.28,.45,.75,1,1.5,.05])
  close(s.distance,100)
  const run=new Forest(7)
  for(const d of [0,10,1240,5200,16040,90122,510510,33,90122])
    assert.deepEqual(run.at(d),forest(7,d))
  const sky=weatherAt(34,400)
  assert.ok(sky.age>=0 && sky.age<40)
}

export function diversity(atlas){
  const seed=19, scene=new Forest(seed,atlas), samples=[], openings=new Set()
  const speed=speedAt(100)
  for(let i=0;i<5;i++){
    const run=new Forest(seed+i,atlas), first=[]
    for(let t=0;t<10;t+=.5) first.push(run.at(t*speed).map(p=>p.id))
    openings.add(JSON.stringify(first))
  }
  assert.equal(openings.size,5)
  const started=new Map(), counts=new Map()
  let longest=0
  for(let tick=0;tick<1200;tick++){
    const distance=tick*speed/2
    // Bóng mờ ở chân trời không có hình riêng để nhận ra, đo bằng ảnh chụp.
    const view=scene.at(distance).filter(p=>p.layer!==horizon)
    const ground=view.filter(p=>p.group==="soil")
    if(!atlas || atlas.soil1) assert.ok(ground[0].x<=0 && ground.at(-1).x+soilWidth>=1600)
    for(let j=1;j<ground.length;j++) close(ground[j-1].x+soilWidth-ground[j].x,overlap)
    for(const g of ground) if((!atlas || atlas.frond) && g.x>=0 && g.x<1552)
      assert.ok(view.some(p=>p.order===77 && Math.abs(p.x+p.w/2-g.x-48)<.001))
    const ids=new Set()
    for(const p of view){
      const key=p.id+":"+p.flip
      assert.ok(!ids.has(key),"duplicate "+key+" at "+distance)
      ids.add(key)
      const anchor=p.x+distance*p.rate+p.w/2
      if(p.group==="plant" || p.group==="landmark"){
        const at=(anchor-1600)/p.rate, prev=started.get(p.id)
        if(prev!==undefined && Math.abs(at-prev)>1e-5)
          assert.ok(at-prev>=(p.group==="plant"?8800:180*speed)-.001)
        started.set(p.id,at)
      }
    }
    for(const layer of [1,2]){
      let prev="",n=0
      for(const p of view.filter(p=>p.group==="tree" && p.layer===layer).sort((a,b)=>a.x+a.w/2-b.x-b.w/2)){
        n=p.species===prev?n+1:1
        prev=p.species
        longest=Math.max(longest,n)
      }
    }
    // Ô rộng 80 đơn vị (5% màn hình), tính chiều và lớp, bỏ qua sắc và cỡ.
    const list=view.map(p=>[p.layer,p.id,+p.flip,Math.floor((p.x+p.w/2)/80)].join("/"))
    for(const id of list) if(!counts.has(id)) counts.set(id,counts.size)
    samples.push(list.map(id=>counts.get(id)))
  }
  const marks=new Int32Array(counts.size)
  let peak=0,pairs=0
  for(let i=9;i<samples.length;i++){
    const a=samples[i]
    for(const k of a) marks[k]=i
    for(let j=0;j<i-8;j++){
      const b=samples[j]
      let same=0
      for(const k of b) if(marks[k]===i) same++
      peak=Math.max(peak,same/Math.min(a.length,b.length))
      pairs++
    }
  }
  console.log({speed,pieces:scene.parts.length,samples:samples.length,pairs,peak,openings:openings.size,longest})
  assert.ok(peak<=.35 && longest<=2)
}
export function chroma(){
  // Mẫu RGB nhỏ với hai vùng rời và một điểm trộn 50% phông.
  const w=13,h=10,pixels=Buffer.alloc(w*h*3)
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    const direct=x>=1 && x<4 && y>=2 && y<7 || x>=8 && x<12 && y>=1 && y<9
    const blend=x===4 && y===4
    pixels.set(direct?[22,40,62]:blend?[11,116,63]:[0,192,64],(y*w+x)*3)
  }
  const parts=splitSheet({pixels,w,h,n:3},["a b"])
  assert.deepEqual(parts.map(p=>[p.name,p.w,p.h,p.foot]),[["a",4,5,1],["b",4,8,1]])
  assert.equal(parts[0].pixels[15],0)
  const edge=parts[0].pixels.subarray(44,48)
  assert.ok(edge[3]>110 && edge[3]<150 && edge[1]<edge[2])
  assert.throws(()=>splitSheet({pixels,w,h,n:3},["a b c"]))
}
// Vật vào từ mép phải và chỉ mất khi bị chém. Cây đứng yên trên đất, con vật tự tới.
// Người không chạy xuyên qua vật, và phần lớn phím là chạy chứ không phải chém.
export function road(){
  for(const wpm of [20,50,80,130]) for(const hz of [30,60,144]){
    const show=new Show(null,null,{cells,world:{seed:77}})
    show.span(1.2,800,1300)
    show.running=true
    const props=show.props, key=12000/wpm, seen=new Map(), plants=["grass","bush","fern","mushroom","branch","saplingProp","vine"]
    let p={...pace(),road:show.road,shift:0}
    let due=300, keys=0, cut=0, rand=5, far=0, walked=0, sight=0, hover=Infinity
    props.travel(0)
    for(const q of props.items) seen.set(q.index,q.at)
    for(let time=0;time<40000;time+=1000/hz){
      // Gõ không đều tới 30 %, và nghỉ hẳn một lúc ở giữa.
      if(time>=due && !(time>17000 && time<23000)){
        rand=(Math.imul(rand,1664525)+1013904223)>>>0
        due=time+key*(.7+.6*rand/4294967296)
        keys++
        if(near(p)){
          const hit=props.strike()
          assert.ok(hit.length)
          for(const q of hit){
            const x=q.at-p.distance
            far=Math.max(far,x)
            assert.ok(x>=line-1e-6,"ran through an obstacle at "+x)
            props.take(q,p.distance,time)
            cut++
          }
        }
        p=press(p)
      }
      const before=p.distance
      p=advancePace(p,1000/hz)
      assert.ok(p.distance>=before-1e-7)
      show.run(p.speed)
      show.travel(p.distance-before)
      show.step(1000/hz)
      for(const q of props.items){
        const was=seen.get(q.index), x=q.at-p.distance
        if(was===undefined) assert.ok(q.at-before>props.reach,"appeared on screen at "+x)
        else if(plants.includes(q.kind)) assert.equal(was,q.at)
        else{
          assert.ok(q.at<=was && was-q.at<=250/hz+1e-6)
          if(q.at<was) walked++
        }
        seen.set(q.index,q.at)
        assert.ok(x>=line-1e-6)
      }
      if(show.chase.gap<1300) sight++
      if(time>22900 && time<23000){
        assert.equal(p.speed,0)
        assert.ok(show.chase.gap>1300,"the thief waits for a player who stopped")
        hover=Math.min(hover,props.wall-p.distance)
      }
    }
    const share=sight/(40*hz)
    if(hz===60) console.log(wpm+" WPM: keys per cut",(keys/cut).toFixed(1),"farthest",Math.round(far),
      "speed",Math.round(p.speed),"thief in view",Math.round(100*share)+"%","after the pause",Math.round(hover))
    assert.ok(walked>0 && far<line+300,"struck too far away "+far)
    assert.ok(keys/cut>3 && keys/cut<9,"keys per cut "+keys/cut)
    assert.ok(share>.2 && share<.8,"thief in view "+share)
  }
}
// Cuộc đuổi: quái tới đúng lúc gõ từ vàng, đứng đánh, chết ở phím cuối. Cây cỏ không chặn đường.
export function duel(){
  for(const wpm of [20,50,80,130]) for(const hz of [30,60,144]){
    const show=new Show(null,null,{cells,world:{seed:5}}), props=show.props, key=12000/wpm
    show.span(1.2,800,1300)
    show.running=true
    let p={...pace(),road:show.road,shift:0}, time=0, strikes=0, runs=0, late=0
    const step=until=>{
      while(time<until){
        const ms=Math.min(1000/hz,until-time), from=p.distance, x=props.foe && props.foe.at-from
        p=advancePace(p,ms)
        show.run(p.speed);show.travel(p.distance-from);show.step(ms);show.back(false);show.front(false)
        time+=ms
        const f=props.foe
        if(f && x<props.reach && !f.gone) assert.ok(f.at-p.distance>=line-1e-6 && Math.abs(f.at-p.distance-x)<2200*ms/1000+30,"jump "+(f.at-p.distance-x))
      }
    }
    for(let id=1;id<=6;id++){
      const road=18, word=6
      for(let k=road+word;k>0;k--){
        const left=Math.max(0,k-word)
        show.chasing(true,{id,roll:id/7,left})
        step(time+key)
        if(left===0 && k===word) late=Math.max(late,props.foe.at-p.distance)
        if(k===1) show.slay()
        const met=near(p)
        assert.ok(left===0 || !met,"struck on an ordinary word")
        p=press(p)
        if(met){ strikes++; show.strike({big:k===1,gap:key,angle:0,contact:0,hit:[125,90],path:[{t:0,tip:[84,220],grip:[24,100]},{t:12,tip:[125,90],grip:[25,108]}]}) }
        else runs++
      }
      assert.equal(props.foe,undefined)
      show.chasing(true,null)
    }
    // Gõ sai thì bị đánh: quái chồm tới rồi lùi về, kẻ cướp chạy xa thêm.
    show.chasing(true,{id:9,roll:.1,left:0})
    step(time+2500)
    show.bite()
    assert.ok(show.chase.jeer>show.now)
    step(time+900)
    assert.equal(p.speed,0)
    assert.ok(Math.abs(props.pose(props.foe,p.distance,show.now).cx-props.foe.x)<25)
    show.chasing(true,null)
    step(time+3000)
    assert.equal(props.foe,undefined)
    if(hz===60) console.log(wpm+" WPM duel: strikes",strikes,"of 36, runs",runs,"foe at the first yellow key",Math.round(late))
    assert.ok(strikes>=27)
  }
}
// Kẻ cướp: người ngã thì hắn vẫn chạy và cười, rồi chờ người chạy lại mới để đuổi gần.
export function bandit(){
  for(const hz of [30,60,144]) for(const speed of [300,620,1100]){
    const c=new Chase({},3), ms=1000/hz
    c.ready=true; c.metres=12
    let worst=0
    const run=(time,v)=>{
      for(let t=0;t<time;t+=ms){
        const gap=c.gap, seen=gap<c.reach
        c.step(ms,v,t,v*ms/1000)
        // Trong khung hình hắn không bao giờ trượt lùi trên đất.
        if(seen) worst=Math.min(worst,c.gap-gap+v*ms/1000)
      }
    }
    run(6000,speed)
    const near=c.gap, steps=c.steps
    assert.ok(Math.abs(near-(430+7*23))<40,"gap "+near)
    run(900,0)
    assert.ok(c.gap>near+220,"he waited: "+(c.gap-near))
    run(6000,0)
    assert.ok(c.gap>c.reach,"still in view")
    run(6000,speed)
    assert.ok(Math.abs(c.gap-near)<40,"never came back: "+c.gap)
    assert.ok(worst>-.01,"slid back "+worst)
  }
}
// Quà: nằm hoặc rơi trước mặt, tới chân khi gõ xong từ, mỗi từ một món.
export function gifts(){
  const frames=JSON.parse(readFileSync(new URL("../../../../public/assets/scripture/swordsman/frames.json",import.meta.url)))
  const poses=Object.fromEntries(["thief","thiefLook","thiefToss","thiefLaugh"].flatMap(n=>[1,2,3,4,5].map(i=>[n+i,{...r}])))
  const things=Object.fromEntries(["chest","chestOpen","bundle","bundleOpen","peach","wine","slipper"].map(n=>[n,{...r}]))
  let thrown=0
  for(const wpm of [20,50,80,130]) for(const hz of [30,60,144]) for(const metres of [8,60]){
    const show=new Show(null,null,{cells:{...cells,...poses,...things},world:{seed:5}}), props=show.props, key=12000/wpm, actor=new Frames(frames,3)
    show.span(1.2,800,1000)
    actor.attach(show)
    actor.chase(true,null,null,metres)
    let time=0
    const step=ms=>{
      const end=time+ms
      while(time<end-1e-6){
        const dt=Math.min(1000/hz,end-time), known=new Set(props.gifts)
        actor.advance(dt);actor.draw(true);show.back(true);show.front(true)
        for(const p of props.gifts) if(!known.has(p)){
          if(p.from===undefined) assert.ok(p.at-show.distance>=props.reach,"a present popped in")
          else thrown++
        }
        time+=dt
      }
    }
    for(let k=0;k<20;k++){ step(key);actor.key(false) }
    const rooms=[], kinds=["chest","peach","wine","slipper","bundle"]
    kinds.forEach((kind,id)=>{
      for(let k=30;k>0;k--){
        actor.chase(true,null,null,metres,undefined,{id,kind,keys:k,size:6})
        step(key)
        if(k===1){ rooms.push(props.gift.at-show.distance); actor.gift(id!==1) }
        actor.key(k===1)
      }
      assert.equal(props.gifts.filter(p=>p.id===id).length,1)
      assert.equal(props.gifts.find(p=>p.id===id).state,id===1?"passed":"won")
      actor.chase(true,null,null,metres)
      step(1500)
    })
    assert.ok(rooms.every(x=>x>-40 && x<420),wpm+" WPM present at the last key "+rooms.map(Math.round))
    if(hz===60) console.log(wpm+" WPM present at the last key",rooms.map(Math.round).join(" "))
  }
  assert.ok(thrown>0,"she never threw anything")
}
// Bẫy: vào từ ngoài khung, tới chân đúng lúc gõ hết từ, nhảy qua được, dính thì bị hất lùi một lần.
export function traps(){
  const frames=JSON.parse(readFileSync(new URL("../../../../public/assets/scripture/swordsman/frames.json",import.meta.url)))
  for(const wpm of [20,50,80,130]) for(const hz of [30,60,144]) for(const hidden of [false,true]){
    const show=new Show(null,null,{cells,world:{seed:5}}), props=show.props, key=12000/wpm, actor=new Frames(frames,3)
    show.span(1.2,800,1000)
    actor.attach(show)
    actor.chase(true,null,null,60)
    let time=0
    const at=p=>p.at-show.distance
    const step=ms=>{
      const end=time+ms
      while(time<end-1e-6){
        const dt=Math.min(1000/hz,end-time), known=new Set(props.traps)
        actor.advance(dt);actor.draw(true);show.back(true);show.front(true)
        for(const p of props.traps) if(!known.has(p)) assert.ok(at(p)>=props.reach,"trap popped in at "+at(p))
        time+=dt
      }
    }
    const rooms=[]
    for(let id=1;id<=4;id++){
      const size=6, spring=id===3
      for(let k=size+24;k>0;k--){
        actor.chase(true,null,{id,roll:id/5,hidden,keys:k,size},60)
        step(key)
        const p=props.trap
        if(spring && k===4){
          const before=show.scroll.distance
          actor.trap("sprung",hidden); actor.miss(); actor.chase(true,null,null,72)
          assert.equal(actor.m.pace.speed,0)
          step(150)
          assert.ok(Math.abs(at(p))<80,"missed the trap by "+at(p))
          step(700)
          const back=before-show.scroll.distance
          assert.ok(back>250 && back<330,"thrown back "+back)
          assert.ok(p.burst)
          actor.key(false)
          break
        }
        if(k===1){
          rooms.push(at(p))
          actor.trap("passed",hidden)
        }
        actor.key(k===1)
        if(k===1) actor.chase(true,null,null,60)
      }
      step(900)
    }
    assert.ok(rooms.every(x=>x>-40 && x<330),"trap at the last key "+rooms.map(Math.round))
    if(hz===60 && !hidden) console.log(wpm+" WPM trap at the last key",rooms.map(Math.round).join(" "))
  }
  // Rừng lùi lại thấy đúng những mảnh vừa đi qua.
  const wood=new Forest(7,cells), near=JSON.stringify(wood.at(9000).map(p=>[p.id,p.x]))
  wood.at(9320)
  assert.equal(JSON.stringify(wood.at(9000).map(p=>[p.id,p.x])),near)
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
    show.material=kind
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
  layers();diversity();chroma();road();duel();traps();cuts();recipes();deterministic()
  console.log("130 WPM CPU ms/frame, p95 per key interval without GL",replay(120,true))
}
