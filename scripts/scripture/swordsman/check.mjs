import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { CH, Motion, MOVES } from "../../../src/scripture/swordsman/motion.js";
import { Figure, rig } from "../../../src/scripture/swordsman/figure.js";
import { bones } from "./atlas.mjs";

const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

// Bound one 4 ms displacement from clean, unblended strikes, channel by channel.
function reference() {
  const m = new Motion(), bounds=Object.fromEntries(CH.map(c=>[c,0]));
  const moves=Object.keys(MOVES);
  m.mode="fight";
  moves.forEach((name,i)=>m.put(i,name));
  // Keep the original 4 ms reference stride and all continuity limits.
  const stride=.06*4/Math.E;
  let prev=m.raw();
  for (m.head=-.55;m.head<moves.length;m.head+=.004) {
    prev=m.raw(); m.head+=stride;
    const next=m.raw(); m.head-=stride;
    for(const c of CH) bounds[c]=Math.max(bounds[c],Math.abs(next[c]-prev[c]));
  }
  return bounds;
}
function run(wpm,dt,bounds) {
  const gap=12000/wpm, hits=[], pending=[], samples=[];
  const planted={};
  let slip=0, offset=0;
  let worst=0, lag=0, ratio=0, channel="";
  const m=new Motion(name=>{
    assert.ok(name && pending.length);
    assert.notEqual(name,hits.at(-1));
    hits.push(name);
    worst=Math.max(worst,m.now-pending.shift());
  });
  function wait(ms) {
    const end=m.now+ms;
    while(m.now<end) {
      const prev={...m.pose};
      m.step(Math.min(dt,end-m.now));
      offset=Math.max(offset,Math.abs(m.pose.hx));
      assert.ok(offset<=110);
      // Sub-frame steps can lift and land within a single 16 or 40 ms frame.
      if(dt===1) for (const foot of ["a","b"]) {
        const x=m.pose[foot+"x"], y=m.pose[foot+"y"];
        assert.ok(y>=-1e-6,`foot below ground ${foot} ${y} at ${m.now}`);
        if (y>1) delete planted[foot];
        else {
          planted[foot]??=x;
          slip=Math.max(slip,Math.abs(planted[foot]-x));
          assert.ok(slip<=2,`${wpm} WPM ${dt}ms ${m.mode} ${m.lastHit} ${foot} foot slid ${slip} at ${m.now} ${y}`);
        }
      }
      for(const c of CH) {
        assert.ok(Number.isFinite(m.pose[c]),c);
        if(dt!==4) continue;
        const jump=Math.abs(m.pose[c]-prev[c])/bounds[c];
        if(jump>ratio) {ratio=jump;channel=c;}
        assert.ok(jump<=3,`${c} discontinuity at ${m.now}: ${jump}`);
      }
    }
    samples.push({...m.pose});
  }
  function press(space=false) {
    pending.push(m.now); m.key(space);
    assert.equal(m.mode,"fight");
    lag=Math.max(lag,m.goal-m.head);
  }
  wait(125); assert.equal(m.mode,"rest");
  for(let i=0;i<52;i++) {
    press(i%7===6);
    wait(gap);
    if(i===15 || i===36) {
      wait(80); m.miss(); const first=m.ball;
      wait(172); assert.equal(m.face,2);
      m.miss(); assert.equal(m.ball,first); assert.equal(m.misses,2);
      wait(380); m.miss(); wait(115); assert.equal(m.mode,"dizzy");
    }
  }
  wait(300); assert.equal(pending.length,0); assert.equal(hits.length,52);
  assert.equal(hits[0],"draw"); assert.equal(hits[6],"finish");
  wait(1900); assert.equal(m.mode,"rest"); assert.ok(m.pose.sh>.99);
  wait(m.last+5599-m.now); assert.equal(m.mode,"rest");
  wait(1); assert.equal(m.mode,"sit");
  wait(1050); assert.equal(m.face,3);
  press(); wait(84); assert.equal(hits.at(-1),"draw");
  if(wpm===80) assert.ok(worst<90,`latency ${worst}`);
  if(wpm===130) assert.ok(lag<1.3,`lag ${lag}`);
  return {hits,samples,worst,lag,ratio,channel,slip,offset};
}
// Test the contact plateau on the same clock as the real key sequence.
export function cadence(wpm) {
  const m=new Motion(), seen=new Set();
  const gap=12000/wpm;
  let holdMin=Infinity, holdMax=0, sway=0;
  let tipMin=Infinity,tipMax=0,minSpeed=Infinity;
  const jumps={hand:0,other:0,hip:0};
  for(let i=0;i<30;i++) {
    m.key(i===19);
    const start=m.now;
    m.step(m.attack);
    assert.equal(m.lastHit,m.names[i]);
    const hit={...m.pose};
    seen.add(m.lastHit);
    // At 130 WPM, 40 ms each for hold and return leaves just 12.3 ms
    // for a whole cut. Only compress the hold after measuring a fast gap.
    const fast=i>0 && wpm===130;
    const minHold=fast ? Math.max(20,gap-m.attack-40) : 40;
    assert.ok(m.hold>=minHold-1e-8 && m.hold<=70 && m.attack+m.hold<=gap,
      `${wpm} WPM: attack ${m.attack}, hold ${m.hold}, gap ${gap}`);
    if(i && wpm>=80) {
      assert.ok(m.recover>=(fast?40:55));
      assert.ok(m.attack+m.hold+m.recover<=gap+1e-8);
    }
    holdMin=Math.min(holdMin,m.hold);
    holdMax=Math.max(holdMax,m.hold);
    // Measure the projected tip (including floor clearance), not the
    // wrist angle. End exactly at hold even for a fractional beat.
    const track=[rig(hit,bones)];
    let travel=0;
    for(let t=0;t<gap-m.attack-1e-8;) {
      const holding=t<m.hold-1e-8;
      const next=Math.min(t+1,holding?m.hold:gap-m.attack);
      m.step(start+m.attack+next-m.now);
      const r=rig(m.pose,bones);
      if(holding) {
        for(const c of CH) sway=Math.max(sway,Math.abs(hit[c]-m.pose[c]));
        const step=distance(track.at(-1).tip,r.tip);
        minSpeed=Math.min(minSpeed,step/(next-t));
        assert.ok(step>0,`stopped tip: ${m.lastHit} at ${wpm} WPM +${t}`);
        travel+=step;
      } else if(m.lastHit!=="leap") assert.ok(Math.min(m.pose.ay,m.pose.by)<1,"missing support foot");
      // At 80 WPM the attack and hold end on integer milliseconds.
      // Slide the window by 1 ms, including windows straddling the return.
      if(wpm===80 && next>=16) for(const c of Object.keys(jumps)) {
        const d=distance(track[next-16][c],r[c]);
        jumps[c]=Math.max(jumps[c],d);
        assert.ok(d<=(c==="hip"?12:34),`${m.lastHit} +${next}ms: ${c} moved ${d}`);
      }
      track.push(r);
      t=next;
    }
    assert.ok(sway<3,`unstable contact ${m.lastHit} at ${wpm} WPM: ${sway}`);
    assert.ok(travel>=12 && travel<=25,`${m.lastHit}: tip travel ${travel} at ${wpm} WPM`);
    tipMin=Math.min(tipMin,travel);
    tipMax=Math.max(tipMax,travel);
  }
  assert.deepEqual(seen,new Set(Object.keys(MOVES)));
  return {wpm,holdMin,holdMax,sway,tipMin,tipMax,minSpeed,...(wpm===80?jumps:{})};
}

