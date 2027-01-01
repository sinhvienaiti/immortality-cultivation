import { expect, it } from "vitest";
import { fitNpc, type Clip, type Reel } from "../../src/ui/npc-layout";
const clips: Clip[] = ["a","b","c","vui"];

it.each([[1366,768],[1920,1080],[2560,1440]])("anchors the shopkeeper below the tabs at %i x %i", (width,height) => {
  const z = Math.min(width/1920,height/1080);
  const obstacles = [
    {x:0,y:0,width,height:121*z},
    {x:0,y:156*z,width:1357*z,height:630*z},
    {x:0,y:height-80*z,width:1240*z,height:56*z},
  ];
  const tab = "shop";
  const reel: Reel = {width:960,height:1080,bounds:[138,0,960,1080],clips};
  const box = fitNpc(tab,reel,width,height,obstacles)!;
  expect(box.height).toBeGreaterThan(350*z);
  expect(box.x+box.width).toBeCloseTo(width);
  expect(box.y+box.height).toBeCloseTo(height);
  for (const o of obstacles) expect(Math.min(o.x+o.width-box.x, o.y+o.height-box.y)).toBeLessThanOrEqual(-24);
  expect(fitNpc(tab,reel,width,height,[{x:0,y:0,width,height}])).toBeNull();
  expect(fitNpc(tab,reel,width,height,[])!.height).toBeCloseTo(1080*z*.85);
});

it("keeps portraits below controls and hides them when large text fills the space", () => {
  const reel: Reel = {width:1120,height:1080,bounds:[604,480,1060,1080],clips:[]};
  for (const tab of ["pause","realm","pace"] as const) {
    const card = {x:550,y:255,width:1280,height:574};
    const box = fitNpc(tab,reel,1920,1080,[card])!;
    expect(box.y).toBeGreaterThanOrEqual(card.y+card.height+15);
    expect(box.width/box.height).toBeCloseTo(456/600);
    expect(fitNpc(tab,reel,1920,1080,[{...card,y:80,height:920}])).toBeNull();
  }
});

it("mounts only the approved stills and releases them when a sheet closes", async () => {
  const { createRequire } = await import("node:module");
  const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json",import.meta.url))("jsdom");
  const { bindPaperStage, openPaperStage } = await import("../../src/ui/paper-stage");
  const { vi } = await import("vitest");
  const dom = new JSDOM("<main></main>",{url:"http://localhost/",pretendToBeVisual:true});
  const win = dom.window;
  const host: HTMLElement = win.document.querySelector("main");
  const reel = {width:1120,height:1080,bounds:[604,480,1060,1080],clips:[]};
  const fetch = win.fetch = vi.fn(async () => ({ok:true,json:async () => ({M9:reel,F8:reel,F5:reel,M10:{...reel,clips:["a"]}})}));
  win.HTMLImageElement.prototype.decode = async () => {};
  host.getBoundingClientRect = () => new win.DOMRect(0,0,1920,1080);
  vi.stubGlobal("ResizeObserver",class { observe() {} disconnect() {} });
  vi.stubGlobal("MutationObserver",win.MutationObserver);
  const stage = bindPaperStage(win.document,()=>{},()=>"low");
  const settle = () => new Promise<void>(resolve => setImmediate(resolve));
  try {
    for (const [sheet,id] of [["realm","M9"],["pace","F8"],["pause","F5"],["skills",null],["settings","M10"],["results",null]] as const) {
      const close = openPaperStage(host,sheet,4,"still")!;
      await settle();
      const image = host.querySelector<HTMLImageElement>(".pi-npc img");
      if (id) {
        expect(host.dataset.npc).toBe(id);
        if (id==="M9" || id==="M10") {
          expect(image?.src).toContain("/ui/cast/"+id.toLowerCase()+"-still.webp");
        } else expect(image?.src).toContain("/npc-clips/"+id+"/first.png");
      } else expect(image).toBeNull();
      close();
      await settle();
      expect(host.dataset.npc).toBeUndefined();
      expect(host.childElementCount).toBe(0);
      if (image) expect(image.hasAttribute("src")).toBe(false);
    }
    expect(fetch).toHaveBeenCalledTimes(2);
  } finally {
    stage.dispose();
    dom.window.close();
    vi.unstubAllGlobals();
  }
});

