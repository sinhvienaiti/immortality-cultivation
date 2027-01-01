import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { Frames } from "../../../src/scripture/swordsman/frames.js";
import { airborne, strings, finishers } from "../../../src/scripture/swordsman/strings.js";
import { attacks, Motion } from "../../../src/scripture/swordsman/motion.js";

const url=new URL(process.argv.includes("--local") || process.env.SWORDSMAN_LOCAL==="1" ? "frames.json" : "../../../public/assets/scripture/swordsman/frames.json",import.meta.url);
export const atlas=existsSync(url) ? JSON.parse(readFileSync(url,"utf8")) : undefined;

export function checkCells(atlas) {
  assert(atlas.pages.length>=1 && atlas.pages.length<=4);
  assert.equal(new Set(atlas.pages.map(p=>p.file)).size,atlas.pages.length);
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
    if(c.scale) assert(c.scale>.7 && c.scale<1.4,id);
    const [ax,ay]=c.air?c.hip:c.foot;
    assert(ax>=0 && ax<c.w && ay>=0 && ay<c.h,id);
  }
}

function run(data,gap,dt) {
  const actor=new Frames(data), m=actor.m, history=[];
  let worst=0, drift=0, minHold=Infinity;
  for(let k=0;k<24;k++) {
    const big=k%5===4;
    actor.word(5-k%5);
    actor.key(big);
    assert.equal(m.pose(),m.stroke.hit);
    history.push(m.combo+"/"+m.stroke.hit);
    let t=0, first=Infinity, hold=0;
    const impact=m.stroke.hit;
    while(t<gap-1e-6) {
      const delta=Math.min(dt,gap-t);
      actor.advance(delta);
      const id=m.pose(), cell=data.cells[id];
      assert(cell,id);
      if(!t) assert.equal(id,impact);
      if(id===impact) { first=Math.min(first,t); hold+=delta; }
      const batches=actor.draw();
      const vertices=batches.at(-1).vertices.slice(-36);
      assert(vertices.length===36 && vertices.every(Number.isFinite));
      if(!cell.air && !/^(di|chay|cc[a-d])\d$/.test(id)) {
        // Recover the sole from the actual triangle vertices, including shear.
        const [u,v]=[cell.foot[0]/cell.w,cell.foot[1]/cell.h];
        const at=i=>vertices[i]*(1-u-v)+vertices[i+6]*u+vertices[i+12]*v;
        const t=Math.min(1,m.age/m.ready);
        const expected=m.sliding ? m.offset*t*t*(3-2*t) : m.offset;
        drift=Math.max(drift,Math.hypot(at(0)+112-expected,at(1)));
      }
      t+=delta;
    }
    assert(first<=16,"contact latency "+(first));
    worst=Math.max(worst,first);
    minHold=Math.min(minHold,hold/gap);
    assert(hold>=gap/3-1e-6,"contact hold "+hold+"/"+gap);
  }
  assert(drift<=1);
  actor.advance(400);
  assert(data.cells[m.pose()]);
  const before=actor.draw();
  actor.advance(125);
  assert.notDeepEqual(actor.draw(),before);
  actor.miss();
  actor.advance(115);
  assert(data.cells[m.pose()]);
  // The paper and the actor may live on separate pages.
  assert.equal(actor.draw().reduce((n,batch)=>n+batch.vertices.length,0),data.moves.includes("nga")?36:72);
  actor.advance(5500);
  assert.equal(m.mode,"dizzy");
  actor.advance(400);
  assert(data.cells[m.pose()]);
  actor.key(false);
  actor.advance(dt);
  assert.equal(m.pose(),m.leaping ? m.move+1 : m.stroke.hit);
  actor.advance(5600);
  assert.equal(m.mode,"sit");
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
      air:airborne.includes(name+i)};
  }
  return {moves:names,cells,pages:[{file:"",width:512,height:512}]};
}

function missingSheets() {
  const optional=[...attacks.slice(1,7),"choang","thien"];
  for(let mask=0;mask<2**optional.length;mask++) {
    const art=fixture(["chem-cheo",...optional.filter((_,i)=>mask&(1<<i))]);
    const actor=new Frames(art), m=actor.m;
    for(let k=0;k<12;k++) {
      actor.key(k%4===3);
      assert.equal(m.pose(),m.stroke.hit);
      for(const ms of [0,16,69,24,20,70]) {
        actor.advance(ms);
        assert(art.cells[m.pose()]);
        actor.draw();
      }
    }
    actor.miss();
    for(let i=1;i<=6;i++) {
      actor.advance(i===1?0:80);
      if(art.moves.includes("choang")) assert.equal(m.pose(),"choang"+i);
      actor.draw();
    }
    actor.advance(5600);
    actor.draw();
    if(art.moves.includes("thien")) assert.equal(m.mode,"dizzy");
    actor.key(false);
    assert.equal(m.pose(),m.leaping ? "nhay1" : m.stroke.hit);
    actor.advance(0);
    actor.advance(6000);
    if(art.moves.includes("thien")) assert.equal(m.pose(),"thien4");
  }
}

export function check(data=atlas) {
  if(data && data===atlas) checkCells(data);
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
// The actual practice passage, including spaces and punctuation. The last
// word ends on its last letter, all others on their trailing separator.
const source=readFileSync(new URL("../../../src/scripture/data/fallback.ts",import.meta.url),"utf8");
const words=[...source.split("FALLBACK_TEXT =")[1].matchAll(/"([^"]+)"/g)].map(m=>m[1]).join("").trim().split(/\s+/);
export function simulate(data,seed=1904,wpm=80) {
  const m=new Motion(data,seed), seen=new Map(), blocks=[], recent=[], cards=new Set();
  let minGap=Infinity, repeat=0, opening, openRepeat=0, keys=0, starts=0, substitutes=0;
  let previousComboStart, adjacent=0;
  for(let w=0;keys<5000;w=(w+1)%words.length) {
    for(let left=words[w].length+Number(w<words.length-1);left>0 && keys<5000;left--) {
      m.left=left;
      m.deck.energy(keys%1000>=500 ? 1.5 : 1);
      m.key(left===1);
      const {hit}=m.stroke;
      if(recent.includes(hit)) repeat++;
      recent.push(hit);
      if(recent.length>6) recent.shift();
      if(!m.beat) {
        if(opening===hit) openRepeat++;
        opening=hit;
        if(strings[m.combo]) {
          if(previousComboStart===hit) adjacent++;
          previousComboStart=hit;
          if(seen.has(m.combo)) minGap=Math.min(minGap,keys-seen.get(m.combo));
          seen.set(m.combo,keys);
          starts++;
        }
      }
      if(left===1 && !finishers.includes(m.stroke)) substitutes++;
      if(strings[m.combo]) cards.add(m.combo);
      assert(data.cells[m.pose()]);
      m.step(12000/wpm);
      if(++keys%100===0) { blocks.push(cards.size); cards.clear(); }
    }
  }
  return {keys,starts,unique:seen.size,blocks,minGap,repeat,openRepeat,adjacent,substitutes};
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  console.table(check());
  if(atlas) console.log("Packed",simulate(atlas));
  console.log("Full fixture",simulate(fixture()));
}
