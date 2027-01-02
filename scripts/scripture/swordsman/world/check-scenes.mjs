import assert from "node:assert/strict"
import {createHash} from "node:crypto"
import {pathToFileURL} from "node:url"
import {speedAt} from "../../../../src/scripture/swordsman/pace.js"
import {Forest,horizon,weatherAt,soilWidth,overlap} from "../../../../src/scripture/swordsman/world/forest.js"
import {scenes,sceneOf,sceneParts,whiteContrast} from "../../../../src/scripture/swordsman/world/scenes.js"

export function pineSample(){
  const hash=createHash("sha256")
  for(const seed of [1,47,9387]){
    const f=new Forest(seed)
    for(let t=0;t<=300;t++) hash.update(JSON.stringify([f.at(t*876),weatherAt(seed,t,t%55)]))
  }
  assert.equal(hash.digest("hex"),"3d55041bea10d2ca679a72bbc90f7ef6817c3c82267f8db90c7158accdc345d4")
}

function fakeCells(scene,limit=Infinity){
  const cells={}
  for(const p of sceneParts(scene)){
    if(p.group==="plant" && --limit<0) continue
    cells[p.id]={w:p.group==="tree"?430:260,h:p.height,foot:.95}
  }
  return cells
}
export function palettes(){
  for(const scene of scenes) assert.ok(whiteContrast(scene.look.calm)>=7,scene.id)
  const pine=scenes[0], cells=fakeCells(pine)
  assert.equal(sceneOf("missing"),pine)
  for(const id of ["missing",...scenes.slice(1).map(s=>s.id)]){
    const f=new Forest(1,cells,id)
    assert.equal(f.scene,pine)
    assert.deepEqual(f.at(0),new Forest(1,cells).at(0))
  }
  for(const scene of scenes.slice(1)){
    const broken=fakeCells(scene)
    delete broken.soil2
    assert.equal(new Forest(1,broken,scene).scene,pine)
  }
}

export function runScene(scene,limit,seed=19){
  const cells=fakeCells(scene,limit), speed=speedAt(100)
  const a=new Forest(seed,cells,scene), b=new Forest(seed,cells,scene.id)
  assert.equal(a.scene,scene)
  const recent=[]
  let peak=0
  for(let tick=0;tick<=600;tick++){
    const d=tick*speed/2
    if(tick) b.at(d-speed/4)
    const frame=a.at(d)
    assert.deepEqual(frame,b.at(d))
    const view=frame.filter(p=>p.layer!==horizon)
    const ground=view.filter(p=>p.group==="soil")
    assert.ok(ground[0].x<=0 && ground.at(-1).x+soilWidth>=1600)
    for(const [i,g] of ground.entries()){
      if(i) assert.ok(Math.abs(ground[i-1].x+soilWidth-g.x-overlap)<1e-5)
      const seam=g.x+overlap/2
      if(seam>=0 && seam<1600)
        assert.ok(view.some(p=>p.order===77 && Math.abs(p.x+p.w/2-seam)<1e-5))
    }
    assert.ok(view.some(p=>p.order===55),"Hở hàng thấp ở "+d)
    // Như check.mjs, cùng lớp, mảnh, chiều lật và ô rộng 5% màn hình.
    const marks=new Set(view.map(p=>[p.layer,p.id,+p.flip,Math.floor((p.x+p.w/2)/80)].join("/")))
    if(recent.length===60) recent.shift()
    for(const prev of recent){
      let same=0
      for(const key of prev) if(marks.has(key)) same++
      peak=Math.max(peak,same/Math.min(prev.size,marks.size))
    }
    recent.push(marks)
  }
  console.log(scene.id,limit??"đủ",seed,"lặp tối đa",peak)
  assert.ok(peak<=.45)
}
export function checkScenes(){
  for(const scene of scenes.slice(1)){
    runScene(scene)
    runScene(scene,5,1904)
  }
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  pineSample()
  palettes()
  checkScenes()
}