const phases = ["fetch","json","pending","error","late success","late failure"] as const;
const cases = (["pace","pause"] as const).flatMap(tab => phases.map(phase => ({tab,phase})));
it.each(cases)("releases the $tab poster before detaching it ($phase)", async ({tab,phase}) => {
  const { createRequire } = await import("node:module");
  const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json",import.meta.url))("jsdom");
  const { mountNpc } = await import("../../src/ui/npc");
  const { vi } = await import("vitest");
  const { window: win } = new JSDOM("<main></main>",{url:"http://localhost/",pretendToBeVisual:true});
  const host: HTMLElement = win.document.querySelector("main");
  const id = tab==="pace" ? "F8" : "F5";
  const reel = {width:1120,height:1080,bounds:[604,480,1060,1080],clips:[]};
  let finish!: () => void, fail!: (reason: Error) => void;
  const pending = new Promise<void>((resolve,reject) => { finish=resolve; fail=reject; });
  const signals: AbortSignal[] = [];
  const read = vi.fn(async () => {
    if (phase==="json") await pending;
    return {[id]:reel};
  });
  win.fetch = async (_url: URL, {signal}: RequestInit) => {
    signals.push(signal!);
    if (signals.length>1) return {ok:true,json:async () => ({[id]:reel})};
    if (phase==="fetch") await pending;
    return {ok:true,json:read};
  };
  vi.stubGlobal("ResizeObserver",class { observe() {} disconnect() {} });
  vi.stubGlobal("MutationObserver",win.MutationObserver);
  vi.stubGlobal("Worker",undefined);
  win.HTMLCanvasElement.prototype.transferControlToOffscreen = () => ({});
  const tick = () => new Promise<void>(resolve => setImmediate(resolve));
  const images: HTMLImageElement[] = [];
  const cleared: boolean[] = [];
  const remove = win.HTMLImageElement.prototype.removeAttribute;
  win.HTMLImageElement.prototype.removeAttribute = function(this: HTMLImageElement, key: string) {
    if (key==="src") cleared.push(!!this.parentElement && (!this.parentElement.dataset.id || host.contains(this)));
    remove.call(this,key);
  };
  win.HTMLImageElement.prototype.decode = function(this: HTMLImageElement) {
    images.push(this);
    if (signals.length>1) return Promise.resolve();
    return phase==="error" ? Promise.reject(new Error("decode")) : pending;
  };
  try {
    const early = mountNpc(host,tab,true)!;
    await tick();
    const manifest = phase==="fetch" || phase==="json";
    expect(images).toHaveLength(manifest ? 0 : 1);
    expect(host.childElementCount).toBe(0);
    expect(signals[0]!.aborted).toBe(phase==="error");
    early();
    early();
    await tick();
    expect(signals[0]!.aborted).toBe(true);
    expect(host.dataset.npc).toBeUndefined();
    expect(cleared).toEqual([true]);
    // A late result must not even re-enter the disposed load or its catch handler.
    const stale = vi.spyOn(signals[0]!,"aborted","get");
    const close = mountNpc(host,tab,true)!;
    await tick();
    const current = host.querySelector("img");
    if (phase==="late failure") fail(new Error("late decode"));
    else if (phase!=="pending") finish();
    await tick();
    expect(stale).not.toHaveBeenCalled();
    stale.mockRestore();
    early();
    expect(read).toHaveBeenCalledTimes(phase==="fetch" ? 0 : 1);
    expect(images).toHaveLength(manifest ? 1 : 2);
    expect(host.dataset.npc).toBe(id);
    expect(host.querySelectorAll(".pi-npc img")).toHaveLength(1);
    expect(host.querySelector("img")).toBe(current);
    expect(current).toBe(images.at(-1));
    expect(current!.src).toContain("/npc-clips/"+id+"/first.png");
    expect(host.querySelector("canvas")).toBeNull();
    host.remove();
    close();
    close();
    expect(host.childElementCount).toBe(0);
    expect(host.dataset.npc).toBeUndefined();
    expect(cleared).toEqual([true,true]);
    for (const image of images) {
      expect(image.hasAttribute("src")).toBe(false);
      expect(image.parentNode).toBeNull();
    }
  } finally {
    win.close();
    vi.unstubAllGlobals();
  }
});
