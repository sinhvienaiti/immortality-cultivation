import { createRequire } from "node:module";
import { expect, it, vi } from "vitest";
import { mountStudy } from "../../src/ui/portrait/study-stage";
import { rigFor } from "../../src/ui/portrait/cast";
import { mountHerbalist } from "../../src/ui/portrait/garden";
import { f3 } from "../../src/ui/portrait/f3";
import { victory } from "../../src/ui/portrait/victory";
import { height, layout, windLevel } from "../../src/ui/portrait/rig";
import { LakeWind, rows } from "../../src/ui/portrait/motion";

const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");

it("scopes the portraits to their sheets",()=>{
  expect(rigFor("rewards")).toBeUndefined();
  expect(rigFor("goals")?.id).toBe("f9");
  expect(rigFor("words")).toBeUndefined();
  expect(rigFor("realm")).toBeUndefined();
  expect(rigFor("character")).toBeUndefined();
});

for (const rig of [rigFor("goals")!,f3,victory]) {
  it(rig.id+" keeps every mask in its atlas, with stable pins and moving tips",()=>{
    const map=layout(rig), wind=new LakeWind();
    expect(map.height*rig.width*4).toBeLessThan(6e6);
    expect(rig.eyes).toHaveLength(2);
    expect(rig.locks.length).toBeLessThanOrEqual(3);
    for(const part of map.parts){
      const [l,t,w,h]=part.crop;
      expect(l>=0 && t>=0 && l+w<=rig.width && t+h<=height).toBe(true);
      expect(part.atlas[0]+w<=rig.width && part.atlas[1]+h<=map.height).toBe(true);
      let peak=0, pin=0;
      for(let i=0;i<720;i++){
        const age=i*rig.speed/60;
        wind.advance(age,13);
        const v=wind.bend(part,age,windLevel*rig.gain);
        pin=Math.max(pin,Math.hypot(v[0]!,v[1]!));
        peak=Math.max(peak,Math.hypot(v[rows*4]!,v[rows*4+1]!));
      }
      expect(pin,part.name).toBeLessThan(.01);
      expect(peak,part.name).toBeGreaterThan(1);
      expect(wind.bend(part,2,0)[rows*4]).toBe(0);
    }
  });
}

it("releases each Word book worker and skips it for the still painting", async()=>{
  const win=new JSDOM("<main/>",{url:"https://example.test/"}).window;
  const host:HTMLElement=win.document.querySelector("main");
  const terminate=vi.fn();
  class Worker {
    terminate=terminate;
    onmessage?: (e:unknown)=>void;
    postMessage(data:{study?:boolean}) { if(data.study) this.onmessage?.({data:{ready:true}}); }
  }
  win.HTMLCanvasElement.prototype.transferControlToOffscreen=()=>({});
  win.HTMLImageElement.prototype.decode=async()=>{};
  vi.stubGlobal("AbortController",win.AbortController);
  vi.stubGlobal("Worker",Worker);
  try {
    for(let i=0;i<5;i++){
      const root=host.appendChild(win.document.createElement("div"));
      const close=mountStudy(root,true);
      await Promise.resolve();
      await Promise.resolve();
      expect(root.querySelectorAll("canvas")).toHaveLength(1);
      expect(root.querySelector("img")?.src).toContain("study/room.webp");
      close();
      expect(terminate).toHaveBeenCalledTimes(i+1);
      expect(host.childElementCount).toBe(0);
    }
    const root=host.appendChild(win.document.createElement("div"));
    const close=mountStudy(root,false);
    await Promise.resolve();
    expect(root.querySelector("img")?.src).toContain("study/still.webp");
    close();
    expect(terminate).toHaveBeenCalledTimes(5);
  } finally { vi.unstubAllGlobals(); win.close(); }
});

