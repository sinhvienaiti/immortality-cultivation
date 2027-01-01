import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { CH, Motion, MOVES } from "../../../src/scripture/swordsman/motion.js";

// Bound one 4 ms displacement from clean, unblended strikes, channel by channel.
function reference() {
  const m = new Motion(), bounds=Object.fromEntries(CH.map(c=>[c,0]));
  const moves=Object.keys(MOVES);
  m.mode="fight"; m.speed=.02;
  moves.forEach((name,i)=>m.put(i,name));
  // Critical step response has peak slope w/e, w <= .06 per ms.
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
  return {hits,samples,worst,lag,ratio,channel};
}
export function check() {
  const bounds=reference(), results=[];
  for(const wpm of [40,80,130,200]) {
    const baseline=run(wpm,4,bounds);
    for(const dt of [4,16,40]) {
      const result=dt===4?baseline:run(wpm,dt,bounds);
      assert.deepEqual(result.hits,baseline.hits);
      let drift=0;
      result.samples.forEach((p,i)=>{
        for(const c of CH) drift=Math.max(drift,Math.abs(p[c]-baseline.samples[i][c])/Math.max(1,Math.abs(baseline.samples[i][c])));
      });
      assert.ok(drift<.02,`drift ${drift}`);
      results.push({wpm,dt,latency:result.worst,lag:result.lag,drift,jump:dt===4?result.ratio:null,channel:result.channel});
    }
  }
  return results;
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) console.table(check());
