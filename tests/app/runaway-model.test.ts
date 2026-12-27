import { runnerReader } from "../../scripts/living/readers";
import { expect, it } from "vitest";
import { PerspectiveCamera, Vector3 } from "three";
import { fitCamera } from "../../src/view/renderer";
import { LABEL, projectRunner, runawayModel, type RunawayModel } from "../../src/ui/runaway-model";
import { livingHeader } from "../../src/sim/living/common";
import { createRunaway, stepRunaway } from "../../src/sim/living/runaway";

const sizes = [[1280,720],[1920,1080],[2560,1080]] as const;
it("matches Thanh Thach Ai camera projection and clamps arrivals at the upper edge", () => {
  for (const [w,h] of sizes) {
    const camera = new PerspectiveCamera();
    fitCamera(camera,w/h);
    for (const z of [-38,-15,0]) {
      const v = new Vector3(12,0,z).project(camera);
      const p = projectRunner(12,z,w,h);
      expect(p.x).toBeCloseTo((1+v.x)*w/2);
      expect(p.y).toBeCloseTo((1-v.y)*h/2);
    }
    const s = createRunaway(livingHeader("runaway-words",9,70));
    const m = runawayModel(s,w,h);
    expect(m.labels[0]?.top).toBeGreaterThanOrEqual(LABEL.margin);
    expect(runawayModel(s,w,h)).toEqual(m);
    stepRunaway(s);
    expect(m.events).toHaveLength(4);
  }
});

it("keeps each label nearest its owner throughout 200 typing matches", () => {
  expect(LABEL.font).toBeGreaterThanOrEqual(28);
  let frames = 0, peak = 0, minGap = Infinity, maxStep = 0, far = 0, typed = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const wpm = [15,20,25,30,35,45,53,60,70,90][seed%10]!;
    const read = runnerReader(wpm,seed,"mix");
    const s = createRunaway(livingHeader("runaway-words",seed,wpm));
    const old: RunawayModel[] = [];
    while (s.result === "playing") {
      for (const [index,[w,h]] of sizes.entries()) {
        const last = old[index], m = runawayModel(s,w,h,last);
        old[index] = m;
        if (w === 1280) {
          const points = m.runners.map(r=>projectRunner(r.x,r.z,w,h));
          for (const [i,r] of m.runners.entries()) {
            const x = r.label.left+LABEL.width/2, y = r.label.top+LABEL.height;
            const distance = (p: typeof points[number]) => (x-p.x)**2+(y-p.y)**2;
            const own = distance(points[i]!);
            far = Math.max(far,own);
            if (own>8100 || points.some((p,j)=>j!==i && distance(p)<=own))
              throw Error("detached "+seed+"@"+s.tick+" "+r.word+" "+Math.sqrt(own));
          }
        }
        frames++;
        peak = Math.max(peak,m.labels.length);
        for (const [i,a] of m.labels.entries()) {
          if (a.left < 0 || a.top < 0 || a.left+LABEL.width > w || a.top+LABEL.height > h-LABEL.footer)
            throw new Error("edge "+seed+"@"+s.tick);
          const before = last?.labels.find(b => b.id === a.id);
          if (before) maxStep = Math.max(maxStep,Math.abs(before.left-a.left),Math.abs(before.top-a.top));
          for (let j=0; j<i; j++) {
            const b = m.labels[j]!;
            minGap = Math.min(minGap,Math.max(Math.abs(b.left-a.left)-LABEL.width, Math.abs(b.top-a.top)-LABEL.height));
          }
        }
      }
      stepRunaway(s,read(s));
    }
    expect(s.completed).toBeGreaterThan(0);
    typed+=s.completed;
  }
  console.info({ frames,peak,minGap,maxStep,typed,far:Math.sqrt(far) });
  expect(minGap).toBeGreaterThanOrEqual(8);
  expect(maxStep).toBeLessThanOrEqual(4);
},120000);
