import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { Frames } from "../../../src/scripture/swordsman/frames.js";
import { attacks } from "../../../src/scripture/swordsman/motion.js";

const url=new URL("../../../public/assets/scripture/swordsman/frames.json",import.meta.url);
export const atlas=existsSync(url) ? JSON.parse(readFileSync(url,"utf8")) : undefined;

function checkCells() {
  assert(atlas.pages.length>=1 && atlas.pages.length<=2);
  for(const {width,height} of atlas.pages) {
    assert(width<=4096 && height<=2048 && !(width&(width-1)) && !(height&(height-1)));
  }
  assert(atlas.cells.paper && atlas.moves.includes("chem-cheo"));
  for(const name of atlas.moves) for(let i=1;i<=6;i++) {
    const id=name+i, c=atlas.cells[id];
    assert(c,id);
    const p=atlas.pages[c.page];
    assert(c.x>=0 && c.y>=0 && c.x+c.w<=p.width && c.y+c.h<=p.height,id);
    for(const pin of [c.foot,c.tip,c.grip,c.hip]) assert(pin.every(Number.isFinite),id);
    for(const [x,y] of [c.grip,c.tip]) assert(x>=0 && x<c.w && y>=0 && y<c.h,id);
    assert.equal(typeof c.air,"boolean");
  }
}

function run(data,gap,dt) {
  const actor=new Frames(data), m=actor.m, history=[];
  let worst=0, drift=0, minHold=Infinity;
  for(let k=0;k<24;k++) {
    const big=k%5===4;
    actor.word(5-k%5);
    actor.key(big);
    if(big && data.moves.includes("ket")) assert.equal(m.move,"ket");
    if(m.moves.length>1) assert.notEqual(m.move,history.at(-1));
    history.push(m.move);
    let t=0, first=Infinity, hold=0;
    const impact=m.move+(m.move==="nhay"?5:4);
    while(t<gap-1e-6) {
      const delta=Math.min(dt,gap-t);
      actor.advance(delta);
      const id=m.pose(), cell=data.cells[id];
      assert(cell,id);
      if(!t) assert.equal(id,m.move+3);
      if(id===impact) { first=Math.min(first,t); hold+=delta; }
      const batches=actor.draw();
      const vertices=batches.at(-1).vertices.slice(-36);
      assert(vertices.length===36 && vertices.every(Number.isFinite));
      if(!cell.air) {
        // Recover the sole from the actual triangle vertices, including shear.
        const [u,v]=[cell.foot[0]/cell.w,cell.foot[1]/cell.h];
        const at=i=>vertices[i]*(1-u-v)+vertices[i+6]*u+vertices[i+12]*v;
        drift=Math.max(drift,Math.hypot(at(0)+112,at(1)));
      }
      t+=delta;
    }
    assert(first+dt<=50.001,"contact latency "+(first+dt));
    worst=Math.max(worst,first+dt);
    minHold=Math.min(minHold,hold/gap);
    assert(hold>=gap/3-1e-6,"contact hold "+hold+"/"+gap);
  }
  assert(drift<=1);
  actor.advance(400);
  assert.equal(m.pose(),m.plan()+2);
  const before=actor.draw();
  actor.advance(125);
  assert.notDeepEqual(actor.draw(),before);
  actor.miss();
  actor.advance(115);
  assert(data.cells[m.pose()]);
  // The paper and the actor may live on separate pages.
  assert.equal(actor.draw().reduce((n,batch)=>n+batch.vertices.length,0),72);
  actor.advance(5500);
  assert.equal(m.mode,"sit");
  actor.advance(400);
  assert(data.cells[m.pose()]);
  actor.key(false);
  actor.advance(dt);
  assert.equal(m.pose(),m.move+3);
  return {gap,dt,worst,minHold,drift,history};
}

// Exercise the graph before every painting has arrived. These are timing
// fixtures only. The actual pixels and pins are checked separately in soi.
export function fixture(names=attacks) {
  const rect={page:0,x:0,y:0,w:480,h:500};
  const cells={paper:rect};
  for(const name of names) for(let i=1;i<=6;i++) {
    cells[name+i]={...rect,origin:[0,0],foot:[88,480],hip:[220,320],
      grip:[205+22*i,180+20*i],tip:[320+21*i,45+55*i],
      air:name==="nhay" && (i===3 || i===4)};
  }
  return {moves:names,cells,pages:[{file:"",width:512,height:512}]};
}

function missingSheets() {
  const optional=[...attacks.slice(1),"choang","thien"];
  for(let mask=0;mask<2**optional.length;mask++) {
    const art=fixture(["chem-cheo",...optional.filter((_,i)=>mask&(1<<i))]);
    const actor=new Frames(art), m=actor.m;
    for(let k=0;k<12;k++) {
      const prev=m.move;
      actor.key(k%4===3);
      if(m.moves.length>1) assert.notEqual(m.move,prev);
      if(prev && ["chem-cheo","dam","thap","nhay"].includes(prev) && m.moves.includes("hat") && k%4!==3)
        assert.equal(m.move,"hat");
      for(const ms of [0,16,69,24,20,70]) {
        actor.advance(ms);
        assert(art.cells[m.pose()]);
        actor.draw();
      }
    }
    actor.miss();
    for(let i=1;i<=6;i++) {
      actor.advance(i===1?115:96);
      if(art.moves.includes("choang")) assert.equal(m.pose(),"choang"+i);
      actor.draw();
    }
    actor.advance(5600);
    actor.draw();
    if(art.moves.includes("thien")) assert.equal(m.pose(),"thien4");
    actor.key(false);
    assert.equal(m.pose(),m.move+3);
  }
}

export function check(data=atlas) {
  if(data && data===atlas) checkCells();
  missingSheets();
  const rows=[];
  for(const gap of [12000/45,150,12000/130,60]) for(const dt of [1000/120,1000/90,1000/60]) {
    const art=data ?? fixture();
    const result=run(art,gap,dt);
    assert.deepEqual(result,run(art,gap,dt));
    if(data && data===atlas) run(fixture(),gap,dt);
    const {history,...row}=result;
    rows.push(row);
  }
  return rows;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) console.table(check());