// Inspect the drawn mesh, including the low cut's reversal after contact.
function checkTurnAndHem(wpm,atlas) {
  const {cells}=atlas;
  const f=new Figure(atlas), m=f.m, gap=12000/wpm;
  const inside=(v,i,c)=>v[i+2]>=c.x && v[i+2]<=c.x+c.w && v[i+3]>=c.y && v[i+3]<=c.y+c.h;
  for(const name of ["draw","thrust","kesa","rise","spin","low"]) {
    const start=m.now;
    m.key(false);
    f.advance(m.attack);
    assert.equal(m.lastHit,name);
    const mesh=f.draw();
    let hem=Infinity, face=false, hair=false;
    for(let i=0;i<mesh.length;i+=6) {
      if(inside(mesh,i,cells.cape)) hem=Math.min(hem,mesh[i+1]);
      if(inside(mesh,i,cells.face1)) face=true;
      if(inside(mesh,i,cells.hair)) hair=true;
    }
    assert.ok(hem>0 && Number.isFinite(hem),`cape at ${hem} in ${name}`);
    assert.ok(hair && face===(name!=="spin"),`turn in ${name}`);
    if(name==="spin") {
      // Probe both sides of the turn even when a frame skips over zero.
      const pose=m.pose;
      for(const facing of [-.01,0,.01,.2,.5]) {
        m.pose={...pose,f:facing};
        const v=f.draw();
        let body=false, visible=false;
        for(let i=0;i<v.length;i+=6) {
          if(inside(v,i,cells.body)) body=true;
          if(inside(v,i,cells.cape) || inside(v,i,cells.hair)) {
            assert.equal(body,facing<=0,`cloak order at ${facing}`);
          } else if(inside(v,i,cells.face1)) visible=true;
          else continue;
          assert.equal(v[i+4],1,`translucent turn at ${facing}`);
        }
        assert.equal(visible,facing>0,`face at ${facing}`);
      }
      m.pose=pose;
    }
    if(name==="low" || name==="kesa") {
      let previous=1;
      for(let age=0;age<=50;age+=2) {
        const v=age ? f.step(2) : mesh;
        let opacity=0;
        for(let i=0;i<v.length && inside(v,i,cells.ink);i+=6) opacity=Math.max(opacity,v[i+4]);
        const label=`${name} ${wpm} WPM +${age}ms ink ${opacity}`;
        assert.ok(opacity<=previous+1e-6,label);
        if(age<20) assert.ok(opacity>0,label);
        if(age===50) assert.equal(opacity,0,label);
        previous=opacity;
      }
    }
    f.advance(start+gap-m.now);
  }
}

