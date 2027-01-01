import { createRequire } from "node:module";
import { expect, it, vi } from "vitest";
import { mountLake } from "../../src/ui/moon-lake/stage";

const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");

it("keeps a still for reduced motion and releases the worker on failure, close and rapid re-entry", () => {
  const { window: win } = new JSDOM("<main><section></section></main>", { url:"https://example.test/", pretendToBeVisual:true });
  const host: HTMLElement = win.document.querySelector("section");
  class Lake {
    static instances: Lake[] = [];
    constructor() { Lake.instances.push(this); }
    onmessage?: (message: {data:string}) => void;
    postMessage = vi.fn();
    terminate = vi.fn();
  }
  vi.stubGlobal("window",win);
  vi.stubGlobal("Worker",Lake);
  vi.stubGlobal("AbortController",win.AbortController);
  win.HTMLCanvasElement.prototype.transferControlToOffscreen = () => ({});
  win.HTMLCanvasElement.prototype.animate = vi.fn();
  const open = (live=true) => {
    host.hidden=false;
    const layer = host.appendChild(win.document.createElement("div"));
    const close = mountLake(host,layer,live);
    return {layer, close() { host.hidden=true; close(); }};
  };
  try {
    const still = open(false);
    expect(still.layer.style.backgroundImage).toContain("moon-lake/still.webp");
    expect(Lake.instances).toHaveLength(0);
    still.close();
    const pending = open();
    pending.close();
    expect(Lake.instances[0]!.terminate).toHaveBeenCalledOnce();
    const live = open();
    const worker = Lake.instances[1]!;
    worker.onmessage!({data:"ready"});
    expect(live.layer.querySelector("canvas")).not.toBeNull();
    host.classList.add("ch-reading");
    host.dispatchEvent(new win.Event("character-inspect"));
    expect(worker.postMessage).toHaveBeenLastCalledWith({reading:true});
    live.close();
    expect(worker.postMessage).toHaveBeenLastCalledWith({leaving:true});
    const again = open();
    expect(worker.terminate).toHaveBeenCalledOnce();
    expect(win.document.querySelector("canvas")).toBeNull();
    const last = Lake.instances[2]!;
    last.onmessage!({data:"lost"});
    expect(again.layer.style.backgroundImage).toContain("moon-lake/still.webp");
    again.close();
    expect(last.terminate).toHaveBeenCalledOnce();
    expect(host.childElementCount).toBe(0);
  } finally {
    win.close();
    vi.unstubAllGlobals();
  }
});

import { LakeCamera } from "../../src/ui/moon-lake/camera";

it("retraces the same camera path and settles with zero velocity", () => {
  const camera = new LakeCamera();
  const path = Array.from({length:43}, (_,i) => camera.advance(i/60,true));
  expect(path[21]).toBeCloseTo(.5);
  expect(path[42]).toBe(1);
  expect(camera.speed).toBe(0);
  path.reverse().forEach((value,i) => expect(camera.advance(1+i/60,false)).toBeCloseTo(value,8));
  expect(camera.advance(2,false)).toBe(0);
  expect(camera.speed).toBe(0);
});

it("does not jump or overshoot after rapid panel changes", () => {
  const camera = new LakeCamera();
  let last = 0;
  for (let i=0; i<180; i++) {
    const open = i%15 < 7;
    const position = camera.advance(i/60,open);
    expect(position).toBeGreaterThanOrEqual(-1e-8);
    expect(position).toBeLessThanOrEqual(1+1e-8);
    expect(Math.abs(position-last)).toBeLessThan(.036);
    last = position;
  }
  expect(camera.advance(4,false)).toBe(0);
});

import { behind, over, rows, LakeWind, reedCrest } from "../../src/ui/moon-lake/wind";

it("follows separated reed crests, with the gauze leading the hair and hem", () => {
  for (const offset of [0,8.22,29,63]) {
    for (let n=1;n<24;n++) {
      const gap=reedCrest(n,offset).at-reedCrest(n-1,offset).at;
      expect(gap).toBeGreaterThanOrEqual(3);
      expect(gap).toBeLessThanOrEqual(6);
    }
  }
  const onset=(name:string)=>[...behind,...over].find(p=>p.name===name)!.onset;
  expect(onset("left")).toBeGreaterThan(0);
  expect(onset("right")).toBeLessThan(onset("hair1"));
  expect(onset("hair4")).toBeLessThan(onset("hem"));
});

it("keeps each spine inextensible through a gust and settles into a moving lull", () => {
  const wind=new LakeWind();
  const range:Record<string,[number,number]>={
    train:[70,100], left:[50,70], right:[25,35], blue:[35,45], ivory:[35,45],
    hair1:[45,60], hair2:[45,60], hair3:[45,60], hair4:[45,60],
    sash:[20,30], belt:[20,30], tassel:[20,30], side:[12,18], hem:[12,18],
  };
  for (const part of [...behind,...over]) {
    const [x,y,tx,ty]=part.spine;
    const length=Math.hypot(tx-x,ty-y);
    const step=part.bounds[3]/rows;
    const index=(length-part.bounds[1])/step;
    const i=Math.floor(index), w=index-i;
    let error=0, peak=0, idle=0;
    for (let frame=0;frame<300;frame++) {
      const t=frame/60;
      wind.advance(t,8.22);
      const joints=wind.bend(part,t);
      for (let j=4;j<joints.length;j+=4) {
        const dx=step*(tx-x)/length+joints[j]!-joints[j-4]!;
        const dy=step*(ty-y)/length+joints[j+1]!-joints[j-3]!;
        error=Math.max(error,Math.abs(Math.hypot(dx,dy)-step));
      }
      const at=(k:number)=>joints[4*i+k]!*(1-w)+joints[4*i+4+k]!*w;
      const d=Math.hypot(at(0)*400/470,at(1)*887/1042);
      if (t<2.7) peak=Math.max(peak,d);
      if (t>3.9) idle=Math.max(idle,d);
    }
    expect(error).toBeLessThan(.00003);
    expect(idle).toBeGreaterThan(1);
    expect(part.delay).toBeGreaterThanOrEqual(.2);
    expect(part.delay).toBeLessThanOrEqual(.45);
    const target=range[part.name];
    if (target) {
      expect(peak).toBeGreaterThanOrEqual(target[0]);
      expect(peak).toBeLessThanOrEqual(target[1]);
    }
  }
});