it("detaches only the departing Word book animations from the hidden document timeline", async()=>{
  const win=new JSDOM("<main/>",{url:"https://example.test/"}).window;
  const doc:Document=win.document;
  win.HTMLCanvasElement.prototype.transferControlToOffscreen=()=>({});
  win.HTMLImageElement.prototype.decode=async()=>{};
  vi.stubGlobal("AbortController",win.AbortController);
  vi.stubGlobal("Worker",class {
    onmessage?: (e:unknown)=>void;
    postMessage(data:{study?:boolean}) { if(data.study)this.onmessage?.({data:{ready:true}}); }
    terminate(){}
  });
  async function open(){
    const dialog=doc.body.appendChild(doc.createElement("dialog"));
    const root=dialog.appendChild(doc.createElement("div"));
    const animations=Array.from({length:14},()=>({cancel:vi.fn(),timeline:{} as object|null}));
    // Chrome stops listing CSS animations once the dialog leaves the document.
    Object.defineProperty(root,"getAnimations",{value:(options?:GetAnimationsOptions)=>
      root.isConnected && options?.subtree && root.querySelector(".study-fibre") ? animations : []});
    const close=mountStudy(root,true);
    await Promise.resolve();
    await Promise.resolve();
    expect(root.querySelectorAll(".study-fibre")).toHaveLength(14);
    return {dialog,close,animations};
  }
  try {
    const old=await open();
    doc.dispatchEvent(new win.Event("visibilitychange"));
    old.dialog.remove();
    const next=await open();
    for(const a of old.animations)expect(a.cancel).not.toHaveBeenCalled();
    old.close();
    for(const a of old.animations){
      expect(a.cancel).toHaveBeenCalledOnce();
      expect(a.timeline).toBeNull();
    }
    for(const a of next.animations){
      expect(a.cancel).not.toHaveBeenCalled();
      expect(a.timeline).not.toBeNull();
    }
    next.close();
  } finally { vi.unstubAllGlobals(); win.close(); }
});

it("releases the garden canvas on motion reduction and disposal", async()=>{
  const win=new JSDOM("<main/>",{url:"https://example.test/"}).window;
  const host:HTMLElement=win.document.querySelector("main");
  const terminate=vi.fn();
  class Worker {
    terminate=terminate;
    onmessage?: (e:unknown)=>void;
    postMessage(data:{canvas?:unknown}) { if(data.canvas) this.onmessage?.({data:{ready:true}}); }
  }
  win.HTMLCanvasElement.prototype.transferControlToOffscreen=()=>({});
  vi.stubGlobal("Worker",Worker);
  try {
    const dispose=mountHerbalist(host);
    expect(host.querySelectorAll("canvas")).toHaveLength(1);
    win.document.documentElement.dataset.motion="reduce";
    await Promise.resolve();
    expect(terminate).toHaveBeenCalledOnce();
    expect(host.querySelector("canvas")).toBeNull();
    expect(host.querySelector("img")?.src).toContain("f3-still.webp");
    win.document.documentElement.dataset.motion="full";
    await Promise.resolve();
    dispose();
    expect(terminate).toHaveBeenCalledTimes(2);
    expect(host.childElementCount).toBe(0);
  } finally { vi.unstubAllGlobals(); win.close(); }
});

it("lifts hair and veil on entry and settles within a pixel of ambient wind at 1.2s",()=>{
  for(const part of layout(victory).parts){
    if(!["hair1","left","train"].includes(part.name)) continue;
    const wind=new LakeWind(), ambient=new LakeWind();
    const rest={...part,lift:0};
    let rise=0, residual=0;
    for(let frame=0;frame<=180;frame++){
      const t=frame/60*victory.speed;
      wind.advance(t,9);
      ambient.advance(t,9);
      const pose=wind.bend(part,t,victory.gain);
      const normal=ambient.bend(rest,t,victory.gain);
      rise=Math.max(rise,-pose[rows*4+1]!);
      if(frame>=72) for(let k=0;k<=rows*4;k+=4){
        residual=Math.max(residual,Math.hypot(pose[k]!-normal[k]!,pose[k+1]!-normal[k+1]!));
      }
    }
    expect(rise,part.name).toBeGreaterThan(8);
    expect(residual,part.name).toBeLessThan(1);
  }
});