export function check() {
  const bounds=reference(), results=[];
  let atlas;
  try {
    atlas=JSON.parse(readFileSync(new URL("../../../public/assets/scripture/swordsman/atlas.json",import.meta.url),"utf8"));
  } catch(error) {
    if(error.code!=="ENOENT") throw error;
    console.warn("Thiếu atlas.json, bỏ qua checkTurnAndHem.");
  }
  if(atlas!==undefined) {
    assert.deepEqual(atlas.bones,bones);
    for(const wpm of [80,130]) checkTurnAndHem(wpm,atlas);
  }
  for(const wpm of [45,80,130]) cadence(wpm);
  run(45,1,bounds);
  for(const wpm of [40,80,130,200]) {
    const baseline=run(wpm,4,bounds);
    const feet=run(wpm,1,bounds);
    for(const dt of [4,16,40]) {
      const result=dt===4?baseline:run(wpm,dt,bounds);
      assert.deepEqual(result.hits,baseline.hits);
      let drift=0;
      result.samples.forEach((p,i)=>{
        for(const c of CH) drift=Math.max(drift,Math.abs(p[c]-baseline.samples[i][c])/Math.max(1,Math.abs(baseline.samples[i][c])));
      });
      assert.ok(drift<.02,`drift ${drift}`);
      results.push({wpm,dt,latency:result.worst,lag:result.lag,drift,jump:dt===4?result.ratio:null,channel:result.channel,slip:feet.slip,offset:feet.offset});
    }
  }
  return results;
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) console.table(check());
